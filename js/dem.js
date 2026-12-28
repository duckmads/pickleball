// Đếm lượt xem và lượt bấm Bắt đầu bằng GoatCounter. Tách hẳn khỏi game: chỉ nạp sau khi trang đã tải xong,
// mọi lỗi đều bỏ qua, GoatCounter bị chặn, treo hay sập thì chỉ mất số liệu. Mở từ file:// thì không đếm.
(function () {
  const SITE = 'https://pickleballduckmads.goatcounter.com/count', done = {}; let wait = [];
  function send(e) { try { window.goatcounter.count(e); } catch (x) { /* mất một lượt đếm, không sao */ } }
  // Mỗi chế độ chỉ đếm một lần cho mỗi lần mở trang
  PB.tally = function (mode) {
    try {
      if (done[mode] || !/^https?:$/.test(location.protocol)) return; done[mode] = true;
      const e = { path: 'bat-dau-' + mode, title: 'Bắt đầu: ' + PB.MODES[mode].name, event: true };
      if (window.goatcounter && window.goatcounter.count) send(e); else if (wait) wait.push(e);
    } catch (x) { /* bỏ qua */ }
  };
  function load() {
    try {
      if (!/^https?:$/.test(location.protocol)) return;
      const s = document.createElement('script'); s.async = true; s.dataset.goatcounter = SITE; s.src = 'https://gc.zgo.at/count.js';
      s.onload = () => { const w = wait || []; wait = null; w.forEach(send); }; s.onerror = () => { wait = null; }; document.body.appendChild(s);
    } catch (x) { /* bỏ qua */ }
  }
  if (document.readyState === 'complete') setTimeout(load, 0); else addEventListener('load', () => setTimeout(load, 0));
})();
