// Người trong trận đôi (và trận đơn, chỉ dùng số 0 và 2): ai đang giao, ai đỡ, ai đứng đâu, ba bộ não máy. Không đụng tới đồ họa.
// Số 0 người chơi, 1 đồng đội, 2 và 3 đội máy. Đội máy ở trong hệ trục xoay 180 độ của mình.
PB.createSquad = function (human) {
  const TM = PB.team, S = PB.shots, C = PB.COURT, T = PB.TEAM, m = p => ({ x: -p.x, z: -p.z });
  const R = [null, 1, 2, 3].map(i => i && PB.createRival()), pl = [human].concat(R.slice(1).map(b => b.pl)), half = [1, -1, 1, -1], up = [false, false], hab = { cross: 0, side: 0 };   // hab: đấu đơn, máy nhớ người chơi hay đánh mạnh chéo sân (1) hay dọc dây (-1), hay sang bên nào
  const q = { R, pl, score: TM.newScore(0), no: 0, hit: 0, recv: -1, shared: false, box: 0, cov: { take: 0, save: 0 }, spots: [], begin, setup, ready, step, fly, serve, claim, stop, place, world: i => i < 2 ? pl[i] : m(pl[i]) };

  let cv = null;                                                // quả đang bay tới: đồng đội của người nhận bọc lót thế nào
  function stop() { cv = null; for (let i = 1; i < 4; i++) R[i].stop(); q.recv = -1; q.shared = false; }
  function begin(first, solo) { hab.cross = hab.side = 0; q.score = TM.newScore(first, solo); setup(); place(); }
  function place() { pl.forEach((p, i) => Object.assign(p, q.spots[i], { vx: 0, vz: 0, plant: 0 })); }
  // Chuẩn bị pha mới: mọi người biết chỗ của mình, rồi tự đi tới
  function setup() { stop(); up[0] = up[1] = false; q.no = 0; q.box = 0; q.spots = TM.spots(q.score); for (let i = 0; i < 4; i++) half[i] = TM.sideOf(q.score, i); }
  function ready() { return pl.every((p, i) => q.score.solo && i % 2 || Math.hypot(p.x - q.spots[i].x, p.z - q.spots[i].z) < 0.2 && Math.hypot(p.vx, p.vz) < 0.4); }

  // Bóng vừa rời vợt người i. path: đường bóng trong hệ trục của đội nhận. Chọn người đỡ
  function fly(i, path, kind) {
    if (i === 0 && kind === 'power' && q.score.solo) learn(path);
    const a = (1 - TM.teamOf(i)) * 2, must = ++q.no <= 2, solo = q.score.solo; q.hit = i; if (q.no === 2 || q.no > 2 && kind === 'touch' || q.no > 5) up[TM.teamOf(i)] = true;   // đấu đơn: trả giao xong hoặc drop xong thì lên lưới
    q.box = q.no === 1 ? TM.sideOf(q.score, q.score.srv) : 0;
    q.recv = q.no === 1 ? TM.receiverOf(q.score) : solo ? a : a + TM.assign(path, [pl[a], pl[a + 1]], must, a ? 0 : T.mine); 
    q.shared = !solo && a === 0 && q.no > 1 && TM.shared(path, [pl[0], pl[1]], must); if (i < 2) R[1].drop(); if (q.recv > 0) R[q.recv].receive(path, must, q.box); else if (q.shared) R[1].receive(path, must, 0);
    cv = solo || q.no < 2 || q.shared ? null : { path, must, i: TM.mateOf(q.recv), near: reach(TM.mateOf(q.recv), path, must, 0, 9), rush: 0, sign: false, set: false, done: false, n: 0 }; return must;
  }
  // Điểm gần nhất người i còn kịp tới từ giây t, chạy không quá far mét
  function reach(i, path, must, t, far) { let k = null; for (const c of S.chances(path, pl[i], 'touch', t)) if (!(c.volley && must) && c.lack <= 0 && c.t > t + 0.06 && c.off <= far && (!k || c.off < k.off)) k = c; return k; }
  // Đổi người đánh sang đồng đội của người nhận
  function take(t, why) { const i = cv.i; cv.done = true; R[i].receive(cv.path, cv.must, 0, t); q.recv = i; if (i === 1) { q.cov[why]++; return why; } return null; }
  // Bọc lót. me: { hold: người chơi đang giữ nút hoặc đang vung, missed: vừa đánh trượt }. Trả về 'take' (vào thay) hay 'save' (cứu quả trượt) nếu đồng đội vừa nhận bóng
  function cover(dt, t, me) {
    const O = PB.COVER; if (!cv || cv.done) return null;
    if (cv.i !== 1) { const b = q.recv > 0 && R[q.recv].ball; return b && b.skip && reach(cv.i, cv.path, cv.must, t, 9) ? take(t, 'save') : null; }   // máy bọc cho máy
    if (me.missed) return reach(1, cv.path, cv.must, t, 9) ? take(t, 'save') : null;
    const p = pl[0], v = Math.hypot(p.vx, p.vz);
    if (cv.n++ % 3 === 0) { const L = S.chances(cv.path, p, 'touch', t).filter(c => !(c.volley && cv.must) && c.t > t); cv.c = L.sort((a, b) => a.off - b.off)[0]; }
    const c = cv.c, dx = c ? c.foot.x - p.x : 0, dz = c ? c.foot.z - p.z : 0, d = Math.hypot(dx, dz);
    cv.rush = c && v > 1 && (p.vx * dx + p.vz * dz) > 0.7 * v * d ? cv.rush + dt : 0;
    cv.sign = me.hold || cv.rush >= O.rush || !!c && d <= O.here;                                    // giữ nút, lao vào bóng, hoặc đang chờ sẵn: bóng của người chơi
    if (!cv.set) {
      if (t < O.wait[0] || t < O.wait[1] && reach(1, cv.path, cv.must, t + 0.06, O.far)) return null;   // còn chờ được thì chờ thêm
      cv.set = true; return !cv.sign && reach(1, cv.path, cv.must, t, O.far) ? take(t, 'take') : null;
    }
    return !me.hold && (!c || c.lack > 0.3) && reach(1, cv.path, cv.must, t, 9) ? take(t, 'take') : null;   // đã nhường mà người chơi không còn kịp nữa
  }
  // Chỗ đứng khi bọc lót: khép về phía bóng, người kia đã nhận thì lùi nửa bước. Không đứng sát đồng đội
  function guard(i, h) {
    if (!cv || cv.done || i !== cv.i || !cv.near) return h; const O = PB.COVER, m = pl[TM.mateOf(i)], dx = cv.near.foot.x - h.x, s = h.x >= m.x ? 1 : -1, x = h.x + Math.max(-O.shift, Math.min(O.shift, dx));
    return { x: s > 0 ? Math.max(x, Math.min(h.x, m.x + 0.9)) : Math.min(x, Math.max(h.x, m.x - 0.9)), z: h.z + (i !== 1 || cv.sign ? O.back : 0) };
  }
  // Đọc thói quen từ cú mạnh vừa rồi của người chơi. path trong hệ trục của máy
  function learn(path) {
    const x = path.at(path.bounceT(1)).x, me = -pl[0].x, k = 0.45, w = Math.abs(x) < 1 ? 0 : 1; if (path.bounceT(1) === Infinity) return;
    hab.side += (w * Math.sign(x) - hab.side) * k; if (Math.abs(me) > 0.5) hab.cross += (w * (x * me < 0 ? 1 : -1) - hab.cross) * k;
  }
  // Máy đoán cú tới sang bên nào: đánh một lần thì chỉ hơi ngờ, 2–3 lần liền cùng kiểu thì đứng lệch hẳn
  function guess() { const me = -pl[0].x, h = Math.abs(me) > 0.5 ? -Math.sign(me) * hab.cross : hab.side; return Math.sign(h) * Math.max(0, Math.min(1, (Math.abs(h) - 0.35) / 0.4)); }
  function serve() { const s = q.score; return R[s.srv].serveTeam(TM.sideOf(s, s.srv)); }
  // Người chơi giành quả của đồng đội
  function claim() { cv = null; R[1].drop(); q.recv = 0; q.shared = false; }

  // Một nhịp cho ba máy. mode: 'set' đang về chỗ, 'live' bóng đang bay, 'rest' đứng yên. bx: bóng lệch về đâu (hệ trục sân thật)
  // first: nhịp này người chơi chạm bóng, đồng đội nhường
  // Trả về null, { i, r } nếu người i vừa đánh, { i, foul } nếu lỗi bếp
  function step(dt, t, bx, mode, first, me) {
    let out = null; q.said = mode === 'live' ? cover(dt, t, me || {}) : null;
    for (const a of [0, 2]) { const d = pl[a].x - pl[a + 1].x; if (mode === 'live' && Math.abs(d) > 0.5) { half[a] = d > 0 ? 1 : -1; half[a + 1] = -half[a]; } }
    const solo = q.score.solo;
    for (let i = 1; i < 4; i++) {
      if (solo && i !== 2) continue;
      const o = TM.teamOf(i) ? 0 : 2, p = pl[i], home = mode === 'live' ? guard(i, TM.home(q.score, i, q.no, i < 2 ? bx : -bx, half[i], up[TM.teamOf(i)], -pl[0].z, solo && q.recv === 0 ? guess() : 0)) : mode === 'set' ? q.spots[i] : { x: p.x, z: p.z };
      const r = R[i].step(dt, mode === 'live' && (i === q.recv || i === 1 && q.shared) && !(i === 1 && first) ? t : -1, null, { solo, foes: solo ? [m(pl[o]), m(pl[o])] : [m(pl[o]), m(pl[o + 1])], mate: solo ? null : pl[TM.mateOf(i)], no: q.no, home });
      if (r && !out) out = r === 'foul' ? { i, foul: true } : { i, r };
    }
    return out;
  }
  return q;
};
