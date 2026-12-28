// Vòng lặp game: nhập liệu, người chơi, máy bắn bóng, giao diện.
PB.start = function () {
  const $ = id => document.getElementById(id), P = PB.PLAYER, C = PB.COURT, S = PB.shots, K = PB.keys, clamp = S.clamp, lerp = S.lerp;
  const G = PB.buildScene($('view')); const bodies = [null, null, null, null];   // 0 người chơi, 1 đồng đội, 2 và 3 bên kia lưới (1v1 chỉ dùng 0 và 2)
  const side2 = new THREE.Group(); side2.rotation.y = Math.PI; G.scene.add(side2);             // phía đối thủ: hệ trục xoay 180 độ
  const rival = PB.createRival(), RF = PB.match;
  const TEST = /[?&]test/.test(location.search);
  const opt = K.load('pickleball.opt2', { mode: 'deep', pace: 'mid', tips: false, sound: true, music: 50, log: true, me: 'chuot', mate: 'meo', ai: 'trau', foes: ['trau', 'rong'], court: 'dem', low: false });
  if (!PB.MODES[opt.mode]) opt.mode = 'doubles'; if (!PB.PACE[opt.pace]) opt.pace = 'mid';
  // Nhân vật và sân: chỉ là hình ảnh, không đổi luật chơi
  const nameOf = k => PB.CAST[k].name, AI = () => nameOf(opt.ai);
  const duo = () => opt.mode === 'doubles', solo = () => opt.mode === 'single', dbl = () => duo() || solo(), vs = () => opt.mode === 'match' || dbl();
  // dbl: trận cả sân, đôi hay đơn, chung một bộ luật giao bóng; duo: chỉ trận đôi
  function lineup() { return duo() ? [opt.me, opt.mate, opt.foes[0], opt.foes[1]] : [opt.me, null, opt.ai, null]; }
  // Đội máy trong trận đôi: bốc hai con bất kỳ, khác mình và đồng đội. all: bốc lại cả hai; không thì chỉ thay con bị trùng
  function pickFoes(all) {
    const f = Array.isArray(opt.foes) && !all ? opt.foes.slice(0, 2) : [], ok = k => PB.CAST[k] && k !== opt.me && k !== opt.mate;
    for (let i = 0; i < 2; i++) if (!ok(f[i]) || i && f[1] === f[0]) { const r = Object.keys(PB.CAST).filter(k => ok(k) && !f.includes(k)); f[i] = r[Math.floor(Math.random() * r.length)]; } opt.foes = f;
  }
  const who = i => i ? nameOf(lineup()[i]) : 'Bạn';
  function dress(force) {
    const all = Object.keys(PB.CAST); if (!PB.CAST[opt.me]) opt.me = 'chuot'; for (const k of ['mate', 'ai']) if (!PB.CAST[opt[k]] || opt[k] === opt.me) opt[k] = all.find(c => c !== opt.me && c !== opt.mate); if (!PB.COURTS[opt.court]) opt.court = 'dem'; pickFoes();
    G.setCourt(opt.court); PB.music.court(opt.court); G.setLow(!!opt.low);
    lineup().forEach((id, i) => {
      const old = bodies[i]; if (old && id && old.id === id && old.ink === G.ink && !force) return; if (old) old.remove();
      bodies[i] = id ? Object.assign(PB.createPlayer(i < 2 ? G.scene : side2, id, { ink: G.ink, inkW: i ? i < 2 ? 0.012 : 0.013 : 0.011 }), { ink: G.ink }) : null;
    });
  }
  const saveOpt = () => K.save('pickleball.opt2', opt), LV = () => PB.RULE;
  let cmp = K.load('pickleball.stat162', {});         // số liệu theo từng bài tập
  const setSound = () => { PB.audio.set(opt.sound); PB.music.volume(opt.sound ? clamp(+opt.music || 0, 0, 100) / 100 : 0); }; setSound();

  // vx, vz: vận tốc thật; still: số giây đã đứng vững; plant: đang ghì chân; step: nhịp bước
  const pl = { x: 0, z: 7, vx: 0, vz: 0, still: 0, plant: 0, step: 0 };
  let speed = 1, playing = false, started = false;
  let state = 'wait', timer = 1, path = null, t = 0, evI = 0, result = null, owner = 'machine', volleyWatch = 0;
  let gSide = 0, gY = 0.9, gN = null, gP = { x: 0, y: 0 }, gO = { x: 0, y: 0 }, focT = 9; const seen = [false, false, false];   // vòng lực: bên nào, cao bao nhiêu; vòng mờ nào đang hiện
  let shot = null, swing = null, pend = null, shotLog = null, burst = 0;   // shot: đang giữ phím { kind, src, held }
  let mouse = { x: 0, y: 0.2, on: false }, aim = { x: 0, z: -4.5 };
  const stat = { n: 0, ok: 0, streak: 0, perfect: 0 }, down = {}, B = { x: 0, y: -1, z: 0 };

  // Trận đấu. pts: [mình, máy]; first: ai mở bóng đầu ván (0 mình, 1 máy); shots: số cú của pha này
  const sq = PB.createSquad(pl), TM = PB.team, rp = PB.createReplay(G, bodies);     // trận đôi
  let clock = 0;
  const mt = { pts: [0, 0], first: 0, shots: 0, best: 0, serve: false, flip: null, lost: null, tiles: null, walk: 0, won: null };
  const mine = () => !dbl() || sq.recv === 0 || sq.shared;     // quả đang bay tới là của mình hay của đồng đội
  const HW = () => opt.mode === 'match' ? PB.MATCH.halfW : C.halfW, server = () => RF.serverOf(mt.pts[0], mt.pts[1], mt.first);

  /* ---------- Nhập liệu ---------- */
  const MODEKEY = { Digit1: 'deep', Digit2: 'dink', Digit3: 'fast', Digit4: 'high', Digit5: 'mix', Digit6: 'match', Digit7: 'doubles', Digit8: 'single' };
  let capture = null, eatClick = false;
  function captured(code) {
    const a = capture; capture = null; const err = code === 'Escape' ? null : K.set(a, code);
    $('keyMsg').textContent = err ? err + '. Hãy chọn phím khác.' : ''; syncKeys();
  }
  addEventListener('keydown', e => {
    if (capture) { e.preventDefault(); return captured(e.code); }
    if (e.metaKey || (e.ctrlKey && !/^Control/.test(e.code)) || (e.altKey && !/^Alt/.test(e.code))) return;
    if (playing && (/^(Space|Arrow|Tab)/.test(e.code) || K.action(e.code))) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Escape' && !$('start').hidden && page !== 'main') return view('main');
    if (e.code === 'Escape' || e.code === 'KeyP') return started && setPlay(!playing);
    if (playing && rp.on) return skip();
    if (!playing) { if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') begin(); return; }
    down[e.code] = true; const a = K.action(e.code); if (a === 'power' || a === 'touch') press(a, e.code);
    if (MODEKEY[e.code]) setMode(MODEKEY[e.code]);
    if (e.code === 'KeyT') setSpeed(speed === 1 ? 0.5 : speed + 0.25);
    if (e.code === 'KeyH') toggle('tips'); if (e.code === 'KeyM') toggle('sound'); if (e.code === 'KeyL') toggle('log');
  });
  addEventListener('keyup', e => { down[e.code] = false; release(e.code); });
  addEventListener('blur', letGo);
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / innerHeight * 2; mouse.on = true; });
  addEventListener('mousedown', e => { if (capture) { e.preventDefault(); e.stopPropagation(); eatClick = true; captured('Mouse' + e.button); setTimeout(() => { eatClick = false; }, 400); } }, true);
  addEventListener('click', e => { if (eatClick) { eatClick = false; e.preventDefault(); e.stopPropagation(); } }, true);
  // Bỏ qua đoạn chiếu lại: phím nào, nút chuột nào cũng được, vào pha mới ngay
  function skip() { rp.stop(); if (state === 'done') timer = 0; }
  $('replay').addEventListener('mousedown', e => { e.preventDefault(); if (playing && rp.on) skip(); });
  $('view').addEventListener('mousedown', e => { if (!playing) return; e.preventDefault(); if (rp.on) return skip(); const c = 'Mouse' + e.button, a = K.action(c); down[c] = true; if (a === 'power' || a === 'touch') press(a, c); });
  addEventListener('mouseup', e => { down['Mouse' + e.button] = false; release('Mouse' + e.button); });
  function letGo() { for (const k in down) down[k] = false; shot = null; }

  /* ---------- Đánh bóng ---------- */
  // Điểm vòng lực đang nhắm trong các điểm đánh được phía trước
  let was = -1;
  let tried = false, lit = null, litAt = -1;                       // tried: quả này đã volley hụt; lit: điểm volley đang bật sáng
  // Đang giữ phím là đang lấy lực cho quả sau nảy, nên bỏ qua điểm volley
  const list = (kind, hold) => !mine() ? [] : S.chances(path, pl, kind, t).filter(c => { c.wide = !!path.attack; return !c.volley || !(tried || path.mustBounce || hold && !path.attack); });
  // Chữ Volley đã sáng thì giữ nguyên tới lúc bóng qua, miễn là còn trong tầm với
  let endN = -1; const endOf = all => S.lastOf(all, t, endN);
  const pick = all => { const v = lit && !tried && all[0]; return v && v.volley && t <= v.t + PB.VOLLEY.grace && S.stance(v, pl).zone !== 'out' ? v : S.focus(all, t, was, endOf(all)); };
  const best = (kind, hold) => pick(list(kind, hold === undefined ? !!shot : hold));
  const busy = () => !!swing && !swing.free;
  // Giữ phím để đưa vợt ra sau và lấy lực, thả là vung
  function press(kind, src) {
    if (state === 'over') return newGame();
    if (state === 'serve') { if (mt.walk > 0 || pend) return; if (dbl()) shot = { kind: 'serve', src, held: 0 }; else if (kind === 'power') say('Bạn mở bóng', 'Dùng ' + K.name(K.map.touch).toLowerCase() + ', ngắm vào bếp bên kia', ''); else shot = { kind, src, held: 0 }; return; }
    if (pend || busy()) return;
    if (state === 'incoming' && !mine()) return grab(kind, src);
    if (lit && state === 'incoming' && playing) return volley(lit, '', kind);
    const v = state === 'incoming' && path ? best(guess(), false) : null, wait = v && v.volley && S.stance(v, pl).zone !== 'out' ? v.t - t - PB.VOLLEY.show : -1;
    shot = { kind, src, held: 0, early: wait > 0 && wait <= PB.VOLLEY.early };   // early: bấm ngay trước khi chữ Volley hiện
  }
  // Bóng của đồng đội mà mình bấm phím: giành lấy nếu còn kịp. Lần bấm này chưa tính là đánh, trừ khi giữ tiếp để lấy lực
  function grab(kind, src) {
    if (!path || !playing) return; const c = S.chances(path, pl, kind, t).find(c => !(c.volley && path.mustBounce) && c.lack <= 0.15 && c.t - t >= PB.TEAM.claim); if (!c) return;
    sq.claim(); pl.still = 0; was = endN = -1; tried = missed = false; lit = null; litAt = -1; bubble('Của tôi!', 0); shot = { kind, src, held: 0, grab: true };
  }
  // Volley: nút mạnh luôn căng, nút khéo thì ngắm vào bếp là hãm, ngắm sâu là đẩy nhẹ hơn
  const deepAim = c => {                                    // nút mạnh: giữ hướng từ bóng tới dấu +, độ sâu game tự lấy
    const D = PB.DEEP, m = HW() - 0.3, sx = (aim.x - c.x) / (c.z - aim.z); let z = D.to, x = c.x + sx * (c.z - z);
    if (Math.abs(x) > m) { z = Math.max(z, Math.min(D.min, c.z - (Math.sign(x) * m - c.x) / sx)); x = clamp(c.x + sx * (c.z - z), -m, m); } return { x, z };
  };
  const aimFor = (h, c) => (h.btn || h.kind) === 'power' ? deepAim(c) : aim;
  const volPow = (kind, c, to) => { if (kind === 'touch') return 1; const a = path.at(c.t), b = path.at(c.t + 0.02); return S.volleyPower(c, to, S.stance(c, pl), running(), Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.02); };
  // Bấm là đánh. Hụt thì mất thăng bằng tới hết quả này
  function volley(c, miss, btn) {
    const kind = btn === 'power' ? btn : guess(), plan = miss ? { miss } : S.planVolley(path, t, pl, c); lit = null; shot = null;
    swing = { phase: 'swing', kind, t: 0, side: plan.side || (c.x >= pl.x - 0.08 ? 1 : -1), p: plan.p || null, smash: c.y > 1.55 && kind === 'power', wind: 0.1, dur: plan.t ? Math.max(0.03, plan.t - t) : 0.08, free: !plan.t };
    if (plan.t) { plan.p.t = plan.t; pend = { plan, kind, btn, z: volPow(kind, plan.p, aimFor({ btn }, plan.p)), react: t - litAt }; return; }
    tried = missed = true; pl.still = 0; pl.vx *= 0.3; pl.vz *= 0.3; say('Volley hụt', plan.miss, 'bad');
  }
  function release(src) {
    if (!shot || (src !== true && shot.src !== src)) return;
    const s = shot; shot = null; if (state === 'serve' && playing) return serveBall(s); if (state !== 'incoming' || !playing) return;
    if (!mine() || s.grab && s.held < PB.VOLLEY.tap) return;
    if (path.attack && t < path.bounceT(1)) { if (lit) volley(lit, '', s.kind); return; }   // đang giữ phím thì bị tấn công: thả phím cũng tính là đỡ
    if (s.early && s.held < PB.VOLLEY.tap && !tried) { const v = best(guess(), false); if (v && v.volley) return volley(v, 'Bấm trước khi hiện chữ Volley', s.kind); }   // nháy cầu may
    const plan = S.planSwing(path, t, pl, s.kind, LV(), best(s.kind, true)), c = plan.miss && best(guess(), false);
    if (c && c.volley && t < c.t) return;               // thả sớm khi bóng còn chưa tới điểm volley: rút tay về, chưa tính là vung
    commit(s, plan);
  }
  // Đang ngắm sâu hay ngắm bếp: dùng để vẽ elip khi chưa bấm nút nào
  const guess = () => aim.z < -3.2 ? 'power' : 'touch';
  const running = () => clamp((Math.hypot(pl.vx, pl.vz) - PB.PREP.still) / (P.speed - PB.PREP.still), 0, 1);
  const body4 = z => ({ prep: Math.min(tried ? PB.VOLLEY.shake : 1, S.prepOf(pl.still, LV())), run: running(), z, lv: LV() });

  /* ---------- Giao diện ---------- */
  function say(a, b, cls) { $('msg').className = 'show ' + (cls || ''); $('msgA').textContent = a; $('msgB').textContent = b || ''; }
  function showStat() { $('sIn').textContent = stat.ok + '/' + stat.n; $('sPct').textContent = stat.n ? Math.round(stat.ok / stat.n * 100) + '%' : '–'; $('sStreak').textContent = stat.streak; $('sBest').textContent = stat.perfect; }
  // plus: quả này có cộng chuỗi không (quả nhẹ vào sân thì giữ nguyên chuỗi)
  function score(ok, plus, why) {
    stat.n++; if (ok) { stat.ok++; if (plus) stat.streak++; } else stat.streak = 0;
    const L = shotLog, full = ok && L && L.every(Boolean); if (full) stat.perfect++; showStat();
    const c = cmp[opt.mode] || (cmp[opt.mode] = { n: 0, ok: 0, full: 0, hit: 0, t: [0, 0, 0, 0], miss: {} });
    c.n++; c.ok += ok ? 1 : 0; c.full += full ? 1 : 0; if (L) { c.hit++; L.forEach((v, i) => { c.t[i] += v ? 1 : 0; }); } else if (why) c.miss[why] = (c.miss[why] || 0) + 1;
    shotLog = null; K.save('pickleball.stat162', cmp); return full;
  }
  // Bốn ô sau mỗi quả: true đạt, false hỏng, null không tính
  const TILES = ['Chân', 'Đứng vững', 'Nhịp', 'Lực'];
  function tiles(list, foot) {
    const el = $('shot'); el.textContent = ''; const box = document.createElement('div'); box.className = 'tiles';
    list.forEach(([ok, note], i) => { const d = document.createElement('div'), b = document.createElement('b'), n = document.createElement('span'); d.className = ok === null ? 'na' : ok ? 'ok' : 'no'; b.textContent = (ok === null ? '– ' : ok ? '✓ ' : '✗ ') + TILES[i]; n.textContent = note; d.append(b, n); box.appendChild(d); });
    el.appendChild(box); if (foot) { const f = document.createElement('p'); f.textContent = foot; el.appendChild(f); }
  }
  const num = (v, d) => v.toFixed(d).replace('.', ',');
  function showCmp() {
    const el = $('cmp'); el.textContent = '';
    const row = (tag, a) => { const tr = document.createElement('tr'); for (const v of a) { const c = document.createElement(tag); c.textContent = v; tr.appendChild(c); } el.appendChild(tr); };
    row('th', ['Bài tập', 'Quả', 'Vào', 'Hoàn hảo'].concat(TILES));
    const miss = {};
    for (const k in PB.MODES) {
      if (!isDrill(k)) continue; const c = cmp[k], pc = (v, m) => m ? Math.round(v / m * 100) + '%' : '–'; if (c) for (const w in c.miss) miss[w] = (miss[w] || 0) + c.miss[w];
      row('td', [PB.MODES[k].name].concat(c ? [c.n, pc(c.ok, c.n), pc(c.full, c.n)].concat(c.t.map(v => pc(v, c.hit))) : ['0', '–', '–', '–', '–', '–', '–']));
    }
    const m = Object.entries(miss).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v); $('missNote').textContent = m.length ? 'Không chạm được bóng: ' + m.join(', ') + '.' : '';
  }
  // Bảng tốc độ kiểu chat ở góc phải dưới: i là người đánh, r từ PB.shots.launch
  let hard = [[0, 0], [0, 0]];                             // tổng km/h và số cú mạnh: [bạn, máy]
  function logShot(i, r, kind, band = '') {
    const v = Math.round(r.speed * 3.6), box = $('logs'), d = document.createElement('div'), n = document.createElement('b'), s = document.createElement('span'), k = document.createElement('i');
    d.className = i < 2 ? 'us' : 'them'; n.textContent = who(i); s.textContent = r.name + band; k.textContent = v + ' km/h'; d.append(n, s, k); box.append(d); while (box.children.length > 8) box.firstChild.remove();
    if (kind === 'power' && i !== 1) { const h = hard[i ? 1 : 0]; h[0] += v; h[1]++; } showHard();
  }
  function showHard() { const f = h => h[1] ? Math.round(h[0] / h[1]) : '–'; $('logAvg').textContent = 'Cú mạnh trung bình: bạn ' + f(hard[0]) + (vs() ? ' · máy ' + f(hard[1]) : '') + (duo() ? '. Đồng đội vào thay ' + sq.cov.take + ', cứu ' + sq.cov.save : ''); }
  function clearLog() { hard = [[0, 0], [0, 0]]; sq.cov.take = sq.cov.save = 0; $('logs').textContent = ''; showHard(); }
  const isDrill = k => !!PB.MODES[k] && !!PB.MODES[k].machineZ || k === 'mix'; let page = 'main';
  const syncs = [];
  function group(id, items, get, set) {
    const el = $(id); for (const [k, n] of items) { const b = document.createElement('button'); b.textContent = n; b.dataset.k = k; b.onclick = () => set(k); el.appendChild(b); }
    syncs.push(() => el.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === String(get()))));
  }
  const sync = () => {
    syncs.forEach(f => f()); for (const k of ['tips', 'sound', 'log', 'low']) $('o_' + k).setAttribute('aria-pressed', !!opt[k]); $('log').hidden = !opt.log;
    for (const [id, on] of [['boxMate', duo()], ['boxAi', opt.mode === 'single' || opt.mode === 'match'], ['drills', isDrill(opt.mode)], ['ruleD', duo()], ['ruleS', solo()], ['rule1', opt.mode === 'match']]) $(id).hidden = !on;
    $('picks').classList.toggle('two2', isDrill(opt.mode)); $('now').textContent = PB.MODES[opt.mode].name + (speed < 1 ? ' · ' + speed * 100 + '%' : '');
  };
  const names = o => Object.entries(o).map(([k, v]) => [k, v.name]);
  // Thẻ có hình: chọn nhân vật, sân
  function cards(id, items, get, set, dir) {
    const el = $(id); for (const [k, n] of items) { const b = document.createElement('button'), i = document.createElement('img'), s = document.createElement('span'); i.src = 'img/' + dir + k + (dir ? '.jpg' : '.png'); i.alt = ''; s.textContent = n; b.append(i, s); b.dataset.k = k; b.onclick = () => { set(k); saveOpt(); dress(); sync(); if (vs()) { showBoard(); if ((state === 'cue' || state === 'serve') && !mt.shots) announce(); } }; el.appendChild(b); }
    syncs.push(() => el.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === get())));
  }
  // Không ai trùng nhân vật với mình: chọn trùng thì đổi chỗ
  const choose = (a, b) => k => { for (const o of b) if (opt[o] === k) opt[o] = opt[a]; opt[a] = k; };
  cards('pickMe', names(PB.CAST), () => opt.me, choose('me', ['mate', 'ai']), ''); cards('pickMate', names(PB.CAST), () => opt.mate, choose('mate', ['me']), ''); cards('pickAi', names(PB.CAST), () => opt.ai, choose('ai', ['me']), ''); cards('pickCourt', names(PB.COURTS), () => opt.court, k => { opt.court = k; }, 'san_');
  group('mains', [['doubles', 'Đấu đôi 2v2'], ['single', 'Đấu đơn 1v1'], ['match', 'Đấu dink 1v1'], ['drill', 'Tập với máy']], () => isDrill(opt.mode) ? 'drill' : opt.mode, k => setMode(k === 'drill' ? isDrill(opt.drill) ? opt.drill : 'deep' : k));
  group('modes', names(PB.MODES).filter(([k]) => isDrill(k)), () => opt.mode, setMode);
  // Ba trang của bảng Tùy chọn: chính, hướng dẫn, phím
  function view(k) { page = k; for (const id of ['main', 'guide', 'keyPage']) $(id).hidden = id !== k; $('back').hidden = k === 'main'; $('bGuide').hidden = $('bKeys').hidden = $('bFb').hidden = k !== 'main'; capture = null; $('start').scrollTop = 0; }
  $('bFb').onclick = () => open('https://www.facebook.com/share/v/1cduSxL9v5/', '_blank', 'noopener'); $('bGuide').onclick = () => view('guide'); $('bKeys').onclick = () => { syncKeys(); view('keyPage'); }; $('back').onclick = () => view('main');
  group('paces', names(PB.PACE), () => opt.pace, k => { opt.pace = k; saveOpt(); sync(); });
  group('speeds', [['0.5', '50%'], ['0.75', '75%'], ['1', '100%']], () => speed, k => setSpeed(+k));
  function setSpeed(v) { speed = v; sync(); }
  function toggle(k) { opt[k] = !opt[k]; if (k === 'sound') setSound(); if (k === 'low') G.setLow(opt.low); saveOpt(); sync(); }
  for (const k of ['tips', 'sound', 'log', 'low']) $('o_' + k).onclick = () => toggle(k);
  function syncKeys() {
    const el = $('keys'); el.textContent = '';
    for (const a in K.LABEL) { const b = document.createElement('button'), s = document.createElement('span'); s.textContent = K.LABEL[a]; const v = document.createElement('b'); v.textContent = capture === a ? 'Bấm phím…' : K.name(K.map[a]); b.append(s, v); b.classList.toggle('wait', capture === a); b.onclick = () => { capture = a; $('keyMsg').textContent = 'Bấm phím hoặc nút chuột mới, Esc để thôi.'; syncKeys(); b.blur(); }; el.appendChild(b); }
    $('kP').textContent = K.name(K.map.power); $('kT').textContent = K.name(K.map.touch); $('kM').textContent = ['up', 'left', 'down', 'right'].map(a => K.name(K.map[a])).join(' ');
  }
  $('keyReset').onclick = () => { K.reset(); capture = null; $('keyMsg').textContent = 'Đã về phím mặc định.'; syncKeys(); };
  $('bReset').onclick = () => { stat.n = stat.ok = stat.streak = stat.perfect = 0; showStat(); cmp = {}; K.save('pickleball.stat162', cmp); showCmp(); };
  $('bMenu').onclick = () => setPlay(false); $('go').onclick = begin;
  const RUN = [P.speed, P.speedBack];
  function setMode(k) { opt.mode = k; [P.speed, P.speedBack] = solo() ? PB.SOLO.run : RUN; if (isDrill(k)) opt.drill = k; saveOpt(); sync(); if (rp.on) rp.stop(); rp.clear(); dress(); mt.won = null; callT = 9; $('stats').hidden = vs(); $('board').hidden = !vs(); side2.visible = vs(); G.court(k === 'match' ? 'lane' : dbl() ? 'full' : 'drill'); rival.stop(); sq.stop(); clearLog(); if (vs()) return newGame(); pl.x = 0; pl.z = PB.MODES[k].playerZ; pl.vx = pl.vz = pl.plant = 0; resetBall(1.2); }
  const showVol = () => { $('volN').textContent = +$('vol').value ? $('vol').value + '%' : 'Tắt'; }; $('vol').value = opt.music; showVol();
  $('vol').oninput = () => { opt.music = +$('vol').value; PB.audio.unlock(); setSound(); showVol(); }; $('vol').onchange = saveOpt;
  function setPlay(v) { playing = v; view('main'); letGo(); capture = null; syncKeys(); showCmp(); $('keyMsg').textContent = ''; $('start').hidden = v; $('go').textContent = started ? 'Chơi tiếp' : 'Bắt đầu'; if (document.activeElement) document.activeElement.blur(); }
  function begin() { PB.audio.unlock(); started = true; setPlay(true); if (PB.tally) PB.tally(opt.mode); }

  /* ---------- Máy bắn & lượt bóng ---------- */
  function resetBall(w) { state = 'wait'; timer = w; path = null; pend = shot = result = swing = shotLog = lit = null; tried = false; volleyWatch = 0; G.mark.visible = false; $('msg').className = ''; $('shot').textContent = ''; }
  function fire() {
    path = S.feed(opt.mode, { x: 0, y: 0.62, z: PB.MODES[opt.mode].machineZ + 0.52 }, pl, LV()); t = 0; evI = 0; owner = 'machine'; state = 'incoming'; result = null; shotLog = null;
    pl.still = 0; was = endN = -1; tried = false; lit = null; litAt = -1; if (shot) shot.held = 0;
    G.mark.visible = false; $('msg').className = ''; $('shot').textContent = ''; PB.audio.fire();
  }
  function finish(ok, a, b, plus) { if (dbl()) return endRally(ok ? 0 : 1, a, b); if (vs()) return endPoint(ok, a, b); state = 'done'; timer = PB.PACE[opt.pace].gap; shot = null; const full = score(ok, plus !== false, b); say(full ? 'Hoàn hảo!' : a, b, full ? 'full' : ok ? 'ok' : 'bad'); full ? PB.audio.perfect() : ok ? PB.audio.good() : PB.audio.bad(); if (full) burst = 0.7; }

  /* ---------- Trận đấu dink 1v1 ---------- */
  const tile2 = (list, foot) => { if (vs()) mt.tiles = [list, foot]; else tiles(list, foot); };   // trong trận chỉ hiện ô kết quả khi pha bóng đã xong
  function showBoard() {
    const d = dbl(), p = d ? sq.score.pts : mt.pts, s = d ? sq.score.team : server(), L = lineup().map(k => k && nameOf(k)), two = duo(), n = mt.shots ? mt.shots + ' cú' : '';
    $('nMe').textContent = two ? L[0] + ' + ' + L[1] : L[0]; $('nAi').textContent = two ? L[2] + ' + ' + L[3] : L[2]; $('pMe').textContent = p[0]; $('pAi').textContent = p[1];
    $('rMe').classList.toggle('srv', s === 0); $('rAi').classList.toggle('srv', s === 1); $('rally').textContent = two ? 'Lượt giao ' + sq.score.num + (n && ' · ' + n) : n;
  }
  function newGame() {
    clearLog(); mt.best = 0; pl.vx = pl.vz = pl.plant = 0; if (dbl()) { if (state === 'over' && duo()) { pickFoes(true); saveOpt(); dress(); } sq.begin(Math.random() < 0.5 ? 0 : 1, solo()); return nextRally(); }
    mt.pts = [0, 0]; mt.first = Math.random() < 0.5 ? 0 : 1; rival.stop(); rival.pl.x = 0; rival.pl.z = PB.RIVAL.home; pl.x = 0; pl.z = PB.MODES.match.playerZ; nextPoint();
  }
  // Báo ai giao, ai đỡ
  function announce() {
    const hold = 'Giữ ' + K.name(K.map[dbl() ? 'power' : 'touch']).toLowerCase() + ' rồi thả, ngắm vào ';
    if (!dbl()) return state === 'serve' ? say('Bạn mở bóng', hold + 'bếp bên kia', '') : say(AI() + ' mở bóng', 'Để bóng nảy rồi hãy đánh', '');
    const s = sq.score, o = TM.receiverOf(s), call = s.pts[s.team] + ' – ' + s.pts[1 - s.team] + (s.solo ? '' : ' – ' + s.num);
    say(who(s.srv) + ' giao bóng: ' + call, state === 'serve' ? hold + 'ô vàng chéo sân' : o === 0 ? 'Bạn đỡ giao, để bóng nảy rồi hãy đánh' : o === 1 ? who(1) + ' đỡ giao, bạn đứng ở vạch bếp' : 'Bạn đứng cuối sân, để cú trả giao nảy rồi hãy đánh', '');
  }
  // Về chỗ rồi mở bóng
  function nextPoint() {
    resetBall(0); rival.stop(); mt.shots = 0; mt.lost = mt.tiles = mt.won = null; mt.walk = 2.5; state = server() ? 'cue' : 'serve'; timer = 0.9; showBoard();
    announce();
  }
  const servePt = () => ({ x: pl.x + P.side, y: 0.75, z: pl.z - P.front, t: -9, volley: false });
  function serveBall(s) {
    const p = servePt(), kind = dbl() ? 'serve' : 'touch'; $('msg').className = ''; pl.still = 1;
    swing = { phase: 'swing', kind: 'touch', t: 0, side: 1, p, smash: false, wind: 0.3, dur: 0.12 };
    pend = { plan: { p, st: { zone: 'good', stretch: 0, jam: 0 }, dt: 0, side: 1, volley: false }, kind, z: S.zoneOf(s.held), serve: true, wait: 0.12 };
  }
  // Bóng từ máy bay sang: bắt đầu lượt của người chơi
  function incoming(r, serve) {
    path = PB.physics.flip(r.path); path.attack = r.kind === 'power'; path.mustBounce = serve; t = 0; evI = 0; owner = 'machine'; state = 'incoming'; mt.serve = serve; mt.shots++;
    pl.still = 0; was = endN = -1; tried = false; lit = null; litAt = -1; focT = 9; if (shot) shot.held = 0; showBoard();
    mt.rival = r; logShot(2, r, r.kind);
    PB.audio.hit(r.kind === 'power' ? 0.8 : 0.1);
  }
  // me: người chơi có thắng pha này không
  function endPoint(me, a, b) {
    state = 'done'; timer = PB.MATCH.gap; shot = pend = lit = result = null; volleyWatch = 0; rival.stop(); mt.won = me; mt.pts[me ? 0 : 1]++; mt.best = Math.max(mt.best, mt.shots); showBoard();
    if (mt.tiles) tiles(mt.tiles[0], mt.tiles[1]);
    if (RF.over(mt.pts[0], mt.pts[1])) { state = 'over'; say((me ? 'Bạn thắng ' : AI() + ' thắng ') + mt.pts[0] + ' – ' + mt.pts[1], 'Pha dài nhất ' + mt.best + ' cú. Bấm chuột để chơi ván mới', me ? 'full' : 'bad'); me ? PB.audio.perfect() : PB.audio.bad(); return; }
    say(a, b, me ? 'ok' : 'bad'); me ? PB.audio.good() : PB.audio.bad();
  }
  // Bóng chạm người: người đó mất điểm, bóng văng ra
  let missed = false;                                       // vừa vung trượt quả này: đồng đội được quyền cứu
  let hurt = { who: null, t: 9 };
  function bodyHit(i, b, v) {
    const me = i < 2, at = dbl() ? sq.world(i) : me ? pl : { x: -rival.pl.x };
    hurt = { who: i, t: 0 }; PB.audio.thud(); bopAt = { x: b.x, y: b.y, z: b.z };
    path = PB.physics.simulate({ x: b.x, y: b.y, z: b.z, vx: v.x * 0.15 + (b.x - at.x) * 5, vy: 1.7, vz: -v.z * 0.2 }, 3); t = 0; evI = 0;
    if (dbl()) return endRally(me ? 1 : 0, 'Trúng người!', i ? 'Bóng chạm ' + who(i) : 'Bóng chạm người thì thua pha đó');
    endPoint(!me, 'Trúng người!', me ? 'Bóng chạm người thì mất điểm' : AI() + ' không tránh kịp');
  }
  let bopAt = null;

  /* ---------- Trận đôi 2v2 và trận đơn 1v1 ---------- */
  let callT = 9, callI = 1; const bubble = (text, i) => { $('call').textContent = text; callT = 0; callI = i; };
  function nextRally() {
    rp.clear(); resetBall(0); mt.shots = 0; mt.lost = mt.tiles = mt.won = null; mt.walk = 4; sq.setup(); state = sq.score.srv === 0 ? 'serve' : 'cue'; timer = 0.8; showBoard(); announce();
    const side = state === 'serve' ? -TM.sideOf(sq.score, 0) : 0; G.box(side); G.magnets(side ? PB.SERVE_MAGNETS.map(q => [q[0] * side, q[1]]) : PB.MAGNETS); if (side) { aim.x = side * 1.5; aim.z = -5; }
  }
  // Người i vừa đánh bóng đi. r: kết quả từ PB.shots.launch, trong hệ trục đội người đó
  function fly(i, r) {
    const f = PB.physics.flip(r.path), must = sq.fly(i, f, r.kind), them = i > 1; rp.hit(clock, r.kind === 'power'); mt.shots++; mt.rival = r; if (mt.shots === 1) { G.box(0); G.magnets(PB.MAGNETS); $('msg').className = ''; }
    missed = false; path = them ? f : r.path; t = 0; evI = 0; state = them ? 'incoming' : 'returned'; owner = them ? 'machine' : i ? 'mate' : 'player'; if (i) { logShot(i, r, r.kind); pend = shot = lit = null; mt.lost = mt.tiles = null; PB.audio.hit(r.kind === 'power' ? 0.8 : r.kind === 'serve' ? 0.4 : 0.1); }
    if (them) {
      path.attack = r.kind === 'power'; path.mustBounce = must; pl.still = 0; was = endN = -1; tried = false; lit = null; litAt = -1; focT = 9; $('msg').className = '';
      if (!mine()) { shot = null; if (S.chances(path, pl, 'touch', 0).some(c => c.lack <= 0.3 && !(c.volley && must))) bubble('Để tôi!', 1); } else if (shot) shot.held = 0;
    }
    showBoard();
  }
  // w: đội thắng pha. why: lý do; head: thay cho câu đầu
  function endRally(w, head, why) {
    rp.judge(TM.teamOf(sq.hit) === w ? Math.round(mt.rival.speed * 3.6) : 0); const s = sq.score, ev = TM.next(s, w); state = 'done'; timer = PB.TEAM.gap; shot = pend = lit = result = null; volleyWatch = 0; sq.stop(); G.box(0); mt.won = w === 0; mt.best = Math.max(mt.best, mt.shots); showBoard();
    if (mt.tiles) tiles(mt.tiles[0], mt.tiles[1]); const cls = w ? 'bad' : 'ok', sound = () => w ? PB.audio.bad() : PB.audio.good();
    if (TM.over(s)) { state = 'over'; say((s.solo ? w ? AI() : 'Bạn' : w ? 'Đội máy' : 'Đội bạn') + ' thắng ' + s.pts[w] + ' – ' + s.pts[1 - w], 'Pha dài nhất ' + mt.best + ' cú. Bấm chuột để chơi ván mới', w ? 'bad' : 'full'); return w ? PB.audio.bad() : PB.audio.perfect(); }
    const next = ev === 'point' ? '' : ev === 'second' ? 'Còn lượt giao của ' + (s.srv ? who(s.srv) : 'bạn') : 'Đổi giao: ' + (s.solo ? w ? AI() + ' giao' : 'bạn giao' : w ? 'đội máy giao' : 'đội bạn giao');
    say(head || (ev === 'point' ? w ? 'Mất điểm' : 'Điểm!' : w ? ev === 'second' ? 'Mất lượt giao' : 'Đổi giao' : ev === 'second' ? 'Thắng pha!' : 'Giành quyền giao!'), why + (next && '. ' + next), cls); sound();
  }
  function bounceD(e) {
    const them = state === 'returned', o = RF.onBounce(them ? Object.assign({}, e, { x: -e.x, z: -e.z }) : e, false, { halfW: C.halfW, box: sq.box }); if (!o) return;
    G.mark.visible = true; G.mark.position.set(e.x, 0.018, e.z); G.mark.material.color.set(o.hitter ? 0xb8ff5a : 0xff5a4d);
    const h = sq.hit, L = mt.lost, ht = TM.teamOf(h);
    if (o.hitter) return endRally(ht, '', sq.recv ? who(sq.recv) + ' không đỡ được' : shot ? 'Giữ phím mà chưa thả để đánh' : tried ? 'Volley hụt' : $('msg').className === 'show bad' ? $('msgB').textContent : o.why);
    endRally(1 - ht, '', h ? who(h) + ' đánh hỏng: ' + o.why.toLowerCase() : o.why + (L && L.r.could < 0 ? ', bóng thấp so với lực này' : L && L.r.cause ? ', do ' + L.r.cause : ''));
  }
  // Một nhịp của ba máy; trả về true nếu bóng vừa đổi hướng hoặc pha bóng vừa xong
  function stepD(dt) {
    const live = !!path && (state === 'incoming' || state === 'returned'), set = state === 'serve' || state === 'cue';
    const o = sq.step(dt, live ? t + dt : -1, live ? path.at(t + dt).x : 0, live ? 'live' : set ? 'set' : 'rest', !!pend && pend.plan.t <= t + dt, { hold: !!shot || !!pend, missed });
    if (sq.said) { bubble(sq.said === 'save' ? 'Để tôi cứu!' : 'Để tôi!', 1); shot = lit = null; was = endN = -1; if (missed) $('msg').className = ''; showHard(); }
    if (live && o) { if (o.foul) endRally(1 - TM.teamOf(o.i), 'Lỗi bếp', who(o.i) + ' volley khi chân còn trong bếp'); else fly(o.i, o.r); return true; }
    if (state === 'done') { timer -= dt; if (timer <= 0) { nextRally(); return true; } }
    else if (set && mt.walk > 0) { mt.walk -= dt; if (sq.ready()) mt.walk = 0; }
    else if (state === 'cue') { timer -= dt; if (timer <= 0) { fly(sq.score.srv, sq.serve()); return true; } }
    return false;
  }
  // Ai bị bóng chạm: xét cả hai người bên đỡ. Bóng chạm đồng đội của người vừa đánh thì bỏ qua
  function bodyD(a, b, dt) {
    const k = state === 'incoming' ? 0 : 2;
    for (const i of [k, k + 1]) { const at = i ? sq.R[i].plan ? sq.R[i].plan.t : null : pend ? pend.plan.t : null; if (!(at !== null && at - t < PB.BODY.swing) && RF.hitBody(a, b, sq.world(i))) { bodyHit(i, b, { x: (b.x - a.x) / dt, z: (b.z - a.z) / dt }); return true; } }
    return false;
  }

  function onBounce(e) {
    const mine = state === 'returned', o = RF.onBounce(mine ? Object.assign({}, e, { x: -e.x, z: -e.z }) : e, mt.serve); if (!o) return;
    G.mark.visible = true; G.mark.position.set(e.x, 0.018, e.z); G.mark.material.color.set(o.hitter ? 0xb8ff5a : 0xff5a4d); const L = mt.lost;
    if (mine) endPoint(o.hitter, o.hitter ? 'Điểm!' : o.why, o.hitter ? AI() + ' không đỡ được' : L && L.r.could < 0 ? 'Bóng thấp so với lực này' : L && L.r.cause ? 'Do ' + L.r.cause : L && L.h.kind === 'power' ? 'Đánh mạnh thì ít chỗ sai' : 'Ngắm sát quá');
    else endPoint(!o.hitter, o.hitter ? 'Mất điểm' : 'Điểm!', o.hitter ? (shot ? 'Giữ phím mà chưa thả để đánh' : tried ? 'Volley hụt' : $('msg').className === 'show bad' ? $('msgB').textContent : o.why) : AI() + ' đánh hỏng: ' + o.why.toLowerCase());
  }

  // Lý do bỏ lỡ: quên thả phím, vung hụt trước đó, hay không kịp
  const missWhy = d => shot ? 'Giữ phím mà chưa thả để đánh' : $('msg').className ? $('msgB').textContent : d;
  function commit(s, plan) {
    swing = { phase: 'swing', kind: s.kind, t: 0, side: plan.side || 1, p: plan.p || null, smash: !!plan.p && plan.p.y > 1.55 && s.kind === 'power', wind: S.zoneOf(s.held) / 2, dur: plan.t ? Math.max(0.03, plan.t - t) : 0.12 };
    if (plan.t) pend = { plan, kind: s.kind, z: S.zoneOf(s.held) }; else { missed = true; say('Đánh hụt', plan.miss, 'bad'); const tm = /Thả/.test(plan.miss); tile2([[tm ? null : false, tm ? '' : 'ngoài tầm'], [null, ''], [tm ? false : null, tm ? plan.miss.replace('Thả ', '') : ''], [null, '']]); }
  }
  function contact() {
    const h = pend; pend = null;
    if (h.plan.tap) h.plan.st = S.stance(h.plan.p, pl);   // volley bấm sớm rồi còn nhích chân: chấm theo chỗ đứng lúc chạm bóng
    if (h.plan.tap && Math.hypot(h.plan.p.x - pl.x, h.plan.p.z - (pl.z - 0.2)) > P.lateReach) { tried = missed = true; pl.still = 0; say('Volley hụt', 'Chạy khỏi tầm bóng', 'bad'); return; }
    const to = aimFor(h, h.plan.p); if (h.btn) { h.z = volPow(h.kind, h.plan.p, to); if (h.btn === 'touch') h.plan.p.ease = PB.VOLLEY.soft; }   // lực volley chấm theo chỗ đứng lúc chạm bóng
    const s = body4(h.z), still = pl.still, r = S.launch(h.plan, h.kind, { x: to.x, z: to.z }, s); h.z = Math.round(h.z); logShot(0, r, h.kind, h.btn ? '' : ' · ' + PB.POWER.names[h.z]);
    path = r.path; t = 0; evI = 0; owner = 'player'; state = 'returned'; result = vs() ? null : Object.assign(S.judge(path), { r, h });
    if (dbl()) { mt.lost = { r, h }; r.kind = h.kind; fly(0, r); }
    else if (vs()) { mt.serve = !!h.serve; mt.shots++; mt.lost = { r, h }; $('msg').className = ''; showBoard(); rival.receive(PB.physics.flip(path), mt.serve); }
    const cl = path.clearance, dt = h.plan.dt, neatKind = h.kind === 'serve' || h.kind === 'touch' && r.q.lob < 0.5, tooHard = r.could < 0.05;
    const list = [
      [h.plan.st.zone === 'good', h.plan.st.zone === 'good' ? 'đúng chỗ' : h.plan.st.why],
      [s.prep >= 0.9 && s.run < 0.1, tried ? 'mất thăng bằng' : s.run >= 0.1 ? 'còn đang chạy' : num(still, 2) + ' giây'],
      h.plan.tap ? [true, 'kịp, ' + num(h.react, 2) + ' giây'] : [Math.abs(dt) <= LV().tol, Math.abs(dt) <= 0.05 ? 'chuẩn' : (dt > 0 ? 'sớm ' : 'muộn ') + num(Math.abs(dt), 2) + ' giây'],
      [!tooHard && (h.z > 0 || neatKind), tooHard ? 'không qua nổi lưới' : PB.POWER.names[h.z].toLowerCase()]
    ];
    shotLog = list.map(v => v[0]); tile2(list, r.name + ' · ' + Math.round(r.speed * 3.6) + ' km/h' + (cl !== null && cl > 0 ? ' · qua lưới ' + Math.round(cl * 100) + ' cm' : ''));
    PB.audio.hit(h.kind === 'touch' ? 0.1 : [0.15, 0.5, 1][h.z]);
    if (h.plan.volley) { if (inKitchen()) return kitchen(); volleyWatch = 0.45; }
  }
  const inKitchen = () => pl.z - 0.16 < C.nvz && Math.abs(pl.x) < C.halfW + 0.1;
  function kitchen() { volleyWatch = 0; result = null; finish(false, 'Lỗi bếp', 'Đánh bóng chưa nảy khi chân còn trong vùng bếp'); }

  // Dink, drop rơi trong bếp và qua lưới thấp hơn mức này thì tốt dù đánh nhẹ
  const LOW = 0.45, neat = q => q.h.kind === 'touch' && q.r.q.lob < 0.5 && q.e.z >= -C.nvz && path.clearance <= LOW;
  function explain(q) {
    const r = q.r, off = q.e ? Math.hypot(q.e.x - r.aim.x, q.e.z - r.aim.z) : 0;
    if (!q.ok) {
      if (q.net && r.could < 0.05) return q.h.plan.p.y > 1 || r.aim.z > -2.8 ? 'Ngắm gần lưới quá so với lực này' : 'Bóng thấp, khung ' + PB.POWER.names[q.h.z] + ' không qua nổi lưới';
      if (r.cause) return 'Do ' + r.cause;
      if (q.net) return 'Bóng đi hơi thấp';
      return 'Ngắm quá sát vạch';
    }
    if (q.h.kind === 'touch' && r.q.lob < 0.5) { if (path.clearance > LOW) return 'Hơi bổng, đối thủ thật sẽ đập được'; if (q.e.z >= -C.nvz) return 'Thấp và gọn trong bếp'; }
    if (r.light && q.h.kind !== 'touch') return 'Quả nhẹ, rơi ngắn ' + num(off, 1) + ' m, không cộng chuỗi';
    return off < 0.4 ? 'Đúng chỗ ngắm' : 'Lệch ' + num(off, 1) + ' m so với chỗ ngắm' + (r.cause ? ', do ' + r.cause : '');
  }

  /* ---------- Di chuyển ---------- */
  function movePlayer(dt) {
    const on = a => down[K.map[a]] ? 1 : 0, ix = on('right') - on('left'), iz = on('down') - on('up'), n = Math.hypot(ix, iz);
    let tx = 0, tz = 0, assisting = false;
    if (mt.walk > 0 && vs() && (state === 'serve' || state === 'cue')) {   // giữa hai pha: tự đi về chỗ
      if (dbl()) [tx, tz] = PB.runTo(pl, sq.spots[0].x, sq.spots[0].z, 3.6); else {
      const h = PB.MODES.match.playerZ; mt.walk -= dt; if (Math.hypot(pl.x, pl.z - h) < 0.15) mt.walk = 0; else [tx, tz] = PB.runTo(pl, 0, h, 2.8); }
    } else if (n) { const v = lerp(P.speed, P.speedBack, Math.max(0, iz / n)); const g = shot && state !== 'serve' ? PB.POWER.drag[shot.kind][S.zoneOf(shot.held)] : 1; tx = ix / n * v * g; tz = iz / n * v * g; }
    else if (state === 'incoming' && LV().assist && (!busy() || pend && pend.plan.tap)) {            // tự nhích bước cuối khi bóng sắp tới
      const b = best(shot ? shot.kind : guess());
      if (b && b.t - t < 0.6) {
        const dx = b.foot.x - pl.x, dz = b.foot.z - pl.z, d = Math.hypot(dx, dz); if (d > 0.05 && d < LV().assist + P.green) { const v = Math.min(P.assistSpeed, Math.sqrt(12 * d)); assisting = true; tx = dx / d * v; tz = dz / d * v; }
      }
    }
    const v = PB.moveBody(pl, tx, tz, assisting, dt);
    if (dbl() && state === 'serve' && mt.walk <= 0) { const d = TM.sideOf(sq.score, 0); pl.x = d * clamp(pl.x * d, 0.2, C.halfW - 0.2); pl.z = Math.max(pl.z, C.halfL + 0.2); }   // giao bóng: chân ở sau vạch cuối, đúng nửa sân của mình
    // Chuẩn bị: đứng vững trong tầm bóng thì cộng dồn, chạy thì mất
    if (state === 'incoming') {
      const c = best(shot ? shot.kind : pend ? pend.kind : guess()), ok = c && S.stance(c, pl).zone !== 'out';
      if (v > PB.PREP.still && !assisting) pl.still = Math.max(0, pl.still - dt * LV().prep / PB.PREP.lose); else if (ok) pl.still += dt;
    }
  }

  function step(dt) {
    if (rp.on) return rp.step(dt); clock += dt;
    if (rp.want && (state === 'done' || state === 'over') && timer < PB.TEAM.gap - PB.REPLAY.wait) return rp.start();
    hurt.t += dt; if (state === 'over') timer -= dt;
    movePlayer(dt); if (burst > 0) burst -= dt;
    if (state !== 'incoming') lit = null;
    if (state === 'incoming' && path && !pend) {                         // bỏ qua một điểm thì vòng lực sang điểm kế tiếp và lực đếm lại từ đầu
      const ls = list(shot ? shot.kind : guess(), !!shot), e = endOf(ls); endN = e ? e.n : -1;
      const c = pick(ls), n = c ? c.n : -1;
      if (n > was && was >= 0 && shot && focT < t) shot.held = 0; was = n; focT = c ? c.t : 9;
      const Y = PB.VOLLEY;                                                // bật, tắt vòng Volley
      if (c && c.volley && (lit || !inKitchen()) && c.t - t <= Y.show && (lit || path.attack || c.t - t >= Y.least) && !busy() && S.stance(c, pl).zone !== 'out' && t <= c.t + Y.grace) { lit = c; if (litAt < 0) litAt = t; } else if (lit && (t < lit.t || t > lit.t + Y.late)) lit = null;
    }
    if (shot && state === 'incoming') { const old = S.zoneOf(shot.held); shot.held += dt; const z = S.zoneOf(shot.held); if (z !== old) PB.audio.lock(z); }
    if (swing) { swing.t += dt; if (swing.phase === 'swing' && swing.t >= swing.dur) { swing.phase = 'follow'; swing.t = 0; } else if (swing.phase === 'follow' && swing.t > 0.38) swing = null; }
    if (vs()) {
      if (shot && state === 'serve') shot.held += dt;
      if (state === 'serve' && pend) { pend.wait -= dt; if (pend.wait <= 0) { t = 0; return contact(); } }
      if (dbl()) { if (stepD(dt)) return; } else {
      const o = rival.step(dt, state === 'returned' && path ? t + dt : -1, { x: -pl.x, z: -pl.z });
      if (o === 'foul') { if (state === 'returned' || state === 'incoming') return endPoint(true, 'Điểm!', AI() + ' lỗi bếp'); }
      else if (o && state === 'returned') return incoming(o, false);
      if (state === 'done') { timer -= dt; if (timer <= 0) return nextPoint(); }
      else if (state === 'cue' && mt.walk <= 0) { timer -= dt; if (timer <= 0) { $('msg').className = ''; return incoming(rival.serve(), true); } }
      }
    }
    else if (state === 'wait' || state === 'done') { timer -= dt; if (timer <= 0) { state = 'cue'; timer = 0.55; } }
    else if (state === 'cue') { timer -= dt; if (timer <= 0) { fire(); return; } }

    if (volleyWatch > 0) { volleyWatch -= dt; if (inKitchen()) kitchen(); }
    if (!path) return;
    const t0 = t; t += dt;
    // Mức Dễ: giữ phím quá lâu, bóng đã qua điểm chạm mà chưa thả thì tự vung
    if (shot && state === 'incoming' && LV().rescue && !busy()) { const c = best(shot.kind); if (c && (t - c.t > 0.16 || (t >= c.t && t > path.bounceT(2) - 0.07)) && S.stance(c, pl).zone !== 'out') release(true); }
    if (pend && owner === 'machine' && t >= pend.plan.t) { t = pend.plan.t; contact(); return; }
    if (vs() && (state === 'incoming' || state === 'returned')) {
      const a = path.at(t0), b = path.at(t); if (dbl()) { if (bodyD(a, b, dt)) return; } else {
      const me = state === 'incoming', q = me ? pl : { x: -rival.pl.x, z: -rival.pl.z }, at = me ? (pend ? pend.plan.t : null) : rival.plan ? rival.plan.t : null;
      if (!(at !== null && at - t < PB.BODY.swing) && RF.hitBody(a, b, q)) return bodyHit(me ? 0 : 2, b, { x: (b.x - a.x) / dt, z: (b.z - a.z) / dt }); }
    }
    while (evI < path.ev.length && path.ev[evI].i * path.H <= t) {
      const e = path.ev[evI++];
      if (e.type === 'bounce') { PB.audio.bounce(e.v); if (vs()) { if (state === 'incoming' || state === 'returned') dbl() ? bounceD(e) : onBounce(e); } else if (state === 'incoming' && e.n === 2) { pend = null; finish(false, 'Bỏ lỡ', missWhy('Bóng nảy hai lần')); } } else PB.audio.net();
    }
    if (state === 'incoming' && !vs()) { const b = path.at(t); if (b.z > pl.z + 2.6 && b.z > C.halfL) { pend = null; finish(false, 'Bỏ lỡ', missWhy('Bóng đã qua người')); } }
    if (state === 'returned' && result && t >= result.t) {
      const r = result; result = null;
      if (r.e) { G.mark.visible = true; G.mark.position.set(r.e.x, 0.018, r.e.z); G.mark.material.color.set(r.ok ? 0xb8ff5a : 0xff5a4d); }
      finish(r.ok, r.text, explain(r), !r.r.light || (r.ok && neat(r)));
    }
    if (t > path.end * path.H - 0.05) { if (dbl() && (state === 'incoming' || state === 'returned')) endRally(TM.teamOf(sq.hit), '', 'Bóng đã qua người'); if (vs() && (state === 'incoming' || state === 'returned')) endPoint(state === 'returned', state === 'returned' ? 'Điểm!' : 'Mất điểm', 'Bóng đã qua người'); if (state === 'incoming') { pend = null; finish(false, 'Bỏ lỡ', missWhy('Bóng đã qua người')); } path = null; }
  }

  /* ---------- Hình ---------- */
  function updateAim(dt) {
    const ax = (down.ArrowRight ? 1 : 0) - (down.ArrowLeft ? 1 : 0), az = (down.ArrowDown ? 1 : 0) - (down.ArrowUp ? 1 : 0), M = PB.MAGNET;
    const lim = () => { aim.x = clamp(aim.x, -HW() + 0.15, HW() - 0.15); aim.z = clamp(aim.z, -6.45, -0.6); };
    if (ax || az) { aim.x += ax * 5 * dt; aim.z += az * 6 * dt; mouse.on = false; return lim(); }
    if (!mouse.on) return;
    const h = G.pick(mouse.x, Math.min(mouse.y, 0.9)); if (h) { aim.x = h.x; aim.z = h.z > -40 ? h.z : -C.halfL; } else aim.z = -C.halfL;
    lim(); let bd = M.r, bq = null;
    const sd = dbl() && state === 'serve' ? -TM.sideOf(sq.score, 0) : 0;
    for (const q0 of sd ? PB.SERVE_MAGNETS : opt.mode === 'match' ? PB.MATCH.magnets : PB.MAGNETS) { const q = sd ? [q0[0] * sd, q0[1]] : q0; const d = Math.hypot(aim.x - q[0], aim.z - q[1]); if (d < bd) { bd = d; bq = q; } }
    if (bq) { const k = M.pull * (1 - bd / M.r); aim.x += (bq[0] - aim.x) * k; aim.z += (bq[1] - aim.z) * k; }
  }

  const cam = { x: 0, y: 4.6, z: 14.5 }, look = { x: 0, z: -0.2 }, V = new THREE.Vector3(), M4 = new THREE.Matrix4(), COL = { good: 0x4be36a, ok: 0xffd23c, out: 0x9aa3a8 };
  const EL = { a: 0.4, b: 0.3, bad: false, n: 0 };
  function project(x, y, z) { V.set(x, y, z).project(G.camera); return { x: (V.x + 1) / 2 * innerWidth, y: (1 - V.y) / 2 * innerHeight }; }
  function draw(dt) {
    const rb = $('replay'); rb.hidden = !rp.on; document.body.classList.toggle('rp', !!rp.on); if (rp.on) { $('rpText').textContent = rp.on.title; return rp.draw(dt); }
    updateAim(dt);
    const inc = state === 'incoming' && !!path, srv = state === 'serve' && vs() && mt.walk <= 0, act = pend || (inc && path.attack && lit ? null : shot), kind = act ? act.kind : srv && dbl() ? 'serve' : guess(), all = inc && !pend ? list(kind, !!shot) : [], end = endOf(all), foc = pick(all),
      early = foc && foc !== end && t <= foc.t + 0.02 && (foc.volley ? !!lit : foc.t - t <= PB.CHANCE.peek && S.stance(foc, pl).zone !== 'out') ? foc : null,
      c = inc ? (pend ? pend.plan.p : early || (foc && foc !== end && t > foc.t ? foc : end) || null) : srv ? pend ? pend.plan.p : servePt() : null, st = srv ? { zone: 'good', stretch: 0, jam: 0 } : c ? S.stance(c, pl) : null, vol = !!lit && t <= lit.t + PB.VOLLEY.grace && !act && !!c && !!c.volley, z = pend ? pend.z : shot ? S.zoneOf(shot.held) : vol ? volZ(kind, c) : 1;

    const k = 1 - Math.exp(-5 * dt); cam.x += (pl.x * 0.7 - cam.x) * k; cam.z += (pl.z + 7.5 - cam.z) * k; look.x += (pl.x * 0.4 - look.x) * k; look.z += (pl.z - 7.2 - look.z) * k;
    G.camera.position.set(cam.x, cam.y, cam.z); G.camera.lookAt(look.x, 0.4, look.z); G.camera.updateMatrixWorld();

    // Elip quanh dấu +: sai số do chuẩn bị, khoảng 90% số quả sẽ rơi trong đó khi đủ lực
    const ref = c || { x: pl.x + P.side, y: 0.8, z: pl.z - P.front }, to = act ? aimFor(act, ref) : aim, q = S.params(kind, ref, to);
    const e = S.spread(kind, q, ref, st || { stretch: 0, jam: 0 }, inc ? body4(z) : { prep: 1, run: 0, z, lv: LV() }), cv = PB.SPREAD.cover, ke = 1 - Math.exp(-14 * dt);
    EL.a += (Math.max(0.16, e.along * cv) - EL.a) * ke; EL.b += (Math.max(0.12, e.across * cv) - EL.b) * ke;
    if (EL.n++ % 3 === 0) {
      const live = !!st && (!!act || vol) && st.zone !== 'out'; EL.bad = live && S.ideal(kind, ref, to, z) < 0;
      // elip trên lưới: chỉ vẽ phần rúc lưới, trượt êm khi đổi khung lực
      const w = live ? S.netSpread(kind, q, ref, to, e, z) : null; if (!w) EL.net = null; else if (!EL.net) EL.net = w; else for (const k in w) EL.net[k] += (w[k] - EL.net[k]) * 0.45;
      G.setRisk(EL.net);
    }
    const ln = Math.hypot(to.x - ref.x, to.z - ref.z) || 1; G.setAim(to.x, to.z, (to.x - ref.x) / ln, (to.z - ref.z) / ln, EL.a, EL.b, act && (inc || srv) ? 0xfff0a0 : 0xffffff);
    G.aimDot.visible = true; G.aimDot.position.set(to.x, 0.016, to.z);

    // bóng, bóng đổ, vệt bay
    const inHand = vs() && !path && (state === 'serve' || state === 'cue');   // người mở bóng đang cầm bóng
    if (path) path.at(t, B); else if (inHand) { const me = state === 'serve', i = dbl() ? sq.score.srv : 2, h = me ? servePt() : dbl() ? sq.R[i].hand() : rival.hand(), g = i > 1 && !me ? -1 : 1; B.x = h.x * g; B.y = h.y; B.z = h.z * g; } else B.y = -1;
    G.ball.visible = G.blob.visible = !!path || inHand; G.trail.visible = !!path; G.ball.position.set(B.x, B.y, B.z); G.blob.position.set(B.x, 0.012, B.z);
    const far = Math.hypot(B.x - cam.x, B.z - cam.z), bz = 1.15 + Math.max(0, far - 8) * 0.06; G.ball.scale.setScalar(bz); G.blob.scale.set(1.4 + B.y * 0.35, 1.4 + B.y * 0.35, 1);
    if (path) { const w = {}; for (let i = 0; i < G.TN; i++) { path.at(Math.max(0, t - i * 0.011), w); const s = bz * (1 - i / G.TN); M4.makeScale(s, s, s).setPosition(w.x, w.y, w.z); G.trail.setMatrixAt(i, M4); } G.trail.instanceMatrix.needsUpdate = true; }

    // Chỗ bóng nảy lần 1 (mọi mức) và chỗ vợt gặp bóng (tùy mức)
    const b1 = inc && mine() ? path.ev.find(w => w.type === 'bounce') : null;
    G.land.visible = G.landDot.visible = !!b1 && t < b1.i * path.H + 0.25;
    if (G.land.visible) { G.land.position.set(b1.x, 0.015, b1.z); G.landDot.position.set(b1.x, 0.015, b1.z); }
    const see = !!c && !srv;
    G.reach.visible = see; for (const o of [G.spot, G.spotRim, G.plumb]) o.visible = see;
    if (see) {
      G.reach.position.set(pl.x, 0, pl.z); G.spot.position.set(c.x, 0.02, c.z); G.spotRim.position.set(c.x, 0.019, c.z); G.spot.material.color.set(COL[st.zone]);
      G.pads.forEach((p, i) => { p.material.opacity = (c.x >= pl.x - 0.08) === (i === 1) ? 0.55 : 0.25; }); G.plumb.position.set(c.x, c.y / 2, c.z); G.plumb.scale.y = c.y;
    }

    // Quanh dấu +: chỉ còn cung lực; chữ chỉ hiện khi cần
    const cur = $('cur'), tg = mouse.on ? { x: (mouse.x + 1) / 2 * innerWidth, y: (1 - mouse.y) / 2 * innerHeight } : project(aim.x, 0, aim.z), foul = !!c && !pend && c.volley && pl.z - 0.16 < C.nvz && c.t - t < 0.7;
    const text = foul ? 'Lùi khỏi bếp hoặc chờ nảy' : opt.tips && c && !act ? (S.advise(path, pl, t) === 'power' ? 'Gợi ý: mạnh' : 'Gợi ý: khéo') : '', arc = !!act && (inc || srv) && !(pend && pend.plan.tap);
    // Vòng trên đường bay: thường chỉ có điểm cuối. Điểm sớm hơn chỉ hiện chốc lát khi bóng sắp tới và đang trong tầm với, lúc đó điểm cuối mờ đi
    for (let n = 0; n < 3; n++) {
      const q = all.find(w => w.n === n), el = $('ch' + n); seen[n] = !!q && !busy() && t <= q.t + 0.02 && (q === early || q === end && (q.lack < 0.6 || S.stance(q, pl).zone !== 'out')); el.style.opacity = seen[n] ? (early && q !== early ? 0.35 : 1) : 0;
      if (seen[n]) { const s = project(q.x, q.y, q.z); el.style.transform = `translate(${s.x}px,${s.y}px)`; }
    }
    // Vòng lực gắn cạnh người, lên xuống theo độ cao điểm đang nhắm; bóng sắp tới thì rướn theo tay ra đúng chỗ vợt gặp bóng
    const near = $('near'); near.hidden = !c || busy() && !pend; near.style.opacity = st && st.zone === 'out' && !act ? 0.55 : 1;
    if (near.hidden) { gSide = 0; gN = null; }
    else {
      const dx = c.x - pl.x, first = !gSide; if (!gSide || dx * gSide < -0.15) gSide = dx >= 0 ? 1 : -1;      // đổi bên có độ trễ, khỏi nhảy qua lại khi bóng bay thẳng vào người
      gY = first ? c.y : gY + (c.y - gY) * (1 - Math.exp(-16 * dt));
      const hx = pl.x + gSide * (c.y > 1.6 ? P.sideHigh : P.side), hz = pl.z - P.front, L = PB.CHANCE.lean, on = st.zone !== 'out', k = pend ? 1 : on ? 1 - S.smooth(L[1], L[0], c.t - t) : 0;
      const kz = on && c.volley && c.foot && c.foot.z - c.z > P.front ? Math.max(k, clamp(1 - Math.abs(pl.z - c.foot.z) / 0.5, 0, 1)) : k;   // sát vạch bếp thì tay phải với ra trước
      const s = project(lerp(hx, c.x, k), lerp(gY, c.y, k), lerp(hz, c.z, kz));
      // đổi điểm, đổi bên hoặc vừa với tay ra thì trượt êm sang chỗ mới
      const dk = Math.exp(-16 * dt); if (first || !gN) gO.x = gO.y = 0; else if (Math.hypot(s.x - gN.x, s.y - gN.y) > 14) { gO.x = gP.x - s.x; gO.y = gP.y - s.y; }
      gN = s; gO.x *= dk; gO.y *= dk; gP.x = s.x + gO.x; gP.y = s.y + gO.y; near.style.transform = `translate(${gP.x}px,${gP.y}px)`;
      $('gRing').setAttribute('stroke', { good: '#5cf07a', ok: '#ffd23c', out: '#ffffff' }[st.zone]); gauge('n', act, z, EL.bad, vol || !!pend && !!pend.plan.tap);
    }
    if (arc) gauge('c', act, z, EL.bad, false);
    cur.hidden = !arc && !text; $('cSvg').style.display = arc ? '' : 'none';
    if (!cur.hidden) {
      cur.style.transform = `translate(${tg.x}px,${tg.y}px)`;
      $('tip').textContent = text; $('tip').hidden = !text; $('tip').className = tg.y > innerHeight - 90 ? 'above' : '';
    }

    // Quả hoàn hảo: vòng sáng lan ra từ chỗ bóng rơi
    G.mark.scale.setScalar(burst > 0 ? 1 + Math.sin((0.7 - burst) / 0.7 * Math.PI) * 5 : 1); G.mark.material.opacity = burst > 0 ? 0.6 : 0.95;
    if (!vs()) G.machine.position.z += (PB.MODES[opt.mode].machineZ - G.machine.position.z) * Math.min(1, dt * 6); G.lampM.color.set(state === 'cue' ? 0xff3b2f : 0x4a2020);
    let sw = { phase: 'ready' };
    if (swing && !(swing.free && shot)) sw = { phase: swing.phase, kind: swing.kind, smash: swing.smash, side: swing.side, p: swing.p, wind: swing.wind, k: clamp(swing.t / (swing.phase === 'swing' ? swing.dur : 0.38), 0, 1) };
    if (swing && pend && pend.plan.tap) {                 // bấm sớm thì giơ vợt chờ, chỉ vung lúc bóng sát tới
      const rem = swing.dur - swing.t, q = Math.min(swing.dur, 0.14); if (rem > q) sw.phase = 'charge'; else sw.k = clamp(1 - rem / q, 0, 1);
    }
    if (!swing && c && (t > 0.2 || srv) || swing && swing.free && shot && c) sw = { phase: 'charge', open: !shot, kind, side: c.x >= pl.x - 0.08 ? 1 : -1, p: c, smash: kind === 'power' && c.y > 1.55 && c.t - t < 0.9, wind: shot ? 0.3 + 0.35 * z : 0.3 };   // thấy hướng bóng là mở vợt chờ, chỉ để hiển thị
    const end2 = vs() && (state === 'done' || state === 'over') && mt.won !== null;
    const ow = i => hurt.who === i && hurt.t < 1.1 && end2, sore = { phase: 'ouch', k: clamp(hurt.t / 1.1, 0, 1) }; if (end2 && mt.won && !swing) sw = { phase: 'cheer' }; if (ow(0)) sw = sore;
    const pdt = Math.max(dt, 0.001), mv = p => ({ x: p.x, z: p.z, vx: playing ? p.ex || 0 : 0, vz: playing ? p.ez || 0 : 0 });
    const snap = [null, null, null, null], show = (i, m, p, w) => { bodies[i].setMood(m); bodies[i].pose(p, w, pdt); snap[i] = Object.assign({ mood: m, sw: w }, p); };
    show(0, ow(0) ? 'ouch' : end2 ? (mt.won ? 'happy' : 'sad') : burst > 0 ? 'happy' : 'focus', mv(pl), sw);
    if (vs()) for (let i = 1; i < 4; i++) {
      if (!bodies[i]) continue; const a = dbl() ? sq.R[i] : rival, won = mt.won === (i < 2), gets = !!path && (dbl() ? sq.recv === i || i === 1 && sq.shared && state === 'incoming' : state === 'returned'), serves = state === 'cue' && mt.walk <= 0 && (!dbl() || sq.score.srv === i);
      show(i, ow(i) ? 'ouch' : end2 ? (won ? 'happy' : 'sad') : a.plan && a.plan.kind === 'power' ? 'focus' : 'normal', mv(a.pl), ow(i) ? sore : end2 && won && timer < PB.MATCH.gap - 0.35 ? { phase: 'cheer' } : a.look(gets ? t : 0, serves));
    }
    if (dbl() && playing) rp.push({ t: clock, b: path || inHand ? { x: B.x, y: B.y, z: B.z } : null, p: snap });
    callT += dt; const call = $('call'); call.hidden = !(dbl() && callT < 0.8); if (!call.hidden) { const p = sq.pl[callI], s = project(p.x, 2.0, p.z); call.style.transform = `translate(${s.x}px,${s.y}px)`; call.style.opacity = clamp((0.8 - callT) / 0.2, 0, 1); }
    const bop = $('bop'), showBop = !!bopAt && hurt.t < 0.75 && end2; bop.hidden = !showBop; if (showBop) { const s = project(bopAt.x, bopAt.y + 0.25, bopAt.z), z1 = hurt.t < 0.12 ? 0.4 + hurt.t / 0.12 * 0.8 : 1.2 - Math.min(0.2, (hurt.t - 0.12) * 2); const u = innerHeight / 900, far2 = hurt.who > 1; bop.style.transform = `translate(${s.x + (far2 ? 95 : 150) * u}px,${s.y - (far2 ? 45 : 70) * u}px) scale(${z1 * u * (far2 ? 0.72 : 0.95)})`; bop.style.opacity = clamp((0.75 - hurt.t) / 0.2, 0, 1); }
    G.renderer.render(G.scene, G.camera);
  }

  // Vẽ trạng thái một vòng lực. id: 'n' gần bóng, 'c' ở target
  let vz = 1, vn = 0; const volZ = (kind, c) => { if (vn++ % 5 === 0) vz = volPow(kind, c, aim); return vz; };
  function gauge(id, act, z, bad, vol) {
    const on = vol ? '#5cf07a' : bad ? '#ff4a36' : ['#9fd3ee', '#ffd23c', '#ff9a2e'][Math.round(z)];
    SEG.forEach((_, i) => { const e = $(id + 'S' + i), hot = act && i === z; e.setAttribute('stroke', hot ? on : act ? '#6b7a84' : '#dfe7ea'); e.setAttribute('stroke-width', hot ? 11 : 6); });
    z = Math.round(z); const an = (pend ? SEG[z][1] : shot ? clamp(shot.held / PB.POWER.fill, 0, 1) : 0) * 2 * Math.PI - Math.PI / 2, tk = $(id + 'Tick'); tk.style.display = act ? '' : 'none';
    for (const [k, v] of [['x1', 21 * Math.cos(an)], ['y1', 21 * Math.sin(an)], ['x2', 40 * Math.cos(an)], ['y2', 40 * Math.sin(an)]]) tk.setAttribute(k, v);
    if (id === 'n') {                                   // volley: ba khung lực nhập thành một vòng liền
      if (vol) $('gRing').setAttribute('stroke', on);     // cả vòng, viền và chữ cùng màu xanh: thấy xanh là bấm
      $('nVol').style.display = vol ? '' : 'none'; $('nVol').setAttribute('stroke', on); if (vol) tk.style.display = 'none';
      $('nName').textContent = vol ? 'Volley' : act ? PB.POWER.names[z] : ''; $('nName').setAttribute('fill', on); }
  }

  let last = 0;
  function frame(now) {
    requestAnimationFrame(frame);                       // hẹn khung kế tiếp trước, để một lỗi lẻ không làm đứng cả game
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    if (playing) { const g = dt * speed, n = Math.max(1, Math.ceil(g / 0.008)); for (let i = 0; i < n; i++) step(g / n); }
    draw(playing ? dt : 0.0001);
  }
  // vẽ 3 khung lực quanh dấu +
  const SEG = [[0, PB.POWER.edges[0] / PB.POWER.fill], [PB.POWER.edges[0] / PB.POWER.fill, PB.POWER.edges[1] / PB.POWER.fill], [PB.POWER.edges[1] / PB.POWER.fill, 1]];
  SEG.forEach(([a, b], i) => { const p = v => { const q = v * 2 * Math.PI - Math.PI / 2; return (30 * Math.cos(q)).toFixed(2) + ' ' + (30 * Math.sin(q)).toFixed(2); }, g = 0.017; for (const id of ['n', 'c']) $(id + 'S' + i).setAttribute('d', `M${p(a + g)}A30 30 0 ${b - a - 2 * g > 0.5 ? 1 : 0} 1 ${p(b - g)}`); });
  dress(); syncKeys(); showStat(); showCmp(); setMode(opt.mode);
  if (TEST) PB.test = { dress, bodies, sq, rp, who, lineup, get body() { return bodies[0]; }, get body2() { return bodies[2]; }, rival, mt, newGame, step, draw, begin, press, release, setMode, sync, end: k => endOf(list(k, false)), chances: k => S.chances(path, pl, k, t), pl, stat, G, aim, mouse, down, opt, best, get shotLog() { return shotLog; },  EL, get s() { return { state, t, path, shot, swing, pend, lit, tried }; } };
  else requestAnimationFrame(frame);
};
// Chờ phông chữ (số áo, biển hiệu vẽ bằng phông này) rồi mới dựng sân; quá 1,5 giây thì cứ vào game
Promise.race([Promise.all(['700', '800', '900'].map(w => document.fonts.load(w + ' 40px "Baloo 2"', 'Bạn 79 PHỞ ĐÌNH'))), new Promise(r => setTimeout(r, 1500))]).catch(() => 0).then(PB.start);
