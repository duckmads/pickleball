// Điểm chạm, vị trí chân, chuẩn bị và độ tản cú đánh. Không đụng tới đồ họa.
// Lực là khung z: 0 Nhẹ, 1 Vừa, 2 Căng
// Nguyên tắc: điểm ngắm và lực là của người chơi; sai số là của sự chuẩn bị.
(function () {
  const P = PB.PLAYER, C = PB.COURT, S = PB.SHOTS, Q = PB.SPREAD, ph = PB.physics, R = PB.BALL.r;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };

  const sideOf = b => b.y > 1.6 ? P.sideHigh : P.side;
  const offset = (b, pl) => Math.hypot(Math.abs(b.x - pl.x) - sideOf(b), b.z - (pl.z - P.front));

  // Thời điểm chạm bóng tốt nhất trong [t0, t1]
  function bestContact(path, pl, kind, t0, t1, now, bias) {
    const b = {}, last = path.bounceT(2) - 0.1;   // chừa chỗ cho thả hơi muộn
    let best = null;
    t0 = Math.max(0, t0); t1 = Math.min(t1, last, path.end * path.H);
    for (let t = t0; t <= t1; t += 1 / 120) {
      path.at(t, b); if (b.z < 0.05) continue;
      const dy = kind === 'power' ? Math.min(Math.abs(b.y - 0.95), Math.abs(b.y - 2.0)) : Math.abs(b.y - 0.65);
      const k = Math.hypot(offset(b, pl), 0.55 * dy) + bias * Math.abs(t - now);
      if (!best || k < best.k) best = { k, t, x: b.x, y: b.y, z: b.z };
    }
    if (best) best.volley = best.t < path.bounceT(1);
    return best;
  }

  // Đường bóng chia 3 đoạn: 0 trước nảy, 1 đang lên, 2 rơi lại. Tính một lần cho mỗi quả
  const CH = PB.CHANCE;
  function phases(path) {
    if (path.phases) return path.phases;
    const b1 = path.bounceT(1), b2 = Math.min(path.bounceT(2) - 0.1, path.end * path.H), b = {}; let top = b1, h = 0;
    if (b1 < b2) for (let t = b1; t <= b2; t += 1 / 120) { path.at(t, b); if (b.y > h) { h = b.y; top = t; } }
    let a = null, z = null; if (h) for (let t = b1; t <= b2; t += 1 / 120) { path.at(t, b); if (b.y > 0.75 * h) { a = a || { x: b.x, z: b.z }; z = { x: b.x, z: b.z }; } }   // hai điểm sau nảy cách nhau bao xa
    return (path.phases = { h, hop: a ? Math.hypot(a.x - z.x, a.z - z.z) : 0, seg: b1 === Infinity ? [[0, b2]] : [[0, b1 - 0.01], [b1 + 0.02, top], [top, b2]] });
  }
  // Chỗ đặt chân tốt nhất để đánh ở điểm c; volley thì chân phải ở ngoài bếp
  const footOf = (c, pl) => ({ x: c.x - (c.x >= pl.x - 0.08 ? 1 : -1) * sideOf(c), z: c.volley ? Math.max(c.z + P.front, C.nvz + CH.foot) : c.z + P.front });
  // Chạy được bao xa trong T giây, tính cả lấy đà
  const runIn = (T, v) => T <= 0 ? 0 : v * (T - v / P.accel * (1 - Math.exp(-P.accel * T / v)));

  // Các điểm đánh được còn ở phía trước. Mỗi điểm trượt theo người khi tới gần, còn ở xa thì nằm ở độ cao dễ đánh.
  // off: chân lệch bao nhiêu so với chỗ đứng tốt; can: còn kịp chạy tới
  function chances(path, pl, kind, now) {
    const F = phases(path), b = {}, out = [];
    F.seg.forEach(([a, z], n) => {
      let best = null; const cap = n ? F.h * 0.75 : 9;
      for (let t = a; t <= z; t += 1 / 120) {
        path.at(t, b); if (b.z < 0.05) continue;
        const volley = n === 0;
        if (volley && (b.y < CH.volleyY || b.y > 2.5 || Math.hypot(P.side, Math.max(b.z + P.front, C.nvz + CH.foot) - 0.2 - b.z) > CH.volleyFar)) continue;
        const f = footOf({ x: b.x, y: b.y, z: b.z, volley }, pl), off = Math.hypot(f.x - pl.x, f.z - pl.z), s = off < 0.5 ? off : 0.5 + 0.15 * (off - 0.5);
        const dy = kind === 'power' ? Math.min(Math.abs(b.y - Math.min(0.95, cap)), Math.abs(b.y - 2.0)) : Math.abs(b.y - Math.min(volley ? 0.9 : 0.65, cap)), lack = off - P.green - runIn(t - now - CH.spare, f.z > pl.z + 0.5 ? P.speedBack : P.speed);   // lack: còn thiếu bao nhiêu mét mới kịp tới
        const k = Math.hypot(s, 0.55 * dy) + 2 * Math.max(0, lack);
        if (!best || k < best.k) best = { k, n, t, x: b.x, y: b.y, z: b.z, volley, off, lack, can: lack <= 0, foot: f, a, end: z };
      }
      if (best) out.push(best);
    });
    const u = out.find(c => c.n === 1), d = out.find(c => c.n === 2);
    if (u && d && (F.hop < CH.hop || Math.hypot(u.x - d.x, u.y - d.y, u.z - d.z) < CH.merge)) { const w = u.k < d.k ? u : d; w.a = u.a; w.end = d.end; out.splice(out.indexOf(w === u ? d : u), 1); }
    return out;
  }

  // Điểm cuối cùng còn kịp chạy tới; không điểm nào kịp thì điểm thiếu ít nhất. old: đoạn đang chọn (để khỏi đổi qua lại)
  function lastOf(list, now, old) {
    const left = list.filter(c => now <= c.t + 0.02), ok = left.filter(c => c.lack <= (c.n === old ? 0.25 : 0));
    return ok.pop() || left.reduce((m, c) => (!m || c.lack < m.lack ? c : m), null) || list[list.length - 1] || null;
  }

  // Điểm mà vòng lực đang nhắm: volley nếu đứng gần đúng chỗ, không thì điểm hợp chỗ đứng nhất. was: đoạn đang nhắm (để khỏi nhảy qua lại)
  function focus(list, now, was, end) {
    // volley: chờ hết cửa sổ bấm rồi mới chuyển
    const left = list.filter((c, i) => now <= c.t + (c.volley ? Math.min(PB.VOLLEY.grace, c.end - c.t) : i < list.length - 1 && list[i + 1].off < 0.9 ? Math.min(PB.RULE.late, CH.pass * (list[i + 1].t - c.t)) : i < list.length - 1 ? PB.RULE.late : 9)); if (!left.length) return null;
    const near = left.some(c => c.off <= (c.n === was ? 1.02 : 0.9)); if (!near) return left.includes(end) ? end : left[left.length - 1];   // còn xa: ưu tiên điểm cuối
    const v = left[0]; if (v.volley && v.off <= (v.wide ? 1.0 : CH.volleyOff) + (was === 0 ? 0.12 : 0)) return v;
    return left.reduce((m, c) => (c.off - (c.n === was ? 0.12 : 0) < m.off - (m.n === was ? 0.12 : 0) ? c : m));
  }

  // Chân so với điểm chạm: 'good' xanh, 'ok' vàng, 'out' xám
  function stance(c, pl) {
    const off = offset(c, pl), far = Math.hypot(c.x - pl.x, c.z - (pl.z - 0.2)), dx = Math.abs(c.x - pl.x);
    const stretch = clamp((far - P.reachEasy) / (P.reach - P.reachEasy), 0, 1), jam = far < 0.7 ? clamp((sideOf(c) - 0.12 - dx) / 0.3, 0, 1) : 0;
    const zone = far > P.reach || c.y > 2.5 ? 'out' : off <= P.green && c.y >= 0.25 ? 'good' : 'ok';
    return { zone, off, far, stretch: Math.pow(stretch, 0.8), jam, why: jam > stretch ? 'bóng dính người' : 'với quá xa' };
  }

  // Đứng vững được s giây thì chuẩn bị tốt tới đâu (0..1): nửa đầu tăng nhanh, nửa sau chậm dần
  const prepOf = (s, lv) => { const k = clamp(1 - s / lv.prep, 0, 1); return 1 - k * k; };

  const W = PB.POWER, pace = z => { const i = Math.min(1, Math.floor(z)); return lerp(W.pace[i], W.pace[i + 1], z - i); };   // khung lực có thể là số lẻ (volley)
  const zoneOf = held => held < W.edges[0] ? 0 : held < W.edges[1] ? 1 : 2;
  // Khung Nhẹ của nút mạnh: vẫn hướng đó nhưng rơi ngắn hơn chỗ ngắm
  function landing(kind, c, aim, z) {
    if (z || kind === 'touch') return aim; const dx = aim.x - c.x, dz = aim.z - c.z, d = Math.hypot(dx, dz), k = Math.min(W.short, W.shortMax / d);
    const o = { x: aim.x - dx * k, z: aim.z - dz * k }; if (o.z > -0.55) o.z = Math.min(aim.z, -0.55); return o;
  }

  // Thông số cú đánh từ nút bấm, điểm chạm, điểm ngắm
  function params(kind, c, aim) {
    let q0 = 0;
    const m = (a, b, k) => ({ v: a.v && b.v ? [lerp(a.v[0], b.v[0], k), lerp(a.v[1], b.v[1], k)] : a.v, spin: lerp(a.spin, b.spin, k), margin: lerp(a.margin, b.margin, k), stretch: lerp(a.stretch, b.stretch, k) });
    if (kind === 'touch' && c.volley) q0 = 2.4;                                  // volley hãm bóng thấp thì được bổng hơn để qua lưới
    const high = kind === 'power' ? smooth(1.2, 1.8, c.y) : 0, lob = kind === 'touch' ? smooth(-PB.LOB[0], -PB.LOB[1], -aim.z) : 0;
    const flat = kind === 'power' ? m(S.speedup, S.drive, smooth(3, 5, c.z)) : null;   // gần lưới là tăng tốc, xa lưới là drive
    let q = kind === 'serve' ? m(S.serve, S.serve, 0) : flat ? m(flat, S.smash, high) : m(S.dink, S.drop, smooth(3, 5, c.z));
    if (lob) { const v = q.v; q = Object.assign(m(q, S.lob, lob), { v, T: S.lob.T }); }
    if (q0) q.stretch = Math.max(q.stretch, q0);
    q.dist = Math.hypot(aim.x - c.x, aim.z - c.z); q.high = high; q.lob = lob;
    q.loft = z => kind === 'power' && z === 0 ? Math.max(q.stretch, S.drive.stretch) : q.stretch;   // khung Nhẹ luôn được bổng lên để qua lưới
    q.safe = n => q.margin * lerp(1, kind === 'power' ? 0.3 : 0.6, n);          // càng mạnh càng đi sát mép lưới
    q.time = L => { const t = base(L) * (c.ease || 1); return L === 0 ? t * W.slow : t; };
    if (kind === 'touch' && !c.volley) {                                         // lực = độ cao qua lưới; lob thì giữ cách cũ
      const k = smooth(3, 5, c.z), t0 = Math.max(0.28, q.dist / q.v[1]), U = PB.TOUCH; q.fine = !lob; q.loft = () => lerp(3, q.stretch, lob);
      const h = n => { const i = n < W.pace[1] ? 0 : 1, f = (n - W.pace[i]) / (W.pace[i + 1] - W.pace[i]); return lerp(lerp(U.dink[i], U.dink[i + 1], f), lerp(U.drop[i], U.drop[i + 1], f), k); };
      q.safe = n => lerp(h(n), q.margin * lerp(1, 0.6, n), lob); q.time = L => lerp(t0, lerp(q.T ? q.T[0] : 0, q.T ? q.T[1] : 0, L) * (L ? 1 : W.slow), lob);
    }
    const base = L => { const t = Math.max(0.28, q.dist / lerp(q.v[0], q.v[1], L)); return lob ? lerp(t, lerp(q.T[0], q.T[1], L), lob) : t; };
    return q;
  }
  // Đường bóng chuẩn tới to với khung lực z. fine: chỉnh thời gian bay để qua lưới đúng độ cao q.safe
  function cut(q, c, to, z) {
    const n = pace(z), T = q.time(n), w = q.spin * (0.6 + 0.4 * n), want = q.safe(n); if (!q.fine) return ph.solve(c, to, T, w, want, q.loft(z));
    let a = T * PB.TOUCH.fast, b = T * q.loft(z), s = ph.solve(c, to, a, w, -9, 1); if (s.clear >= want) return s;
    for (let i = 0; i < 9; i++) { const m = (a + b) / 2; s = ph.solve(c, to, m, w, -9, 1); if (Math.abs(s.clear - want) < 0.008) break; if (s.clear < want) a = m; else b = m; }
    return s;
  }
  function shotName(kind, c, q) {
    if (kind === 'serve') return 'Giao bóng';
    if (kind === 'power') return q.high > 0.5 ? 'Smash' : c.volley ? 'Volley tấn công' : c.z < 3.8 ? 'Tăng tốc' : 'Drive';
    return q.lob > 0.5 ? 'Lob' : c.volley ? 'Volley hãm bóng' : c.z < 3.8 ? 'Dink' : 'Drop';
  }

  // Elip độ tản quanh dấu +: along dọc đường bóng, across ngang (độ lệch chuẩn, mét); h: độ lệch cao qua lưới
  function spread(kind, q, c, st, s) {                 // s: { prep 0..1, run 0..1, L lực, lv }
    const u = 1 - s.prep, f = { late: u, run: s.run, stretch: st.stretch, jam: st.jam, low: clamp((0.32 - c.y) / 0.25, 0, 1) };
    const g = (1 + (kind === 'power' ? Q.amp[0] : Q.amp[1]) * pace(s.z)) * s.lv.err;
    let a = 0, b = 0, h = 0; for (const k in f) { a += Q[k][0] * f[k]; b += Q[k][1] * f[k]; h += Q.net[k] * f[k]; }
    return { along: q.dist * (Q.base[0] + g * a), across: q.dist * (Q.base[1] + g * b), h: Q.net.base + g * h, f };
  }

  // Lực này với bóng này có qua nổi lưới không (đánh hoàn hảo)
  function ideal(kind, c, aim, z) {
    return cut(params(kind, c, aim), c, landing(kind, c, aim, z), z).clear;
  }

  // Hình nón sai số cắt mặt lưới: tâm (x, y) và hai bán trục, cùng nguồn với elip trên sân (chứa khoảng 90% số quả)
  function netSpread(kind, q, c, aim, e, z) {
    const to = landing(kind, c, aim, z), dx = (aim.x - c.x) / q.dist, dz = (aim.z - c.z) / q.dist;
    const at = g => cut(q, c, { x: to.x + dx * g * e.along, z: Math.min(-0.25, to.z + dz * g * e.along) }, z).clear + g * e.h;
    const hi = at(1), lo = at(-1), k = c.z / (c.z - to.z), x = c.x + (to.x - c.x) * k;
    return { x, y: (hi + lo) / 2 + R + ph.netHeight(x), a: Q.cover * e.across * k, b: Q.cover * Math.max(0.01, (hi - lo) / 2) };
  }

  function launch(plan, kind, aim, s) {
    const p = plan.p, q = params(kind, p, aim), n = pace(s.z), to = landing(kind, p, aim, s.z), e = spread(kind, q, p, plan.st, s), spin = q.spin * (0.6 + 0.4 * n);
    // 1. Chọn điểm rơi thật trong elip   2. Tính đường bóng bay đúng tới đó
    const dx = (aim.x - p.x) / q.dist, dz = (aim.z - p.z) / q.dist, roll = gauss(), a = roll * e.along;   // roll: một lần tung cho cả dài ngắn lẫn cao thấp
    const off = clamp((Math.abs(plan.dt) - s.lv.tol) / (plan.dt > 0 ? s.lv.early - s.lv.tol : s.lv.late - s.lv.tol), 0, 1) * Math.sign(plan.dt);   // lệch nhịp -1..1
    const b = gauss() * e.across - plan.side * q.dist * Math.tan(off * PB.TIMING.angle * Math.PI / 180);
    const land = { x: to.x + dx * a - dz * b, z: Math.min(-0.25, to.z + dz * a + dx * b) };
    const V = o => Math.hypot(o.vx, o.vy, o.vz), cap = V(cut(q, p, to, s.z)) * 1.03;   // cap: tốc độ của cú chuẩn, lỗi không làm bóng nhanh hơn
    let sol = cut(q, p, land, s.z);
    for (let i = 0; i < 30 && V(sol) > cap; i++) { const s2 = ph.solve(p, land, sol.T * 1.04, spin, -9, 1); if (V(s2) >= V(sol)) break; sol = s2; }   // lệch dài thì bay lâu hơn chứ không nhanh hơn
    const could = sol.clear;
    // 3. Lệch độ cao qua lưới. Lực quyết định tốc độ, lỗi chỉ làm sai hướng bay:
    //    bổng lên thì bay lâu hơn, vẫn tới chỗ đó; thấp xuống thì giữ nguyên tốc độ, bóng rơi ngắn hoặc rúc lưới
    const want = Math.max(-0.45, could + roll * e.h);
    if (want > could) for (let i = 0; i < 4 && Math.abs(sol.clear - want) > 0.01 && sol.clear < 5; i++) {
      const t2 = sol.T * 1.06, s2 = ph.solve(p, land, t2, spin, -9, 1), k = (s2.clear - sol.clear) / (s2.T - sol.T);
      sol = ph.solve(p, land, clamp(sol.T + (want - sol.clear) / Math.max(0.3, k), sol.T, 3.2), spin, -9, 1);
    } else {
      const v = V(sol), h = Math.hypot(sol.vx, sol.vz), tn = p.z / Math.max(1, -sol.vz); let clear = could;
      for (let i = 0; i < 3 && clear - want > 0.01; i++) {
        const vy = Math.max(-0.9 * v, sol.vy - (clear - want) / tn), k = Math.sqrt(v * v - vy * vy) / h; sol = Object.assign({}, sol, { vx: sol.vx / Math.hypot(sol.vx, sol.vz) * h * k, vz: sol.vz / Math.hypot(sol.vx, sol.vz) * h * k, vy });
        clear = ph.clearOf(sol);
      }
    }
    const f = e.f, c = [[Math.abs(off) * 1.1, off > 0 ? 'thả sớm' : 'thả muộn'], [f.run > 0.35 ? f.run + 0.3 : f.late * 0.9, f.run > 0.35 ? 'vừa chạy vừa đánh' : 'chưa kịp đứng vững'], [f.stretch * 1.2, 'với quá xa'], [f.jam * 1.2, 'bóng dính người'], [f.low * 0.8, 'bóng quá thấp']].sort((m, n) => n[0] - m[0])[0];
    return { path: ph.simulate(sol, 5), speed: Math.hypot(sol.vx, sol.vy, sol.vz), q, aim, land, could, name: shotName(kind, p, q), off, light: s.z === 0, cause: c[0] > 0.3 ? c[1] : null };
  }

  // Thả phím lúc now: vợt gặp bóng ở đâu, lệch nhịp bao nhiêu (dt > 0 là sớm).
  // Chân được chấm theo điểm chạm lý tưởng, nên thả trễ trong mức cho phép không bị phạt thêm vì "với xa".
  function planSwing(path, now, pl, kind, lv, ch) {
    const want = now + P.sync, c = bestContact(path, pl, kind, Math.max(want - lv.late, ch ? ch.a : 0), Math.min(want + lv.early, ch ? ch.end : 99), want, 0.4);
    if (!c) return { miss: 'Thả sớm quá' };
    const dt = c.t - want, tc = Math.max(now + 0.03, c.t), p = path.at(tc), st = stance(c, pl); p.volley = tc < path.bounceT(1);
    if (tc >= path.bounceT(2)) return { miss: 'Bóng nảy hai lần' };
    const far = Math.hypot(p.x - pl.x, p.z - (pl.z - 0.2));
    if (st.zone === 'out' || far > P.lateReach || p.y > 2.6) return { miss: st.zone !== 'out' || p.z > pl.z + 0.35 ? 'Thả muộn quá' : dt > lv.early * 0.6 ? 'Thả sớm quá' : p.y > 2.5 ? 'Bóng quá cao' : 'Ngoài tầm với' };
    return { t: tc, dt, p, st, side: p.x >= pl.x - 0.08 ? 1 : -1, volley: p.volley };
  }

  // Bấm volley lúc now vào điểm c: đánh lúc bóng tới c. Trả về miss nếu không kịp
  function planVolley(path, now, pl, c) {
    const tc = Math.max(now + 0.03, c.t);
    if (now > c.t + PB.VOLLEY.grace || tc >= c.end) return { miss: 'Bấm muộn quá, mất thăng bằng' };
    const p = path.at(tc); p.volley = true;
    return { t: tc, dt: 0, p, st: stance(c, pl), side: p.x >= pl.x - 0.08 ? 1 : -1, volley: true, tap: true };
  }
  // Volley nút mạnh: luôn hết lực. Bóng tới căng mà đứng lệch, dính người hay đang chạy thì chỉ phản lại được một phần. Bóng thấp thì giảm tới mức qua được lưới
  // st: chấm chỗ đứng; run: đang chạy 0..1; speed: bóng tới nhanh bao nhiêu (m/s)
  function volleyPower(c, aim, st, run, speed) {
    const hard = speed >= PB.VOLLEY.fast, bad = hard ? clamp(Math.max((st.off - P.green) / PB.VOLLEY.lose, st.jam, run), 0, 1) : 0;
    let z = 2 * (1 - bad); while (z > 1 && ideal('power', c, aim, z) < 0.05) z = Math.max(1, z - 0.1);
    return z >= 1 || ideal('power', c, aim, z) >= 0.05 ? z : 0;
  }
  // Volley của máy: lực do độ cao bóng quyết định: cao thì hết lực, thấp thì vừa, không qua nổi lưới thì nhẹ
  function volleyZone(kind, c, aim) {
    if (kind === 'touch') return 1;
    for (let z = c.y >= PB.VOLLEY.attackY ? 2 : 1; z > 0; z--) if (ideal(kind, c, aim, z) >= 0.1) return z;
    return 0;
  }

  // Quả này nên đánh mạnh hay khéo (chỉ dùng cho gợi ý)
  function advise(path, pl, t) {
    const c = bestContact(path, pl, 'power', t, t + 3, t, 0.1); if (!c) return 'touch';
    return c.y >= 1.05 || (c.z > 4.6 && c.y >= 0.55) ? 'power' : 'touch';
  }

  // Quãng ngắn nhất phải di chuyển để đứng tốt đón quả này
  function runNeeded(path, pl, high) {
    const b = {}, t1 = path.bounceT(1), t2 = path.bounceT(2); let d = 99;
    for (let t = high ? 0.6 : t1 + 0.05; t < Math.min(t2, 3.2); t += 1 / 60) {
      path.at(t, b); if (high && t < t1 ? b.y < 1.7 || b.y > 2.25 : b.y < 0.35 || b.y > 1.4) continue;
      for (const s of [-1, 1]) d = Math.min(d, Math.hypot(b.x - s * sideOf(b) - pl.x, b.z + P.front - pl.z));
    }
    return Math.max(0, d - P.green);
  }

  // Máy bắn bóng: chọn quả buộc người chơi phải chạy một quãng nằm trong khoảng đã định
  function feed(mode, from, pl, lv) {
    const r = (a, b) => a + Math.random() * (b - a);
    if (mode === 'mix') mode = ['deep', 'deep', 'fast', 'high', 'short'][Math.floor(Math.random() * 5)];
    const o = PB.FEEDS[mode], zr = o.deep && Math.random() < 0.6 ? o.deep : o.z, M = PB.MODES[mode] || PB.MODES.deep, k = lv ? lv.run : 1, want = r(M.run[0], M.run[1]) * k; let best = null;
    for (let i = 0; i < 24; i++) {
      const tgt = { x: r(-o.x, o.x), z: r(zr[0], zr[1]) };
      const T = o.T ? r(o.T[0], o.T[1]) : Math.hypot(tgt.x - from.x, tgt.z - from.z) / r(o.v[0], o.v[1]);
      const path = ph.simulate(ph.solve(from, tgt, T, o.spin, o.m, 2), 5), e = path.ev[0];
      if (!e || e.type !== 'bounce' || e.z < 0) continue;
      const d = pl ? Math.abs(runNeeded(path, pl, mode === 'high') - want) : 0; if (!best || d < best.d) best = { d, path };
      if (d < 0.15) break;
    }
    return best ? best.path : feed(mode === 'dink' ? 'dink' : 'deep', from, null, lv);
  }

  // Cú đánh của người chơi: xét ở lần nảy đầu
  function judge(path) {
    const e = path.ev.find(q => q.type === 'bounce');
    if (!e) return { t: 2, ok: false, text: 'Ra ngoài' };
    const t = e.i * path.H;
    if (e.z > 0) return { t, ok: false, net: true, text: 'Vào lưới', e };
    const ok = Math.abs(e.x) <= C.halfW + R && e.z >= -C.halfL - R;
    return { t, ok, text: ok ? 'Trong sân' : (e.z < -C.halfL - R ? 'Ra ngoài, quá dài' : 'Ra ngoài, quá rộng'), e };
  }

  PB.shots = { chances, focus, lastOf, stance, prepOf, zoneOf, params, ideal, advise, planSwing, planVolley, volleyZone, volleyPower, spread, netSpread, gauss, launch, feed, judge, clamp, lerp, smooth };
})();
