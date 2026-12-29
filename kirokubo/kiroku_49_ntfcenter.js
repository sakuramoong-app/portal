/* 🔔 通知を左上に1つにまとめる（2026/12/29 店長）
   ・左下の 🔔（予約・出勤退勤・お知らせ…）と右下の 📝 台帳の更新（キャストNGも）を、左上の 🔔 ベル → 1つの一覧に
   ・種類ごとにマーク（☎️ 確認電話・📝 台帳・🕐 出勤退勤・📲 アウトコール・📌 仮予約・💸 日払い・📢 お知らせ・⏰ そのほか）。上のボタンで絞りこみ
   ・重要度で背景ごと色：赤＝確認電話がまだ・台帳の更新／黄＝出勤・退勤・アウトコール／白＝そのほか
   ・新しい通知：赤・黄だけ、ベルの下に数秒（あとで・✓ 対応済み）。白はベルの数字だけ
   ・同じ時刻の出勤・退勤が何人か → 声は「3名、出勤の時間です」・一覧には名前を全部
   ・📌 仮予約・💬 返事待ち：予約ごとに「⏰ 次に鳴らす」（30分後・1時間後・3時間後・明日・時刻・もう鳴らさない）。内勤みんな同じ（kb_settings 'ntf_snooze'）
   ・スマホ（body.mob）も同じ一覧（12/29 店長）。スマホは右上の 🔔（kiroku_14 の mobBell）で開く。中身（ntfLog・台帳の更新の読んだ）は今までのものをそのまま使う */
const NC_CAT = {
  call:    { l: "確認電話",       i: "☎️", bg: "#E5484D" },
  daicho:  { l: "台帳の更新",     i: "📝", bg: "#5B8DEF" },
  shift:   { l: "出勤・退勤",     i: "🕐", bg: "#E0A23B" },
  outcall: { l: "アウトコール",   i: "📲", bg: "#E07B39" },
  pending: { l: "仮予約・返事待ち", i: "📌", bg: "#8a6fd1" },
  pay:     { l: "日払い",         i: "💸", bg: "#2e8b57" },
  info:    { l: "お知らせ",       i: "📢", bg: "#C2185B" },
  other:   { l: "そのほか",       i: "⏰", bg: "#8C7B80" },
};
const NC_ORDER = ["call", "daicho", "shift", "outcall", "pending", "pay", "info", "other"];
function ncCatOf(n){
  const k = String(n.kind || ""), t = String(n.text || "");
  if(k === "hour" || k === "pre") return "call";
  if(k === "dc") return "daicho";
  if(["in", "out", "inN", "outN"].includes(k)) return "shift";
  if(k === "outcall") return "outcall";
  if(k === "pending" || /📌 仮予約/.test(t)) return "pending";
  if(/^staff/.test(k) || /👛 日払い|💸/.test(t)) return "pay";
  if(k === "notice" || k === "nevent") return "info";
  return "other";
}
// 3＝赤（いちばん大事）・2＝黄・1＝白
const ncLevel = n => { const c = ncCatOf(n); return c === "call" || c === "daicho" || c === "remind" || c === "diary" ? 3 : c === "shift" || c === "outcall" ? 2 : 1; };
const ncMob = () => document.body.classList.contains("mob");
let ncOpen = false, ncCat = "all", ncTab = "";

/* ---------- 同じ時刻の出勤・退勤はまとめる（inN / outN） ---------- */
{ const __def = ntfDef;
  ntfDef = function(kind){
    if(kind === "inN") return { label: "🌅 出勤の時間（何人か）", def: __def("in").def, voice: true, text: "🌅 {時間}　出勤の時間：{名前}", say: "{内容}名、出勤の時間です" };
    if(kind === "outN") return { label: "🌙 退勤の時間（何人か）", def: __def("out").def, voice: true, text: "🌙 {時間}　退勤の時間：{名前}", say: "{内容}名、退勤の時間です" };
    return __def.apply(this, arguments);
  }; }
{ const __so = soundOf, __vo = voiceOn, base = k => k === "inN" ? "in" : k === "outN" ? "out" : k;
  soundOf = k => __so(base(k)); voiceOn = k => !ncVoiceOff() && __vo(base(k)); }   // 音・声のオン/オフは、ふつうの出勤・退勤と同じ。12/29 店長：社長・「いつもオフ」にした人は読み上げぜんぶオフ
let ncShiftBuf = [];
{ const __notify = notify;
  notify = function(kind, vars, jump){
    if((kind === "in" || kind === "out") && !notify.__flush){
      ncShiftBuf.push({ kind, vars: vars || {}, jump });
      clearTimeout(notify.__st); notify.__st = setTimeout(ncShiftFlush, 60);
      return;
    }
    notify.__fromNotify = true;
    try{ __notify.apply(this, arguments); }finally{ notify.__fromNotify = false; }
    const n = ntfLog[0];
    if(n){ ncPaint(); if(ncLevel(n) >= 2) ncToast({ kind: n.kind, text: n.text, jump: n.jump, id: n.id }); }
  };
  notify.__raw = __notify;
  // 前の notify は「notify.batch / q / t」（まとめて鳴らす入れもの）を使う：前のものと同じ入れものを見る（読みこみのとちゅうで出た通知があっても、からにならない）
  ["batch", "q", "t"].forEach(k => Object.defineProperty(notify, k, { get: () => __notify[k], set: v => { __notify[k] = v; }, configurable: true })); }
function ncShiftFlush(){
  const buf = ncShiftBuf; ncShiftBuf = [];
  const groups = new Map();
  buf.forEach(x => { const k = x.kind + "|" + (x.vars.時間 || ""); if(!groups.has(k)) groups.set(k, []); groups.get(k).push(x); });
  notify.__flush = true;
  try{
    groups.forEach(l => {
      if(l.length === 1) return notify(l[0].kind, l[0].vars, l[0].jump);
      notify(l[0].kind + "N", { 名前: l.map(x => x.vars.名前 || "").join("・"), 時間: l[0].vars.時間 || "", 内容: String(l.length) }, l[0].jump);
    });
  }finally{ notify.__flush = false; }
}

/* ---------- 前の 🔔（左下）・📝（右下）は PC ではかくす。前の「🔔 通知の履歴」ボタンは新しい一覧を開く ---------- */
{ const __rnb = renderNtfBox;
  renderNtfBox = function(open){
    const r = __rnb.apply(this, arguments);
    if(open && !notify.__fromNotify){ ncOpen = true; ncTab = typeof ntfTab === "string" ? ntfTab : ""; ncPaint(); }
    else ncPaint();
    return r;
  }; }
{ const __dcp = dcPaint; dcPaint = function(){ const r = __dcp.apply(this, arguments); ncPaint(); return r; }; }

/* ---------- 📝 台帳の更新を一覧の行に ---------- */
function ncDcRows(){
  let gs = []; try{ gs = dcGroups(dcUnread()); }catch(e){ return []; }
  const out = [];
  gs.forEach(g => g.casts.forEach(c => {
    const by = {}; c.items.forEach(x => { const k = dcKindOf(x); (by[k] = by[k] || []).push(x); });
    const last = c.items.map(x => x.at).sort().pop(), who = [...new Set(c.items.map(x => x.by).filter(Boolean))].join("・");
    out.push({ dc: true, ids: c.items.map(x => x.id).join(","), cid: c.cid, name: c.name, by, at: last, who, items: c.items, ng: !!by.castng });
  }));
  return out;
}
function ncDcOpen(cid, k, extra){
  if(k === "castng" && extra){ if(typeof custWin === "function") custWin(extra); else window.open("customers.html?id=" + encodeURIComponent(extra), "_blank"); return; }
  if(k === "room" && extra){ window.open("index.html?room=" + encodeURIComponent(extra) + "&name=", "_blank"); return; }
  if(cid) window.open("index.html?cast=" + encodeURIComponent(cid) + "&sec=" + encodeURIComponent(k), "_blank");
}
function ncDcHtml(g){
  const chips = DC_ORDER.filter(k => g.by[k]).map(k => {
    const it = g.by[k][0] || {}, extra = k === "castng" ? it.cust : k === "room" ? it.room : "";
    return `<button type="button" class="ncChip" title="台帳のこの場所を開く（変わったところを囲みます）" onclick="event.stopPropagation();ncDcOpen('${esc(g.cid || "")}','${k}','${esc(String(extra || ""))}')">${esc(DC_KINDS[k].l)}${g.by[k].length > 1 ? " ×" + g.by[k].length : ""} ↗</button>`;
  }).join("");
  const what = g.items.slice(0, 4).map(x => `<div class="ncWhat">${esc(String(x.what || "").replace(/\s+/g, " ").slice(0, 120))}</div>`).join("") + (g.items.length > 4 ? `<div class="ncWhat">ほか ${g.items.length - 4}件</div>` : "");
  return `<div class="ncRow lv3"><span class="ncIc" style="--ncC:${NC_CAT.daicho.bg}">${g.ng ? "🚫" : NC_CAT.daicho.i}</span>
    <div class="ncBody"><div class="ncT">${g.ng ? "キャストNG・要注意" : "キャスト台帳の更新"}<span class="ncTag lv3">台帳</span></div>
      <div class="ncTx">【${esc(g.name || "?")}】</div><div class="ncChips">${chips}</div>${what}
      <small>${esc(g.who || "")}${g.who ? "・" : ""}${dcHm(g.at)}</small></div>
    <div class="ncBtns"><button type="button" class="ok" onclick="dcRead('${g.ids}')">✓ 読んだ</button></div></div>`;
}

/* ---------- ⏰ 次に鳴らす（予約ごと・内勤みんな同じ） ---------- */
let NC_SNZ = {};
async function ncSnzLoad(){ try{ const r = q(await sb.from("kb_settings").select("value").eq("key", "ntf_snooze").maybeSingle()); NC_SNZ = (r && r.value && typeof r.value === "object") ? r.value : {}; }catch(e){} }
function ncSnoozed(id){ const s = NC_SNZ[String(id)]; if(!s) return false; if(s.until === "off") return true; return Date.parse(s.until) > Date.now(); }
function ncSnzLabel(id){
  const s = NC_SNZ[String(id)]; if(!s || !ncSnoozed(id)) return "";
  if(s.until === "off") return "🔕 もう鳴らさない";
  const d = new Date(s.until), today = new Date(Date.now() + 9 * 3600e3 - 6 * 3600e3).toISOString().slice(0, 10), dd = new Date(d.getTime() + 9 * 3600e3 - 6 * 3600e3).toISOString().slice(0, 10);
  return "⏰ " + (dd === today ? "" : (d.getMonth() + 1) + "/" + d.getDate() + " ") + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") + " まで鳴らさない";
}
function ncSnzUntil(v){
  const bd = KB.bizDateOf(), now = Date.now();
  if(v === "off") return "off";
  if(/^\d+$/.test(v)) return new Date(now + Number(v) * 60000).toISOString();
  if(v === "tomorrow"){ const t = customDue({ time: "13:00" }, addDays(bd, 1)); return t ? new Date(t).toISOString() : null; }
  const m = String(v).match(/^(\d{1,2}):(\d{2})$/);
  if(m){ let t = customDue({ time: m[1] + ":" + m[2] }, bd); if(t != null && t <= now) t = customDue({ time: m[1] + ":" + m[2] }, addDays(bd, 1)); return t ? new Date(t).toISOString() : null; }
  return null;
}
async function ncSnzSet(id, v){
  id = String(id);
  let until = null;
  if(v === "time"){ ncSnzPick(id); ncRepaintSnz(); return; }   // 12/29 店長：時刻だけでなく日時を選ぶ（小窓）
  if(/^at:/.test(v)){ const t = Date.parse(v.slice(3)); if(!isFinite(t) || t <= Date.now()){ alert("これから先の日時を選んでください"); return; } until = new Date(t).toISOString(); }
  else if(v) until = ncSnzUntil(v);
  await ncSnzLoad();
  const now = Date.now();
  Object.keys(NC_SNZ).forEach(k => { const s = NC_SNZ[k]; if(s && s.until !== "off" && Date.parse(s.until) < now - 86400e3) delete NC_SNZ[k]; });   // 1日すぎたものは消す
  if(until) NC_SNZ[id] = { until, by: KB.operatorName() || "", at: new Date().toISOString() }; else delete NC_SNZ[id];
  try{ q(await sb.from("kb_settings").upsert({ key: "ntf_snooze", value: NC_SNZ, note: "⏰ 仮予約・返事待ち：予約ごとの次に鳴らす時間" })); }
  catch(e){ alert("保存できませんでした：" + (e.message || e)); }
  toast(until ? (until === "off" ? "🔕 この予約は、もう鳴らしません" : "⏰ " + ncSnzLabel(id)) : "🔔 いつもどおり鳴らします");
  ncRepaintSnz();
}
// 📅 日時を指定：日付と時刻をえらぶ小窓（はじめは1時間後）
function ncSnzPick(id){
  let bg = $("ncSnzBg");
  if(!bg){ bg = document.createElement("div"); bg.id = "ncSnzBg"; bg.className = "modal-bg"; document.body.appendChild(bg); KB.closeOnBackdrop(bg, () => bg.classList.remove("show")); }
  const d = new Date(Date.now() + 3600e3); d.setMinutes(Math.ceil(d.getMinutes() / 10) * 10, 0, 0);
  const p = n => String(n).padStart(2, "0"), v0 = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  bg.innerHTML = `<div class="modal" style="max-width:380px"><button class="x" onclick="$('ncSnzBg').classList.remove('show')">×</button>
    <h2>⏰ 次に鳴らす日時</h2>
    <p style="font-size:13px;margin:4px 0 10px">この日時まで、この予約の通知は鳴りません。</p>
    <input type="datetime-local" id="ncSnzAt" value="${v0}" step="600" style="width:100%;box-sizing:border-box;font-family:inherit;font-size:17px;padding:8px 10px;border:2px solid #D9CFF5;border-radius:10px">
    <button type="button" class="btn btn-primary" style="width:100%;margin-top:12px" onclick="ncSnzPickOk(${Number(id)})">この日時にする</button></div>`;
  bg.classList.add("show");
}
function ncSnzPickOk(id){ const v = $("ncSnzAt").value; if(!v) return; const t = new Date(v).getTime(); if(!(t > Date.now())){ alert("これから先の日時を選んでください"); return; } $("ncSnzBg").classList.remove("show"); ncSnzSet(id, "at:" + new Date(t).toISOString()); }
function ncRepaintSnz(){ if(typeof renderList === "function") try{ renderList(); }catch(e){} ncPaint(); }
function ncSnzSel(id){
  const lab = ncSnzLabel(id);
  return `<span class="ncSnz" onclick="event.stopPropagation()">${lab ? `<b>${esc(lab)}</b>` : ""}<select onchange="ncSnzSet(${Number(id)},this.value)" title="この予約の通知を、次にいつ鳴らすか">
    <option value="">${lab ? "🔔 いつもどおりにもどす" : "⏰ 次に鳴らす…"}</option><option value="30">30分後</option><option value="60">1時間後</option><option value="180">3時間後</option><option value="tomorrow">明日（13:00）</option><option value="time">📅 日時を指定…</option><option value="off">🔕 もう鳴らさない</option></select></span>`;
}
// 仮予約のお知らせ（1日4回）：止めている予約は鳴らさない
{ const __ka = kariAll; kariAll = function(){ return __ka.apply(this, arguments).filter(r => !ncSnoozed(r.id)); }; }
// 予約カード：📌 仮予約・💬 返事待ちの予約に「⏰ 次に鳴らす」
const NC_REPLY = ["wait_cast_reply", "wait_guest_reply", "wait_foreign_call", "checking"];
{ const __rc = resCard;
  resCard = function(r){
    const h = __rc.apply(this, arguments);
    if(!r || r.deleted || ["cancel", "tobi", "flowed", "done"].includes(r.status) || !(r.kari_at || NC_REPLY.includes(r.status))) return h;
    return h.replace(`id="rc-${r.id}">`, `id="rc-${r.id}"><div class="rc-snz">${r.kari_at ? "📌 仮予約" : "💬 返事待ち"}の通知：${ncSnzSel(r.id)}</div>`);
  }; }

/* ---------- 左上のベル・一覧・ポップアップ ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
  #ntfBox, #dcBox{display:none !important}   /* 12/29 店長：スマホも左上（スマホは右上の 🔔）の一覧に */
  body.mob #ncBell{display:none !important}
  body.mob #ncPanel{left:8px;right:8px;width:auto;top:56px;max-height:calc(100vh - 68px)} body.mob #ncToast{left:8px;right:8px;width:auto;top:56px}
  body.mob #ncPanel .ncCats button,body.mob #ncPanel .ncTabs button{font-size:13px;padding:5px 10px}
  body:not(.mob) header.kbh{padding-left:58px}
  #ncBell{position:fixed;left:10px;top:10px;z-index:960;width:46px;height:46px;border-radius:50%;border:2.5px solid #F3D6E0;background:#fff;font-size:22px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.15);display:flex;align-items:center;justify-content:center}
  #ncBell.has{border-color:#E5638C} #ncBell.red{border-color:#E5484D;animation:ncRing 1.4s ease-in-out 3}
  @keyframes ncRing{0%,100%{transform:rotate(0)}20%{transform:rotate(-14deg)}40%{transform:rotate(12deg)}60%{transform:rotate(-8deg)}80%{transform:rotate(4deg)}}
  #ncBell b{position:absolute;top:-6px;right:-6px;min-width:20px;height:20px;border-radius:99px;background:#E5484D;color:#fff;font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center;padding:0 5px;font-family:inherit}
  #ncPanel{position:fixed;left:10px;top:64px;z-index:961;width:min(460px,calc(100vw - 20px));max-height:calc(100vh - 80px);display:flex;flex-direction:column;background:#fff;border:2.5px solid #F3D6E0;border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.22);font-size:13.5px;color:#5C4B4F}
  #ncPanel .ncH{display:flex;align-items:center;gap:6px;padding:10px 12px 6px;font-weight:900;font-size:16px} #ncPanel .ncH small{font-size:12px;color:#9C8B8F}
  #ncPanel .ncH span{margin-left:auto;display:flex;gap:4px}
  #ncPanel button{font-family:inherit;font-weight:800;font-size:12.5px;border:1.5px solid #E6DCE0;background:#fff;border-radius:99px;padding:4px 10px;cursor:pointer;color:#5C4B4F}
  #ncPanel button.ok{background:#E5F6EC;border-color:#2e8b57;color:#2e8b57}
  #ncPanel .ncCats{display:flex;flex-wrap:wrap;gap:4px;padding:2px 12px 6px} #ncPanel .ncCats button.on{background:#E5638C;border-color:#E5638C;color:#fff}
  #ncPanel .ncTabs{display:flex;gap:4px;padding:0 12px 6px;align-items:center} #ncPanel .ncTabs button.on{background:#5C4B4F;border-color:#5C4B4F;color:#fff} #ncPanel .ncTabs .alldone{margin-left:auto}
  #ncPanel .ncL{overflow:auto;padding:0 10px 10px;display:flex;flex-direction:column;gap:6px}
  .ncRow{display:flex;gap:9px;align-items:flex-start;padding:9px 10px;border-radius:12px;border:1.5px solid #EEE;background:#fff}
  .ncRow.lv3{background:#FFE6E8;border-color:#F4A3AA} .ncRow.lv2{background:#FFF5D1;border-color:#F2D27A} .ncRow.done{opacity:.6}
  .ncRow .ncIc{flex:0 0 38px;width:38px;height:38px;box-sizing:border-box;border-radius:11px;display:flex;align-items:center;justify-content:center;font-size:20px;background:#fff !important;border:2.5px solid var(--ncC,#ccc);box-shadow:0 2px 0 var(--ncC,#ccc)}
  .ncRow .ncBody{flex:1;min-width:0} .ncRow .ncBody.go{cursor:pointer} .ncRow .ncBody.go:hover .ncTx{text-decoration:underline}
  .ncRow .ncT{font-weight:900;font-size:13.5px;display:flex;align-items:center;gap:6px} .ncRow .ncTx{font-size:13px;line-height:1.5;word-break:break-all}
  .ncRow small{display:block;color:#9C8B8F;font-size:11.5px;margin-top:2px}
  .ncTag{font-size:10.5px;font-weight:900;border-radius:99px;padding:0 7px;margin-left:auto;background:#EEE;color:#666} .ncTag.lv3{background:#E5484D;color:#fff} .ncTag.lv2{background:#E0A23B;color:#fff}
  .ncRow .ncBtns{display:flex;flex-direction:column;gap:3px;flex-shrink:0}
  .ncChips{display:flex;flex-wrap:wrap;gap:4px;margin:3px 0} #ncPanel .ncChip{border-radius:7px;padding:2px 8px;font-size:12px;background:#fff;border-color:#5B8DEF;color:#1D4ED8}
  .ncWhat{font-size:12px;background:rgba(255,255,255,.7);border-left:3px solid #5B8DEF;padding:2px 6px;margin:2px 0;border-radius:0 4px 4px 0}
  .ncSnz{display:inline-flex;flex-wrap:wrap;align-items:center;gap:4px;margin-top:3px} .ncSnz b{font-size:11.5px;color:#6b4fc0} .ncSnz select{font-family:inherit;font-size:12px;border:1.5px solid #D9CFF5;border-radius:8px;padding:2px 4px;background:#fff}
  .rc-snz{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:4px 10px;background:#F6F2FF;font-size:12px;font-weight:800;color:#4B3A8A}
  #ncToast{position:fixed;left:10px;top:64px;z-index:962;display:flex;flex-direction:column;gap:6px;width:min(380px,calc(100vw - 20px))}
  #ncToast .ncRow{box-shadow:0 8px 22px rgba(0,0,0,.22);border-width:2px;animation:ncIn .25s ease-out;flex-wrap:wrap}
  #ncToast .ncBtns{flex-direction:row;flex-basis:100%;justify-content:flex-end}
  @keyframes ncIn{from{transform:translateY(-8px);opacity:0}to{transform:none;opacity:1}}
  #ncToast button{font-family:inherit;font-weight:800;font-size:12px;border:1.5px solid #E6DCE0;background:#fff;border-radius:99px;padding:3px 9px;cursor:pointer;color:#5C4B4F} #ncToast button.ok{background:#E5F6EC;border-color:#2e8b57;color:#2e8b57}
  #ncToast .ncBar{height:3px;background:#E5638C;border-radius:99px;margin-top:5px;animation:ncBar 8s linear forwards} @keyframes ncBar{from{width:100%}to{width:0}}
  html.kb-dark #ncBell,html.kb-dark #ncPanel{background:#24242A;border-color:#4A3A40;color:#EEE}
  html.kb-dark .ncRow{background:#2C2C33;border-color:#444} html.kb-dark .ncRow.lv3{background:#4A2328;border-color:#8A3A44} html.kb-dark .ncRow.lv2{background:#47391B;border-color:#8A6A2A}
  html.kb-dark #ncPanel button,html.kb-dark #ncToast button{background:#33333A;color:#EEE;border-color:#555} html.kb-dark .ncWhat{background:rgba(0,0,0,.2)}
</style>`);
const ncHm = s => { const d = new Date(s); return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
const ncResId = n => { const m = String(n.jump || "").match(/jumpToRes\((\d+)/); return m ? Number(m[1]) : null; };
function ncNtfHtml(n){
  const cat = ncCatOf(n), C = NC_CAT[cat], lv = ncLevel(n), st = n.st || "";
  const txt = String(n.text || "").replace(/^\s*(🔔|⏰|🌅|🌙|📢|📅|💸|👛|🧾|📌)\s*/u, "");
  const rid = cat === "pending" ? ncResId(n) : null;
  return `<div class="ncRow lv${lv}${st === "done" ? " done" : ""}"><span class="ncIc" style="--ncC:${C.bg}">${C.i}</span>
    <div class="ncBody${n.jump ? " go" : ""}" ${n.jump ? `onclick="${esc(n.jump)}"` : ""}><div class="ncT">${esc(C.l)}${lv > 1 ? `<span class="ncTag lv${lv}">${lv === 3 ? "大事" : "時間"}</span>` : ""}</div>
      <div class="ncTx">${esc(txt)}</div>${rid ? ncSnzSel(rid) : cat === "pending" && n.kind === "pending" ? `<small>予約ごとに止めるときは、予約カードの「⏰ 次に鳴らす」から</small>` : ""}
      <small>${ncHm(n.at)}${voiceOn(n.kind) ? "・🗣" : ""}${st === "hold" ? "・⏸ 保留" : st === "done" ? "・✓ 済" : ""}</small></div>
    <div class="ncBtns">${st !== "done" ? `<button type="button" class="ok" onclick="ncMark('${n.id}','done')">✓ 済</button>` : ""}${st !== "hold" ? `<button type="button" onclick="ncMark('${n.id}','hold')">⏸ 保留</button>` : ""}${st ? `<button type="button" onclick="ncMark('${n.id}','')">もどす</button>` : ""}</div></div>`;
}
function ncMark(id, st){ const n = ntfLog.find(x => x.id === id); if(n){ n.st = st; ntfSave(); } ncPaint(); try{ renderNtfBox(); }catch(e){} }
function ncAllDone(){ ntfLog.forEach(n => { if(!n.st) n.st = "done"; }); ntfSave(); ncPaint(); }
function ncCounts(){
  const dc = ncDcRows(), un = ntfLog.filter(n => !n.st);
  return { dc, un, n: un.length + dc.length, red: un.some(n => ncLevel(n) === 3) || dc.length > 0 };
}
function ncPaint(){
  if(!document.body) return;
  let bell = $("ncBell");
  if(!bell){ bell = document.createElement("button"); bell.type = "button"; bell.id = "ncBell"; bell.title = "通知"; bell.onclick = () => { ncOpen = !ncOpen; ncPaint(); }; document.body.appendChild(bell); }
  const C = ncCounts();
  bell.innerHTML = `🔔${C.n ? `<b>${C.n > 99 ? "99+" : C.n}</b>` : ""}`;
  bell.classList.toggle("has", C.n > 0);
  if(C.red && !bell.classList.contains("red")) bell.classList.add("red"); else if(!C.red) bell.classList.remove("red");
  let p = $("ncPanel");
  if(!ncOpen){ if(p) p.remove(); return; }
  { const t = $("ncToast"); if(t) t.innerHTML = ""; }   // 一覧を開いたら、ポップアップは消す（かぶらないように）
  if(!p){ p = document.createElement("div"); p.id = "ncPanel"; document.body.appendChild(p); }
  const showDc = ncTab === "" && (ncCat === "all" || ncCat === "daicho");
  const list = ntfLog.filter(n => (n.st || "") === ncTab && (ncCat === "all" || ncCatOf(n) === ncCat));
  const catN = k => (k === "daicho" ? C.dc.length : 0) + ntfLog.filter(n => !n.st && ncCatOf(n) === k).length;
  const tabN = st => ntfLog.filter(n => (n.st || "") === st && (ncCat === "all" || ncCatOf(n) === ncCat)).length + (st === "" && showDc ? C.dc.length : 0);
  // 赤 → 黄 → 白、その中は新しい順
  // 12/29 店長：すべては 大事かどうかに関係なく、新しい順（時系列）。赤・黄は色でわかる
  const rows = list.slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
  p.innerHTML = `<div class="ncH">🔔 通知${KB.operatorName() ? `<small>（${esc(KB.operatorName())}）</small>` : ""}<span><button type="button" onclick="openSoundSet()">⚙️ 設定</button><button type="button" onclick="ncOpen=false;ncPaint()">×</button></span></div>
    <div class="ncCats"><button type="button" class="${ncCat === "all" ? "on" : ""}" onclick="ncCat='all';ncPaint()">すべて ${C.n}</button>${NC_ORDER.filter(k => catN(k) || ncCat === k).map(k => `<button type="button" class="${ncCat === k ? "on" : ""}" onclick="ncCat='${k}';ncPaint()">${NC_CAT[k].i} ${esc(NC_CAT[k].l)} ${catN(k)}</button>`).join("")}</div>
    <div class="ncTabs">${[["", "未処理"], ["hold", "⏸ 保留"], ["done", "✓ 済"]].map(([k, l]) => `<button type="button" class="${ncTab === k ? "on" : ""}" onclick="ncTab='${k}';ncPaint()">${l} ${tabN(k)}</button>`).join("")}${ncTab === "" && C.un.length ? `<button type="button" class="alldone" onclick="ncAllDone()">ぜんぶ済</button>` : ""}</div>
    <div class="ncL">${(showDc ? C.dc.map(ncDcHtml).join("") : "") + rows.map(ncNtfHtml).join("") || `<div class="ncRow"><div class="ncBody"><div class="ncTx">${ncTab === "hold" ? "保留はありません" : ncTab === "done" ? "済はまだありません" : "未処理の通知はありません"}</div></div></div>`}</div>`;
}
// 🔔 新しい通知（赤・黄）：ベルの下に8秒
function ncToast(x){
  if(ncOpen) return;
  let box = $("ncToast"); if(!box){ box = document.createElement("div"); box.id = "ncToast"; document.body.appendChild(box); }
  const C = NC_CAT[ncCatOf(x)], lv = ncLevel(x), el = document.createElement("div");
  const txt = String(x.text || "").replace(/^\s*(🔔|⏰|🌅|🌙|📢|📅|💸|👛|🧾|📌)\s*/u, "");
  el.innerHTML = `<div class="ncRow lv${lv}"><span class="ncIc" style="--ncC:${C.bg}">${C.i}</span>
    <div class="ncBody${x.jump ? " go" : ""}" ${x.jump ? `onclick="${esc(x.jump)}"` : ""}><div class="ncT">${esc(C.l)}</div><div class="ncTx">${esc(txt)}</div><div class="ncBar"></div></div>
    <div class="ncBtns">${x.dc ? `<button type="button" class="ok" data-a="dc">✓ 読んだ</button>` : `<button type="button" data-a="hold">あとで</button><button type="button" class="ok" data-a="done">✓ 対応済み</button>`}<button type="button" data-a="x" title="閉じる">×</button></div></div>`;
  el.querySelectorAll("button[data-a]").forEach(b => b.onclick = ev => { ev.stopPropagation(); const a = b.dataset.a; if(a === "dc") dcRead(x.ids); else if(a !== "x") ncMark(x.id, a); el.remove(); });
  box.prepend(el);
  while(box.children.length > 3) box.lastChild.remove();
  setTimeout(() => el.remove(), 8000);
}
// 📝 台帳の更新が新しく来たら、ポップアップ（赤）
let ncDcSeen = null;
function ncDcWatch(){

  const d = ncDcRows(), ids = new Set(d.map(g => g.ids));
  if(ncDcSeen){ d.filter(g => !ncDcSeen.has(g.ids)).slice(0, 2).forEach(g => ncToast({ kind: "dc", dc: true, ids: g.ids, text: `【${g.name || "?"}】${g.items.map(x => String(x.what || "").replace(/\s+/g, " ").slice(0, 40)).slice(0, 2).join("／")}`, jump: "" })); }
  ncDcSeen = ids; ncPaint();
}
setInterval(ncDcWatch, 20000); setTimeout(ncDcWatch, 6000);
setTimeout(() => { ncSnzLoad().then(ncRepaintSnz); }, 1500); setInterval(ncSnzLoad, 60000);
setTimeout(ncPaint, 500);
/* 🔇 読み上げをいつもオフ（12/29 店長：社長は読み上げいらない・花井さんもオフでいい）
   ・社長（Googleの社長）は、はじめからオフ
   ・ほかの人は「🔔 通知の設定」のいちばん上の「🔇 このアカウントは読み上げをいつもオフ」で（名前ごと・PCもスマホも同じ・ログインしなおしても残る）
   ・kb_settings 'voice_off' = ["名前", …] */
const ncVoiceList = () => { const v = M.set && M.set.voice_off; return Array.isArray(v) ? v : []; };
function ncVoiceOff(){ if(typeof KB !== "undefined" && KB.IS_OWNER) return true; const me = typeof KB !== "undefined" ? KB.operatorName() : ""; return !!me && ncVoiceList().includes(me); }
async function ncVoiceOffSet(on){
  const me = KB.operatorName(); if(!me){ toast("ポータルで自分の名前を選んでから押してください"); return; }
  let l = [];
  try{ const r = q(await sb.from("kb_settings").select("value").eq("key", "voice_off").maybeSingle()); l = Array.isArray(r && r.value) ? r.value : []; }catch(e){}
  l = l.filter(x => x !== me); if(on) l.push(me);
  try{ q(await sb.from("kb_settings").upsert({ key: "voice_off", value: l, note: "🔇 読み上げをいつもオフにする人（名前）" })); M.set.voice_off = l; toast(on ? "🔇 " + me + " は、読み上げをいつもオフにしました" : "🗣 " + me + " の読み上げをもとにもどしました"); }
  catch(e){ toast("保存できませんでした：" + (e.message || e)); }
  openSoundSet();
}
{ const __oss = openSoundSet;
  openSoundSet = function(){
    const r = __oss.apply(this, arguments);
    const h = document.querySelector("#sndBg .modal h2"), me = KB.operatorName();
    if(h && !$("ncVoBox")) h.insertAdjacentHTML("afterend", KB.IS_OWNER
      ? `<div id="ncVoBox" class="ncVo">🔇 社長のアカウントは、読み上げはいつもオフです</div>`
      : `<label id="ncVoBox" class="ncVo"><input type="checkbox" ${ncVoiceOff() ? "checked" : ""} onchange="ncVoiceOffSet(this.checked)"> 🔇 このアカウント（${esc(me || "名前なし")}）は、読み上げをいつもオフ<small>（PCもスマホも同じ。音はそのまま鳴ります）</small></label>`);
    return r;
  }; }
document.head.insertAdjacentHTML("beforeend", `<style>.ncVo{display:block;background:#F6F2FF;border:1.5px solid #D9CFF5;border-radius:12px;padding:8px 12px;margin:0 0 10px;font-weight:800;font-size:13.5px;color:#4B3A8A;cursor:pointer} .ncVo small{display:block;font-weight:600;font-size:11.5px;color:#7a6a9a} .ncVo input{width:18px;height:18px;vertical-align:middle;margin-right:4px}</style>`);
/* ▶ 左の列（メニュー）をしまったとき、出すボタンを ベルの下にいつも出す（12/29 店長：しまったまま下にスクロールすると、ボタンがいなくなっていた）
   ・ボタンは kiroku_8_layout.js の「◀ しまう／▶」と同じもの（場所だけ変える）。PCだけ */
document.head.insertAdjacentHTML("beforeend", `<style>
  body:not(.mob) .kblay.kbside-off .kbsidebtn{position:fixed;left:10px;top:62px;z-index:959;width:46px;height:46px;padding:0 !important;border-radius:14px;border:2.5px solid #F3D6E0;background:#fff;color:#E5638C;font-size:0 !important;box-shadow:0 4px 14px rgba(0,0,0,.15);display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1}
  body:not(.mob) .kblay.kbside-off .kbsidebtn::before{content:"☰";font-size:19px;font-weight:900}
  body:not(.mob) .kblay.kbside-off .kbsidebtn::after{content:"メニュー";font-size:8.5px;margin-top:2px;color:#8C7B80;font-weight:800}
  body:not(.mob) .kblay.kbside-off .kbsidebtn:hover{background:#FFF0F6}
  html.kb-dark body:not(.mob) .kblay.kbside-off .kbsidebtn{background:#2C2C33;border-color:#555}
</style>`);
/* 🔔 通知の一覧：外をクリックしたら閉じる（12/29 店長）
   ・一覧の中・ベル・一覧から開いた小窓（声かけ・リマインド・設定・顧客台帳…）・ポップアップを押したときは閉じない */
document.addEventListener("click", ev => {
  if(!ncOpen) return;
  const t = ev.target;
  if(!t || !document.contains(t)) return;   // 押したとたんに描きなおされたボタン（一覧の中）
  if(t.closest("#ncPanel,#ncBell,#ncToast,#mob .mbtn,#mfMenuBtn,.modal-bg,.modal,#cwBg,#daBg,#rmBg")) return;
  ncOpen = false; ncPaint();
});
