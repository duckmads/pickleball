// Quay chậm trận đôi: ghi lại từng khung hình của pha bóng, rồi diễn lại bằng chính các nhân vật ở góc máy khác.
PB.createReplay = function (G, bodies) {
  const R = PB.REPLAY, lerp = PB.shots.lerp, clamp = PB.shots.clamp, M4 = new THREE.Matrix4(), eye = new THREE.Vector3(), look = new THREE.Vector3();
  // Góc máy: b là vị trí bóng; trả về chỗ đặt máy, chỗ nhìn, độ rộng góc
  const CAMS = [
    { name: 'Góc ngang sân', at: b => [[8.2, 3.2, b.z * 0.25], [0.6, 0.8, b.z * 0.6], 46] },
    { name: 'Góc sau lưng đối thủ', at: b => [[b.x * 0.3 - 1.4, 3.7, -9.6], [b.x * 0.5, 0.2, b.z * 0.35 + 0.6], 52] },
    { name: 'Góc trên cao', at: b => [[-4.4, 9.4, 8.6], [b.x * 0.3, 0, b.z * 0.2 + 0.4], 46] }
  ];
  // Phía sau và hai bên sân không có cảnh, nên lúc chiếu lại nền là màu trời của sân đó
  const SKY = { dem: ['#1c1552', '#46249a', '#d0509a'], bien: ['#1e9cf0', '#62c8ff', '#d6f3ff'], dinh: ['#ff9e5e', '#ffc47a', '#fff0c8'] }, skies = {};
  function sky(id) { if (skies[id]) return skies[id]; const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 130); SKY[id].forEach((v, i) => q.addColorStop(i / 2, v)); g.fillStyle = q; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return skies[id] = t; }
  let back = null, frames = [], hits = [], want = null, on = null, cam = Math.floor(Math.random() * 3);
  function clear() { frames = []; hits = []; want = null; }
  function push(f) { if (frames.length && f.t <= frames[frames.length - 1].t) return; frames.push(f); if (frames.length > 2400) frames.splice(0, 600); }
  const hit = (t, power) => hits.push({ t, power });
  // Pha vừa xong có đáng xem lại không. kmh: tốc độ cú ăn điểm, 0 nếu pha kết thúc do lỗi
  function judge(kmh) {
    const n = hits.length; if (!n) return; const long = n > R.touches, back = long ? R.last : 1;
    if (long || kmh > R.kmh) want = { from: hits[Math.max(0, n - back)].t - (long ? 0.5 : 0.7), rate: long ? R.rateLong : R.rateHit, text: long ? 'Pha bóng ' + n + ' lần chạm' : 'Cú ăn điểm ' + kmh + ' km/h' };
  }
  function start() { if (frames.length < 2) { want = null; return; } back = G.scene.background; G.scene.background = sky(G.env.id); cam = (cam + 1) % CAMS.length; on = Object.assign(want, { t: Math.max(want.from, frames[0].t), end: frames[frames.length - 1].t - 0.3, i: 0, h: hits.findIndex(h => h.t >= want.from), snap: true, title: want.text + ' · ' + CAMS[cam].name }); want = null; }
  function stop() { on = null; G.scene.background = back; G.marks(true); }
  function step(dt) {
    on.t += dt * on.rate; while (on.h >= 0 && on.h < hits.length && hits[on.h].t <= on.t) PB.audio.hit(hits[on.h++].power ? 0.8 : 0.1);
    if (on.t >= on.end) stop();
  }
  // Khung hình ngay trước lúc t và phần lẻ tới khung kế tiếp
  function find(t, i) { while (i > 0 && frames[i].t > t) i--; while (i < frames.length - 2 && frames[i + 1].t <= t) i++; const a = frames[i], b = frames[i + 1] || a; return [i, a, b, b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0]; }
  const ballAt = (t, i) => { const [, a, b, k] = find(t, i), p = a.b, q = b.b; return !p ? null : !q || Math.hypot(q.x - p.x, q.z - p.z) > 1.5 ? p : { x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k), z: lerp(p.z, q.z, k) }; };
  function draw(dt) {
    const [i, a, b, k] = find(on.t, on.i); on.i = i; G.marks(false);
    a.p.forEach((p, n) => {
      if (!p || !bodies[n]) return; const q = b.p[n], s = q.sw.phase === p.sw.phase && q.sw.k > p.sw.k ? Object.assign({}, p.sw, { k: lerp(p.sw.k, q.sw.k, k) }) : p.sw;
      bodies[n].setMood(p.mood); bodies[n].pose({ x: lerp(p.x, q.x, k), z: lerp(p.z, q.z, k), vx: p.vx, vz: p.vz }, s, Math.max(0.001, dt * on.rate));
    });
    const c = ballAt(on.t, i); G.ball.visible = G.blob.visible = G.trail.visible = !!c;
    if (c) {
      G.ball.position.set(c.x, c.y, c.z); G.ball.scale.setScalar(1.35); G.blob.position.set(c.x, 0.012, c.z);
      for (let n = 0; n < G.TN; n++) { const w = ballAt(on.t - n * 0.011, i) || c, s = 1.35 * (1 - n / G.TN); M4.makeScale(s, s, s).setPosition(w.x, w.y, w.z); G.trail.setMatrixAt(n, M4); } G.trail.instanceMatrix.needsUpdate = true;
    }
    const [e, l, fov] = CAMS[cam].at(c || { x: 0, y: 1, z: 0 }), m = on.snap ? 1 : 1 - Math.exp(-5 * dt); on.snap = false; eye.lerp(new THREE.Vector3(...e), m); look.lerp(new THREE.Vector3(...l), m);
    G.camera.fov = fov; G.camera.updateProjectionMatrix(); G.camera.position.copy(eye); G.camera.lookAt(look); G.renderer.render(G.scene, G.camera);
  }
  return { clear, push, hit, judge, start, stop, step, draw, get want() { return want; }, get on() { return on; } };
};
