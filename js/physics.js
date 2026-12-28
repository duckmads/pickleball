// Vật lý bóng: trọng lực, cản gió, lực Magnus, nảy có ma sát, va lưới.
// simulate() tính trọn quỹ đạo một lần; lúc chơi chỉ phát lại theo thời gian,
// nên phần dự đoán luôn khớp tuyệt đối với bóng thật.
(function () {
  const C = PB.COURT, B = PB.BALL, H = 1 / 240;
  const A = Math.PI * B.r * B.r, K = 0.5 * B.rho * A / B.m;
  const KD = K * B.cd, KL = K * B.cl * B.r;

  const netHeight = x => C.netCenter + (C.netPost - C.netCenter) * Math.min(1, Math.abs(x) / C.halfW);

  function step(s) {
    const sp = Math.hypot(s.vx, s.vy, s.vz), d = KD * sp;
    const ax = -d * s.vx + KL * (s.wy * s.vz - s.wz * s.vy);
    const ay = -d * s.vy + KL * (s.wz * s.vx - s.wx * s.vz) - B.g;
    const az = -d * s.vz + KL * (s.wx * s.vy - s.wy * s.vx);
    s.x += s.vx * H + ax * H * H / 2; s.y += s.vy * H + ay * H * H / 2; s.z += s.vz * H + az * H * H / 2;
    s.vx += ax * H; s.vy += ay * H; s.vz += az * H;
  }

  function bounce(s) {
    const vy = -s.vy;
    if (vy < 0.35) { s.y = B.r; s.vy = 0; s.vx *= 0.985; s.vz *= 0.985; return; } // lăn
    // vận tốc trượt tại điểm chạm; bóng rỗng I = 2/3 m r^2
    const ux = s.vx + s.wz * B.r, uz = s.vz - s.wx * B.r, u = Math.hypot(ux, uz);
    s.y = B.r; s.vy = B.e * vy;
    if (u > 1e-6) {
      const j = Math.min(B.mu * (1 + B.e) * vy, u / 2.5);
      const jx = -j * ux / u, jz = -j * uz / u;
      s.vx += jx; s.vz += jz;
      s.wz += 1.5 * jx / B.r; s.wx -= 1.5 * jz / B.r;
    }
  }

  function simulate(s0, maxT) {
    const s = Object.assign({ wx: 0, wy: 0, wz: 0 }, s0);
    const pts = [s.x, s.y, s.z], ev = [];
    const n = Math.round((maxT || 5) / H);
    let bounces = 0, clearance = null;
    for (let i = 1; i <= n; i++) {
      const pz = s.z, py = s.y, px = s.x;
      step(s);
      if (pz * s.z < 0 || (s.z === 0 && pz !== 0)) {
        const f = pz / (pz - s.z), y = py + (s.y - py) * f, x = px + (s.x - px) * f;
        const h = netHeight(x);
        if (Math.abs(x) <= C.netHalfW) {
          if (clearance === null) clearance = y - B.r - h;
          if (y < h - B.r * 0.4) {           // vào thân lưới
            s.z = Math.sign(pz) * 0.02; s.x = x; s.y = y;
            s.vz *= -0.10; s.vx *= 0.25; s.vy *= 0.25; s.wx = s.wy = s.wz = 0;
            ev.push({ i, type: 'net', x, y, z: 0 });
          } else if (y < h + B.r) {          // chạm mép lưới, vẫn có thể lăn qua
            s.vz *= 0.55; s.vx *= 0.7; s.vy = Math.abs(s.vy) * 0.3 + 0.8; s.y = Math.max(s.y, h + B.r);
            ev.push({ i, type: 'tape', x, y, z: 0 });
          }
        }
      }
      if (s.y <= B.r && s.vy <= 0) {
        const hard = -s.vy;
        bounce(s);
        if (hard >= 0.35) { bounces++; ev.push({ i, type: 'bounce', n: bounces, x: s.x, y: 0, z: s.z, v: hard }); }
      }
      pts.push(s.x, s.y, s.z);
    }
    return makePath(pts, ev, clearance);
  }

  function makePath(pts, ev, clearance) {
    const end = pts.length / 3 - 1;
    return {
      pts, ev, H, clearance, end,
      at(t, o) {
        o = o || {};
        const k = Math.max(0, Math.min(end, t / H)), i = Math.min(end - 1, Math.floor(k)), f = k - i, a = i * 3;
        o.x = pts[a] + (pts[a + 3] - pts[a]) * f; o.y = pts[a + 1] + (pts[a + 4] - pts[a + 1]) * f; o.z = pts[a + 2] + (pts[a + 5] - pts[a + 2]) * f;
        return o;
      },
      bounceT(k) { const e = ev.find(q => q.type === 'bounce' && q.n === k); return e ? e.i * H : Infinity; }
    };
  }

  // Cùng đường bóng nhìn từ phía bên kia lưới (xoay sân 180 độ): đối thủ dùng chung mọi luật với người chơi
  const flip = p => makePath(p.pts.map((v, i) => i % 3 === 1 ? v : -v), p.ev.map(e => Object.assign({}, e, { x: -e.x, z: -e.z })), p.clearance);

  // Tính ngược: vận tốc ban đầu để sau đúng T giây bóng ở điểm rơi (có cản gió + xoáy).
  function solveT(p, tgt, T, spin) {
    const dx = tgt.x - p.x, dz = tgt.z - p.z, L = Math.hypot(dx, dz) || 1;
    const w = { wx: spin * dz / L, wy: 0, wz: -spin * dx / L };   // up × d
    let vx = dx / T, vz = dz / T, vy = (B.r - p.y) / T + B.g * T / 2, yNet = null, xNet = 0;
    const n = Math.max(1, Math.round(T / H)), TT = n * H;
    for (let k = 0; k < 14; k++) {
      const s = { x: p.x, y: p.y, z: p.z, vx, vy, vz, wx: w.wx, wy: w.wy, wz: w.wz };
      yNet = null;
      for (let i = 0; i < n; i++) {
        const z0 = s.z, y0 = s.y; step(s);
        if (z0 * s.z <= 0 && z0 !== s.z) { yNet = y0 + (s.y - y0) * (z0 / (z0 - s.z)); xNet = s.x; }
      }
      const ex = tgt.x - s.x, ey = B.r - s.y, ez = tgt.z - s.z;
      vx += ex / TT; vy += ey / TT; vz += ez / TT;
      if (Math.hypot(ex, ey, ez) < 0.004) break;
    }
    return { x: p.x, y: p.y, z: p.z, vx, vy, vz, wx: w.wx, wy: w.wy, wz: w.wz, T: TT, clear: yNet === null ? 9 : yNet - B.r - netHeight(xNet) };
  }

  // Nâng dần độ bổng cho tới khi qua lưới đủ margin; quá giới hạn stretch thì đành rúc lưới.
  function solve(p, tgt, T, spin, margin, stretch) {
    let s = solveT(p, tgt, T, spin);
    for (let k = 1.05; s.clear < margin && k <= stretch + 1e-9; k += 0.05) s = solveT(p, tgt, T * k, spin);
    return s;
  }

  // Bóng qua lưới cao hơn mép bao nhiêu nếu đánh đi như s0 (âm là vào lưới; nảy trước lưới cũng tính theo độ cao lúc tới lưới)
  function clearOf(s0) {
    const s = Object.assign({ wx: 0, wy: 0, wz: 0 }, s0);
    for (let i = 0; i < 960; i++) { const z0 = s.z, y0 = s.y; step(s); if (z0 * s.z <= 0) return y0 + (s.y - y0) * (z0 / (z0 - s.z || 1)) - B.r - netHeight(s.x); }
    return -9;
  }

  PB.physics = { simulate, flip, solve, clearOf, netHeight, H };
})();
