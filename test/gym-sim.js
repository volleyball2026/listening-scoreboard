// 모의 체육관 소음 실험:  node test/gym-sim.js <합성음성 폴더> [단어쌍] [경기 분]
// 학습에 쓰지 않은 목소리 변형, 소음, 다른 말로 시험한다.
const { Worker, isMainThread, workerData } = require('worker_threads');
const fs = require('fs'), path = require('path'), K = require('../src/kws.js');
const seed = +(process.argv[5] || 3);
const dir = process.argv[2], pair = (process.argv[3] || 'red,blue').split(','), minutes = +(process.argv[4] || 8);
function wav(f) { const b = fs.readFileSync(f); let o = 12; while (b.toString('latin1', o, o + 4) !== 'data') o += 8 + b.readUInt32LE(o + 4); const n = Math.min(b.readUInt32LE(o + 4), b.length - o - 8) >> 1, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = b.readInt16LE(o + 8 + i * 2) / 32768; return K.trim(x); }
const load = (k, f) => fs.readdirSync(dir).filter(n => n.replace(/_\d+\.wav$/, '') === k).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((n, i) => [n, i]).filter(([, i]) => f(i)).map(([n]) => wav(path.join(dir, n)));
const negIds = Array.from({ length: 25 }, (_, i) => i), neg = f => negIds.filter(f).flatMap(i => load('neg' + i, () => true));

// 환풍기, 공 튀는 소리, 운동화 마찰음, 호루라기, 여러 사람 말소리를 섞고 잔향을 준다
function gym(sec, seed, babble) {
  const R = K.rng(seed), n = sec * K.SR, x = new Float32Array(n); let a = 0, b = 0;
  for (let i = 0; i < n; i++) { const w = R() * 2 - 1; a = 0.98 * a + 0.02 * w; b = 0.7 * b + 0.3 * w; x[i] = a * 0.25 + b * 0.012; }
  const add = (rate, fn) => { for (let t = 0; t < sec; t += -Math.log(R() + 1e-9) / rate) fn(Math.floor(t * K.SR)); };
  add(1.2, s => { const f = 90 + R() * 120, g = 0.1 + R() * 0.35; for (let i = 0; i < 4000 && s + i < n; i++) x[s + i] += g * Math.exp(-i / 700) * Math.sin(6.283 * f * i / K.SR) + g * 0.7 * Math.exp(-i / 60) * (R() * 2 - 1); });
  add(0.7, s => { let ph = 0; const f = 1800 + R() * 2200, L = 800 + R() * 2400, g = 0.03 + R() * 0.09, sl = R() * 900; for (let i = 0; i < L && s + i < n; i++) { ph += 6.283 * (f + sl * i / L) / K.SR; x[s + i] += g * Math.sin(Math.PI * i / L) * (Math.sin(ph) + 0.5 * Math.sin(2 * ph)); } });
  add(0.05, s => { let ph = 0; for (let i = 0; i < 9000 && s + i < n; i++) { ph += 6.283 * (2900 + 150 * Math.sin(6.283 * 30 * i / K.SR)) / K.SR; x[s + i] += 0.12 * Math.sin(ph); } });
  add(2.2, s => { const c = K.resample(babble[Math.floor(R() * babble.length)], 0.8 + R() * 0.45), g = (0.03 + R() * 0.09) / (K.rms(c) + 1e-9); for (let i = 0; i < c.length && s + i < n; i++) x[s + i] += g * c[i]; });
  for (const d of [1511, 2749, 4513, 7057]) for (let i = d; i < n; i++) x[i] += x[i - d] * 0.18;
  return x;
}
(async () => {
  // 등록: 목소리 변형 12개 중 6개. 시험: 나머지 6개 + 등록에 없던 말
  const words = pair.map(k => load(k, i => i % 2 === 0)), testWords = pair.map(k => load(k, i => i % 2 === 1));
  const trainNeg = neg(i => i % 2 === 0), testNeg = neg(i => i % 2 === 1);
  if (isMainThread) {
  const t0 = Date.now(), net = await K.train({ words, other: trainNeg, noise: [gym(30, 11, trainNeg)], seed });
  console.log(`[${pair}] 학습 ${((Date.now() - t0) / 1000).toFixed(0)}초`);
    for (const snr of [15, 10, 5, 0]) new Worker(__filename, { argv: process.argv.slice(2), workerData: { snr, net: net.toJSON() } });
    return;
  }
  {
    const snr = workerData.snr, net = K.Net.fromJSON(workerData.net), R = K.rng(100 + snr), x = gym(minutes * 60, 500 + snr, testNeg), base = K.rms(x), ev = [], g0 = base * 10 ** (snr / 20);
    let others = 0;
    for (let t = 3; t < minutes * 60 - 4; t += 4 + R() * 2) {
      const isW = R() < 0.5, k = Math.floor(R() * pair.length), src = isW ? testWords[k] : testNeg;
      let c = K.resample(src[Math.floor(R() * src.length)], 0.88 + R() * 0.26); const r = K.rms(c), len = c.length; c = K.echo(c, R, 12000);
      const s = Math.floor(t * K.SR); for (let i = 0; i < c.length && s + i < x.length; i++) x[s + i] += c[i] * g0 / r;
      if (isW) ev.push({ k, t0: t, t1: t + len / K.SR + 1.2 }); else others++;
    }
    let m = 1e-9; for (const v of x) m = Math.max(m, Math.abs(v)); if (m > 1) for (let i = 0; i < x.length; i++) x[i] /= m;
    const scores = [], raw = [], probe = new K.Detector(net); probe.decide = p => raw.push([probe.time, p]); probe.push(x);
    for (const th of [0.7, 0.8, 0.9]) {
      const d = new K.Detector(net, { threshold: th }), hits = [], used = new Set(); let ok = 0, wrong = 0, fa = 0;
      for (const [t, p] of raw) { d.time = t; d.decide(p, hits); }
      for (const h of hits) { const i = ev.findIndex((e, i) => !used.has(i) && h.time > e.t0 && h.time < e.t1 + 0.3); if (i < 0) { fa++; continue; } used.add(i); ev[i].k === h.word ? ok++ : wrong++; }
      scores.push(`기준${th}: 인식 ${(ok / ev.length * 100).toFixed(0)}% 팀바뀜 ${wrong} 놓침 ${ev.length - ok - wrong} 헛점수 ${fa}`);
    }
    console.log(`[${pair}] 시드${seed} 외침이 소음보다 ${snr}dB 큼 (외침 ${ev.length}, 다른 말 ${others}) | ` + scores.join(' | '));
  }
})();
