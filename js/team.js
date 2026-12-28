// Trận đôi: luật giao bóng, tính điểm, ai nhận bóng, ai đứng đâu. Không đụng tới đồ họa.
// Người chơi số 0 và 1 là đội 0 (0 là người thật), số 2 và 3 là đội 1. Tọa độ luôn trong hệ trục của đội đang xét (sân mình z dương, bên phải x dương).
(function () {
  const S = PB.shots, C = PB.COURT, T = PB.TEAM, clamp = S.clamp;
  const teamOf = i => i < 2 ? 0 : 1, mateOf = i => i ^ 1;

  // Điểm. pts: [đội 0, đội 1]; team: đội đang giao; num: người giao thứ mấy; srv: ai giao; right: ai đang đứng bên phải của mỗi đội
  // Mở ván ở 0-0-2: đội giao trước chỉ có một lượt giao
  // solo: đấu đơn, chỉ có người 0 và 2, mỗi bên một lượt giao; điểm người giao chẵn thì giao từ bên phải, lẻ thì bên trái
  function newScore(first, solo) { return { solo: !!solo, pts: [0, 0], team: first, num: 2, srv: first * 2, right: [0, 2] }; }
  // Đội w thắng pha bóng. Chỉ đội đang giao mới ghi điểm. Trả về chuyện vừa xảy ra: 'point' | 'second' | 'sideout'
  function next(s, w) {
    if (s.solo) { if (w === s.team) { s.pts[w]++; return 'point'; } s.team = w; s.srv = w * 2; return 'sideout'; }
    if (w === s.team) { s.pts[w]++; s.right[w] = mateOf(s.right[w]); return 'point'; }            // ghi điểm: hai đồng đội đổi bên, người cũ giao tiếp
    if (s.num === 1) { s.num = 2; s.srv = mateOf(s.srv); return 'second'; }
    s.team = 1 - s.team; s.num = 1; s.srv = s.right[s.team]; return 'sideout';                      // đổi giao: người bên phải giao trước
  }
  const over = s => Math.max(...s.pts) >= T.to && Math.abs(s.pts[0] - s.pts[1]) >= T.by;
  const sideOf = (s, i) => s.solo ? (s.pts[s.team] % 2 ? -1 : 1) : s.right[teamOf(i)] === i ? 1 : -1;                                     // 1: đứng bên phải
  // Người đỡ giao đứng chéo với người giao (cùng bên phải hoặc cùng bên trái theo hướng nhìn của mỗi đội)
  const receiverOf = s => { if (s.solo) return 2 - s.srv; const o = 1 - s.team, d = sideOf(s, s.srv); return d > 0 ? s.right[o] : mateOf(s.right[o]); };
  // Chỗ đứng lúc bắt đầu pha bóng
  function spots(s) {
    const rc = receiverOf(s); return [0, 1, 2, 3].map(i => { if (s.solo && i % 2) return { x: 40, z: 40 }; const d = sideOf(s, i); if (i === s.srv) return { x: d * 0.95, z: C.halfL + 0.28 }; if (i === rc) return { x: d * 1.65, z: C.halfL + 0.35 }; return { x: d * 1.6, z: teamOf(i) === s.team ? T.back : T.net }; });
  }

  // Ai trong hai người nên lấy quả này. ps: vị trí hai người; must: bắt buộc để nảy; bias: ưu tiên người thứ nhất bao nhiêu mét
  function assign(path, ps, must, bias) {
    const flip = ps[0].x < ps[1].x, cost = ps.map((p, i) => {
      const own = (i === 0) === flip ? -1 : 1, mid = (ps[0].x + ps[1].x) / 2; let k = 99;
      for (const c of S.chances(path, p, 'touch', 0)) { if (c.volley && must) continue; k = Math.min(k, Math.max(0, c.lack) * 4 + 0.35 * c.off + 0.7 * Math.max(0, (mid - c.x) * own) + (c.volley ? 0 : 0.1)); }
      return k;
    });
    return cost[0] - (bias || 0) <= cost[1] ? 0 : 1;
  }
  // Bóng chung: cả hai đều đứng sẵn trong phạm vi đỡ được, khỏi phải chạy xa
  const shared = (path, ps, must) => ps.every(p => S.chances(path, p, 'touch', 0).some(c => !(c.volley && must) && c.off <= T.both && c.lack <= 0.1));
  // Chỗ nên đứng khi chưa tới lượt đánh. no: số cú đã đánh trong pha này; bx: bóng đang lệch về đâu; half: 1 giữ bên phải, -1 bên trái
  // Đấu đơn: up: đã lên lưới chưa; fz: đối phương cách lưới bao xa (số âm); lean: -1..1, đoán bóng sẽ sang bên nào
  function home(s, i, no, bx, half, up, fz, lean) {
    if (s.solo) {                                                                                   // đứng giữa hai góc mà bóng có thể tới, lệch thêm theo thói quen đọc được
      const z = up ? T.net : T.back, zh = Math.min(-2.5, fz || -6.5); return { x: clamp(bx * (1 - (z - zh) / (5.8 - zh)) + (lean || 0) * PB.SOLO.lean[up ? 0 : 1], -1.4, 1.4), z };
    }
    const serving = teamOf(i) === s.team, back = serving ? no < 3 : i === receiverOf(s) && no < 2;      // đội giao phải ở lại cuối sân tới hết cú thứ ba
    return { x: clamp(half * T.half + T.shift * bx, half > 0 ? 0.45 : -2.7, half > 0 ? 2.7 : -0.45), z: back ? T.back : T.net };
  }
  PB.team = { newScore, next, over, sideOf, receiverOf, spots, assign, shared, home, teamOf, mateOf };
})();
