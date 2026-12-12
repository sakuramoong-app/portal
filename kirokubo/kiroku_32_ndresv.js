/* 📅 探す → 日にち未定に「予約状況」（2026/12/12 店長：画面イメージ CC4JD7… でOK）
   ① 出勤日の札に、出勤時間のバー（赤＝予約）と「予約○・空き○h」。枠の色：緑＝空き多い／黄＝少し／赤の点線＝うまり
   ② ☆キープ中の子 → 上に見比べ表（縦＝キャスト・横＝日にち）。日にち未定では「キャストで絞る」は出さない
   ③ 札・マスを押す → その日の予約と空き時間の小窓（「＋ この日で予約」で、前と同じくその日・その子で探す）
   ・見る先：2週間／1か月（えらんだほうを覚える）
   ・予約はキャンセル・トビ・流れたをのぞく。1000件ずつ全部読む */
const ND_OFF = ["cancel", "tobi", "flowed"];
let ND_SPAN = 14; try{ ND_SPAN = Number(localStorage.getItem("fsNdSpan")) === 30 ? 30 : 14; }catch(e){}
let ND_BK = {}, ND_SH = {}, ND_L = [], ND_DATES = [];   // ND_BK["cid|日"]＝予約、ND_SH["cid|日"]＝シフト
function ndSpanSet(n){ ND_SPAN = n === 30 ? 30 : 14; try{ localStorage.setItem("fsNdSpan", String(ND_SPAN)); }catch(e){} if($("fs_nodate") && $("fs_nodate").checked) fsNoDatePaint(); else ndCmpDate(); }
// 予約の時刻 → 営業日の時（朝6時前は 24〜29）
function ndHour(t){ if(!t) return null; const d = new Date(new Date(t).getTime() + 9 * 36e5); let h = d.getUTCHours() + d.getUTCMinutes() / 60; if(h < 6) h += 24; return h; }
// その日の予約状況：バー・予約数・空き時間
function ndInfo(sh, bks){
  const s = Number(sh.start), e = Number(sh.end), len = Math.max(0.5, e - s);
  const iv = bks.map(r => { const a = ndHour(r.start_at), b = ndHour(r.end_at); return a == null ? null : [Math.max(s, a), Math.min(e, b == null ? a + 1 : b)]; })
    .filter(x => x && x[1] > x[0]).sort((x, y) => x[0] - y[0]);
  const m = []; iv.forEach(x => { const l = m[m.length - 1]; if(l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else m.push([x[0], x[1]]); });
  const used = m.reduce((t, x) => t + x[1] - x[0], 0), free = Math.max(0, len - used), ratio = free / len;
  const gaps = []; let p = s; m.forEach(x => { if(x[0] - p >= 0.5) gaps.push([p, x[0]]); p = Math.max(p, x[1]); }); if(e - p >= 0.5) gaps.push([p, e]);
  return { n: bks.length, free, gaps, tone: ratio > 0.6 ? "g" : ratio > 0.3 ? "y" : "r",
    segs: m.map(x => ({ l: (x[0] - s) / len * 100, w: (x[1] - x[0]) / len * 100 })) };
}
const ndBar = (segs, h) => `<span class="ndbar" style="height:${h || 7}px">${segs.map(x => `<i style="left:${x.l.toFixed(1)}%;width:${Math.max(2, x.w).toFixed(1)}%"></i>`).join("")}</span>`;
const ndH = n => (Math.round(n * 2) / 2) + "h";
async function ndLoadBk(from, to){
  const out = [];
  for(let i = 0; i < 50; i++){
    const d = q(await sb.from("kb_reservations").select("id,biz_date,cast_id,start_at,end_at,course,area,status,store_key,dummy_name").eq("deleted", false).not("cast_id", "is", null)
      .gte("biz_date", from).lte("biz_date", to).order("id").range(i * 1000, i * 1000 + 999)) || [];
    out.push(...d); if(d.length < 1000) break;
  }
  const map = {}; out.filter(r => !ND_OFF.includes(r.status)).forEach(r => { (map[r.cast_id + "|" + r.biz_date] = map[r.cast_id + "|" + r.biz_date] || []).push(r); });
  return map;
}
// この先 ND_SPAN 日の、出勤（受付ずみのシフト）と予約状況をまとめて読む（予約は1分だけ覚えておく）
let ND_BKC = { k: "", at: 0, map: {} };
async function ndLoadAll(){
  const from = KB.bizDateOf(), dates = []; for(let i = 0; i < ND_SPAN; i++) dates.push(addDays(from, i));
  const shs = await Promise.all(dates.map(d => loadShifts(d).catch(() => ({}))));
  const k = from + "|" + ND_SPAN;
  let bk = ND_BKC.k === k && Date.now() - ND_BKC.at < 60000 ? ND_BKC.map : null;
  if(!bk){ try{ bk = await ndLoadBk(from, dates[dates.length - 1]); ND_BKC = { k, at: Date.now(), map: bk }; }catch(e){ bk = {}; } }
  const sh = {};
  const L = M.casts.filter(c => c.status !== "left").map(c => {
    const ds = dates.map((d, i) => ({ d, s: (shs[i] || {})[c.shift_name] || (shs[i] || {})[c.official_name] })).filter(x => x.s && !x.s.dropped);
    ds.forEach(x => { sh[c.id + "|" + x.d] = x.s; x.info = ndInfo(x.s, bk[c.id + "|" + x.d] || []); });
    return { c, ds };
  }).filter(x => x.ds.length);
  return { L, dates, bk, sh };
}
fsNoDatePaint = async function(){
  const out = $("fsOut"); if(!out) return;
  const seq = ++fsNdSeq;
  out.innerHTML = `<div class="hint2" style="font-size:12.5px;color:var(--sub);margin-top:6px">好みに合う子と、この先${ND_SPAN === 30 ? "1か月" : "2週間"}の出勤・予約を探しています…</div>`;
  if(!profById) await loadProfs().catch(() => {});
  const A = await ndLoadAll();
  if(seq !== fsNdSeq) return;
  ND_BK = A.bk; ND_SH = A.sh; const dates = A.dates;
  const has = FS_CONDS.length || fsPlay.size;
  const dl = d => { const x = new Date(d + "T12:00:00Z"); return `${x.getUTCMonth() + 1}/${x.getUTCDate()}(${DOW[x.getUTCDay()]})`; };
  const store = $("f_store") ? $("f_store").value : "";
  const L = A.L.map(x => Object.assign({}, x, { sc: fsScore(x.c) })).sort((a, b) => (b.sc.rate ?? 0) - (a.sc.rate ?? 0) || a.ds[0].d.localeCompare(b.ds[0].d));
  ND_L = L; ND_DATES = dates;
  fsCasts.clear();
  const pick = null;
  const L2 = pick || (has ? L.filter(x => x.sc.rate > 0) : L);
  const top = (FS_KANA && !pick ? L2.filter(x => fsKanaRow(x.c) === FS_KANA) : L2).slice(0, FS_KANA || pick ? 200 : 30);
  const rowsN = r => L2.filter(x => fsKanaRow(x.c) === r).length;
  const span = `<span class="ndspan">見る先 <button type="button" class="${ND_SPAN === 14 ? "on" : ""}" onclick="ndSpanSet(14)">2週間</button><button type="button" class="${ND_SPAN === 30 ? "on" : ""}" onclick="ndSpanSet(30)">1か月</button></span>`;
  const legend = `<div class="ndleg"><span><i class="ndk bk"></i>予約</span><span><i class="ndk fr"></i>空き（出勤中）</span><span><i class="ndb g"></i>空き多い</span><span><i class="ndb y"></i>空き少し</span><span><i class="ndb r"></i>うまり</span></div>`;
  const cmp = `<div id="ndCmp"></div>`;
  out.innerHTML = `<div class="fshead">📅 日にち未定：${pick ? "えらんだ子" : has ? "希望に合う子" : `この先${ND_SPAN === 30 ? "1か月" : "2週間"}に出勤がある子`} <b>${top.length}人</b>${has && !pick ? ` <span class="fsask-n">条件 ${FS_CONDS.length + fsPlay.size}こ・マッチ率の高い順</span>` : pick ? `<span class="hint2">（キャストで絞るを外すと、ぜんぶ出ます）</span>` : `<span class="hint2">（上でお客様の希望を足すと、合う子にしぼれます）</span>`}${span}</div>`
    + legend + cmp
    + (pick ? "" : `<div class="fskana"><button type="button" class="${FS_KANA ? "" : "on"}" onclick="fsKanaSet('')">ぜんぶ</button>${FS_KANA_ROWS.map(([r]) => { const n = rowsN(r); return `<button type="button" class="${FS_KANA === r ? "on" : ""}" ${n ? "" : "disabled"} onclick="fsKanaSet('${r}')">${r}${n ? `<small>${n}</small>` : ""}</button>`; }).join("")}</div>`)
    + (top.length ? `<div class="fsgrid">${top.map((x, i) => `<div class="fsrow fscard ok" data-cid="${esc(x.c.id)}">${i === 0 && has && !pick ? `<span class="fsbest">👑 おすすめ</span>` : ""}
      <div class="fsc-top">${typeof KBF !== "undefined" ? KBF.img(x.c, 52, store) : ""}<div class="fsc-n"><b>${esc(castName(x.c.id))}</b>${x.sc.rate != null ? `<span class="fsrate2 ${x.sc.rate >= 80 ? "hi" : x.sc.rate < 50 ? "lo" : ""}">マッチ ${x.sc.rate}%</span>` : ""}</div></div>
      ${x.sc.parts.length ? fsPartsHtml(x.sc.parts) : ""}
      <div class="tm-dms fsnd-days">${x.ds.map(o => `<button type="button" class="tm-dm nddm ${o.info.tone}" onclick="ndOpen('${x.c.id}','${o.d}')">${esc(dl(o.d))}<small>${fmtHour(o.s.start)}〜${fmtHour(o.s.end)}</small>${ndBar(o.info.segs)}<small class="ndn">予約${o.info.n}・空き${ndH(o.info.free)}</small></button>`).join("")}</div></div>`).join("")}</div>`
      : `<div class="warn" style="margin-top:4px">合う子の出勤が、この先${ND_SPAN === 30 ? "1か月" : "2週間"}にありません</div>`);
  fsKeepPaint();
};
// ③ 小窓：その日の予約と空き
function ndOpen(cid, d){
  const sh = ND_SH[cid + "|" + d]; if(!sh) return;
  const bks = (ND_BK[cid + "|" + d] || []).slice().sort((a, b) => String(a.start_at).localeCompare(String(b.start_at)));
  const info = ndInfo(sh, bks), x = new Date(d + "T12:00:00Z");
  let bg = $("ndBg");
  if(!bg){ document.body.insertAdjacentHTML("beforeend", `<div class="modal-bg" id="ndBg" onclick="if(event.target===this)ndClose()"><div class="modal" style="max-width:520px"><button class="x" onclick="ndClose()" aria-label="閉じる">×</button><h2 id="ndTitle"></h2><div id="ndBody"></div></div></div>`); bg = $("ndBg"); }
  $("ndTitle").textContent = `📅 ${castName(cid)}　${x.getUTCMonth() + 1}/${x.getUTCDate()}(${DOW[x.getUTCDay()]})`;
  $("ndBody").innerHTML = `<div class="hint2" style="margin-bottom:6px">出勤 ${fmtHour(sh.start)}〜${fmtHour(sh.end)}${sh.confirmed ? "" : "（未確定）"}</div>${ndBar(info.segs, 14)}
    <div class="ndax"><span>${fmtHour(sh.start)}</span><span>${fmtHour(sh.end)}</span></div>
    <div style="font-weight:800;margin:10px 0 4px">予約 ${bks.length}件</div>
    ${bks.length ? bks.map(r => `<div class="ndbk"><b>${hm(r.start_at)}〜${hm(r.end_at)}</b><span>${esc(r.course || "")}${/^\d+$/.test(r.course || "") ? "分" : ""}</span><span>${esc(r.area || "")}</span><span>${esc(storeLabel(r.store_key))}${r.dummy_name ? " 🎭" + esc(r.dummy_name) : ""}</span><em>${esc(STATUS[r.status] || r.status || "")}</em></div>`).join("") : `<div class="hint2">まだ予約はありません</div>`}
    <div style="margin-top:10px"><b>空き：</b>${info.gaps.length ? info.gaps.map(g => `${fmtHour(g[0])}〜${fmtHour(g[1])}`).join(" ／ ") : "なし"}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">${KB.CAN_EDIT ? `<button type="button" class="btn btn-primary" onclick="ndClose();fsNdGo('${d}','${cid}')">＋ この日で予約</button>` : ""}<button type="button" class="btn btn-ghost" onclick="ndClose()">閉じる</button></div>`;
  bg.classList.add("show");
}
function ndClose(){ const bg = $("ndBg"); if(bg) bg.classList.remove("show"); }
document.head.insertAdjacentHTML("beforeend", `<style>
  .ndbar{position:relative;display:block;width:100%;border-radius:3px;background:#E6E1EA;overflow:hidden;margin:3px 0 2px}
  .ndbar i{position:absolute;top:0;bottom:0;background:#E5606B}
  .nddm{display:inline-flex;flex-direction:column;align-items:stretch;min-width:96px}
  .nddm.g{border-color:#3E9E78!important}.nddm.y{border-color:#D99A2B!important}.nddm.r{border:2px dashed #D9534F!important}
  .nddm .ndn{font-weight:800}
  .ndspan{margin-left:10px;display:inline-flex;align-items:center;gap:4px;font-size:12.5px;font-weight:700}
  .ndspan button{border:1px solid var(--line,#ddd);background:transparent;color:inherit;border-radius:99px;padding:3px 10px;font:inherit;cursor:pointer}
  .ndspan button.on{background:#6E5BD6;border-color:#6E5BD6;color:#fff}
  .ndleg{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--sub);margin:6px 0}
  .ndleg span{display:inline-flex;align-items:center;gap:4px}
  .ndk{display:inline-block;width:18px;height:8px;border-radius:2px}.ndk.bk{background:#E5606B}.ndk.fr{background:#E6E1EA}
  .ndb{display:inline-block;width:12px;height:12px;border-radius:3px;border:2px solid}.ndb.g{border-color:#3E9E78}.ndb.y{border-color:#D99A2B}.ndb.r{border:2px dashed #D9534F}
  .ndcmp{margin:8px 0 10px}.ndcmp-h{font-weight:900;font-size:14px;margin-bottom:4px}.ndcmp-h small{font-weight:400;color:var(--sub);margin-left:6px}
  .ndcmp-w{overflow-x:auto;border:1px solid var(--line,#e5e0e3);border-radius:12px;padding:6px}
  .ndcmp table{border-collapse:separate;border-spacing:3px;font-size:11.5px}
  .ndcmp th{font-weight:700;min-width:58px}.ndcmp th.sun{color:#D9534F}.ndcmp th.sat{color:#3A7BD5}
  .ndcmp th.nm{position:sticky;left:0;z-index:1;background:var(--card,#fff);text-align:left;font-size:13px;font-weight:900;padding-right:6px;min-width:56px}
  .ndcell{width:60px;display:flex;flex-direction:column;align-items:stretch;gap:1px;border:2px solid;border-radius:8px;background:transparent;color:inherit;padding:3px 4px;font:inherit;text-align:left;cursor:pointer}
  .ndcell.g{border-color:#3E9E78}.ndcell.y{border-color:#D99A2B}.ndcell.r{border:2px dashed #D9534F}
  .ndcell small{font-size:10px;color:var(--sub)}
  .ndoff{width:60px;height:44px;display:flex;align-items:center;justify-content:center;border:1px dashed var(--line,#ddd);border-radius:8px;color:var(--sub);font-size:11px;box-sizing:border-box}
  .ndax{display:flex;justify-content:space-between;font-size:11px;color:var(--sub)}
  .ndbk{display:flex;flex-wrap:wrap;gap:10px;align-items:center;border:1px solid var(--line,#e5e0e3);border-radius:10px;padding:6px 10px;margin-bottom:5px;font-size:13.5px}
  .ndbk em{margin-left:auto;font-style:normal;color:var(--sub);font-size:12px}
</style>`);
// ② 見比べ表：☆キープ中の子（12/12 店長：キャストで絞るではなく、キープで見比べる）
function ndCmpPaint(){
  const box = $("ndCmp"); if(!box) return;
  const ids = (typeof FS_KEEP !== "undefined" ? FS_KEEP : []);
  if(!ids.length){ box.innerHTML = `<div class="hint2" style="margin:4px 0 8px">☆ キープを押した子は、ここで出勤日と予約を見比べられます</div>`; return; }
  const dates = ND_DATES;
  box.innerHTML = `<div class="ndcmp"><div class="ndcmp-h">👀 キープ中の子を見比べ（${ids.length}人・${ND_SPAN === 30 ? "1か月" : "2週間"}）<small>マスを押すと、その日の予約と空き</small></div><div class="ndcmp-w"><table><tr><th></th>${dates.map(d => { const w = new Date(d + "T12:00:00Z").getUTCDay(); return `<th class="${w === 0 ? "sun" : w === 6 ? "sat" : ""}">${Number(d.slice(5, 7))}/${Number(d.slice(8))}<br><small>${DOW[w]}</small></th>`; }).join("")}</tr>`
    + ids.map(id => { const x = ND_L.find(y => y.c.id === id) || { ds: [] };
      const c = M.casts.find(y => y.id === id), sc = c && (FS_CONDS.length || fsPlay.size) ? fsScore(c) : null;
      return `<tr><th class="nm">${esc(castName(id))}${sc && sc.rate != null ? `<br><span class="fsrate2 ${sc.rate >= 80 ? "hi" : sc.rate < 50 ? "lo" : ""}">マッチ ${sc.rate}%</span>${ndParts(sc)}` : ""}</th>${dates.map(d => { const o = x.ds.find(y => y.d === d); if(!o) return `<td><div class="ndoff">休</div></td>`;
        return `<td><button type="button" class="ndcell ${o.info.tone}" onclick="ndOpen('${id}','${d}')"><small>${fmtHour(o.s.start).replace(":00", "")}-${fmtHour(o.s.end).replace(":00", "")}</small>${ndBar(o.info.segs)}<b>予約${o.info.n}</b></button></td>`; }).join("")}</tr>`; }).join("") + `</table></div></div>`;
}
{ const __kp = fsKeepPaint; fsKeepPaint = function(){ const r = __kp.apply(this, arguments); try{ if($("fs_nodate") && $("fs_nodate").checked) ndCmpPaint(); else ndCmpDate(); }catch(e){} return r; }; }
// 12/12 店長：「キャストで絞る（文字だけ）」はなくす。選ぶのは写真つきの札の ☆キープ
//   日にち未定から「＋ この日で予約」：その子はキープにして（光る）、その日の全員を出す（前は その子だけに絞っていた・外すボタンがなくなるので）
fsNdGo = function(d, cid){ if($("fs_nodate")) $("fs_nodate").checked = false; fsCasts.clear(); if(cid && !FS_KEEP.includes(cid)) FS_KEEP.push(cid); fsGoDay(d); };
document.head.insertAdjacentHTML("beforeend", `<style>details.fssub:has(#fs_castChips){display:none!important}</style>`);
{ const __fpc = fsPaint; fsPaint = async function(){ try{ fsCasts.clear(); }catch(e){} return __fpc.apply(this, arguments); }; }   // 絞りの文字の札はもうないので、絞りは残さない
// 12/12 店長：日付で探すとき（当日・日付指定）は、☆キープした子の「その日だけ」の見比べ表（出勤・予約のバー・空き・マッチ率）
//   明日以降で日にちが決まっていないときは「日にち未定」（この先の見比べ表）を使う
let ndDmSeq = 0;
async function ndCmpDate(){
  const out = $("fsOut"); if(!out || ($("fs_nodate") && $("fs_nodate").checked)) return;
  const ids = typeof FS_KEEP !== "undefined" ? FS_KEEP : [];
  let box = $("ndCmp");
  if(!ids.length){ if(box) box.remove(); return; }
  if(!box){ const kp = $("fsKeep"), head = out.querySelector(".fshead"); const at = kp || head; (at || out).insertAdjacentHTML(at ? "afterend" : "afterbegin", `<div id="ndCmp"></div>`); box = $("ndCmp"); }
  const d = ($("fs_date") && $("fs_date").value) || ($("f_day") && $("f_day").value) || day;
  const seq = ++ndDmSeq;
  if(!profById && (FS_CONDS.length || fsPlay.size)) await loadProfs().catch(() => {});
  let sh = {}, bk = {};
  try{ [sh, bk] = await Promise.all([loadShifts(d), ndLoadBk(d, d)]); }catch(e){}
  if(seq !== ndDmSeq || !$("ndCmp")) return;
  const has = FS_CONDS.length || fsPlay.size, x = new Date(d + "T12:00:00Z");
  const rows = ids.map(id => { const c = M.casts.find(y => y.id === id); const s = c && ((sh || {})[c.shift_name] || (sh || {})[c.official_name]);
    const ok = s && !s.dropped; if(ok){ ND_SH[id + "|" + d] = s; ND_BK[id + "|" + d] = bk[id + "|" + d] || []; }
    return { id, c, s: ok ? s : null, info: ok ? ndInfo(s, bk[id + "|" + d] || []) : null, sc: c && has ? fsScore(c) : null }; });
  // 時刻の目もり：キープした子の出勤のいちばん早い〜いちばん遅い
  const on = rows.filter(r => r.s), t0 = on.length ? Math.min(...on.map(r => Number(r.s.start))) : 12, t1 = on.length ? Math.max(...on.map(r => Number(r.s.end))) : 29, w = Math.max(1, t1 - t0);
  const ticks = []; for(let h = Math.ceil(t0); h <= t1; h += 2) ticks.push(h);
  box.innerHTML = `<div class="ndcmp"><div class="ndcmp-h">👀 キープ中の子を見比べ（${x.getUTCMonth() + 1}/${x.getUTCDate()}(${DOW[x.getUTCDay()]})・${ids.length}人）<small>行を押すと、その日の予約と空き</small></div>${ND_LEGEND}
    <div class="ndday">${rows.map(r => `<button type="button" class="ndrow ${r.info ? r.info.tone : "off"}" ${r.s ? `onclick="ndOpen('${r.id}','${d}')"` : "disabled"}>
      <span class="ndrow-n"><b>${esc(castName(r.id))}</b>${r.sc && r.sc.rate != null ? `<span class="fsrate2 ${r.sc.rate >= 80 ? "hi" : r.sc.rate < 50 ? "lo" : ""}">マッチ ${r.sc.rate}%</span>${ndParts(r.sc)}` : ""}</span>
      ${r.s ? `<span class="ndrow-t">${fmtHour(r.s.start)}〜${fmtHour(r.s.end)}</span>
      <span class="ndrow-b"><span class="ndtrack"><span class="ndshift" style="left:${((r.s.start - t0) / w * 100).toFixed(1)}%;width:${((r.s.end - r.s.start) / w * 100).toFixed(1)}%">${ndBar(r.info.segs, 12)}</span></span></span>
      <span class="ndrow-s">予約${r.info.n}・空き${ndH(r.info.free)}<small>${r.info.gaps.length ? "空き " + r.info.gaps.map(g => `${fmtHour(g[0])}〜${fmtHour(g[1])}`).join("／") : "空きなし"}</small></span>`
      : `<span class="ndrow-t">この日は出勤なし</span><span></span><span></span>`}</button>`).join("")}
      <div class="ndrow ax"><span></span><span></span><span class="ndrow-b"><span class="ndtrack ax">${ticks.map(h => `<i style="left:${((h - t0) / w * 100).toFixed(1)}%">${fmtHour(h).replace(":00", "")}</i>`).join("")}</span></span><span></span></div></div></div>`;
}
const ND_LEGEND = `<div class="ndleg"><span><i class="ndk bk"></i>予約</span><span><i class="ndk fr"></i>空き（出勤中）</span><span><i class="ndb g"></i>空き多い</span><span><i class="ndb y"></i>空き少し</span><span><i class="ndb r"></i>うまり</span></div>`;
{ const __fpd = fsPaint; fsPaint = async function(){ const r = await __fpd.apply(this, arguments); try{ if(!($("fs_nodate") && $("fs_nodate").checked)) ndCmpDate(); }catch(e){} return r; }; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .ndday{display:flex;flex-direction:column;gap:5px;border:1px solid var(--line,#e5e0e3);border-radius:12px;padding:8px}
  .ndrow{display:grid;grid-template-columns:minmax(150px,1.2fr) 110px minmax(160px,1.6fr) 200px;gap:10px;align-items:center;border:2px solid;border-radius:10px;background:transparent;color:inherit;font:inherit;text-align:left;padding:6px 10px;cursor:pointer}
  .ndrow.g{border-color:#3E9E78}.ndrow.y{border-color:#D99A2B}.ndrow.r{border:2px dashed #D9534F}.ndrow.off{border:1px dashed var(--line,#ddd);cursor:default;opacity:.7}
  .ndrow.ax{border:0;padding:0 12px;cursor:default}
  .ndrow-n{display:flex;flex-direction:column;gap:2px}.ndrow-t{font-size:13px;color:var(--sub)}
  .ndrow-s{font-weight:800;font-size:13px;display:flex;flex-direction:column}.ndrow-s small{font-weight:400;color:var(--sub);font-size:11.5px}
  .ndtrack{position:relative;display:block;height:14px}.ndtrack.ax{height:14px;font-size:10.5px;color:var(--sub)}.ndtrack.ax i{position:absolute;transform:translateX(-50%);font-style:normal}
  .ndshift{position:absolute;top:0;bottom:0}.ndshift .ndbar{margin:0}
  @media (max-width:700px){ .ndrow{grid-template-columns:1fr 1fr} .ndrow-b{grid-column:1/-1} .ndrow.ax{display:none} }
</style>`);
// 12/12 店長：キープしてからお客様の希望（タイプ・Pサイズなど）を押しても、見比べのマッチ率が出るように（どちらの順でも）
//   希望を変えたとき：日付で探す → 札のマッチ率をつけたあと、その日の見比べも作りなおす／日にち未定 → 一覧と見比べを作りなおす
{ const __aa = fsAskApply; fsAskApply = function(){
  if($("fs_nodate") && $("fs_nodate").checked){
    if(!profById && (FS_CONDS.length || fsPlay.size)){ loadProfs().then(() => fsNoDatePaint()).catch(() => {}); return; }
    return fsNoDatePaint();
  }
  const r = __aa.apply(this, arguments);
  try{ if(!profById && (FS_CONDS.length || fsPlay.size)) loadProfs().then(() => fsKeepPaint()).catch(() => {}); else fsKeepPaint(); }catch(e){}   // キープの「くらべる」も、その日の見比べも作りなおす
  return r;
}; }
// 12/12 店長：見比べにも、えらんだ希望の中身（○📐16cm ×👗ニューハーフ など）を出す（キープの「くらべる」と同じ印）
function ndParts(sc){ return sc && sc.parts && sc.parts.length ? `<span class="fsres ndres">${sc.parts.map(p => `<i class="${p.mark === "ok" ? "ok" : p.mark === "tri" ? "num" : p.mark === "unk" ? "unk" : "ng"}">${fsMarkIcon(p.mark)}${esc(p.t)}</i>`).join("")}</span>` : ""; }
document.head.insertAdjacentHTML("beforeend", `<style>.ndres{display:flex;flex-wrap:wrap;gap:3px;margin-top:3px;font-size:11.5px}.ndcmp th.nm .ndres{max-width:160px}</style>`);
