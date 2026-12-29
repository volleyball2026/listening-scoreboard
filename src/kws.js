// 듣는 점수판 - 단어 인식 엔진 (외부 라이브러리 없음, 브라우저/Node 공용)
// 소리 -> 로그 멜 스펙트럼 -> 작은 합성곱 신경망 -> 단어별 확률
(function (root) {
  'use strict';
  const SR = 16000, NFFT = 512, HOP = 320, MEL = 32, FRAMES = 75;
  const WIN = NFFT + HOP * (FRAMES - 1); // 약 1.5초

  // ---------- 난수 ----------
  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- FFT / 멜 ----------
  const hann = new Float32Array(NFFT), cosT = new Float32Array(NFFT / 2), sinT = new Float32Array(NFFT / 2), rev = new Uint16Array(NFFT);
  for (let i = 0; i < NFFT; i++) {
    hann[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / NFFT);
    let r = 0; for (let b = 1, x = i; b < NFFT; b <<= 1, x >>= 1) r = (r << 1) | (x & 1);
    rev[i] = r;
  }
  for (let i = 0; i < NFFT / 2; i++) { cosT[i] = Math.cos(2 * Math.PI * i / NFFT); sinT[i] = Math.sin(2 * Math.PI * i / NFFT); }
  const mel = f => 2595 * Math.log10(1 + f / 700), imel = m => 700 * (10 ** (m / 2595) - 1);
  // 200Hz 아래는 버린다: 공 튀는 소리와 발소리 에너지가 대부분 여기에 있다.
  const pts = Array.from({ length: MEL + 2 }, (_, i) => imel(mel(200) + (mel(7200) - mel(200)) * i / (MEL + 1)) * NFFT / SR);
  const bank = [];
  for (let m = 0; m < MEL; m++) {
    const w = [];
    for (let k = Math.ceil(pts[m]); k <= Math.floor(pts[m + 2]); k++) {
      const v = k < pts[m + 1] ? (k - pts[m]) / (pts[m + 1] - pts[m]) : (pts[m + 2] - k) / (pts[m + 2] - pts[m + 1]);
      if (v > 0) w.push([k, v]);
    }
    if (!w.length) w.push([Math.round(pts[m + 1]), 1]);
    bank.push(w);
  }
  const re = new Float32Array(NFFT), im = new Float32Array(NFFT);
  function melFrame(x, off, out, o) {
    for (let i = 0; i < NFFT; i++) { re[rev[i]] = x[off + i] * hann[i]; }
    im.fill(0);
    for (let n = 2; n <= NFFT; n <<= 1) {
      const h = n >> 1, step = NFFT / n;
      for (let i = 0; i < NFFT; i += n) for (let j = 0, t = 0; j < h; j++, t += step) {
        const a = i + j, b = a + h, c = cosT[t], s = sinT[t];
        const xr = re[b] * c + im[b] * s, xi = im[b] * c - re[b] * s;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
    for (let m = 0; m < MEL; m++) {
      let e = 0; for (const [k, v] of bank[m]) e += v * (re[k] * re[k] + im[k] * im[k]);
      out[o + m] = Math.log(e + 1e-4);
    }
  }
  // 대역별 평균을 빼서 마이크 거리, 음량, 지속 소음의 영향을 줄인다.
  function normalize(f) {
    for (let m = 0; m < MEL; m++) {
      let s = 0; for (let t = 0; t < FRAMES; t++) s += f[t * MEL + m];
      s /= FRAMES; for (let t = 0; t < FRAMES; t++) f[t * MEL + m] = (f[t * MEL + m] - s) * 0.4;
    }
    return f;
  }
  function features(x) {
    const f = new Float32Array(FRAMES * MEL);
    for (let t = 0; t < FRAMES; t++) melFrame(x, t * HOP, f, t * MEL);
    return normalize(f);
  }

  // ---------- 신경망 ----------
  class Net {
    constructor(nOut, rand, layers) {
      this.nOut = nOut;
      this.conv = layers || [[MEL, 48, 5, 2], [48, 48, 3, 2], [48, 48, 3, 1]];
      const r = rand || Math.random, gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());
      this.W = this.conv.map(([i, o, k]) => Float32Array.from({ length: i * o * k }, () => gauss() * Math.sqrt(2 / (i * k))));
      this.B = this.conv.map(([, o]) => new Float32Array(o));
      const last = this.conv[this.conv.length - 1][1];
      this.W.push(Float32Array.from({ length: last * 2 * nOut }, () => gauss() * 0.05)); this.B.push(new Float32Array(nOut));
      this.P = [...this.W, ...this.B]; this.G = this.P.map(p => new Float32Array(p.length));
    }
    forward(x) {
      let a = x, T = FRAMES; const acts = [[a, T]];
      this.conv.forEach(([I, O, K, S], l) => {
        const N = Math.floor((T - K) / S) + 1, y = new Float32Array(N * O), W = this.W[l], B = this.B[l], KI = K * I;
        for (let t = 0; t < N; t++) { const base = t * S * I;
          for (let o = 0; o < O; o++) { let s = B[o]; const w = o * KI; for (let j = 0; j < KI; j++) s += W[w + j] * a[base + j]; y[t * O + o] = s > 0 ? s : 0; } }
        a = y; T = N; acts.push([a, T]);
      });
      const C = this.conv[this.conv.length - 1][1], pool = new Float32Array(C * 2), arg = new Int32Array(C);
      for (let c = 0; c < C; c++) { let mx = -1, s = 0; for (let t = 0; t < T; t++) { const v = a[t * C + c]; s += v; if (v > mx) { mx = v; arg[c] = t; } } pool[c] = mx; pool[C + c] = s / T; }
      return { acts, pool, arg, C, T };
    }
    head(pool) {
      const l = this.conv.length, W = this.W[l], B = this.B[l], n = pool.length, p = new Float32Array(this.nOut); let mx = -1e9;
      for (let o = 0; o < this.nOut; o++) { let s = B[o]; for (let j = 0; j < n; j++) s += W[o * n + j] * pool[j]; p[o] = s; if (s > mx) mx = s; }
      let z = 0; for (let o = 0; o < this.nOut; o++) z += (p[o] = Math.exp(p[o] - mx)); for (let o = 0; o < this.nOut; o++) p[o] /= z;
      return p;
    }
    predict(x) { return this.head(this.forward(x).pool); }
    backward(x, y, rand) {
      const f = this.forward(x), { acts, pool, arg, C, T } = f, n = pool.length, L = this.conv.length;
      for (let j = 0; j < n; j++) pool[j] = rand() < 0.2 ? 0 : pool[j] / 0.8; // dropout
      const p = this.head(pool), W = this.W[L], dPool = new Float32Array(n), nP = this.P.length / 2, eps = 0.05;
      const loss = -Math.log(p[y] + 1e-9);
      for (let o = 0; o < this.nOut; o++) {
        const g = p[o] - ((o === y ? 1 - eps : 0) + eps / this.nOut); this.G[nP + L][o] += g;
        for (let j = 0; j < n; j++) { this.G[L][o * n + j] += g * pool[j]; dPool[j] += g * W[o * n + j]; }
      }
      let d = new Float32Array(T * C);
      for (let c = 0; c < C; c++) { if (pool[c]) d[arg[c] * C + c] += dPool[c] / 0.8; if (pool[C + c]) for (let t = 0; t < T; t++) d[t * C + c] += dPool[C + c] / T / 0.8; }
      for (let l = L - 1; l >= 0; l--) {
        const [I, O, K, S] = this.conv[l], [a, Ta] = acts[l], [y2, N] = acts[l + 1], Wl = this.W[l], Gw = this.G[l], Gb = this.G[nP + l], KI = K * I, e = new Float32Array(Ta * I);
        for (let t = 0; t < N; t++) { const base = t * S * I;
          for (let o = 0; o < O; o++) { const g = d[t * O + o]; if (!g || !y2[t * O + o]) continue; Gb[o] += g; const w = o * KI;
            if (l) for (let j = 0; j < KI; j++) { Gw[w + j] += g * a[base + j]; e[base + j] += g * Wl[w + j]; }
            else for (let j = 0; j < KI; j++) Gw[w + j] += g * a[base + j]; } }
        d = e;
      }
      return loss;
    }
    step(lr, n) {
      if (!this.m) { this.m = this.P.map(p => new Float32Array(p.length)); this.v = this.P.map(p => new Float32Array(p.length)); this.t = 0; }
      this.t++; const c1 = 1 - 0.9 ** this.t, c2 = 1 - 0.999 ** this.t;
      this.P.forEach((p, k) => { const g = this.G[k], m = this.m[k], v = this.v[k];
        for (let i = 0; i < p.length; i++) { const q = g[i] / n + 1e-4 * p[i]; m[i] = 0.9 * m[i] + 0.1 * q; v[i] = 0.999 * v[i] + 0.001 * q * q; p[i] -= lr * (m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-7); g[i] = 0; } });
    }
    toJSON() { return { nOut: this.nOut, W: this.W.map(a => Array.from(a, v => +v.toFixed(5))), B: this.B.map(a => Array.from(a, v => +v.toFixed(5))) }; }
    static fromJSON(j) { const n = new Net(j.nOut); n.W = j.W.map(a => Float32Array.from(a)); n.B = j.B.map(a => Float32Array.from(a)); return n; }
  }

  // ---------- 소리 다듬기 ----------
  const rms = x => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, x.length)); };
  function trim(x) { // 말한 부분만 잘라낸다
    const H = 160, e = []; for (let i = 0; i + H <= x.length; i += H) e.push(rms(x.subarray(i, i + H)));
    if (!e.length) return x;
    const peak = Math.max(...e), floor = [...e].sort((a, b) => a - b)[Math.floor(e.length * 0.2)], th = Math.max(peak * 0.08, Math.min(floor * 2.5, peak * 0.4));
    // 가장 큰 소리에서 양쪽으로 넓히되 0.2초 이내의 끊김은 같은 단어로 본다
    const pk = e.indexOf(peak); let a = pk, b = pk;
    for (let i = pk, gap = 0; i >= 0 && gap < 20; i--) if (e[i] > th) { a = i; gap = 0; } else gap++;
    for (let i = pk, gap = 0; i < e.length && gap < 20; i++) if (e[i] > th) { b = i; gap = 0; } else gap++;
    return x.slice(Math.max(0, a - 3) * H, Math.min(e.length, b + 5) * H);
  }
  function resample(x, r) { const n = Math.floor(x.length / r), y = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i * r, k = p | 0, f = p - k; y[i] = x[k] * (1 - f) + (x[k + 1] || 0) * f; } return y; }
  function echo(x, rand, tail) { // 체육관 울림을 흉내 내는 성긴 잔향
    const y = new Float32Array(x.length + tail); y.set(x);
    const n = 60, rt = 0.8 + rand() * 1.4, amt = 0.1 + rand() * 0.25;
    for (let k = 0; k < n; k++) { const d = Math.floor(rand() * tail), g = (rand() < 0.5 ? -1 : 1) * amt * Math.exp(-6.9 * d / SR / rt); for (let i = 0; i < x.length; i++) y[i + d] += g * x[i]; }
    return y;
  }

  // ---------- 학습 ----------
  // words: [[clip,...], ...]  other: 다른 말소리(긴 녹음도 가능)  noise: 현장 소음 녹음
  // 출력 0번은 "해당 없음", 1번부터 단어
  async function train({ words, other = [], noise, seed = 1, epochs = 14, perEpoch = 1400, onProgress, pause }) {
    const R = rng(seed), pick = a => a[Math.floor(R() * a.length)], W = words.map(cs => cs.map(trim)), nW = W.length;
    const net = new Net(nW + 1, R); const noises = noise.filter(n => n.length > WIN); if (!noises.length) throw new Error('소음 녹음이 너무 짧습니다.');
    const cut = (x, n) => { const s = Math.floor(R() * Math.max(1, x.length - n)); return x.subarray(s, s + n); };
    const place = (out, clip, snr, whole, nr) => {
      let c = resample(clip, 0.84 + R() * 0.36); const len = c.length; if (R() < 0.7) c = echo(c, R, 6000);
      const g = Math.max(nr, 1e-4) * 10 ** (snr / 20) / (rms(c.subarray(0, len)) + 1e-9);
      const at = whole ? Math.floor(R() * Math.max(1, WIN - len - 800)) : Math.floor(R() * (WIN + len * 0.4) - len * 0.6);
      for (let i = 0; i < c.length; i++) { const j = at + i; if (j >= 0 && j < WIN) out[j] += c[i] * g; }
    };
    const make = () => {
      const out = Float32Array.from(cut(pick(noises), WIN)), nr = rms(out), snr = R() < 0.7 ? -3 + R() * 21 : 18 + R() * 27; let y = 0; // 가까운 마이크나 조용한 곳(소음보다 18~45dB 큰 외침)도 배운다
      const u = R();
      if (u < 0.55) { y = 1 + Math.floor(R() * nW); place(out, pick(W[y - 1]), snr, true, nr); }
      else if (u < 0.75 && other.length) { const o = pick(other); place(out, o.length > WIN ? cut(o, Math.floor(SR * (0.4 + R()))) : o, snr, true, nr); }
      else if (u < 0.92) { // 헷갈리는 소리: 단어의 반쪽, 또는 서로 다른 단어의 앞뒤를 이은 소리
        const a = pick(W[Math.floor(R() * nW)]);
        if (R() < 0.6) { const h = Math.floor(a.length * (0.3 + R() * 0.25)); place(out, R() < 0.5 ? a.slice(0, h) : a.slice(a.length - h), snr, true, nr); }
        else place(out, Float32Array.from(a).reverse(), snr, true, nr);
      }
      if (R() < 0.25 && other.length) { const o = pick(other); place(out, o.length > WIN ? cut(o, SR) : o, -8 + R() * 6, false, nr); }
      return [features(out), y];
    };
    const B = 16, total = epochs * perEpoch; let done = 0, avg = 1;
    while (done < total) {
      for (let b = 0; b < B; b++) { const [x, y] = make(); avg = avg * 0.998 + 0.002 * net.backward(x, y, R); }
      done += B; net.step(0.002 * 0.5 * (1 + Math.cos(Math.PI * Math.min(1, done / total))) + 2e-5, B);
      if (done % 160 === 0) { onProgress && onProgress(done / total, avg); pause && await pause(); }
    }
    return net;
  }

  // ---------- 실시간 감지 ----------
  class Detector {
    constructor(net, { threshold = 0.8, hold = 2.5, need = 3 } = {}) {
      Object.assign(this, { net, threshold, hold, need }); this.buf = new Float32Array(0); this.mel = []; this.n = 0; this.hist = []; this.quietUntil = 0; this.time = 0; this.lastHit = -99; this.armed = true;
    }
    // 새 소리를 넣으면 콜백으로 확률과 감지 결과를 알려준다. 0.1초마다 판정.
    push(x, onScore) {
      const j = new Float32Array(this.buf.length + x.length); j.set(this.buf); j.set(x, this.buf.length); let o = 0; const hits = [];
      for (; o + NFFT <= j.length; o += HOP) {
        const f = new Float32Array(MEL); melFrame(j, o, f, 0); this.mel.push(f); if (this.mel.length > FRAMES) this.mel.shift(); this.n++; this.time += HOP / SR;
        if (this.mel.length < FRAMES || this.n % 5) continue;
        const w = new Float32Array(FRAMES * MEL); this.mel.forEach((v, t) => w.set(v, t * MEL));
        this.decide(this.net.predict(normalize(w)), hits, onScore);
      }
      this.buf = j.slice(o); return hits;
    }
    decide(p, hits, onScore) { // 최근 판정 몇 개를 평균해 순간적인 오인식을 거른다
        this.hist.push(p); if (this.hist.length > this.need) this.hist.shift();
        const m = Array.from(p, (_, k) => this.hist.reduce((s, h) => s + h[k], 0) / this.hist.length);
        let best = 1; for (let k = 2; k < m.length; k++) if (m[k] > m[best]) best = k;
        // 한 외침은 한 번만: 확률이 충분히 내려간 뒤에야 다음 외침을 받는다
        if (m[best] < 0.4 && this.hist.length === this.need) this.armed = true;
        let hit = null;
        if (this.armed && this.time >= this.quietUntil && this.hist.length === this.need && m[best] >= this.threshold) { hit = { word: best - 1, p: m[best], time: this.time }; hits.push(hit); this.lastHit = this.time; this.armed = false; this.quietUntil = this.time + this.hold; this.hist = []; }
        onScore && onScore(m, hit);
    }
    unmute() { this.quietUntil = Math.max(this.lastHit + this.hold, this.time + 0.7); }
    mute(sec) { this.quietUntil = Math.max(this.quietUntil, this.time + sec); }
  }

  const api = { SR, WIN, rng, rms, trim, resample, echo, features, Net, train, Detector };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KWS = api;
})(typeof self !== 'undefined' ? self : this);
