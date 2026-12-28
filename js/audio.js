// Âm thanh tổng hợp, không cần file ngoài.
(function () {
  let ac = null, on = true;
  function tone(f, d, v, type, f2) {
    if (!ac || !on) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
  }
  function noise(d, v, f) {
    if (!ac || !on) return; const n = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; g.gain.value = v; s.connect(q).connect(g).connect(ac.destination); s.start();
  }
  PB.audio = {
    unlock() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); PB.music.start(ac); } catch (e) { ac = null; } },
    set(v) { on = v; },
    hit(p) { tone(1150 + p * 250, 0.07, 0.35 + p * 0.25, 'triangle', 700); noise(0.035, 0.6, 1900); },
    bounce(v) { tone(520, 0.05, Math.min(0.3, v * 0.05), 'sine', 300); noise(0.025, Math.min(0.3, v * 0.05), 1000); },
    thud() { tone(190, 0.16, 0.5, 'sine', 70); noise(0.06, 0.5, 700); },
    net() { noise(0.16, 0.5, 380); }, fire() { noise(0.12, 0.6, 600); tone(170, 0.12, 0.3, 'sine', 70); },
    lock(z) { tone(z > 1 ? 1250 : 860, 0.045, 0.08, 'sine', z > 1 ? 1050 : 720); },
    perfect() { tone(880, 0.12, 0.09); setTimeout(() => tone(1320, 0.22, 0.09), 90); },
    good() { tone(880, 0.12, 0.08); }, bad() { tone(210, 0.2, 0.1, 'square', 150); }
  };
})();
