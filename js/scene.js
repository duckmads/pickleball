// Sân, lưới, ánh sáng, bóng, máy bắn và các dấu hiệu trên sân.
(function () {
  const C = PB.COURT, T = THREE;
  const mat = c => PB.toon({ color: c });

  function build(canvas) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.BasicShadowMap; renderer.toneMapping = T.NoToneMapping;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 1, 0.1, 260);
    const inks = [];                                       // các viền mực đổi màu theo sân
    const ink = (m, w) => { const k = new T.Mesh(m.geometry, PB.inkMat('#0d0b2a', w)); inks.push(k.material); m.add(k); return m; };

    // Sân đấu: đổi được trong bảng Tùy chọn
    let env = null, match = 'lane', low = false;
    function setCourt(id) { if (env && env.id === id) return; if (env) env.remove(); env = PB.buildCourt(id, scene, renderer); env.mode(match === 'lane'); env.sun.castShadow = !low; for (const m of inks) m.color.set(env.ink); netMat.color.set(id === 'dem' ? 0xd4dcff : env.ink); }
    // Đồ họa nhẹ: bỏ bóng đổ, giảm độ phân giải
    function setLow(v) { low = v; if (env) env.sun.castShadow = !v; resize(); }

    // Lưới võng ở giữa
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g = cv.getContext('2d');
    g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.strokeRect(0, 0, 32, 32);
    const tex = new T.CanvasTexture(cv); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(76, 10); tex.anisotropy = 8;
    const N = 24, ng = new T.PlaneGeometry(C.netHalfW * 2, 1, N, 1), pa = ng.attributes.position;
    for (let i = 0; i < pa.count; i++) pa.setY(i, pa.getY(i) > 0 ? PB.physics.netHeight(pa.getX(i)) : 0.04);
    const netMat = new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false }); scene.add(new T.Mesh(ng, netMat));
    const curve = new T.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map(k => new T.Vector3(k * C.netHalfW, PB.physics.netHeight(k * C.netHalfW) - 0.02, 0)));
    const tape = new T.Mesh(new T.TubeGeometry(curve, 30, 0.04, 8), mat(0xffffff)); tape.castShadow = true; scene.add(tape);
    for (const s of [-1, 1]) { const p = ink(new T.Mesh(new T.CylinderGeometry(0.05, 0.06, 1.0, 14), mat(0xffd23f)), 0.014); p.position.set(s * C.netHalfW, 0.5, 0); p.castShadow = true; scene.add(p); const k = new T.Mesh(new T.SphereGeometry(0.075, 14, 10), mat(0xffffff)); k.position.set(s * C.netHalfW, 1.03, 0); scene.add(k); }

    // Máy bắn bóng
    const machine = new T.Group(); scene.add(machine);
    const part = (w, h, d, m, x, y, z) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; machine.add(ink(o, 0.012)); return o; };
    part(0.62, 0.62, 0.5, mat(0x2b2f38), 0, 0.5, 0); part(0.74, 0.26, 0.6, mat(0xf2b632), 0, 0.94, 0);
    part(0.2, 0.2, 0.34, mat(0x15171c), 0, 0.62, 0.34);
    for (const s of [-1, 1]) part(0.1, 0.2, 0.5, mat(0x15171c), s * 0.24, 0.1, 0);
    const lampM = new T.MeshBasicMaterial({ color: 0x552222 }); const lamp = part(0.14, 0.14, 0.05, lampM, 0.2, 0.62, 0.26); lamp.castShadow = false;

    // Bóng, bóng đổ tròn ngay dưới (giúp cảm nhận chiều sâu) và vệt bay
    const ball = new T.Mesh(new T.SphereGeometry(PB.BALL.r * 1.5, 20, 14), new T.MeshBasicMaterial({ color: 0xeaff2e }));
    ball.castShadow = true; scene.add(ink(ball, 0.016));
    { const g = new T.Mesh(ball.geometry, new T.MeshBasicMaterial({ color: 0xeaff2e, transparent: true, opacity: 0.6, depthFunc: T.GreaterDepth, depthWrite: false })); g.renderOrder = 7; ball.add(g); }   // bóng khuất sau nhân vật thì hiện mờ
    const disc = (r0, r1, c, o) => { const m = new T.Mesh(r0 ? new T.RingGeometry(r0, r1, 40) : new T.CircleGeometry(r1, 24), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return m; };
    const blob = disc(0, 0.07, 0x000000, 0.45), land = disc(0.12, 0.17, 0xffffff, 0.95), landDot = disc(0, 0.045, 0xffffff, 0.95), aimDot = disc(0, 0.08, 0xffffff, 1), mark = disc(0, 0.09, 0xffffff, 0.95);
    // Vệt bay: chuỗi hạt nhỏ dần, nhìn rõ cả khi bóng ở xa
    const TN = 22, trail = new T.InstancedMesh(new T.SphereGeometry(PB.BALL.r * 1.3, 8, 6), new T.MeshBasicMaterial({ color: 0xf8ff8a, transparent: true, opacity: 0.5, depthWrite: false }), TN);
    trail.frustumCulled = false; scene.add(trail);
    // Tầm đánh quanh chân: vòng giới hạn + 2 mảng đứng tốt (thuận tay, trái tay)
    const reach = new T.Group(); reach.visible = false; scene.add(reach);
    const P = PB.PLAYER, fl = (geo, c, o, x, z) => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.010, z); reach.add(m); return m; };
    fl(new T.RingGeometry(P.reach - 0.025, P.reach, 64), 0xffffff, 0.75, 0, -0.2);
    const pads = [-1, 1].map(q => fl(new T.CircleGeometry(P.green, 32), 0x7dff8e, 0.38, q * P.side, -P.front));
    // Điểm chạm dự kiến chiếu xuống sân, có đường gióng lên chỗ vợt sẽ gặp bóng
    const spot = disc(0, 0.13, 0xffffff, 0.98), spotRim = disc(0.13, 0.17, 0x10202b, 0.9); spot.renderOrder = 3; spotRim.renderOrder = 3;
    const plumb = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 1, 6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })); plumb.visible = false; scene.add(plumb);
    const dots = PB.MAGNETS.map(() => disc(0, 0.055, 0xffffff, 0.5));
    // 'lane': làn 1v1; 'full': cả sân, trận đôi; 'drill': sân tập có máy bắn
    function court(k) { match = k; if (env) env.mode(k === 'lane'); machine.visible = k === 'drill'; magnets(k === 'lane' ? PB.MATCH.magnets : PB.MAGNETS); box(0); }
    function magnets(a) { dots.forEach((m, i) => { const q = a[i]; m.visible = !!q; if (q) m.position.set(q[0], 0.009, q[1]); }); }
    // Ô phải giao vào: side 1 là ô bên phải màn hình, -1 bên trái, 0 tắt
    const cell = new T.Mesh(new T.PlaneGeometry(C.halfW - 0.06, C.halfL - C.nvz - 0.1), new T.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, depthWrite: false })); cell.rotation.x = -Math.PI / 2; cell.visible = false; scene.add(cell);
    function box(side) { cell.visible = !!side; cell.position.set(side * C.halfW / 2, 0.008, -(C.halfL + C.nvz) / 2); }
    // Phần elip nằm dưới mép lưới: bóng đi vào đó là rúc lưới. Đặt ngay trước mặt lưới phía người chơi
    const NN = 48, ng2 = new T.BufferGeometry(), np = new Float32Array((NN + 2) * 3), ni = []; for (let i = 0; i < NN; i++) ni.push(0, i + 1, i + 2);
    ng2.setAttribute('position', new T.BufferAttribute(np, 3)); ng2.setIndex(ni);
    const risk = new T.Mesh(ng2, new T.MeshBasicMaterial({ color: 0xff2a1c, transparent: true, opacity: 0.72, depthWrite: false, side: T.DoubleSide })); risk.frustumCulled = false; risk.visible = false; risk.renderOrder = 6; risk.material.depthTest = false; scene.add(risk);
    function setRisk(o) {                                // o: { x, y, a, b } từ PB.shots.netSpread, hoặc null
      const top = o ? PB.physics.netHeight(o.x) : 0; risk.visible = !!o && o.y - o.b < top - 0.012; if (!risk.visible) return;
      const cut = y => Math.max(0.03, Math.min(top, y)), a = Math.max(0.05, o.a);
      np[0] = o.x; np[1] = cut(Math.max(o.y - o.b * 0.98, Math.min(o.y, top))); np[2] = 0.04;
      for (let i = 0; i <= NN; i++) { const w = i / NN * 2 * Math.PI; np[i * 3 + 3] = o.x + a * Math.cos(w); np[i * 3 + 4] = cut(o.y + o.b * Math.sin(w)); np[i * 3 + 5] = 0.04; }
      ng2.attributes.position.needsUpdate = true;
    }
    // Elip độ tản: viền mảnh đều, cắt gọn tại lưới
    const EN = 72, eg = new T.BufferGeometry(), ep = new Float32Array((EN + 1) * 6), ei = [], fg = new T.BufferGeometry(), fp = new Float32Array((EN + 2) * 3), fi = [];
    for (let i = 0; i < EN; i++) { ei.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); fi.push(0, i + 1, i + 2); }
    eg.setAttribute('position', new T.BufferAttribute(ep, 3)); eg.setIndex(ei); fg.setAttribute('position', new T.BufferAttribute(fp, 3)); fg.setIndex(fi);
    const em = o => new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, depthWrite: false, side: T.DoubleSide });
    const aim = new T.Mesh(eg, em(0.95)), aimFill = new T.Mesh(fg, em(0.16)); aim.frustumCulled = aimFill.frustumCulled = false; scene.add(aimFill, aim);
    // Dấu + , elip, vệt đỏ hiện xuyên qua nhân vật: đây là chỗ mắt người chơi phải thấy
    for (const m of [aim, aimFill, aimDot]) { m.material.depthTest = false; m.renderOrder = 5; }
    // (x, z): tâm; (ux, uz): hướng bóng đi; a: bán trục dọc đường bóng; b: ngang
    function setAim(x, z, ux, uz, a, b, color) {
      const w = 0.055, cut = -0.06;
      fp[0] = x; fp[1] = 0.013; fp[2] = Math.min(cut, z);
      for (let i = 0; i <= EN; i++) {
        const c = Math.cos(i / EN * 2 * Math.PI), s = Math.sin(i / EN * 2 * Math.PI), put = (arr, k, p, q, y) => { arr[k] = x + ux * p * c - uz * q * s; arr[k + 1] = y; arr[k + 2] = Math.min(cut, z + uz * p * c + ux * q * s); };
        put(ep, i * 6, a, b, 0.015); put(ep, i * 6 + 3, Math.max(0.01, a - w), Math.max(0.01, b - w), 0.015); if (ep[i * 6 + 2] >= cut) ep[i * 6 + 5] = Math.min(ep[i * 6 + 5], cut - w);
        put(fp, i * 3 + 3, a, b, 0.013);
      }
      eg.attributes.position.needsUpdate = fg.attributes.position.needsUpdate = true; aim.material.color.set(color); aimFill.material.color.set(color);
    }

    // Ẩn mọi dấu ngắm khi chiếu lại
    function marks(v) { aim.visible = aimFill.visible = v; if (!v) for (const m of [aimDot, risk, reach, spot, spotRim, plumb, land, landDot, mark]) m.visible = false; else resize(); }
    function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(low ? Math.min(devicePixelRatio, 0.8) : Math.min(devicePixelRatio, 1.5)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 1.2 ? 56 : 40; camera.updateProjectionMatrix(); }
    addEventListener('resize', resize); resize();

    const ray = new T.Raycaster(), pl = new T.Plane(new T.Vector3(0, 1, 0), 0), v2 = new T.Vector2(), hit = new T.Vector3();
    function pick(nx, ny) { v2.set(nx, ny); ray.setFromCamera(v2, camera); return ray.ray.intersectPlane(pl, hit) ? { x: hit.x, z: hit.z } : null; }

    return { T, setCourt, setLow, get ink() { return env.ink; }, get env() { return env; }, renderer, scene, camera, machine, lampM, ball, blob, land, landDot, setAim, aimDot, mark, trail, TN, court, magnets, box, marks, setRisk, risk, reach, pads, spot, spotRim, plumb, pick };
  }
  PB.buildScene = build;
})();
