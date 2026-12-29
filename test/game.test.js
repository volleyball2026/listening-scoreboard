// 경기 규칙 시험:  node --test test/game.test.js
const test = require('node:test'), A = require('node:assert'), G = require('../src/game.js');
const R = G.RULES, run = (g, seq, r = R) => { let ev; for (const c of seq) ({ g, ev } = G.point(g, +c, r)); return { g, ev }; };
const set = k => String(k).repeat(25);

test('서브권을 가져올 때만 순서가 넘어간다', () => {
  let { g, ev } = run(G.newGame(0), '00'); A.deepEqual([g.serve, g.order, ev.sideout], [0, [1, 0], undefined]);
  ({ g, ev } = run(g, '1')); A.deepEqual([g.serve, g.order, ev.sideout], [1, [1, 1], 1]);
  ({ g, ev } = run(g, '10')); A.deepEqual([g.serve, g.order, ev.sideout], [0, [2, 1], 2]);
});
test('순서는 인원수를 지나면 1번으로 돌아온다', () => {
  const { g } = run(G.newGame(0), '10'.repeat(6)); A.deepEqual(g.order, [1, 6]);
  A.equal(G.next(6, { players: 9 }), 7); A.equal(G.next(9, { players: 6 }), 1);
});
test('25점에 세트를 얻고 코트와 첫 서브가 바뀐다', () => {
  const { g, ev } = run(G.newGame(0), set(0));
  A.deepEqual([g.sets, g.score, g.swap, g.serve, g.order, g.past], [[1, 0], [0, 0], true, 1, [0, 1], [[25, 0]]]);
  A.deepEqual([ev.set, ev.swap, ev.match], [0, true, undefined]);
});
test('듀스는 2점 차가 나야 끝난다', () => {
  let { g } = run(G.newGame(0), '01'.repeat(24) + '0'); A.deepEqual([g.score, g.sets], [[25, 24], [0, 0]]);
  A.deepEqual(run(g, '0').g.sets, [1, 0]); A.deepEqual(run(g, '111').g.sets, [0, 1]);
  A.deepEqual(run(G.newGame(0), '01'.repeat(24) + '0', { ...R, deuce: false }).g.sets, [1, 0]);
});
test('마지막 세트는 15점, 8점에 한 번만 코트 교체', () => {
  let { g } = run(G.newGame(0), set(0) + set(1)); A.equal(g.swap, false); A.equal(G.goal(g, R), 15);
  let r = run(g, '0'.repeat(7)); A.equal(r.g.swap, false);
  r = run(r.g, '0'); A.deepEqual([r.g.swap, r.ev.swap], [true, true]);
  r = run(r.g, '1'.repeat(8)); A.deepEqual([r.g.swap, r.ev.swap], [true, undefined]);
  r = run(r.g, '0'.repeat(7)); A.deepEqual([r.g.over, r.ev.match, r.g.score], [0, 0, [15, 8]]);
});
test('경기가 끝나면 점수가 오르지 않는다', () => {
  const { g } = run(G.newGame(0), set(1) + set(1)); A.equal(g.over, 1); A.equal(g.sets[1], 2);
  A.equal(run(g, '0').g, g); A.equal(G.tapServe(g, 0, R), g);
});
test('한 세트 경기는 세트 점수(25점)로 끝난다', () => { A.equal(run(G.newGame(0), set(0), { ...R, need: 1 }).g.over, 0); });
test('서브 표시를 눌러 첫 서브와 순서를 고친다', () => {
  let g = G.tapServe(G.newGame(0), 1, R); A.deepEqual([g.serve, g.order, g.first], [1, [0, 1], 1]);
  g = G.tapServe(g, 1, R); A.deepEqual(g.order, [0, 2]);
  g = G.tapServe(run(g, '1').g, 0, R); A.deepEqual([g.serve, g.order], [0, [1, 2]]);
});
test('말로 하는 취소는 바로 앞이 득점일 때만 된다', () => {
  const a = G.newGame(0), b = run(a, '0').g; A.equal(G.lastWasPoint(a, b), true); A.equal(G.lastWasPoint(undefined, a), false);
  A.equal(G.lastWasPoint(b, { ...b, swap: true }), false); A.equal(G.lastWasPoint(b, G.tapServe(b, 1, R)), false); A.equal(G.lastWasPoint(b, G.newGame(0)), false);
  const c = run(a, '0'.repeat(24)).g, d = run(c, '0').g; A.deepEqual(d.score, [0, 0]); A.equal(G.lastWasPoint(c, d), true);
  const e = run(a, set(1) + '1'.repeat(24)).g, f = run(e, '1').g; A.equal(f.over, 1); A.equal(G.lastWasPoint(e, f), true); A.equal(G.lastWasPoint(f, G.newGame(0)), false);
});
test('원래 상태는 바뀌지 않아 되돌리기가 안전하다', () => { const g = G.newGame(0), j = JSON.stringify(g); run(g, set(0)); A.equal(JSON.stringify(g), j); });
