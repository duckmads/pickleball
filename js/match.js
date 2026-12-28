// Luật trận 1v1, trận đôi và tính điểm. Không đụng tới đồ họa.
(function () {
  const C = PB.COURT, M = PB.MATCH, R = PB.BALL.r;
  // Bóng đã đánh đi, xét từng lần chạm sân, trong hệ trục của NGƯỜI NHẬN (sân người nhận là z dương).
  // Trả về null nếu chơi tiếp, không thì { hitter: người đánh có thắng pha này không, why }
  // serve: đang là quả mở bóng (1v1). o (trận đôi): { halfW, box }, box = 1 hoặc -1 là ô giao bên phải hay bên trái của người nhận
  function onBounce(e, serve, o) {
    const HW = o ? o.halfW : M.halfW;
    if (e.n > 1) return { hitter: true, why: 'Bóng nảy hai lần' };
    if (e.z < 0) return { hitter: false, why: 'Vào lưới' };
    if (Math.abs(e.x) > HW + R) return { hitter: false, why: 'Ra ngoài, quá rộng' };
    if (e.z > C.halfL + R) return { hitter: false, why: 'Ra ngoài, quá dài' };
    if (o && o.box) { if (e.z <= C.nvz + 0.005) return { hitter: false, why: 'Giao rơi vào bếp' }; if (e.x * o.box < -R) return { hitter: false, why: 'Giao sai ô chéo' }; return null; }
    if (serve && e.z > C.nvz + R) return { hitter: false, why: 'Mở bóng phải rơi trong bếp' };
    return null;
  }
  const inKitchen = pl => pl.z - 0.16 < C.nvz && Math.abs(pl.x) < C.halfW + 0.1;
  // Bóng đi từ a tới b (một nhịp) có chạm thân người pl không
  function hitBody(a, b, pl) {
    const D = PB.BODY; if (!D.on) return false;
    const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz, k = L ? Math.max(0, Math.min(1, ((pl.x - a.x) * dx + (pl.z - a.z) * dz) / L)) : 0;
    return a.y + (b.y - a.y) * k < D.h && Math.hypot(a.x + dx * k - pl.x, a.z + dz * k - pl.z) < D.r + R;
  }
  const over = (a, b) => Math.max(a, b) >= M.to && Math.abs(a - b) >= M.by;
  // Ai mở bóng: đổi sau mỗi M.swap điểm
  const serverOf = (a, b, first) => (Math.floor((a + b) / M.swap) + first) % 2;
  PB.match = { onBounce, hitBody, inKitchen, over, serverOf };
})();
