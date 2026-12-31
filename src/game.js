// 듣는 점수판 - 경기 규칙 (점수, 세트, 코트 교체, 서브 순서)
// 상태를 바꾸지 않고 새 상태를 돌려주므로 되돌리기는 이전 상태를 꺼내면 된다.
(function (root) {
  'use strict';
  const RULES = { target: 25, last: 15, deuce: true, need: 2, players: 6, midSwap: true };
  // order: 팀별 현재 서브 순서. 0은 이 세트에서 아직 서브하지 않음.
  const opening = first => ({ score: [0, 0], serve: first, first, order: first ? [0, 1] : [1, 0], mid: false });
  const newGame = (first = 0) => ({ ...opening(first), sets: [0, 0], past: [], swap: false, over: null });
  const next = (n, r) => n >= r.players ? 1 : n + 1;
  const deciding = (g, r) => r.need > 1 && g.sets[0] === r.need - 1 && g.sets[1] === r.need - 1;
  const goal = (g, r) => deciding(g, r) ? r.last : r.target;

  function point(g, k, r) {
    if (g.over !== null) return { g, ev: {} };
    const s = { ...g, score: [...g.score], order: [...g.order], sets: [...g.sets], past: [...g.past] }, ev = {}, t = goal(g, r);
    s.score[k]++;
    if (s.serve !== k) { s.serve = k; s.order[k] = next(s.order[k], r); ev.sideout = s.order[k]; }
    if (s.score[k] >= t && (!r.deuce || s.score[k] - s.score[1 - k] >= 2)) {
      ev.set = k; s.past.push(s.score); s.sets[k]++;
      if (s.sets[k] >= r.need) { s.over = k; ev.match = k; return { g: s, ev }; }
      ev.swap = true;
      return { g: { ...s, ...opening(1 - s.first), swap: !s.swap }, ev };
    }
    // 마지막 세트는 어느 한 팀이 절반(15점이면 8점)에 먼저 닿을 때 코트를 바꾼다
    if (r.midSwap && deciding(g, r) && !s.mid && s.score[k] >= Math.ceil(t / 2)) { s.mid = true; s.swap = !s.swap; ev.swap = true; }
    return { g: s, ev };
  }
  // 서브 표시를 눌렀을 때: 상대 서브면 서브권을 가져오고, 이미 서브 중이면 순서를 하나 넘긴다
  function tapServe(g, k, r) {
    if (g.over !== null) return g;
    if (g.serve === k) { const order = [...g.order]; order[k] = next(order[k], r); return { ...g, order }; }
    if (!g.score[0] && !g.score[1]) return { ...g, ...opening(k) };
    const order = [...g.order]; order[k] = order[k] || 1; return { ...g, serve: k, order };
  }
  // 말로 취소할 때 쓴다: 바로 앞 상태(prev)가 정확히 1점 전일 때만 참. 코트 교체나 새 경기는 말로 되돌리지 않는다
  const played = g => [...g.past, ...(g.over === null ? [g.score] : [])].reduce((s, p) => s + p[0] + p[1], 0);
  const lastWasPoint = (prev, g) => !!prev && played(g) === played(prev) + 1;
  // 화면 왼쪽/오른쪽 코트에 지금 있는 팀
  const sideTeam = (g, side) => (side === 'right') !== g.swap ? 1 : 0;
  // 마지막 득점이 얼마나 지났는지 읽기 쉬운 말로
  const ago = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return s < 60 ? s + '초 전' : s < 3600 ? Math.floor(s / 60) + '분 전' : '한참 전'; };
  const api = { RULES, newGame, point, tapServe, goal, deciding, next, lastWasPoint, sideTeam, ago };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GAME = api;
})(typeof self !== 'undefined' ? self : this);
