// Đối thủ. Mọi tọa độ ở đây là trong hệ trục của chính nó (sân mình z dương, sân bên kia z âm),
// nên dùng lại nguyên các hàm của người chơi: điểm đánh, chân, đứng vững, sai số.
(function () {
  const S = PB.shots, P = PB.PLAYER, C = PB.COURT, A = PB.RIVAL, M = PB.MATCH, W = PB.POWER, clamp = S.clamp;
  const r = (a, b) => a + Math.random() * (b - a), chance = p => Math.random() < p;

  PB.createRival = function (o) {
    const A2 = Object.assign({}, A, o), pl = { x: 0, z: A2.home, vx: 0, vz: 0, still: 0, plant: 0, step: 0 };
    let ball = null, plan = null, ctx = null, home = { x: 0, z: A2.home }, foe = { x: 0, z: -2.6 }, watch = 0, after = 9, last = null, hits = 0;   // hits: số cú máy đã đánh trong pha này
    const hw = () => ctx ? C.halfW : M.halfW;      // ctx: thông tin trận đôi, do js/team.js đưa vào mỗi nhịp
    const K = k => { const h = ctx && (ctx.solo ? PB.SOLO : PB.TEAM.ai); return h && k in h ? h[k] : A2[k]; };      // trận đôi có vài thói quen riêng
    const heat = () => clamp((hits - 2) / K('patience'), 0, 1);

    // Bóng vừa rời vợt bên kia. at: lúc nó đọc được hướng bóng
    // serve: quả này bắt buộc để nảy; box: ô giao (trận đôi)
    // at: đã theo dõi bóng từ trước (vào thay đồng đội) thì đọc được ngay
    function receive(path, serve, box, at) { ball = { path, serve, box, at: at === undefined ? r(...K('react')) : at }; plan = null; pl.still = 0; }
    function stop() { ball = plan = null; watch = 0; hits = 0; home = { x: 0, z: A2.home }; }

    const speedAt = (path, t) => { const a = path.at(t), b = path.at(t + 0.02); return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.02; };

    // Đường bóng có xuyên qua chỗ mình đứng không
    function through(path, q) { let a = path.at(0); for (let t = 0.03; t < Math.min(3, path.bounceT(1)); t += 0.03) { const b = path.at(t); if (PB.match.hitBody(a, b, q)) return true; a = b; } return false; }

    // Chọn đánh ở đâu: bắt trên không hay chờ nảy
    function decide(t) {
      const { path, serve } = ball, b1 = path.ev.find(e => e.type === 'bounce');
      if (b1) {                                                   // nhìn thấy bóng sẽ ra ngoài hoặc không qua lưới thì bỏ
        if (b1.z < 0) return null;
        const out = Math.max(Math.abs(b1.x) - hw(), b1.z - C.halfL, ball.box ? Math.max(-b1.x * ball.box, C.nvz - b1.z) : -9); if (out + S.gauss() * A2.eye > 0.1) {
          if (!PB.BODY.on || !through(path, pl)) return null;
          const v = serve ? null : S.chances(path, pl, 'power', t).find(c => c.volley && c.lack <= 0.1 && c.t > t + 0.06);   // bóng ra ngoài nhưng bay thẳng vào người: đỡ được thì đỡ, không thì né
          if (!v) { const side = path.at(Math.min(t + 0.2, path.end * path.H)).x > pl.x ? -1 : 1; home = { x: pl.x + side * 0.6, z: pl.z, dodge: true }; return null; }
          return Object.assign({ c: v, t: v.t }, choose(v, true));
        }
      }
      let v = serve ? null : S.chances(path, pl, 'power', t).find(c => c.volley && c.lack <= (ctx ? 0.65 : 0.1) && c.t > t + 0.06);   // trận đôi: chịu với xa để bịt khoảng giữa
      const rest = S.chances(path, pl, 'touch', t).filter(c => !c.volley), b = rest.length ? S.lastOf(rest, t, -1) : null;
      if (v && v.lack > 0.1 && b && b.lack <= 0.2 && speedAt(path, v.t) <= A2.fast) v = null;   // còn chờ nảy được thì không với
      let c = b;
      if (v) { const fast = speedAt(path, v.t) > A2.fast; if (!b || b.lack > 0.2 || fast || v.y >= K('attackY') || (v.y >= K('earlyY') && chance(K('early')))) c = v; }
      if (!c) return null;
      const s = choose(c, c.volley && speedAt(path, c.t) > A2.fast);
      if (s.kind === 'touch' && !c.volley) { const left = c.t - t - Math.hypot(c.foot.x - pl.x, c.foot.z - pl.z) / P.speed; s.z = left < W.edges[0] ? 0 : left < W.edges[1] + 0.05 || chance(0.3) ? 1 : 2; }   // cú khéo: còn bao nhiêu giờ thì tụ được bấy nhiêu
      return Object.assign({ c, t: c.t }, s);
    }

    // Chọn cú theo độ cao bóng
    function choose(c, fast) {
      if (ctx) { const s = chooseTeam(c, fast); if (s) return s; }
      const deep = { x: 0, z: -5.8 }, can = z => S.ideal('power', c, deep, z) >= 0.01 - 0.03 * heat();
      const go = c.y >= K('attackY') ? !fast || chance(K('counter')) : c.y >= K('speedY') && !fast && c.z < 3.8 && chance(K('speed') * (1 + heat()));
      if (go && can(1)) return { kind: 'power', z: c.y >= 0.85 && can(2) ? 2 : 1, body: chance(K('body')) };
      return { kind: 'touch', z: 1, away: chance(K('away')) };
    }
    // Trận đôi: các cú ở xa lưới và lúc đối phương còn ở cuối sân. Trả về null thì đánh theo thói quen trong bếp
    function chooseTeam(c, fast) {
      const T = PB.TEAM, no = ctx.no + 1, deep = { x: 0, z: -5.8 }, can = z => S.ideal('power', c, deep, z) >= 0.02, farFoes = ctx.foes.every(f => f.z < -4.2);
      if (no === 2) return { kind: 'power', z: can(1) && chance(0.6) ? 1 : 0, deep: true };                       // trả giao: sâu
      if (c.z > 3.8) {
        if (c.y >= 1.0 && can(2)) return { kind: 'power', z: 2, body: chance(K('body')) };
        if (ctx.solo ? chance(PB.SOLO.drop) : no === 3 ? chance(T.drop) : chance(0.8)) return { kind: 'touch', z: 1, away: chance(0.4) };             // drop vào bếp để lên lưới
        return { kind: 'power', z: can(1) ? 1 : 0, body: chance(K('body')) };
      }
      if (farFoes) return { kind: 'power', z: can(1) ? 1 : 0, deep: true };                                       // đối phương còn ở xa: đẩy sâu, giữ họ lại
      return null;
    }
    // Trận đôi: chọn khoảng trống giữa hai đối phương, tránh đánh vào lưng đồng đội
    function aimTeam(p, s) {
      const W = C.halfW - K('edge'), list = [], at = (a, z) => p.x + (a.x - p.x) * (p.z - z) / (p.z - a.z);
      if (s.kind === 'power' && s.body) { const f = ctx.foes.slice().sort((a, b) => b.z - a.z)[chance(0.75) ? 0 : 1], z = -r(5.0, 5.9); return { x: clamp(p.x + (f.x + r(-0.2, 0.2) - p.x) * (p.z - z) / (p.z - Math.min(-0.5, f.z)), -W, W), z }; }
      for (let i = 0; i < K('look'); i++) {
        const far = p.z > 3.8, a = s.kind === 'touch' ? { x: r(-W, W), z: far ? -r(1.2, 1.9) : chance(K('long') + 0.25 * heat()) ? -r(1.7, 2.15) : -r(0.95, 1.6) } : { x: r(-W, W), z: p.y < K('attackY') || s.deep ? -r(5.3, 6.0) : -r(4.4, 5.7) };
        let k = Math.min(...ctx.foes.map(f => s.kind === 'touch' ? Math.hypot(a.x - f.x, 0.5 * (a.z - f.z)) : Math.abs(at(a, Math.max(f.z, a.z)) - f.x))) * (s.kind === 'touch' && !s.away ? 0.3 : 1) + r(0, 0.8);
        if (far && s.kind === 'touch') k -= 0.2 * Math.abs(a.x);                                                    // drop từ xa: ngắm giữa, lưới thấp hơn
        const m = ctx.mate; if (m && m.z < p.z - 0.6 && Math.abs(at(a, m.z) - m.x) < 0.45) k -= 5; list.push([k, a]);
      }
      return list.sort((a, b) => b[0] - a[0])[0][1];
    }
    function aimOf(p, s, serving) {
      if (ctx) return aimTeam(p, s);
      const W = M.halfW - A2.edge;
      if (s.kind === 'touch') { const z = chance(K('long') + 0.25 * heat()) ? -r(1.7, 2.15) : -r(0.95, 1.6), x = s.away ? -(Math.sign(foe.x) || (chance(0.5) ? 1 : -1)) * r(0.45, 1) * W : r(-W, W); if (serving) return { x, z: -r(1.1, 1.6) }; return { x, z }; }
      const z = p.y < K('attackY') ? -r(5.6, 6.0) : -r(4.6, 5.7);   // bóng thấp thì phải ngắm sâu mới qua lưới
      if (!s.body) return { x: -(Math.sign(foe.x) || 1) * W, z };
      const x = p.x + (foe.x + r(-0.15, 0.15) - p.x) * (p.z - z) / (p.z - Math.min(-0.5, foe.z)); return { x: clamp(x, -W, W), z };
    }

    function shoot(p, s, st, dt, side, serving) {
      let aim = aimOf(p, s, serving);
      if (ctx && s.kind === 'power' && !p.volley) while (s.z > 0 && S.ideal('power', p, aim, s.z) < 0.02) s = Object.assign({}, s, { z: s.z - 1 });
      if (s.kind === 'power' && !p.volley && S.ideal('power', p, aim, s.z) < 0.01 - 0.03 * heat()) { s = { kind: 'touch', z: 1, away: true }; aim = aimOf(p, s); }   // quả này không qua nổi thì dink
      return hit(p, s, aim, st, dt, side);
    }
    function hit(p, s, aim, st, dt, side) {
      const v = Math.hypot(pl.vx, pl.vz), z = p.volley ? S.volleyZone(s.kind, p, aim) : s.z;
      const res = S.launch({ p, st, dt, side }, s.kind, aim, { prep: S.prepOf(pl.still, PB.RULE), run: clamp((v - PB.PREP.still) / (P.speed - PB.PREP.still), 0, 1), z, lv: PB.RULE });
      home = { x: clamp(aim.x * 0.35, -0.5, 0.5), z: A2.home }; after = 0; hits++; last = { kind: s.kind, p, side };
      ball = plan = null; if (p.volley) watch = 0.45; return Object.assign(res, { kind: s.kind, p, st, volley: !!p.volley });
    }
    const hand = () => ({ x: pl.x + P.side, y: 0.75, z: pl.z - P.front, volley: false });
    function serve() { pl.still = 1; return shoot(hand(), { kind: 'touch', z: 1, away: chance(K('away')) }, { stretch: 0, jam: 0, zone: 'good' }, 0, 1, true); }

    // Giao bóng trận đôi: side là bên đang đứng (1 phải, -1 trái), bóng sang ô chéo
    function serveTeam(side) { pl.still = 1; return hit(hand(), { kind: 'serve', z: 1 }, { x: -side * r(0.7, 2.4), z: -r(4.4, 5.9) }, { stretch: 0, jam: 0, zone: 'good' }, 0, 1); }

    // Một nhịp. them: vị trí người bên kia, trong hệ trục của đối thủ. Trả về cú đánh nếu vừa chạm bóng, 'foul' nếu lỗi bếp
    function step(dt, t, them, team) {
      ctx = team || null; if (ctx) { foe = ctx.foes[0]; if (!(ball && ball.skip && home.dodge)) home = ctx.home; } else foe = them; after += dt;
      if (ball && !plan && !ball.skip && t >= ball.at) { plan = decide(t); if (!plan) ball.skip = true; }
      const split = ctx && ball && !plan && !ball.skip;                        // trận đôi: đối phương vừa đánh thì khựng lại đọc bóng (split step)
      const f = plan ? plan.c.foot : split ? pl : home, near = plan && Math.hypot(f.x - pl.x, f.z - pl.z) < PB.RULE.assist + P.green, w = PB.runTo(pl, f.x, f.z, near ? P.assistSpeed : 0);
      if (plan && !near && !plan.c.volley) {                                    // máy cũng chạy chậm lại khi tụ lực, như người chơi giữ phím
        const held = [0.12, 0.3, 0.5][plan.z] - (plan.t - t); if (held > 0) { const k = PB.POWER.drag[plan.kind][S.zoneOf(held)]; w[0] *= k; w[1] *= k; }
      }
      const v = PB.moveBody(pl, w[0], w[1], !!near, dt);
      if (plan) { if (v > PB.PREP.still && !near) pl.still = Math.max(0, pl.still - dt * PB.RULE.prep / PB.PREP.lose); else if (S.stance(plan.c, pl).zone !== 'out') pl.still += dt; }
      if (watch > 0) { watch -= dt; if (PB.match.inKitchen(pl)) { watch = 0; return 'foul'; } }
      if (plan && t >= plan.t) {
        const p = ball.path.at(plan.t); p.volley = plan.t < ball.path.bounceT(1);
        if (Math.hypot(p.x - pl.x, p.z - (pl.z - 0.2)) > P.lateReach) { ball.skip = true; plan = null; after = 0; last = { kind: 'touch', p, side: p.x >= pl.x ? 1 : -1 }; return null; }   // với không tới
        const foot = p.volley && PB.match.inKitchen(pl), out = shoot(p, plan, S.stance(p, pl), S.gauss() * A2.timing, p.x >= pl.x - 0.08 ? 1 : -1);
        return foot ? 'foul' : out;
      }
      return null;
    }

    // Tư thế để vẽ. Sắp tấn công thì giơ vợt cao, còn lại chỉ mở vợt chờ
    function look(t, serving) {
      if (serving) return { phase: 'charge', kind: 'touch', side: 1, p: hand(), wind: 0.3 };
      if (plan) {
        const c = plan.c, q = plan.t - t, side = c.x >= pl.x - 0.08 ? 1 : -1, hot = plan.kind === 'power', D = 0.11;
        if (q < D) return { phase: 'swing', kind: plan.kind, side, p: c, smash: hot, k: clamp(1 - q / D, 0, 1), wind: 1 };
        return { phase: 'charge', open: q > A2.raise, kind: plan.kind === 'power' && q > A2.raise ? 'touch' : plan.kind, side, p: c, smash: hot && q <= A2.raise, wind: q <= A2.raise ? 1 : 0.3 };
      }
      if (after < 0.38 && last) return { phase: 'follow', kind: last.kind, side: last.side, p: last.p, k: after / 0.38, wind: 0.5 };
      return { phase: 'ready' };
    }
    return { pl, receive, step, serve, serveTeam, stop, drop() { ball = plan = null; }, get ball() { return ball; }, look, hand, get plan() { return plan; }, get home() { return home; } };
  };
})();
