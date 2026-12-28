// Chạy, phanh, ghì chân: dùng chung cho người chơi và đối thủ. Mỗi người ở trong hệ trục của mình (lưới ở z = 0, sân mình là z dương).
(function () {
  const P = PB.PLAYER, clamp = PB.shots.clamp;
  // tx, tz: vận tốc muốn có; assisting: tự nhích bước cuối
  PB.moveBody = function (pl, tx, tz, assisting, dt) {
    const sp = Math.hypot(pl.vx, pl.vz), tv = Math.hypot(tx, tz), dot = sp > 0.05 && tv ? (pl.vx * tx + pl.vz * tz) / (sp * tv) : 1;
    if (assisting) { const dx = tx - pl.vx, dz = tz - pl.vz, d = Math.hypot(dx, dz), k = Math.min(1, P.brake * dt / (d || 1)); pl.vx += dx * k; pl.vz += dz * k; }
    else if (pl.plant > 0 && tv) { pl.plant -= dt; const k = Math.max(0, 1 - P.brake * dt / (sp || 1)); pl.vx *= k; pl.vz *= k; }
    else if (!tv || (dot < 0.2 && sp > 0.9)) {                            // phanh; đổi hướng gắt thì phải phanh rồi ghì chân
      const k = Math.max(0, 1 - P.brake * dt / (sp || 1)); pl.vx *= k; pl.vz *= k; if (tv && sp * k <= 0.9) pl.plant = P.plant;
    } else {                                                              // bật đi: càng nhanh thì sức tăng tốc càng yếu
      pl.plant = 0; const ux = tx / tv, uz = tz / tv, along = pl.vx * ux + pl.vz * uz, a = P.accel * (P.speed / 4) * Math.max(0, 1 - along / tv);
      const sx = pl.vx - ux * along, sz = pl.vz - uz * along, side = Math.max(0, 1 - 9 * dt);   // phần vận tốc lệch hướng tắt dần, tạo đường chạy cong
      const na = along > tv ? Math.max(tv, along - P.brake * dt) : along + a * dt; pl.vx = ux * na + sx * side; pl.vz = uz * na + sz * side;
    }
    const v = Math.hypot(pl.vx, pl.vz); pl.step = (pl.step + v * dt / (0.25 + 0.2 * v)) % 1;
    const nz = 1 + P.pulse * PB.shots.smooth(1, 2.6, v) * Math.sin(pl.step * 2 * Math.PI); pl.x += pl.vx * nz * dt; pl.z += pl.vz * nz * dt; pl.ex = pl.vx * nz; pl.ez = pl.vz * nz;
    const cx = clamp(pl.x, -5, 5), cz = clamp(pl.z, 0.55, 9.6); if (cx !== pl.x) pl.vx = 0; if (cz !== pl.z) pl.vz = 0; pl.x = cx; pl.z = cz;
    return v;
  };
  // Vận tốc để chạy tới một chỗ rồi dừng lại vừa kịp
  PB.runTo = function (pl, x, z, max) {
    const dx = x - pl.x, dz = z - pl.z, d = Math.hypot(dx, dz); if (d < 0.05) return [0, 0];
    const v = Math.min(max || PB.shots.lerp(P.speed, P.speedBack, Math.max(0, dz / d)), Math.sqrt(1.4 * P.brake * d) * 0.8); return [dx / d * v, dz / d * v];
  };
})();
