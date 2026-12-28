// Mọi hằng số chỉnh gameplay nằm ở đây. Đơn vị: mét, giây, radian.
// Hệ trục: x sang phải, y lên trên, z về phía người chơi. Lưới ở z = 0.
var PB = globalThis.PB = globalThis.PB || {};
PB.VERSION = 'V2.5.2';

PB.COURT = { halfW: 3.048, halfL: 6.7056, nvz: 2.134, netCenter: 0.864, netPost: 0.914, netHalfW: 3.353 };

PB.BALL = {
  r: 0.037, m: 0.025,
  cd: 0.40,        // hệ số cản (bóng có lỗ)
  cl: 0.35,        // hệ số lực nâng do xoáy
  e: 0.672,        // độ nảy
  mu: 0.32,        // ma sát với mặt sân
  g: 9.81, rho: 1.2
};

PB.PLAYER = {
  speed: 4.0, speedBack: 2.8, // tốc độ tối đa chạy tới / ngang, chạy lùi (m/s)
  accel: 8,                // sức bật lúc xuất phát; càng gần tốc độ tối đa càng yếu dần
  brake: 11,               // phanh
  plant: 0.1,              // đổi hướng gắt: ghì chân bao lâu rồi mới bật lại (giây)
  pulse: 0.13,             // người nhấp theo từng bước đạp (0 = trôi đều)
  reach: 1.15, reachEasy: 0.75, // với tối đa; quá reachEasy thì sai số tăng nhanh
  side: 0.48, sideHigh: 0.34, front: 0.40, // điểm chạm lý tưởng so với chân (sideHigh: bóng trên đầu)
  green: 0.25,             // lệch khỏi điểm lý tưởng tới mức này vẫn là xanh
  assistSpeed: 1.5,
  sync: -0.02,             // thả lúc nào là đúng nhịp so với lúc bóng tới điểm chạm (âm: mắt thấy bóng tới rồi mới thả, bù độ trễ tay)
  lateReach: 1.35          // thả muộn thì cho với thêm tới đây
};

// Lực chia 3 khung theo số giây giữ phím: Nhẹ | Vừa | Căng. Trong một khung thì giữ lâu hay mau đều như nhau.
// edges: ranh giới hai khung; fill: vòng lực đầy sau bao lâu; pace: độ nhanh từng khung (0..1)
// short: khung Nhẹ rơi ngắn hơn bao nhiêu phần đường bóng (tối đa shortMax mét); slow: bay chậm hơn mấy lần
PB.POWER = { names: ['Nhẹ', 'Vừa', 'Căng'], edges: [0.2, 0.45], fill: 0.65, pace: [0, 0.38, 0.95], short: 0.12, shortMax: 1.5, slow: 1.06,
  drag: { power: [0.8, 0.6, 0.45], touch: [0.8, 0.7, 0.6] } };   // đang tụ lực thì chạy còn mấy phần tốc độ, theo từng khung

// Thả lệch nhịp: bóng lệch ngang tối đa bao nhiêu độ (sớm: kéo chéo người; muộn: đẩy ra ngoài)
PB.TIMING = { angle: 9 };

// Chuẩn bị: tính bằng số giây đã đứng vững ở đúng chỗ trước khi chạm bóng.
// still: chậm hơn tốc độ này là đứng vững; lose: chạy bao lâu thì mất hết phần đã chuẩn bị
PB.PREP = { still: 0.7, lose: 0.2 };

// Một mức chơi duy nhất; độ khó sau này đến từ đối thủ.
PB.RULE = {
  prep: 0.35,              // đứng vững bao nhiêu giây là hoàn hảo
  tol: 0.20,               // thả lệch nhịp tới mức này (giây) bóng vẫn thẳng
  early: 0.45, late: 0.28, // thả sớm / muộn tối đa còn chạm được bóng
  rescue: true,            // giữ phím quá lâu, bóng sắp qua người thì tự vung
  assist: 0.35,            // quãng tự nhích chân cuối (mét)
  err: 0.8,                // hệ số sai số
  run: 0.75                // hệ số quãng chạy máy bắt phải di chuyển
};

// Các điểm đánh được trên một đường bóng (vòng mờ): trước nảy, đang lên, rơi lại.
// volleyY: bóng cao từ mức này mới nên volley; volleyFar: với xa hơn mức này (chân ngoài bếp) thì thôi
// merge: đang lên và rơi lại gần nhau hơn mức này (mét) thì gộp; quãng nảy ngắn hơn hop (dink) thì luôn gộp; pass: bóng qua điểm rồi thì đợi bao nhiêu phần quãng tới điểm kế tiếp (tối đa bằng PB.RULE.late) mới chuyển vòng lực
// foot: chân cách vạch bếp bao nhiêu là an toàn; volleyOff: đứng lệch tới mức này vẫn được mời volley
// peek: điểm volley và điểm đang nảy lên chỉ hiện trước bao nhiêu giây, khi đang trong tầm với
// spare: chừa bao nhiêu giây để kịp dừng lại khi tính có chạy tới nơi không
// lean: còn bao nhiêu giây thì vòng lực bắt đầu rướn theo tay, và lúc rướn hết
PB.CHANCE = { volleyY: 0.5, volleyFar: 1.0, merge: 0.75, hop: 1.0, pass: 0.45, foot: 0.2, volleyOff: 0.5, peek: 0.5, spare: 0.15, lean: [0.45, 0.15] };

// Volley (mọi quả chưa nảy, kể cả đập): không có thanh lực. Chữ Volley còn sáng mà bấm nút mạnh là đánh được, game tự vung đúng lúc bóng tới.
// show: sáng trước lúc chạm bóng bao lâu (giây); least: còn ít hơn mức này thì thôi không sáng nữa, vì không ai bấm kịp; grace: bóng tới rồi còn nhận bấm thêm bao lâu
// late: chữ tắt rồi mà bấm trong khoảng này là hụt; early: nháy nút trước khi chữ hiện trong khoảng này cũng là hụt (tap: giữ ngắn hơn mức này là nháy)
// shake: hụt thì độ chuẩn bị không vượt quá mức này tới hết quả; attackY: máy volley bóng cao từ mức này (mét) thì đẩy hết lực
// fast: bóng tới từ tốc độ này (m/s) là bóng căng; lose: đứng lệch thêm bao nhiêu mét ngoài vùng xanh thì mất hết lực phản
// soft: volley bằng nút khéo thì bóng bay lâu hơn nút mạnh mấy lần (1.18 = chậm hơn khoảng 15%)
PB.VOLLEY = { show: 0.5, least: 0.3, grace: 0.1, late: 0.3, early: 0.3, tap: 0.25, shake: 0.6, attackY: 0.9, soft: 1.18, fast: 10, lose: 0.8 };

// Độ tản (elip quanh dấu +), tính theo mỗi mét đường bóng. [dọc đường bóng, ngang]
// base: đã chuẩn bị tốt; late: chưa kịp đứng vững; run: đang chạy; stretch: với xa; jam: bóng dính người; low: bóng sát đất
// amp: lực mạnh khuếch đại lỗi [nút mạnh, nút khéo]; net: các lỗi trên làm lệch độ cao qua lưới bao nhiêu mét
// cover: elip vẽ ra chứa khoảng 90% số quả
PB.SPREAD = {
  base: [0.016, 0.009], late: [0.075, 0.055], run: [0.035, 0.03], stretch: [0.12, 0.04], jam: [0.04, 0.085], low: [0.04, 0.03],
  amp: [1.0, 0.4], net: { base: 0.02, late: 0.13, run: 0.05, stretch: 0.16, jam: 0.1, low: 0.1 }, cover: 2.146
};

// Kiểu cú. v: tốc độ ngang trung bình [nhẹ nhất, mạnh nhất]; T: thời gian bay (lob)
// spin > 0 là xoáy lên; margin: khoảng qua lưới muốn có; stretch: được bổng lên tối đa mấy lần để qua lưới
// speedup: đánh mạnh khi đứng gần lưới (càng lùi xa càng chuyển dần thành drive). Bóng đi thẳng tới dấu +, chỉ được bổng thêm rất ít
PB.SHOTS = {
  serve: { v: [9.5, 15], spin: 25, margin: 0.35, stretch: 1.5 },   // giao bóng trận đôi
  speedup: { v: [8, 15], spin: 35, margin: 0.06, stretch: 1.08 },
  drive: { v: [9, 19],    spin: 90, margin: 0.18, stretch: 1.45 },
  smash: { v: [10, 25],   spin: 40, margin: 0.12, stretch: 1.25 },
  dink:  { v: [4.0, 5.8], spin: 0,  margin: 0.15, stretch: 1.7 },
  drop:  { v: [6.0, 8.6], spin: 15, margin: 0.20, stretch: 1.7 },
  lob:   { T: [2.0, 1.4], spin: 20, margin: 0.80, stretch: 1.4 }
};
// Nút khéo sau nảy: lực chỉ quyết định bóng qua lưới cao bao nhiêu (mét) theo khung Nhẹ, Vừa, Căng; chỗ rơi vẫn là dấu +
// fast: muốn thấp thì được đánh nhanh hơn tối đa mấy phần
PB.TOUCH = { dink: [0.45, 0.25, 0.10], drop: [0.65, 0.35, 0.12], fast: 0.8 };
// Nút mạnh: chuột chỉ chọn hướng, bóng tự đi sâu tới z = to; ngắm chéo gắt thì rơi ngắn hơn, nhưng không ngắn hơn min
PB.DEEP = { to: -5.8, min: -4.4 };
PB.LOB = [-2.6, -4.2];     // nút khéo: ngắm sâu dần từ đây tới đây thì chuyển dần thành lob

// Điểm hút của vòng ngắm
PB.MAGNETS = [[-2.45, -5.8], [0, -5.8], [2.45, -5.8], [-2.35, -1.45], [0, -1.4], [2.35, -1.45]];
// Giao bóng trận đôi: điểm hút trong ô chéo, tính cho ô bên phải (ô trái thì lật dấu x)
PB.SERVE_MAGNETS = [[0.75, -5.5], [2.2, -5.5], [1.5, -3.9]];
PB.MAGNET = { r: 0.9, pull: 0.65 };

// run: quãng người chơi phải di chuyển để đón bóng [ít nhất, nhiều nhất] (mét, trước khi nhân PB.RULE.run)
PB.MODES = {
  doubles: { name: 'Đấu đôi 2v2', playerZ: 6.95 },
  single: { name: 'Đấu đơn 1v1', playerZ: 6.95 },
  match: { name: 'Đấu dink 1v1', playerZ: 2.6 },
  deep:  { name: 'Bóng sâu',   machineZ: -6.2, playerZ: 7.0,  run: [1.0, 3.0] },
  dink:  { name: 'Tập dink',   machineZ: -2.5, playerZ: 2.55, run: [0.5, 1.5] },
  fast:  { name: 'Bóng nhanh', machineZ: -6.2, playerZ: 7.2,  run: [0.3, 1.2] },
  high:  { name: 'Bóng bổng',  machineZ: -6.2, playerZ: 4.6,  run: [0.5, 2.5] },
  mix:   { name: 'Trộn lẫn',   machineZ: -6.2, playerZ: 6.0 }
};
PB.FEEDS = {
  deep:  { x: 2.7, z: [3.6, 6.2], v: [8, 10.5], spin: 20, m: .35 },
  fast:  { x: 2.5, z: [4.4, 6.2], v: [12, 15],  spin: 60, m: .15 },
  high:  { x: 2.4, z: [3.2, 5.8], T: [1.9, 2.2], spin: 0, m: 1 },
  short: { x: 2.5, z: [1.2, 2.6], v: [5.6, 6.8], spin: 0, m: .2 },
  dink:  { x: 2.6, z: [0.8, 1.5], deep: [1.6, 2.7], v: [3.6, 4.6], spin: 0, m: .15 }
};
PB.PACE = { slow: { name: 'Chậm', gap: 1.9 }, mid: { name: 'Vừa', gap: 1.1 }, fast: { name: 'Nhanh', gap: 0.45 } };

// Đấu dink 1v1 trên một làn giữa sân. halfW: nửa bề rộng làn (1.524 = nửa sân; 3.048 = cả sân)
// to: chơi tới mấy điểm; by: cách mấy điểm; swap: mấy điểm thì đổi người mở bóng; gap: nghỉ giữa hai pha (giây)
PB.MATCH = { halfW: 1.524, to: 11, by: 2, swap: 2, gap: 2.0, magnets: [[-1.05, -5.6], [0, -5.6], [1.05, -5.6], [-1.05, -1.35], [0, -1.35], [1.05, -1.35]] };

// Bóng trúng người: một khối trụ vô hình giống hệt nhau cho mọi nhân vật. Tai, sừng, đuôi, tay cầm vợt không tính.
// r: bán kính, h: chiều cao (mét); swing: vợt sắp chạm bóng trong khoảng này (giây) thì tính là tay cầm vợt, không phạt
PB.BODY = { on: true, r: 0.2, h: 1.5, swing: 0.08 };

// Đấu đôi. to, by: tới mấy điểm, cách mấy điểm; gap: nghỉ giữa hai pha
// back: đứng chờ ở cuối sân cách lưới bao nhiêu; net: đứng ở vạch bếp; half: mỗi người giữ tâm nửa sân mình cách giữa bao nhiêu; shift: dịch theo bóng
// drop: tỉ lệ cú thứ ba là drop (còn lại drive); mine: ưu tiên nhường bóng ở giữa cho người chơi (mét)
// claim: còn ít nhất bao nhiêu giây thì người chơi còn cướp được bóng của đồng đội
// both: cả hai đứng cách chỗ đánh không quá mức này (mét) là bóng chung, ai chạm trước người đó đánh
PB.TEAM = { to: 11, by: 2, gap: 2.0, back: 6.95, net: 2.55, half: 1.3, shift: 0.22, drop: 0.65, mine: 0.2, claim: 0.3, both: 0.9,
  ai: { speed: 0.08, attackY: 1.15, patience: 10 } };   // ai: thói quen của máy khác với trận 1v1 (xem PB.RIVAL)

// Bọc lót trong trận đôi. shift: bóng của đồng đội mà đi gần mình thì khép vào mấy mét; back: người kia đã nhận bóng thì lùi nửa bước
// wait: đồng đội đọc ý người chơi từ giây nào tới giây nào sau khi bóng rời vợt, quả gấp thì quyết sớm hơn
// far: chưa rõ ý thì chỉ vào thay khi phải chạy không quá từng này mét (đã đánh trượt thì không giới hạn)
// rush: chạy về phía điểm đánh bao lâu thì tính là lao vào bóng; here: đứng cách chỗ đánh chừng này là đang chờ sẵn
PB.COVER = { shift: 0.7, back: 0.4, wait: [0.45, 0.75], far: 1.5, rush: 0.15, here: 0.45 };

// Đấu đơn 1v1 cả sân: điểm, chỗ đứng cuối sân và lưới lấy ở PB.TEAM. Dưới đây là thói quen của máy khác với hai trận kia
// drop: tỉ lệ thả bóng vào bếp khi đứng xa lưới (còn lại drive); body: tỉ lệ đánh thẳng vào người, còn lại là chỗ trống
// look: xét mấy chỗ rồi chọn chỗ trống nhất, càng nhiều càng hiểm; run: tốc độ chạy tới / lùi của cả hai bên (m/s), nhanh hơn trận đôi vì một mình giữ cả sân
// lean: đọc ra thói quen thì đứng lệch bao nhiêu mét [ở lưới, ở cuối sân]
PB.SOLO = { drop: 0.45, body: 0.12, speed: 0.2, attackY: 1.0, patience: 8, away: 0.85, look: 3, edge: 0.6, react: [0.24, 0.45], run: [4.8, 3.6], lean: [0.7, 1.0] };

// Quay chậm trận đôi và trận đơn: cú ăn điểm nhanh hơn kmh, hoặc pha dài hơn touches lần chạm (chiếu last lần chạm cuối)
// wait: xem kết quả bao lâu rồi mới chiếu (giây); rateHit, rateLong: chiếu chậm còn mấy phần tốc độ
PB.REPLAY = { kmh: 85, touches: 20, last: 5, wait: 0.9, rateHit: 0.4, rateLong: 0.7 };

// Đối thủ: chạy, với, đứng vững, sai số, lỗi bếp đều theo đúng luật của người chơi. Độ khó chỉ chỉnh ở đây.
// react: phản xạ trễ [nhanh nhất, chậm nhất] (giây); home: đứng chờ cách lưới bao nhiêu
// attackY: bóng cao từ mức này thì tấn công; speedY, speed: bóng cao từ speedY thì có tỉ lệ speed sẽ tăng tốc
// early: tỉ lệ bắt sớm quả dink với tới được, earlyY: cao từ mức này mới bắt; fast: bóng nhanh hơn mức này (m/s) thì chỉ block
// counter: tỉ lệ đánh trả khi bị tấn công mà bóng cao; body: tỉ lệ tấn công thẳng vào người (còn lại là chỗ trống)
// away: tỉ lệ dink vào chỗ xa đối phương; edge: ngắm cách vạch dọc bao nhiêu mét; eye: ước lượng bóng ra ngoài sai cỡ bao nhiêu mét
// long: tỉ lệ dink sâu sát vạch bếp để ép đối phương (còn lại rơi ngắn)
// patience: sau từng này cú của máy trong một pha thì hết kiên nhẫn: tăng tốc nhiều gấp đôi, chịu cả quả sát mép lưới
// look: trận đôi xét mấy chỗ rồi chọn chỗ trống nhất
// raise: giơ vợt cao trước khi tấn công bao lâu (giây), để người chơi kịp thấy
PB.RIVAL = {
  react: [0.22, 0.42], home: 2.55, attackY: 0.9, speedY: 0.42, speed: 0.45, early: 0.7, earlyY: 0.5, long: 0.45, patience: 7, fast: 10,
  counter: 0.4, body: 0.5, away: 0.7, edge: 0.3, eye: 0.12, timing: 0.06, raise: 0.3, look: 12
};
