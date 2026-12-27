import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInAnonymously, signInWithPopup, GoogleAuthProvider, signOut } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import { getFirestore, doc, collection, getDoc, setDoc, updateDoc, deleteDoc, deleteField, onSnapshot, query, where, getDocs, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

// Vercel は更新のたびに別のアドレス（〜-logivolve.vercel.app など）も作るが、
// Google ログインは Firebase に登録したこのアドレスでしか通らないので、そちらへ移す。
const HOME_HOST = 'spring-lab-vy4z.vercel.app';
if (location.hostname.endsWith('.vercel.app') && location.hostname !== HOME_HOST) location.replace('https://' + HOME_HOST + location.pathname + location.search);

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DEF = { title: 'ばねの伸びとおもりの質量', weights: [0, 10, 20, 30, 40, 50], xName: 'おもりの質量', xUnit: 'g', yName: 'ばねの伸び', yUnit: 'cm', xMax: 60, yMax: 10, mode: 'auto', plot: 'auto', fit: 'origin', reveal: false, share: true, groups: 8, lock: false, note: '' };
const COLORS = ['#ff5a36', '#2f6fe0', '#d99a00', '#9b4dff', '#0aa39a', '#e8457c', '#6b7a90', '#3a9d4a'];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let cfg = { ...DEF }, fs = null, auth = null, me = null, code = null, isT = false, results = {}, own = { name: '', values: {}, strokes: [] };
let grp = null, resReady = false, stab = 'me', ownReady = false, cfgReady = false, tab = 'set', sel = null, tool = 'pen', hist = [];
const R = { x: 330, y: 250, a: -28, len: 430, hh: 28, on: false }, RMIN = 100, RMAX = 900;
const W = 640, H = 500, M = { l: 66, r: 20, t: 20, b: 58 }, PW = W - M.l - M.r, PH = H - M.t - M.b;
const X = x => M.l + x / cfg.xMax * PW, Y = y => M.t + PH - y / cfg.yMax * PH;
const iX = px => (px - M.l) / PW * cfg.xMax, iY = py => (M.t + PH - py) / PH * cfg.yMax;
const r4 = n => Math.round(n * 1e4) / 1e4;
const isNum = v => v !== '' && v != null && isFinite(+v);
const fmt = n => String(+(+n).toPrecision(3));
const status = t => { $('#status').textContent = t || '' };
function nice(max) { const r = max / 6, p = 10 ** Math.floor(Math.log10(r)), m = r / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p }
const pts = v => cfg.weights.filter(w => isNum(v?.[w])).map(w => [w, +v[w]]);
// 直線：origin = 原点を通る直線 y = ax ／ linear = 近似直線 y = ax + b（最小二乗法）
function fitL(v) {
  const P = pts(v);
  if (cfg.fit === 'linear') {
    const n = P.length; if (n < 2) return null;
    let sx = 0, sy = 0, sxx = 0, sxy = 0; for (const [x, y] of P) { sx += x; sy += y; sxx += x * x; sxy += x * y }
    const d = n * sxx - sx * sx; if (!d) return null;
    const a = (n * sxy - sx * sy) / d; return { a, b: (sy - a * sx) / n };
  }
  let a = 0, b = 0; for (const [x, y] of P) { a += x * y; b += x * x } return b > 0 ? { a: a / b, b: 0 } : null;
}
const eq = L => 'y = ' + fmt(L.a) + 'x' + (cfg.fit === 'linear' ? (L.b < 0 ? ' − ' : ' + ') + fmt(Math.abs(L.b)) : '');

/* ---------- graph ---------- */
function Graph(svg) {
  const id = svg.id;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<defs><clipPath id="c-${id}"><rect x="${M.l}" y="${M.t}" width="${PW}" height="${PH}"/></clipPath></defs><g class="base"></g><g class="fits" clip-path="url(#c-${id})"></g><g class="ink" clip-path="url(#c-${id})"></g><path class="cur" clip-path="url(#c-${id})"/><g class="pts"></g><g class="rul"></g>`;
  const L = n => svg.querySelector('.' + n);
  return {
    svg, L, render(o) {
      const xs = nice(cfg.xMax), ys = nice(cfg.yMax); let g = `<rect x="${M.l}" y="${M.t}" width="${PW}" height="${PH}" fill="var(--paper)"/>`;
      for (let i = 0; i * xs / 5 <= cfg.xMax + 1e-9; i++) { const x = X(i * xs / 5); g += `<line class="${i % 5 ? 'g2' : 'g1'}" x1="${x}" x2="${x}" y1="${M.t}" y2="${M.t + PH}"/>`; if (i % 5 == 0) g += `<text class="tl" x="${x}" y="${M.t + PH + 22}" text-anchor="middle">${fmt(i * xs / 5)}</text>` }
      for (let i = 0; i * ys / 5 <= cfg.yMax + 1e-9; i++) { const y = Y(i * ys / 5); g += `<line class="${i % 5 ? 'g2' : 'g1'}" x1="${M.l}" x2="${M.l + PW}" y1="${y}" y2="${y}"/>`; if (i % 5 == 0 && i) g += `<text class="tl" x="${M.l - 8}" y="${y + 5}" text-anchor="end">${fmt(i * ys / 5)}</text>` }
      g += `<text class="tl" x="${M.l - 8}" y="${M.t + PH + 18}" text-anchor="end">0</text>`;
      g += `<line class="ax" x1="${M.l}" x2="${M.l + PW}" y1="${M.t + PH}" y2="${M.t + PH}"/><line class="ax" x1="${M.l}" x2="${M.l}" y1="${M.t}" y2="${M.t + PH}"/>`;
      g += `<text class="at" x="${M.l + PW / 2}" y="${H - 10}" text-anchor="middle">${esc(cfg.xName)}〔${esc(cfg.xUnit)}〕</text>`;
      g += `<text class="at" transform="translate(20 ${M.t + PH / 2}) rotate(-90)" text-anchor="middle">${esc(cfg.yName)}〔${esc(cfg.yUnit)}〕</text>`;
      L('base').innerHTML = g;
      let f = '', p = '';
      for (const s of o.sets) {
        if (s.fit) { const k = fitL(s.values); if (k) f += `<line class="fit" stroke="${s.color}" x1="${X(0)}" y1="${Y(k.b)}" x2="${X(cfg.xMax)}" y2="${Y(k.a * cfg.xMax + k.b)}"/>` }
        if (!s.noPts) for (const [x, y] of pts(s.values)) if (x <= cfg.xMax * 1.02 && y <= cfg.yMax * 1.02) p += s.hollow ? `<circle cx="${X(x)}" cy="${Y(y)}" r="7" fill="none" stroke="${s.color}" stroke-width="2"/>` : `<circle class="pt" cx="${X(x)}" cy="${Y(y)}" r="${s.r || 6}" fill="${s.color}"/>`;
      }
      L('fits').innerHTML = f; L('pts').innerHTML = p;
      let k = ''; (o.strokes || []).forEach((s, i) => {
        if (!showInk(s)) return;
        if (s.t === 'p') { const cx = r4(X(+s.p[0])), cy = r4(Y(+s.p[1])); k += `<circle class="hitp" data-i="${i}" cx="${cx}" cy="${cy}" r="14"/><circle class="mk" cx="${cx}" cy="${cy}" r="5.5"/>`; return }
        const d = pathD(s); k += `<path class="hit" data-i="${i}" d="${d}"/><path class="stk" d="${d}"/>`
      });
      L('ink').innerHTML = k; L('ink').classList.toggle('erase', !!o.erase);
    }
  };
}
function pathD(s) { const a = s.p || []; let d = ''; for (let i = 0; i + 1 < a.length; i += 2) d += (i ? 'L' : 'M') + r4(X(+a[i])) + ' ' + r4(Y(+a[i + 1])); return d }

const gs = Graph($('#gs')), ga = Graph($('#ga')), gd = Graph($('#gd'));

/* ---------- ruler + drawing on own graph ---------- */
const svgS = $('#gs');
// 線（ペン・定規）は「手で引く」、点は「生徒が打つ」のときだけ表示・操作できる
const showInk = s => s.t === 'p' ? cfg.plot === 'hand' : cfg.mode === 'hand';
const canDraw = () => (cfg.mode === 'hand' || cfg.plot === 'hand') && !cfg.lock && ownReady;
const canLine = () => cfg.mode === 'hand' && canDraw();
function sp(e) { const pt = svgS.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(svgS.getScreenCTM().inverse()) }
const rad = () => R.a * Math.PI / 180;
function loc(p) { const dx = p.x - R.x, dy = p.y - R.y, c = Math.cos(-rad()), s = Math.sin(-rad()); return { x: dx * c - dy * s, y: dx * s + dy * c } }
function wld(lx, ly) { const c = Math.cos(rad()), s = Math.sin(rad()); return { x: R.x + lx * c - ly * s, y: R.y + lx * s + ly * c } }
const hx = () => R.len / 2 + 20;
function drawRuler() {
  const g = gs.L('rul');
  if (!(R.on && canLine())) { g.innerHTML = ''; return }
  const h = R.len / 2; let t = '';
  for (let i = 0; i <= R.len; i += 8) { const x = -h + i, n = i % 40 == 0 ? 13 : 6; t += `M${x} ${-R.hh}v${n}M${x} ${R.hh}v${-n}` }
  g.innerHTML = `<g transform="translate(${r4(R.x)} ${r4(R.y)}) rotate(${r4(R.a)})"><rect class="rb" x="${-h}" y="${-R.hh}" width="${R.len}" height="${R.hh * 2}" rx="5"/><path class="rt" d="${t}"/><circle class="rh" cx="${hx()}" cy="0" r="15"/><circle class="rh" cx="${-hx()}" cy="0" r="15"/><path class="rt" d="M${hx() - 6} -4 a7 7 0 1 1 0 8M${-hx() + 6} 4 a7 7 0 1 1 0 -8" fill="none"/></g>`;
}
let drag = null;
svgS.addEventListener('pointerdown', e => {
  if (!canDraw() || e.button > 0) return;
  const p = sp(e);
  if (R.on && canLine()) {
    const a = wld(hx(), 0), b = wld(-hx(), 0);
    if (Math.hypot(p.x - a.x, p.y - a.y) < 24) drag = { m: 'rot', f: 0, F: wld(-R.len / 2, 0) };
    else if (Math.hypot(p.x - b.x, p.y - b.y) < 24) drag = { m: 'rot', f: 180, F: wld(R.len / 2, 0) };
    else {
      const q = loc(p), h = R.len / 2;
      if (Math.abs(q.x) <= h && Math.abs(q.y) <= R.hh) drag = { m: 'move', dx: p.x - R.x, dy: p.y - R.y };
      else if (tool === 'pen' && Math.abs(q.x) <= h + 10 && Math.abs(q.y) - R.hh < 30) { const ey = q.y < 0 ? -R.hh - 2 : R.hh + 2, s = wld(Math.max(-h, Math.min(h, q.x)), ey); drag = { m: 'rule', ey, a: s, b: s } }
    }
  }
  if (!drag) {
    if (tool === 'eraser') { const t = e.target.closest?.('[data-i]'); if (t) { pushHist(); own.strokes.splice(+t.dataset.i, 1); commit() } return }
    if (tool === 'pt') {
      if (p.x < M.l - 4 || p.x > M.l + PW + 4 || p.y < M.t - 4 || p.y > M.t + PH + 4) return;
      if (own.strokes.length >= 60) { status('点や線が多すぎます。いくつか消してください。'); return }
      pushHist(); own.strokes.push({ t: 'p', p: [r4(Math.max(0, iX(p.x))), r4(Math.max(0, iY(p.y)))] }); commit(); return
    }
    if (tool !== 'pen' || !canLine()) return;
    if (own.strokes.length >= 60) { status('線が多すぎます。いくつか消してから引いてください。'); return }
    drag = { m: 'free', p: [p] };
  }
  svgS.setPointerCapture(e.pointerId); e.preventDefault();
});
svgS.addEventListener('pointermove', e => {
  if (!drag) return; const p = sp(e), cur = gs.L('cur');
  if (drag.m === 'rot') {
    // 反対側の端（F）は動かさず、つまんだ端で向きと長さを変える
    const F = drag.F, dx = p.x - F.x, dy = p.y - F.y, d = Math.hypot(dx, dy);
    if (d > 1) {
      R.len = Math.max(RMIN, Math.min(RMAX, d - 20));
      R.a = Math.atan2(dy, dx) * 180 / Math.PI + drag.f;
      R.x = F.x + dx / d * R.len / 2; R.y = F.y + dy / d * R.len / 2;
      drawRuler();
    }
  }
  else if (drag.m === 'move') { R.x = Math.max(0, Math.min(W, p.x - drag.dx)); R.y = Math.max(0, Math.min(H, p.y - drag.dy)); drawRuler() }
  else if (drag.m === 'rule') { const h = R.len / 2, q = loc(p); drag.b = wld(Math.max(-h, Math.min(h, q.x)), drag.ey); cur.setAttribute('d', `M${drag.a.x} ${drag.a.y}L${drag.b.x} ${drag.b.y}`) }
  else { const l = drag.p[drag.p.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) > 2.5 && drag.p.length < 400) { drag.p.push(p); cur.setAttribute('d', 'M' + drag.p.map(q => q.x + ' ' + q.y).join('L')) } }
});
function endDrag() {
  if (!drag) return; const d = drag; drag = null; gs.L('cur').setAttribute('d', '');
  if (d.m === 'rule' && Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y) > 6) { pushHist(); own.strokes.push({ t: 'l', p: [iX(d.a.x), iY(d.a.y), iX(d.b.x), iY(d.b.y)].map(r4) }); commit() }
  if (d.m === 'free' && d.p.length > 1) { pushHist(); own.strokes.push({ t: 'f', p: d.p.flatMap(q => [r4(iX(q.x)), r4(iY(q.y))]) }); commit() }
}
svgS.addEventListener('pointerup', endDrag); svgS.addEventListener('pointercancel', endDrag);
function pushHist() { hist.push(JSON.stringify(own.strokes)); if (hist.length > 40) hist.shift() }
function commit() { renderOwn(); queue({ strokes: own.strokes }) }
function setTool(t) { tool = t; for (const [id, n] of [['#tPen', 'pen'], ['#tPt', 'pt'], ['#tEr', 'eraser']]) $(id).setAttribute('aria-pressed', t === n); renderOwn() }
function fixTool() { // 設定が変わって使えなくなった道具は切り替える
  if (tool === 'pen' && cfg.mode !== 'hand') tool = cfg.plot === 'hand' ? 'pt' : 'pen';
  if (tool === 'pt' && cfg.plot !== 'hand') tool = 'pen';
  for (const [id, n] of [['#tPen', 'pen'], ['#tPt', 'pt'], ['#tEr', 'eraser']]) $(id).setAttribute('aria-pressed', tool === n);
}
$('#tPen').onclick = () => setTool('pen'); $('#tPt').onclick = () => setTool('pt'); $('#tEr').onclick = () => setTool('eraser');
$('#tRu').onclick = () => { R.on = !R.on; $('#tRu').setAttribute('aria-pressed', R.on); drawRuler() };
$('#tOrg').onclick = () => {
  if (!canLine()) return;
  if (!R.on) { R.on = true; $('#tRu').setAttribute('aria-pressed', true) }
  if (!(R.a < -3 && R.a > -87)) R.a = -30;           // 右上がりの向きにそろえる
  const c = Math.cos(rad()), s = Math.sin(rad()), lx = -R.len / 2, ly = -R.hh - 2;
  R.x = X(0) - (lx * c - ly * s); R.y = Y(0) - (lx * s + ly * c); // 上のふちの左端 = 原点
  drawRuler();
};
$('#tUndo').onclick = () => { if (!hist.length || !canDraw()) return; own.strokes = JSON.parse(hist.pop()); commit() };
let clrT = 0;
$('#tClr').onclick = e => {
  if (!canDraw() || !own.strokes.some(showInk)) return; const b = e.currentTarget;
  if (Date.now() - clrT < 4000) { pushHist(); own.strokes = own.strokes.filter(s => !showInk(s)); commit(); b.textContent = '全部消す'; clrT = 0 }
  else { clrT = Date.now(); b.textContent = 'もう一度押すと消えます'; setTimeout(() => { b.textContent = '全部消す' }, 4000) }
};

/* ---------- saving ---------- */
function saver(write) {
  let pend = null, busy = false, t;
  async function flush() {
    if (busy || !pend) return; busy = true; const d = pend; pend = null;
    try { await write(d); status('') } catch (err) { console.error(err); status('保存できませんでした。通信状態を確認してください。') }
    busy = false; if (pend) flush()
  }
  return d => { if (!fs || !code) return; pend = d; clearTimeout(t); t = setTimeout(flush, 500) }
}

const saveCfgD = saver(d => updateDoc(doc(fs, 'rooms', code), { cfg: d }));
// 班の記録は rooms/{code}/results/g{番号}。同じ班の人が同時に入力しても消し合わないよう、
// 変えたところだけを merge で書く。
let patch = {}, patchT = null, patchBusy = false;
function queue(p) {
  if (!fs || !code || !grp || !ownReady) return;
  const v = p.values ? { ...(patch.values || {}), ...p.values } : patch.values;
  patch = { ...patch, ...p }; if (v) patch.values = v;
  clearTimeout(patchT); patchT = setTimeout(flushPatch, 400);
}
async function flushPatch() {
  if (patchBusy || !Object.keys(patch).length) return; patchBusy = true;
  const d = { ...patch, at: Date.now() }, g = grp; patch = {};
  try { await setDoc(doc(fs, 'rooms', code, 'results', g), d, { merge: true }); status('') }
  catch (err) { console.error(err); status('保存できませんでした。通信状態を確認してください。') }
  patchBusy = false; if (Object.keys(patch).length) flushPatch();
}
const glabel = id => /^g\d+$/.test(id) ? id.slice(1) + '班' : '';
const rname = (id, r) => r?.name ? (glabel(id) ? glabel(id) + '（' + r.name + '）' : r.name) : (glabel(id) || '名前なし');
// 同じ班のだれかが書いた内容を自分の画面に反映（自分のまだ送っていない入力は優先）
function applyGroup() {
  if (!grp || !ownReady) return;
  const d = results[grp] || {}, vals = { ...(d.values || {}) };
  for (const [k, v] of Object.entries(patch.values || {})) { if (typeof v === 'number') vals[k] = v; else delete vals[k] }
  own = { name: 'name' in patch ? patch.name : (d.name || ''), values: vals, strokes: patch.strokes || [...(d.strokes || [])] };
  fillTable(); if (document.activeElement !== $('#sname')) $('#sname').value = own.name;
  renderOwn();
}
function pickGroup(g) {
  if (!resReady) return;
  if (grp && grp !== g) flushPatch();
  grp = g; patch = {}; hist = []; ownReady = true;
  try { localStorage.setItem('grp-' + code, g) } catch { }
  applyGroup(); tblKey = ''; apply();
}

/* ---------- student panel ---------- */
let tblKey = '';
function buildTable() {
  const key = cfg.weights.join(',');
  $('#thx').textContent = `${cfg.xName}〔${cfg.xUnit}〕`; $('#thy').textContent = `${cfg.yName}〔${cfg.yUnit}〕`;
  if (key !== tblKey) {
    tblKey = key;
    $('#tbl tbody').innerHTML = cfg.weights.map((w, i) => `<tr><th>${esc(fmt(w))}</th><td><input type="text" inputmode="decimal" id="v-${i}" data-w="${esc(w)}" aria-label="${esc(fmt(w))}${esc(cfg.xUnit)}のときの${esc(cfg.yName)}"></td></tr>`).join('');
    fillTable()
  }
  document.querySelectorAll('#tbl input').forEach(i => i.disabled = cfg.lock || !ownReady);
}
function fillTable() { document.querySelectorAll('#tbl input').forEach(i => { if (i !== document.activeElement) { const v = own.values[i.dataset.w]; i.value = isNum(v) ? v : '' } }) }
$('#tbl').addEventListener('input', e => {
  const i = e.target; if (!i.dataset.w) return;
  const s = i.value.replace(/[０-９．－]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/。/g, '.').trim();
  const w = i.dataset.w;
  if (s === '') { delete own.values[w]; i.removeAttribute('aria-invalid'); queue({ values: { [w]: deleteField() } }) }
  else if (isNum(s)) { own.values[w] = +s; i.removeAttribute('aria-invalid'); queue({ values: { [w]: +s } }) }
  else { i.setAttribute('aria-invalid', 'true'); return }
  own.values = { ...own.values }; renderOwn()
});
// Enter は入力の確定だけ（次の欄へは移らない）。日本語入力の変換確定の Enter には何もしない。
$('#tbl').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && e.target.id?.startsWith('v-')) { e.preventDefault(); e.target.blur() } });
$('#sname').addEventListener('input', e => { own.name = e.target.value; queue({ name: own.name }) });
$('#pickGrid').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) pickGroup(b.dataset.g) });
$('#chgGrp').onclick = () => { flushPatch(); grp = null; ownReady = false; try { localStorage.removeItem('grp-' + code) } catch { } apply() };
$('#stabs').addEventListener('click', e => { const b = e.target.closest('[data-stab]'); if (b) { stab = b.dataset.stab; showView(); if (stab === 'all') renderOv() } });
function renderOwn() {
  const hand = cfg.mode === 'hand', showFit = !hand || cfg.reveal;
  const myPts = cfg.plot === 'hand';
  // 生徒が点を打つときは、表の点は出さない（答え合わせ中だけ白抜きで重ねる）
  gs.render({ sets: [{ color: COLORS[0], values: own.values, fit: showFit, noPts: myPts && !cfg.reveal, hollow: myPts }], strokes: own.strokes, erase: tool === 'eraser' });
  drawRuler();
  svgS.classList.toggle('draw', canDraw());
  const k = fitL(own.values);
  $('#kout').innerHTML = showFit && k ? `${cfg.fit === 'linear' ? '近似直線' : '直線'}の式：<b>${esc(eq(k))}</b><br>傾き：${esc(fmt(k.a))} ${esc(cfg.yUnit)} / ${esc(cfg.xUnit)}<br><span class="hint">${esc(cfg.xUnit)}を1増やすと、${esc(cfg.yName)}がこれだけ増えます。</span>` : '';
  $('#ghint').textContent = cfg.lock ? '入力は締め切られました。' : tool === 'eraser' ? '消したい点や線を押してください。' : tool === 'pt' ? '表の値を見て、グラフを押して点を打とう。まちがえたら「消しゴム」か「元に戻す」。' + (cfg.mode === 'hand' ? '打ち終わったら「ペン」で直線を引こう。' : '') : hand ? ('点に合わせて、直線を引こう。「定規」を出して、定規のふちに沿ってなぞるとまっすぐ引けます。「原点に合わせる」で定規のふちが原点から始まります。定規はドラッグで移動。両端の丸を引っぱると、向きと長さを変えられます。') : '表に数字を入れると、点と直線が自動で描かれます。';
}

/* ---------- overview ---------- */
function list() {
  const n = id => /^g\d+$/.test(id) ? +id.slice(1) : 999;
  return Object.entries(results).map(([id, r]) => ({ id, r })).sort((a, b) => n(a.id) - n(b.id) || rname(a.id, a.r).localeCompare(rname(b.id, b.r), 'ja'))
}
function renderOv() {
  const L = list(), fit = cfg.mode === 'auto' || cfg.reveal || isT;
  ga.render({ sets: L.map((x, i) => ({ color: COLORS[i % COLORS.length], values: x.r.values, fit, r: 5 })) });
  $('#ovEmpty').hidden = L.length > 0;
  $('#tall').hidden = !L.length;
  $('#tall').innerHTML = L.length ? `<thead><tr><th>班</th>${cfg.weights.map(w => `<th>${esc(fmt(w))}${esc(cfg.xUnit)}</th>`).join('')}${fit ? '<th>傾き</th>' + (cfg.fit === 'linear' ? '<th>切片</th>' : '') : ''}</tr></thead><tbody>${L.map((x, i) => { const k = fitL(x.r.values); return `<tr data-id="${esc(x.id)}" class="${x.id === sel ? 'sel' : ''}"><td><span class="dot" style="background:${COLORS[i % COLORS.length]}"></span>${esc(rname(x.id, x.r))}${x.id === grp && !isT ? ' ← 自分の班' : ''}</td>${cfg.weights.map(w => `<td>${isNum(x.r.values?.[w]) ? esc(fmt(x.r.values[w])) : '–'}</td>`).join('')}${fit ? `<td>${k ? esc(fmt(k.a)) : '–'}</td>` + (cfg.fit === 'linear' ? `<td>${k ? esc(fmt(k.b)) : '–'}</td>` : '') : ''}</tr>` }).join('')}</tbody>` : '';
  const s = L.find(x => x.id === sel) || L[0], i = s ? L.indexOf(s) : 0;
  $('#dTitle').textContent = s ? rname(s.id, s.r) + ' のグラフ' : '班ごとのグラフ';
  gd.render({ sets: s ? [{ color: COLORS[i % COLORS.length], values: s.r.values, fit: cfg.mode === 'auto' || cfg.reveal, hollow: cfg.plot === 'hand' }] : [], strokes: s ? s.r.strokes : [] });
}
$('#tall').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) { sel = tr.dataset.id; renderOv() } });

/* ---------- settings ---------- */
const F = id => document.getElementById(id);
function fillForm() {
  const set = (id, v) => { const e = F(id); if (e !== document.activeElement) e.type === 'checkbox' || e.type === 'radio' ? e.checked = v : e.value = v };
  set('f-title', cfg.title); set('f-w', cfg.weights.join(', ')); set('f-xn', cfg.xName); set('f-xu', cfg.xUnit); set('f-yn', cfg.yName); set('f-yu', cfg.yUnit);
  set('f-xmax', cfg.xMax); set('f-ymax', cfg.yMax); set('f-flow-' + (cfg.plot === 'hand' ? 'h' : 'a') + (cfg.mode === 'hand' ? 'h' : 'a'), true);
  set('f-fo', cfg.fit !== 'linear'); set('f-fl', cfg.fit === 'linear'); set('f-reveal', cfg.reveal); set('f-share', cfg.share); set('f-groups', cfg.groups); set('f-lock', cfg.lock); set('f-note', cfg.note);
}
// 「生徒がやること」：点の打ち方-直線の引き方（例 hand-auto = 点は生徒・直線は自動）
const flow = () => document.querySelector('input[name=flow]:checked')?.value || `${cfg.plot}-${cfg.mode}`;
function readForm() {
  const ws = [...new Set(F('f-w').value.replace(/[０-９．]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).split(/[,、，\s]+/).filter(isNum).map(Number))].sort((a, b) => a - b).slice(0, 20);
  const pos = (id, d) => { const v = +F(id).value; return v > 0 ? v : d };
  cfg = {
    ...cfg, title: F('f-title').value || DEF.title, weights: ws.length ? ws : cfg.weights, xName: F('f-xn').value, xUnit: F('f-xu').value, yName: F('f-yn').value, yUnit: F('f-yu').value,
    xMax: pos('f-xmax', cfg.xMax), yMax: pos('f-ymax', cfg.yMax), mode: flow().split('-')[1], fit: F('f-fl').checked ? 'linear' : 'origin', plot: flow().split('-')[0], reveal: F('f-reveal').checked, share: F('f-share').checked, groups: Math.max(1, Math.min(40, Math.round(+F('f-groups').value) || cfg.groups)), lock: F('f-lock').checked, note: F('f-note').value
  };
}
$('#form').addEventListener('input', () => { if (!cfgReady || !isT) return; readForm(); apply(); saveCfgD(cfg) });
$('#form').addEventListener('submit', e => e.preventDefault());
$('#fitAxes').onclick = () => {
  if (!cfgReady || !isT) return; const up = m => { const s = nice(m * 1.1); return Math.ceil(m * 1.1 / s) * s };
  const mx = Math.max(...cfg.weights, 1); let my = 0; for (const r of Object.values(results)) for (const [, y] of pts(r.values)) my = Math.max(my, y);
  cfg = { ...cfg, xMax: up(mx), yMax: my > 0 ? up(my) : cfg.yMax }; fillForm(); apply(); saveCfgD(cfg)
};
let caT = 0;
$('#clrAll').onclick = async e => {
  const b = e.currentTarget; if (!fs || !isT) return;
  if (Date.now() - caT > 4000) { caT = Date.now(); b.classList.add('warn'); b.textContent = '本当に消す？もう一度押す'; setTimeout(() => { b.classList.remove('warn'); b.textContent = '全員の結果を消去' }, 4000); return }
  caT = 0; b.classList.remove('warn'); b.textContent = '消去中…';
  try { for (const id of Object.keys(results)) await deleteDoc(doc(fs, 'rooms', code, 'results', id)); own = { ...own, values: {}, strokes: [] }; hist = []; fillTable(); renderOwn(); status('全員の結果を消去しました。') }
  catch (err) { console.error(err); status('消去できませんでした。') }
  b.textContent = '全員の結果を消去'
};

/* ---------- view ---------- */
function apply() {
  document.title = cfg.title; $('#title').textContent = cfg.title;
  $('#modeBadge').textContent = cfg.mode === 'hand' ? 'グラフ：手で引く' : 'グラフ：自動';
  $('#lockBadge').hidden = !cfg.lock;
  $('#note').hidden = !cfg.note; $('#note').textContent = cfg.note;
  fixTool();
  $('#tools').hidden = !(cfg.mode === 'hand' || cfg.plot === 'hand') || cfg.lock;
  for (const id of ['#tPen', '#tRu', '#tOrg']) $(id).hidden = cfg.mode !== 'hand';
  $('#tPt').hidden = cfg.plot !== 'hand';
  $('#sname').disabled = !ownReady || cfg.lock;
  buildTable(); renderOwn(); renderOv(); showView();
  if (isT) fillForm();
}
function showView() {
  const inRoom = !!code;
  $('#home').hidden = inRoom; $('#barWrap').hidden = !(inRoom && isT); $('#foot').hidden = !inRoom || isT;
  $('#modeBadge').hidden = !inRoom; if (!inRoom) $('#lockBadge').hidden = true;
  $('#tabs').hidden = !(inRoom && isT);
  document.querySelectorAll('#tabs button').forEach(x => x.setAttribute('aria-pressed', x.dataset.tab === tab));
  if (!inRoom) { $('#set').hidden = $('#stu').hidden = $('#ov').hidden = $('#stabs').hidden = true; return }
  if (isT) { $('#stabs').hidden = true; $('#set').hidden = tab !== 'set'; $('#ov').hidden = tab !== 'ov'; $('#stu').hidden = tab !== 'stu' }
  else {
    if (!cfg.share) stab = 'me';
    $('#set').hidden = true; $('#stabs').hidden = !cfg.share;
    document.querySelectorAll('#stabs button').forEach(x => x.setAttribute('aria-pressed', x.dataset.stab === stab));
    $('#stu').hidden = stab !== 'me'; $('#ov').hidden = stab !== 'all';
  }
  // 班えらび（先生の「生徒の画面」でも同じ）
  $('#pick').hidden = !!grp; $('#work').hidden = $('#grpBar').hidden = !grp;
  if (!grp) $('#pickGrid').innerHTML = Array.from({ length: cfg.groups }, (_, i) => `<button data-g="g${i + 1}"${resReady ? '' : ' disabled'}>${i + 1}班</button>`).join('');
  else $('#gName').textContent = glabel(grp);
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab; showView() });

/* ---------- home: join / teacher login ---------- */
// ?s=1 が付いたリンク（生徒用リンク・コードで参加）は、先生がログインしていても必ず生徒の画面で開く
const STUDENT = new URLSearchParams(location.search).get('s') === '1';
const go = (c, student) => { location.href = '?c=' + encodeURIComponent(c) + (student ? '&s=1' : '') };
$('#joinF').addEventListener('submit', e => { e.preventDefault(); const c = $('#joinCode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length === 6) go(c, true); else status('授業コードは6文字です。') });
async function googleLogin() {
  try { if (auth.currentUser?.isAnonymous) await signOut(auth); await signInWithPopup(auth, new GoogleAuthProvider()) }
  catch (err) { console.error(err); status('ログインできませんでした：' + (err.code || '')) }
}
$('#gLogin').onclick = googleLogin;

$('#logout').onclick = async () => { await signOut(auth); location.href = './' };
const randCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), v => CODE_CHARS[v % CODE_CHARS.length]).join('');
/* ---------- 授業コードを変える（設定は引き継ぐ。古いコードでは入れなくなる） ---------- */
$('#chgCode').onclick = () => { $('#codeForm').hidden = false; $('#newCode').value = randCode(); $('#newCode').focus() };
$('#codeCancel').onclick = () => { $('#codeForm').hidden = true };
$('#codeRand').onclick = () => { $('#newCode').value = randCode() };
$('#codeForm').addEventListener('submit', async e => {
  e.preventDefault(); if (!isT) return;
  const c = $('#newCode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== 6) { status('授業コードは英数字6文字にしてください。'); return }
  if (c === code) { $('#codeForm').hidden = true; return }
  const btn = $('#codeOk'); btn.disabled = true; btn.textContent = '変更中…';
  try {
    if ((await getDoc(doc(fs, 'rooms', c))).exists()) { status('そのコードはもう使われています。別のコードにしてください。'); return }
    await flushPatch();
    await setDoc(doc(fs, 'rooms', c), { owner: me.uid, cfg, createdAt: serverTimestamp() });
    if ($('#keepRes').checked) for (const [id, r] of Object.entries(results)) if (/^g\d+$/.test(id)) await setDoc(doc(fs, 'rooms', c, 'results', id), { name: r.name || '', values: r.values || {}, strokes: r.strokes || [], at: Date.now() });
    await deleteDoc(doc(fs, 'rooms', code));
    try { const g = localStorage.getItem('grp-' + code); if (g) localStorage.setItem('grp-' + c, g) } catch { }
    go(c);
  } catch (err) { console.error(err); status('コードを変えられませんでした。') }
  finally { btn.disabled = false; btn.textContent = '変更する' }
});
/* ---------- 先生のホーム：Word のような「新規作成」と「最近の授業」 ---------- */
let myRooms = [], newBase = null;
async function createRoom(base, title) {
  let c = '';
  for (let n = 0; n < 5; n++) { c = randCode(); if (!(await getDoc(doc(fs, 'rooms', c))).exists()) break }
  await setDoc(doc(fs, 'rooms', c), { owner: me.uid, cfg: { ...DEF, ...base, title: title || DEF.title, lock: false }, createdAt: serverTimestamp() });
  return c;
}
function openNew(base, what, title) {
  newBase = base; $('#newWhat').textContent = what; $('#newTitle').value = title;
  $('#newForm').hidden = false; $('#newTitle').focus(); $('#newTitle').select();
}
document.querySelector('.tiles').addEventListener('click', e => {
  const t = e.target.closest('[data-new]'); if (!t) return;
  if (t.dataset.new === 'last' && myRooms[0]) openNew(myRooms[0].cfg, '前回の設定の授業', myRooms[0].cfg.title || DEF.title);
  else openNew({}, '白紙の授業', DEF.title);
});
$('#newCancel').onclick = () => { $('#newForm').hidden = true };
$('#newForm').addEventListener('submit', async e => {
  e.preventDefault(); if (!me || me.isAnonymous) return;
  const b = $('#newOk'); b.disabled = true; b.textContent = '作成中…';
  try { go(await createRoom(newBase || {}, $('#newTitle').value.trim())) }
  catch (err) { console.error(err); status('授業を作れませんでした。'); b.disabled = false; b.textContent = '作成' }
});
let delT = 0, delId = '';
$('#roomsT').addEventListener('click', async e => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const r = myRooms.find(x => x.id === b.dataset.id); if (!r) return;
  if (b.dataset.act === 'open') { go(r.id); return }
  if (b.dataset.act === 'copy') { openNew(r.cfg, '「' + (r.cfg.title || DEF.title) + '」の複製', (r.cfg.title || DEF.title) + '（コピー）'); return }
  if (b.dataset.act === 'del') {
    if (delId !== r.id || Date.now() - delT > 4000) { delId = r.id; delT = Date.now(); b.classList.add('warn'); b.textContent = '本当に消す？'; setTimeout(() => { b.classList.remove('warn'); b.textContent = '削除' }, 4000); return }
    b.disabled = true; b.textContent = '削除中…';
    try {
      const rs = await getDocs(collection(fs, 'rooms', r.id, 'results'));
      for (const d of rs.docs) await deleteDoc(d.ref);
      await deleteDoc(doc(fs, 'rooms', r.id));
      status('「' + (r.cfg.title || DEF.title) + '」を削除しました。'); showHome();
    } catch (err) { console.error(err); status('削除できませんでした。'); b.disabled = false; b.textContent = '削除' }
  }
});
$('#newFromRoom').onclick = () => { location.href = './#new' };
async function showHome() {
  showView();
  const signedT = me && !me.isAnonymous;
  $('#role').textContent = signedT ? '先生' : 'ようこそ';
  $('#tOut').hidden = signedT; $('#tIn').hidden = !signedT;
  $('#homeGrid').classList.toggle('teacher', !!signedT); $('#tHead').textContent = signedT ? '先生の授業' : '先生：授業を作る';
  if (!signedT) return;
  $('#tWho').textContent = (me.displayName || me.email || '') + ' でログイン中';
  try {
    const q = await getDocs(query(collection(fs, 'rooms'), where('owner', '==', me.uid)));
    myRooms = q.docs.map(d => ({ id: d.id, cfg: d.data().cfg || {}, at: d.data().createdAt?.toMillis?.() || 0 })).sort((a, b) => b.at - a.at);
    const day = ms => { if (!ms) return ''; const d = new Date(ms); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}` };
    $('#roomsEmpty').hidden = myRooms.length > 0; $('#roomsT').hidden = !myRooms.length;
    $('#roomsT').innerHTML = myRooms.length ? '<thead><tr><th>授業の名前</th><th>授業コード</th><th>作成日</th><th></th></tr></thead><tbody>' + myRooms.map(r => `<tr><td class="t"><a href="?c=${encodeURIComponent(r.id)}">${esc(r.cfg.title || DEF.title)}</a></td><td class="c">${esc(r.id)}</td><td>${esc(day(r.at))}</td><td class="a"><button data-act="open" data-id="${esc(r.id)}">開く</button><button data-act="copy" data-id="${esc(r.id)}">複製</button><button data-act="del" data-id="${esc(r.id)}">削除</button></td></tr>`).join('') + '</tbody>' : '';
    $('#tileLast').hidden = !myRooms.length; $('#lastName').textContent = myRooms[0] ? '「' + (myRooms[0].cfg.title || DEF.title) + '」と同じ設定' : '';
    if (location.hash === '#new') { history.replaceState(null, '', location.pathname); openNew({}, '白紙の授業', DEF.title) }
  } catch (err) { console.error(err) }
}

/* ---------- room ---------- */
async function enterRoom() {
  const tm = setTimeout(() => status('接続に時間がかかっています…'), 10000);
  const snap = await getDoc(doc(fs, 'rooms', code)).catch(() => null);
  if (!snap || !snap.exists()) { clearTimeout(tm); code = null; status('その授業コードは見つかりませんでした。'); showHome(); return }
  const owner = !me.isAnonymous && snap.data().owner === me.uid;
  isT = owner && !STUDENT;
  // 先生が生徒用リンクを開いたときは、下に「先生の画面に戻る」を出す
  $('#tLogin').textContent = owner ? '先生の画面に戻る' : '先生としてログイン';
  $('#tLogin').onclick = owner ? () => go(code) : async () => { await googleLogin(); location.reload() };
  $('#role').textContent = isT ? '先生用画面' : '生徒用画面';
  if (isT) {
    const link = location.origin + location.pathname + '?c=' + code + '&s=1';
    $('#rCode').textContent = code; $('#rLink').textContent = link;
    $('#copyLink').onclick = async () => { try { await navigator.clipboard.writeText(link); status('リンクをコピーしました。') } catch { status(link) } };
  }
  onSnapshot(doc(fs, 'rooms', code), s => {
    clearTimeout(tm);
    // 先生がコードを変えた（または授業を消した）ら、古いコードの画面は閉じる
    if (!s.exists()) { if (cfgReady && !isT) { code = null; cfgReady = false; ownReady = false; grp = null; history.replaceState(null, '', location.pathname); status('授業コードが変わりました。先生から新しいコードを聞いて、入り直してください。'); showHome() } return }
    cfg = { ...DEF, ...(s.data().cfg || {}) }; cfgReady = true; apply()
  }, err => { console.error(err); status('設定を読み込めませんでした。') });
  onSnapshot(collection(fs, 'rooms', code, 'results'), s => {
    const n = {}; s.docs.forEach(d => { n[d.id] = d.data() }); results = n;
    if (!resReady) {
      resReady = true; let g = null; try { g = localStorage.getItem('grp-' + code) } catch { }
      if (g && /^g\d+$/.test(g)) pickGroup(g); else showView();
    } else applyGroup();
    renderOv();
  }, err => { console.error(err); status('結果を読み込めませんでした。') });
}

/* ---------- boot ---------- */
code = (new URLSearchParams(location.search).get('c') || '').toUpperCase().replace(/[^A-Z0-9]/g, '') || null;
apply();
if (!firebaseConfig?.projectId || firebaseConfig.projectId.startsWith('YOUR')) {
  status('firebase-config.js に Firebase の設定値を入れてください。');
} else {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app); fs = getFirestore(app);
  let started = false;
  onAuthStateChanged(auth, async u => {
    me = u;
    if (code) {
      if (!u) { try { await signInAnonymously(auth) } catch (err) { console.error(err); status('接続できませんでした：' + (err.code || '')) } return }
      if (!started) { started = true; enterRoom() }
    } else showHome();
  });
}
