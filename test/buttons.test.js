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
test('코트가 바뀌면 왼쪽 버튼의 팀도 바뀐다', () => { const g = G.newGame(0); A.equal(G.sideTeam(g, 'left'), 0); A.equal(G.sideTeam({ ...g, swap: true }, 'left'), 1); A.equal(G.sideTeam({ ...g, swap: true }, 'right'), 0); });
