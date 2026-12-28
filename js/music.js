// Nhạc nền: mỗi sân một bài đã dựng sẵn trong nhac/*.js (mp3 dạng chữ, để mở bằng file:// vẫn nạp được). Bài soạn ở tools/soan_nhac.js.
(function () {
  const PAD = 0.1, songs = {};                     // file có dư 0,1 giây nối vòng ở mỗi đầu, nên lặp không nghe chỗ nối
  let ac = null, out = null, vol = 0.5, id = null, src = null;
  const level = () => vol * vol * 0.9;              // bình phương cho thanh kéo nghe đều tay
  function load(k) { if (songs[k]) return; songs[k] = {}; const s = document.createElement('script'); s.src = 'nhac/' + k + '.js'; s.onerror = () => { delete songs[k]; }; document.head.appendChild(s); }
  function data(k, len, b64) {
    const t = atob(b64), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i);
    new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 1, 44100).decodeAudioData(a.buffer, b => { songs[k] = { b, len }; sync(); });
  }
  function sync() {
    if (!ac || !id) return; out.gain.setTargetAtTime(level(), ac.currentTime, 0.08); if (!vol || src && src.id === id) return;
    const t = ac.currentTime, s = songs[id]; if (src) { src.g.gain.setTargetAtTime(0, t, 0.25); src.n.stop(t + 1.5); src = null; } if (!s || !s.b) return;
    const n = ac.createBufferSource(), g = ac.createGain(); n.buffer = s.b; n.loop = true; n.loopStart = PAD; n.loopEnd = PAD + s.len; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.15); n.connect(g).connect(out); n.start(0, PAD); src = { id, n, g };
  }
  PB.music = {
    data, start(ctx) { if (ctx && !ac) { ac = ctx; out = ac.createGain(); out.gain.value = level(); out.connect(ac.destination); } sync(); },
    court(k) { id = k; load(k); sync(); }, volume(v) { vol = v; sync(); }, get now() { return src && src.id; }
  };
  addEventListener('load', () => setTimeout(() => ['dem', 'bien', 'dinh'].forEach(load), 1500));   // nạp nốt các sân còn lại
  // Trình duyệt chỉ cho phát tiếng sau lần bấm đầu tiên: bấm bất kỳ đâu, kể cả trong bảng Tùy chọn, là có nhạc
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => PB.audio.unlock(), { capture: true });
})();
