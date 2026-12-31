// 버튼 입력 시험:  node --test test/buttons.test.js
const test = require('node:test'), A = require('node:assert'), B = require('../src/buttons.js'), G = require('../src/game.js');
test('기기마다 다른 키 이름을 맞춘다', () => {
  A.equal(B.keyName({ key: 'PageDown' }), 'PageDown'); A.equal(B.keyName({ key: 'UIKeyInputLeftArrow' }), 'ArrowLeft'); A.equal(B.keyName({ key: 'UIKeyInputPageUp' }), 'PageUp');
  A.equal(B.keyName({ key: 'Unidentified', code: '', keyCode: 39 }), 'ArrowRight'); A.equal(B.keyName({ key: '', code: 'ArrowUp' }), 'ArrowUp');
  A.equal(B.keyName({ key: 'ㅁ', code: 'KeyA' }), 'KeyA'); A.equal(B.keyName({ key: 'a', code: 'KeyA' }), 'KeyA'); A.equal(B.keyName({ key: ' ', code: 'Space' }), 'Space');
  for (const key of ['Shift', 'Tab', 'Unidentified', 'Escape']) A.equal(B.keyName({ key }), '');
});
test('등록하지 않아도 방향키와 페이지 키가 된다', () => { A.equal(B.role(B.DEFAULT, 'PageUp'), 'left'); A.equal(B.role(B.DEFAULT, 'ArrowRight'), 'right'); A.equal(B.role(B.DEFAULT, 'KeyA'), null); });
test('등록하면 그 키만 쓰고 역할이 겹치지 않는다', () => {
  const m = B.assign(B.DEFAULT, 'left', 'ArrowRight'); A.deepEqual(m.left, ['ArrowRight']); A.equal(B.role(m, 'ArrowRight'), 'left'); A.equal(B.role(m, 'ArrowLeft'), null);
  A.deepEqual(B.DEFAULT.left, ['ArrowLeft', 'ArrowUp', 'PageUp']);
});
test('연속 눌림과, 외침과 버튼이 겹친 같은 득점을 거른다', () => {
  const b = { k: 0, src: 'button', t: 1000 }, v = { k: 0, src: 'voice', t: 1000 };
  A.equal(B.accept(null, 0, 'button', 0), true); A.equal(B.accept(b, 0, 'button', 2900), false); A.equal(B.accept(b, 1, 'button', 2900), false); A.equal(B.accept(b, 0, 'button', 3000), true);
  A.equal(B.accept(v, 0, 'button', 4000), false); A.equal(B.accept(b, 0, 'voice', 4000), false); A.equal(B.accept(v, 1, 'button', 4000), true); A.equal(B.accept(v, 0, 'button', 6000), true); A.equal(B.accept(v, 0, 'voice', 1500), true);
});
test('링 리모컨의 미는 동작을 네 방향으로 나눈다', () => {
  A.equal(B.swipe(-200, 10, 200), 'SwipeLeft'); A.equal(B.swipe(200, -10, 200), 'SwipeRight'); A.equal(B.swipe(5, -300, 200), 'SwipeUp'); A.equal(B.swipe(5, 300, 200), 'SwipeDown');
  A.equal(B.swipe(10, 12, 80), ''); A.equal(B.swipe(100, 90, 200), ''); A.equal(B.swipe(200, 0, 2000), 'SwipeRight'); A.equal(B.swipe(200, 0, 4000), '');
  A.equal(B.wheel(0, 5), 'WheelDown'); A.equal(B.wheel(-9, 2), 'WheelLeft'); A.equal(B.wheel(0, 0), '');
  for (const k of ['SwipeUp', 'SwipeLeft', 'WheelDown']) A.equal(B.role(B.DEFAULT, k), null); // 등록 전에는 손가락으로 밀어도 점수가 바뀌지 않는다
  A.equal(B.role(B.assign(B.DEFAULT, 'undo', 'SwipeUp'), 'SwipeUp'), 'undo');
});
test('코트가 바뀌면 왼쪽 버튼의 팀도 바뀐다', () => { const g = G.newGame(0); A.equal(G.sideTeam(g, 'left'), 0); A.equal(G.sideTeam({ ...g, swap: true }, 'left'), 1); A.equal(G.sideTeam({ ...g, swap: true }, 'right'), 0); });
test('점수 확인 버튼은 등록해야 쓰고, 예전에 저장한 등록 정보에서도 된다', () => {
  const old = { left: ['SwipeLeft'], right: ['SwipeRight'], undo: ['SwipeDown'] }; A.equal(B.role(old, 'SwipeUp'), null);
  const m = B.assign(old, 'check', 'SwipeUp'); A.equal(B.role(m, 'SwipeUp'), 'check'); A.deepEqual([m.left, m.right, m.undo], [old.left, old.right, old.undo]); A.deepEqual(B.DEFAULT.check, []);
});
test('마지막 득점 뒤 지난 시간을 말로 바꾼다', () => { A.equal(G.ago(-5), '0초 전'); A.equal(G.ago(20900), '20초 전'); A.equal(G.ago(60000), '1분 전'); A.equal(G.ago(3600000), '한참 전'); });
