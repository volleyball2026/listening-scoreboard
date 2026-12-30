// 듣는 점수판 - 블루투스 버튼(키보드 방식 리모컨, 페이지 터너, 키패드) 입력 해석
(function (root) {
  'use strict';
  const DEFAULT = { left: ['ArrowLeft', 'ArrowUp', 'PageUp'], right: ['ArrowRight', 'ArrowDown', 'PageDown'], undo: ['Backspace'] };
  const OLD = { LeftArrow: 'ArrowLeft', RightArrow: 'ArrowRight', UpArrow: 'ArrowUp', DownArrow: 'ArrowDown' };
  const CODE = { 8: 'Backspace', 13: 'Enter', 32: 'Space', 33: 'PageUp', 34: 'PageDown', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' };
  const SKIP = /^(Shift|Control|Alt|Meta|CapsLock|Tab|Escape|Fn|Dead)/;
  const LABEL = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: '스페이스', Backspace: '백스페이스' };

  // 기기와 브라우저마다 다른 키 이름을 하나로 맞춘다. 등록할 수 없는 키면 ''
  function keyName(e) {
    let k = e.key || '';
    if (k.startsWith('UIKeyInput')) { k = k.slice(10); k = OLD[k] || k; } // 아이패드 사파리의 옛 이름
    if (k === ' ') return 'Space';
    if (!k || k === 'Unidentified' || k === 'Process' || k.length === 1) k = e.code || CODE[e.keyCode] || k; // 글자 키는 한글/영문 상태와 상관없는 자리 이름으로
    return k === 'Unidentified' || k === 'Process' || SKIP.test(k) ? '' : k;
  }
  const role = (map, k) => Object.keys(DEFAULT).find(r => map[r].includes(k)) || null;
  // 등록한 키는 그 역할의 유일한 키가 되고, 다른 역할에서는 빠진다
  const assign = (map, r, k) => Object.fromEntries(Object.keys(DEFAULT).map(x => [x, x === r ? [k] : map[x].filter(y => y !== k)]));
  const label = k => LABEL[k] || k.replace(/^Key|^Digit/, '');

  // 이 득점을 받아도 되는지 판단한다. last: 직전 득점 { k, src, t }
  // 버튼 연속 눌림(2초)과, 같은 득점을 외침과 버튼으로 함께 알린 경우(5초)를 거른다
  function accept(last, k, src, now) {
    if (!last) return true;
    const dt = now - last.t;
    if (src === 'button' && last.src === 'button') return dt >= 2000;
    return !(src !== last.src && k === last.k && dt < 5000);
  }
  const api = { DEFAULT, keyName, role, assign, label, accept };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BTN = api;
})(typeof self !== 'undefined' ? self : this);
