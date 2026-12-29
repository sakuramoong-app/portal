/* 🔔 内勤への通知を足す（2026/11/18 店長）
   ① 📝 キャスト台帳の更新：台帳で保存されたら（kb_settings 'daicho_updates'）、記録簿の右下の枠に出す（🔔 とは別・読むまで消えない）。1分ごとに見る。自分で直したものは出さない
      押すと台帳のその子を開く
   ② 💸 日払いの書きわすれ：前日〜3日前の記録簿で、内勤の日払いの「金額」か「どこから」が空なら、その内勤さんに通知（ログインしている人ごと・1日1回） */
// 📝 台帳の更新は 🔔 とは別の枠に出す（2026/11/20 店長）：「✓ 読んだ」を押すまで消えない・⏰ あとで（スヌーズ）
NTF_KINDS.staffpay = { label: "💸 日払いの書きわすれ（前日〜3日前）", def: "triple", voice: true, text: "💸 {時間}の日払い：{内容}", say: "日払いの書きわすれがあります" };
const dcSeenKey = () => "kbDcSeen:" + (KB.operatorName() || "-");
const dcReadKey = () => "kbDcRead:" + (KB.operatorName() || "-");
const dcSnzKey = () => "kbDcSnooze:" + (KB.operatorName() || "-");
const dcLs = (k, d) => { try{ const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; }catch(e){ return d; } };
const dcLsSet = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
let DC_LIST = [], dcOpen = true;
const dcHm = s => { const d = new Date(s); return (d.getMonth() + 1) + "/" + d.getDate() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
// 2026/11/30 店長：出すのは受付にかかわる4つだけ（kind。前の記録は what の頭で見分ける）。重要な順：💴 バック → 📋 受付ルール → 🎁 個人オプション → 🗓 記録
const DC_KINDS = { terms: { l: "💴 バック条件", c: "dcK-t" }, rule: { l: "📋 受付ルール", c: "dcK-r" }, pop: { l: "🎁 個人オプション", c: "dcK-p" }, log: { l: "🗓 記録", c: "dcK-l" } };
const DC_ORDER = ["terms", "rule", "pop", "log", "room"];
// 12/1 店長：🚪 在籍ルームができた（台帳の入店前に入れた／同じ名前の子とつないでいいか確認）→ 押すと台帳の「つなぐ」の画面（index.html?room=…）
DC_KINDS.room = { l: "🚪 在籍ルーム", c: "dcK-room" };
document.head.insertAdjacentHTML("beforeend", `<style>#dcBox .dcK-room{background:#FFF4E0 !important;border-color:#E0A23B !important;color:#8A5A00 !important}</style>`);
function dcKindOf(x){
  if(x.kind) return DC_KINDS[x.kind] ? x.kind : "";
  const w = String(x.what || "");
  return /^💴 バック条件/.test(w) ? "terms" : /^📋 受付ルール/.test(w) ? "rule" : /^🎁 個人オプション/.test(w) ? "pop" : /^🗓 記録（/.test(w) ? "log" : "";
}
function dcUnread(){
  const base = dcLs(dcSeenKey(), ""), read = dcLs(dcReadKey(), {}), me = KB.operatorName() || "";
  return DC_LIST.filter(x => base && x.at > base && (!me || x.by !== me) && !read[x.id] && dcKindOf(x));
}
// 営業日（朝6時で切りかえ）ごと → キャストごとに1行
const dcBiz = s => new Date(new Date(s).getTime() + 3 * 3600e3).toISOString().slice(0, 10);
function dcGroups(un){
  const days = new Map();
  un.forEach(x => { const d = dcBiz(x.at); if(!days.has(d)) days.set(d, new Map()); const m = days.get(d), k = x.cid || x.name;
    if(!m.has(k)) m.set(k, { cid: x.cid, name: x.name, items: [] }); m.get(k).items.push(x); });
  return [...days.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([d, m]) => ({ d, casts: [...m.values()].sort((a, b) => {
    const top = g => Math.min(...g.items.map(x => DC_ORDER.indexOf(dcKindOf(x)))); return top(a) - top(b) || String(b.items[0].at).localeCompare(String(a.items[0].at)); }) }));
}
function dcCastHtml(g){
  const by = {}; g.items.forEach(x => { const k = dcKindOf(x); (by[k] = by[k] || []).push(x); });
  const open = k => {
    if(k === "room"){ const it = (by.room || [])[0] || {}; if(it.room) return `window.open('index.html?room=${encodeURIComponent(it.room)}&name=${encodeURIComponent(g.name || "")}','_blank')`; }
    return g.cid ? `window.open('index.html?cast=${encodeURIComponent(g.cid)}&sec=${k}','_blank')` : "";
  };
  const chips = DC_ORDER.filter(k => by[k]).map(k => `<button type="button" class="dcK ${DC_KINDS[k].c}" title="台帳のこの場所を開く" onclick="${open(k)}">${DC_KINDS[k].l}${by[k].length > 1 ? ` ×${by[k].length}` : ""} ↗</button>`).join("");
  const logs = [...(by.room || []).slice(0, 2), ...(by.log || []).slice(0, 3)].map(x => `<div class="dcLog">${esc(String(x.what || "").replace(/^🗓 /, ""))}</div>`).join("");
  const who = [...new Set(g.items.map(x => x.by).filter(Boolean))].join("・"), last = g.items.map(x => x.at).sort().pop();
  return `<div class="dci"><div style="flex:1;min-width:0"><b>${esc(g.name || "?")}</b><div class="dcKs">${chips}</div>${logs}<small>${esc(who || "?")}・${dcHm(last)}</small></div>
    <div class="dcb"><button type="button" class="ok" onclick="dcRead('${g.items.map(x => x.id).join(",")}')">✓ 読んだ</button></div></div>`;
}
function dcPaint(){
  let box = document.getElementById("dcBox");
  const un = dcUnread();
  if(!un.length){ if(box) box.remove(); return; }
  if(!box){ box = document.createElement("div"); box.id = "dcBox"; document.body.appendChild(box); }
  const snz = Number(dcLs(dcSnzKey(), 0)) || 0, sleeping = snz > Date.now();
  const until = sleeping ? (d => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"))(new Date(snz)) : "";
  const gs = dcGroups(un), nCast = gs.reduce((s, g) => s + g.casts.length, 0);
  if(sleeping || !dcOpen){
    box.className = "mini";
    box.innerHTML = `<button type="button" onclick="dcWake()">📝 台帳の更新 <b>${nCast}人</b>${sleeping ? `<small>⏰ ${until}まで</small>` : ""}</button>`;
    return;
  }
  const today = KB.bizDateOf(), dl = d => d === today ? "今日" : (Number(d.slice(5, 7)) + "/" + Number(d.slice(8)));
  box.className = "";
  box.innerHTML = `<div class="dch"><b>📝 キャスト台帳の更新（${nCast}人）</b><button type="button" class="x" title="小さくする" onclick="dcOpen=false;dcPaint()">－</button></div>
    <div class="dcl">${gs.map(g => `<div class="dcDay">${dl(g.d)}の営業日</div>${g.casts.map(dcCastHtml).join("")}`).join("")}</div>
    <div class="dcf">${nCast > 1 ? `<button type="button" class="ok" onclick="dcRead('*')">✓ ぜんぶ読んだ</button>` : ""}
      <span>⏰ あとで：</span>${[[15, "15分"], [60, "1時間"], [180, "3時間"]].map(([m, l]) => `<button type="button" onclick="dcSnooze(${m})">${l}</button>`).join("")}</div>`;
}
function dcRead(id){
  const read = dcLs(dcReadKey(), {});
  (id === "*" ? dcUnread().map(x => x.id) : String(id).split(",")).forEach(k => read[k] = 1);
  const keep = {}; DC_LIST.forEach(x => { if(read[x.id]) keep[x.id] = 1; });   // 100件より古いものは忘れる
  dcLsSet(dcReadKey(), keep); dcPaint();
}
function dcSnooze(min){ dcLsSet(dcSnzKey(), Date.now() + min * 60000); dcPaint(); }
function dcWake(){ dcLsSet(dcSnzKey(), 0); dcOpen = true; dcPaint(); }
async function dcPoll(){
  try{
    const r = q(await sb.from("kb_settings").select("value").eq("key", "daicho_updates").maybeSingle());
    DC_LIST = Array.isArray(r && r.value) ? r.value : [];
    if(DC_LIST.length && !dcLs(dcSeenKey(), "")) dcLsSet(dcSeenKey(), DC_LIST[0].at);   // はじめての端末は、今までの分は出さない
    const n = dcUnread().length, snz = Number(dcLs(dcSnzKey(), 0)) || 0;
    if(n > (dcPoll.last || 0) && snz <= Date.now()) dcOpen = true;   // 新しい更新が来たら、ひらく
    if(snz && snz <= Date.now()) dcLsSet(dcSnzKey(), 0);
    dcPoll.last = n; dcPaint();
  }catch(e){ console.warn("dcPoll", e); }
}
document.head.insertAdjacentHTML("beforeend", `<style>
  #dcBox{position:fixed;right:12px;bottom:104px;z-index:956;width:min(380px,calc(100vw - 24px));background:#fff;border:2.5px solid #F2A900;border-radius:16px;box-shadow:0 8px 24px rgba(0,0,0,.18);font-size:13.5px;color:#5C4B4F}
  #dcBox.mini{width:auto;border:none;background:none;box-shadow:none}
  #dcBox.mini button{font-family:inherit;font-weight:900;font-size:14px;background:#FFF3C4;color:#8A6100;border:2.5px solid #F2A900;border-radius:99px;padding:8px 14px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.15)}
  #dcBox.mini b{background:#E5486C;color:#fff;border-radius:99px;padding:0 7px;margin-left:4px} #dcBox.mini small{margin-left:6px;font-size:11.5px}
  #dcBox .dch{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:#FFF3C4;border-radius:13px 13px 0 0}
  #dcBox .dcl{max-height:46vh;overflow:auto;padding:4px 10px}
  #dcBox .dci{display:flex;gap:8px;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px dashed #eee} #dcBox .dci small{display:block;color:#9C8B8F;font-size:11.5px}
  #dcBox .dcb{display:flex;gap:4px;flex-shrink:0} #dcBox .dcf{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:8px 10px;border-top:1px solid #f0e6e9;font-size:12.5px;font-weight:800}
  #dcBox button{font-family:inherit;font-weight:800;font-size:12.5px;border:1.5px solid #ddd;background:#fff;border-radius:99px;padding:4px 10px;cursor:pointer;color:#5C4B4F}
  #dcBox button.ok{background:#E5F6EC;border-color:#2e8b57;color:#2e8b57} #dcBox .x{font-size:16px;padding:0 10px}
  #dcBox .dcDay{font-size:11.5px;font-weight:800;color:#8A6100;background:#FFF8E1;border-radius:6px;padding:2px 8px;margin:6px 0 2px}
  #dcBox .dcKs{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 2px} #dcBox .dcK{border-radius:6px !important;padding:2px 8px !important;font-size:12px !important}
  #dcBox .dcK-t{background:#FFE9E9 !important;border-color:#E5484D !important;color:#B42318 !important} #dcBox .dcK-r{background:#FFF1DC !important;border-color:#F2A900 !important;color:#8A5A00 !important}
  #dcBox .dcK-p{background:#F1ECFF !important;border-color:#8a6fd1 !important;color:#4B3A8A !important} #dcBox .dcK-l{background:#E8F3FF !important;border-color:#5B8DEF !important;color:#1D4ED8 !important}
  #dcBox .dcLog{font-size:12px;color:#5C4B4F;background:#F7FAFF;border-left:3px solid #5B8DEF;padding:2px 6px;margin:2px 0;border-radius:0 4px 4px 0}
</style>`);
setTimeout(dcPoll, 4000); setInterval(dcPoll, 60000);
// ② 💸 前日〜3日前：内勤カレンダーで出勤だったのに、記録簿の「内勤の日払い」を保存していない日 → その内勤さんに（1日1回）
//    （保存したのに「金額」か「どこから」が片方だけの日は、前からある 👛 のお知らせで出る）
async function checkStaffPayUnsaved(){
  if(!M.casts || KB.PRACTICE) return;
  const me = typeof SP_ME === "function" ? SP_ME() : ""; if(!me) return;
  const bd = KB.bizDateOf(), key = bd + "|spunsaved|" + me, fired = lsGet("kbFired");
  if(fired[key]) return;
  const miss = [];
  for(let i = 1; i <= 3; i++){
    const d = addDays(bd, -i); if(typeof SP_MISS_FROM !== "undefined" && d < SP_MISS_FROM) continue;
    try{ const r = (await staffRowsOf(d)).find(x => x.id === me); if(r && r.in != null && !r.saved) miss.push(d); }catch(e){ return; }
  }
  fired[key] = 1; lsSet("kbFired", fired);
  if(!miss.length) return;
  const md = d => Number(String(d).slice(5, 7)) + "月" + Number(String(d).slice(8)) + "日";
  notify("staffpay", { 時間: miss.map(md).join("・"), 内容: `${KB.operatorName()}さん、日払いの金額・どこから払ったかがまだです。記録簿のその日の「内勤の日払い」で入れて保存してください`, 名前: KB.operatorName() },
    `$('day').value='${miss[0]}';loadDay()`);
}
setTimeout(checkStaffPayUnsaved, 7000); setInterval(checkStaffPayUnsaved, 60000);
/* ③ 👛 退勤5分前：内勤の日払い（金額・どこから）がまだなら、声つきのお知らせ＋画面の上に帯（2026/11/20 店長）
   ・片方だけのときも出す。入れて保存したら消える
   ・残業するときは「内勤カレンダーで退勤時刻を変えて、記録簿を更新（F5）」と出す */
NTF_KINDS.staffend = { label: "👛 退勤5分前の日払い", def: "triple", voice: true, text: "👛 {時間}　{内容}", say: "{名前}さん、退勤5分前です。{方法}" };
// 足りないほうで、読む文を変える（2026/11/20 店長）
const spMissSay = r => { const a = Number(r.amount) > 0, s = !!r.src; return !a && !s ? "日払いの金額と、どこから払ったかが未入力です" : !a ? "日払いの金額が未入力です" : !s ? "日払いを、どこから払ったかが未選択です" : ""; };
const spHm = h => { const x = h >= 24 ? h - 24 : h; return (h >= 24 ? "翌" : "") + Math.floor(x) + ":" + String(Math.round((x % 1) * 60)).padStart(2, "0"); };
async function checkStaffEnd(){
  try{
    if(!M.casts || KB.PRACTICE) return;
    const me = SP_ME(); if(!me){ spEndBar(""); return; }
    const bd = KB.bizDateOf(), r = (await staffRowsOf(bd)).find(x => x.id === me);
    if(!r || r.out == null || r.in == null){ spEndBar(""); return; }
    const done = Number(r.amount) > 0 && !!r.src, now = nowHour();
    if(done || now < r.out - 5 / 60 || now > r.out + 3){ spEndBar(""); return; }   // 退勤5分前から（退勤の3時間あとまで）
    const miss = !(Number(r.amount) > 0) && !r.src ? "金額・どこから払ったか" : !(Number(r.amount) > 0) ? "金額" : "どこから払ったか";
    spEndBar(`👛 ${esc(KB.operatorName())}さん、退勤（${spHm(r.out)}）5分前です。<b>${spMissSay(r)}</b>。入れて保存してください。<small>残業するときは、内勤カレンダーで退勤時刻を変えてから、記録簿を更新（F5）してください</small>`);
    const key = bd + "|spend|" + me + "|" + r.out, fired = lsGet("kbFired");
    if(fired[key]) return;
    fired[key] = 1; lsSet("kbFired", fired);
    notify("staffend", { 名前: KB.operatorName(), 時間: "退勤 " + spHm(r.out), 方法: spMissSay(r), 内容: `${spMissSay(r)}。入れて保存してください（残業するときは内勤カレンダーで退勤時刻を変えて、記録簿を更新）` }, "spEndGo()");
  }catch(e){ console.warn("checkStaffEnd", e); }
}
function spEndBar(html){
  let b = document.getElementById("spEndBar");
  if(!html){ if(b) b.remove(); return; }
  if(!b){ b = document.createElement("div"); b.id = "spEndBar"; document.body.appendChild(b); }
  b.innerHTML = `<div>${html}</div><button type="button" onclick="spEndGo()">👛 日払いを入れる</button>`;
}
function spEndGo(){
  if(day !== KB.bizDateOf()){ $("day").value = KB.bizDateOf(); loadDay(); }
  setTimeout(() => { const d = document.getElementById("staffPayBox"); if(d){ d.open = true; d.scrollIntoView({ block: "center", behavior: "smooth" }); } }, 400);
}
document.head.insertAdjacentHTML("beforeend", `<style>
  #spEndBar{position:fixed;top:0;left:0;right:0;z-index:9400;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;background:#FFE8EC;border-bottom:3px solid #E5486C;color:#B0213F;padding:10px 14px;font-size:15px;font-weight:800;box-shadow:0 6px 18px rgba(0,0,0,.18);animation:needGlow 1.3s ease-in-out infinite}
  #spEndBar small{display:block;font-size:12.5px;color:#7a2a3a;font-weight:700;margin-top:2px}
  #spEndBar button{font-family:inherit;font-weight:900;font-size:14px;background:#E5486C;color:#fff;border:none;border-radius:99px;padding:8px 16px;cursor:pointer}
</style>`);
setTimeout(checkStaffEnd, 8000); setInterval(checkStaffEnd, 60000);
{ const __lsp = loadStaffPay; loadStaffPay = async function(){ const r = await __lsp.apply(this, arguments); try{ checkStaffEnd(); }catch(e){} return r; }; }   // 日払いを保存したら、すぐ帯を消す
/* ④ 👛 次の営業日：朝（12時までに出勤）の内勤がログインしたら、前の営業日の内勤の日払いがまだ・片方だけの人を声でお知らせ（2026/11/20 店長）
   「○○さんの日払い入力がまだです。社長への日報報告に誤差が生じる可能性があります。○○さんへ連絡をして修正後に日報報告をお願いします」（1日1回） */
NTF_KINDS.staffprev = { label: "👛 前の日の内勤の日払いがまだ（朝の内勤に）", def: "triple", voice: true, text: "👛 {時間}の日払い：{内容}", say: "{内容}" };
const SP_NICK = { kya: "きゃ", suya: "すや", ran: "らん", kami: "かみ", waka: "わか" };
async function checkStaffPrevDay(){
  try{
    if(!M.casts || KB.PRACTICE) return;
    const me = SP_ME(); if(!me) return;
    const bd = KB.bizDateOf(), key = bd + "|spprev|" + me, fired = lsGet("kbFired");
    if(fired[key]) return;
    const mine = (await staffRowsOf(bd)).find(x => x.id === me);
    if(!mine || mine.in == null || mine.in > 12){ return; }   // 朝（11:30 など、12時まで）に出勤の内勤だけ
    const prev = addDays(bd, -1);
    if(typeof SP_MISS_FROM !== "undefined" && prev < SP_MISS_FROM) return;
    const miss = (await staffRowsOf(prev)).filter(r => r.in != null && (!(Number(r.amount) > 0) || !r.src));
    fired[key] = 1; lsSet("kbFired", fired);
    if(!miss.length) return;
    const nm = r => SP_NICK[r.id] || r.name || r.id;
    const who = miss.map(nm).join("さん・");
    const detail = miss.map(r => `${nm(r)}さん：${spMissSay(r)}`).join("／");
    const md = d => Number(String(d).slice(5, 7)) + "月" + Number(String(d).slice(8)) + "日";
    notify("staffprev", { 時間: md(prev), 名前: who,
      内容: `${who}さんの日払い入力がまだです（${detail}）。社長への日報報告に誤差が生じる可能性があります。過去の日払いは店長しか直せないので、店長に報告してください。また、その旨を引継ぎに残してください` },
      `$('day').value='${prev}';loadDay();setTimeout(()=>{const d=document.getElementById('staffPayBox');if(d){d.open=true;d.scrollIntoView({block:'center'});}},800)`);
  }catch(e){ console.warn("checkStaffPrevDay", e); }
}
setTimeout(checkStaffPrevDay, 9000); setInterval(checkStaffPrevDay, 60000);
