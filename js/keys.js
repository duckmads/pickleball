// Phím tùy chọn: đổi được, tự lưu, chặn trùng.
(function () {
  const DEF = { power: 'Mouse0', touch: 'Mouse2', up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD' };
  const LABEL = { power: 'Đánh mạnh', touch: 'Đánh khéo', up: 'Chạy lên', left: 'Sang trái', down: 'Lùi lại', right: 'Sang phải' };
  const FIXED = { Escape: 'Tạm dừng', KeyP: 'Tạm dừng', KeyT: 'Tốc độ game', KeyH: 'Gợi ý', KeyM: 'Âm thanh', KeyL: 'Bảng tốc độ', Enter: 'Bắt đầu', Digit1: 'Bài tập 1', Digit2: 'Bài tập 2', Digit3: 'Bài tập 3', Digit4: 'Bài tập 4', Digit5: 'Bài tập 5', Digit6: 'Đấu 1v1', Digit7: 'Đấu đôi 2v2', ArrowUp: 'Ngắm', ArrowDown: 'Ngắm', ArrowLeft: 'Ngắm', ArrowRight: 'Ngắm' };
  const load = (k, d) => { try { return Object.assign({}, d, JSON.parse(localStorage.getItem(k) || '{}')); } catch (e) { return Object.assign({}, d); } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* trình duyệt chặn lưu: chơi bình thường, chỉ không nhớ */ } };
  const NAME = { Mouse0: 'Chuột trái', Mouse1: 'Chuột giữa', Mouse2: 'Chuột phải', Space: 'Phím cách', ShiftLeft: 'Shift trái', ShiftRight: 'Shift phải', ControlLeft: 'Ctrl trái', ControlRight: 'Ctrl phải' };
  const name = c => NAME[c] || c.replace(/^Key|^Digit/, '').replace('Numpad', 'Num ');
  const map = load('pickleball.keys', DEF);
  PB.keys = {
    map, LABEL, name, load, save,
    action: code => Object.keys(map).find(a => map[a] === code),
    set(a, code) {                                   // trả về lỗi nếu trùng
      if (FIXED[code]) return name(code) + ' đã dành cho ' + FIXED[code];
      const o = Object.keys(map).find(k => k !== a && map[k] === code);
      if (o) return name(code) + ' đang dùng cho ' + LABEL[o];
      map[a] = code; save('pickleball.keys', map); return null;
    },
    reset() { Object.assign(map, DEF); save('pickleball.keys', map); }
  };
})();
