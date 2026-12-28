/* ⏰ リマインド（2026/12/29 店長）
   ・くり返し：曜日（何こでも・毎日）× 時刻（何こでも）
   ・1回だけ：日にちと時刻
   ・時間になったら：🔔 の一覧のいちばん上に赤で出る（「✓ やった」を押すまで消えない・だれがいつ押したか残る）＋ポップアップ＋読み上げ
   ・みんな共通（kb_settings 'reminders' = { list:[…], done:{ "id@日時": {who, at} } }）。PCもスマホも同じ
   ・開くところ：🔔 の一覧の「⏰ リマインド」・通知の設定のいちばん上 */
const RM = { list: [], done: {}, ok: false };
const RM_WD = ["日", "月", "火", "水", "木", "金", "土"];
const rmYmd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
async function rmLoad(){
  try{
    const r = q(await sb.from("kb_settings").select("value").eq("key", "reminders").maybeSingle());
    const v = r && r.value && typeof r.value === "object" ? r.value : {};
    RM.list = Array.isArray(v.list) ? v.list : []; RM.done = v.done && typeof v.done === "object" ? v.done : {}; RM.ok = true;
  }catch(e){}
}
// 保存は「読んでから直して書く」（ほかの人が同時に押しても消えないように）
async function rmSave(fix){
  await rmLoad();
  fix(RM);
  const lim = Date.now() - 14 * 864e5;   // 2週間より前の「やった」は消す（1回だけのものは残す）
  Object.keys(RM.done).forEach(k => { if(!/@once$/.test(k) && Date.parse(RM.done[k].at || 0) < lim) delete RM.done[k]; });
  q(await sb.from("kb_settings").upsert({ key: "reminders", value: { list: RM.list, done: RM.done }, note: "⏰ リマインド（記録簿）" }));
}
// いま鳴っているもの（まだ「やった」を押していない）
function rmDue(now){
  now = now || new Date();
  const out = [];
  RM.list.forEach(r => {
    if(r.off) return;
    if(r.type === "once"){
      const t = Date.parse(r.at || ""); if(!(t <= now.getTime()) || now.getTime() - t > 7 * 864e5) return;
      const key = r.id + "@once"; if(!RM.done[key]) out.push({ r, key, at: new Date(t) });
      return;
    }
    [0, 1].forEach(back => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
      if(!(r.days || []).includes(d.getDay())) return;
      (r.times || []).forEach(hm => {
        const [h, m] = String(hm).split(":").map(Number); if(isNaN(h)) return;
        const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m || 0);
        if(at > now || now - at > 12 * 3600e3) return;   // 12時間たったら出さない（次の回にまかせる）
        const key = r.id + "@" + rmYmd(at) + "T" + hm; if(!RM.done[key]) out.push({ r, key, at });
      });
    });
  });
  return out.sort((a, b) => a.at - b.at);
}
const rmWhen = r => r.type === "once" ? "1回だけ " + (r.at ? ncHm(r.at) : "") : ((r.days || []).length === 7 ? "毎日" : "毎週 " + (r.days || []).slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => RM_WD[d]).join("・")) + " " + (r.times || []).join("・");
async function rmDoneSet(key){
  const me = (typeof KB !== "undefined" && KB.operatorName()) || "";
  try{ await rmSave(R => { R.done[key] = { who: me, at: new Date().toISOString() }; }); toast("✓ やったにしました"); }
  catch(e){ toast("保存できませんでした：" + (e.message || e)); }
  ncPaint(); rmPaintSet();
}
// 🔔 の一覧に出す
function rmRowsHtml(){
  return rmDue().map(x => `<div class="ncRow lv3"><span class="ncIc" style="--ncC:#D9468F">⏰</span>
    <div class="ncBody"><div class="ncT">リマインド<span class="ncTag lv3">大事</span></div><div class="ncTx">${esc(x.r.text || "")}</div><small>${ncHm(x.at)}・${esc(rmWhen(x.r))}</small></div>
    <div class="ncBtns"><button type="button" class="ok" onclick="rmDoneSet('${esc(x.key)}')">✓ やった</button></div></div>`).join("");
}
{ const __cn = ncCounts; ncCounts = function(){ const c = __cn.apply(this, arguments); const n = RM.ok ? rmDue().length : 0; c.rm = n; c.n += n; if(n) c.red = true; return c; }; }
{ const __mk = ncMark; ncMark = function(id){ if(String(id || "").startsWith("rm:")){ rmDoneSet(String(id).slice(3)); return; } return __mk.apply(this, arguments); }; }
{ const __np = ncPaint; ncPaint = function(){
  const r = __np.apply(this, arguments);
  const p = $("ncPanel");
  if(p){
    const h = p.querySelector(".ncH span");
    if(h && !p.querySelector(".rmOpen")) h.insertAdjacentHTML("afterbegin", `<button type="button" class="rmOpen" onclick="openRemind()">⏰ リマインド</button>`);
    const l = p.querySelector(".ncL");
    if(l && ncTab === "" && ncCat === "all" && RM.ok){ const html = rmRowsHtml(); if(html){ l.querySelectorAll(".ncRow").forEach(x => { if(!x.querySelector(".ncBtns") && /ありません/.test(x.textContent)) x.remove(); }); l.insertAdjacentHTML("afterbegin", html); } }
  }
  return r;
}; }
// 新しく時間になったもの → ポップアップ＋読み上げ（この端末で1回）
function rmTick(){
  if(!RM.ok) return;
  let seen = {}; try{ seen = JSON.parse(localStorage.getItem("kbRmSeen") || "{}"); }catch(e){}
  const due = rmDue(), fresh = due.filter(x => !seen[x.key]);
  fresh.slice(0, 3).forEach(x => {
    ncToast({ kind: "remind", id: "rm:" + x.key, text: "⏰ " + (x.r.text || "リマインド"), jump: "ncOpen=true;ncPaint()" });
    if(!ncVoiceOff()){ try{ if(typeof beep === "function") beep(); }catch(e){} try{ setTimeout(() => speak("リマインドです。" + (x.r.text || "")), 600); }catch(e){} }
  });
  if(fresh.length){ fresh.forEach(x => seen[x.key] = Date.now()); const lim = Date.now() - 3 * 864e5; Object.keys(seen).forEach(k => { if(seen[k] < lim) delete seen[k]; }); try{ localStorage.setItem("kbRmSeen", JSON.stringify(seen)); }catch(e){} }
  ncPaint();
}
{ const __co = ncCatOf; ncCatOf = function(n){ return n && n.kind === "remind" ? "remind" : __co.apply(this, arguments); }; }
NC_CAT.remind = { l: "リマインド", i: "⏰", bg: "#D9468F" };

/* ---------- 設定の画面 ---------- */
let RM_FORM = { type: "week", days: [], times: [] };
function openRemind(){
  let bg = $("rmBg");
  if(!bg){ bg = document.createElement("div"); bg.id = "rmBg"; bg.className = "modal-bg"; bg.onclick = ev => { if(ev.target === bg) bg.classList.remove("show"); }; document.body.appendChild(bg); }
  bg.innerHTML = `<div class="modal rmM"><button class="x" onclick="$('rmBg').classList.remove('show')">×</button>
    <h2>⏰ リマインド</h2><div class="rmHint">時間になったら 🔔 に赤で出て、読み上げます。「✓ やった」を押すまで消えません（みんな共通）</div>
    <div id="rmList"></div>
    <div class="rmAdd"><b>＋ 新しいリマインド</b>
      <input id="rmText" maxlength="200" placeholder="内容（例：ゴミ出し・月初更新・〇〇さんに電話）">
      <div class="rmType"><label><input type="radio" name="rmType" value="week" ${RM_FORM.type === "week" ? "checked" : ""} onchange="RM_FORM.type='week';rmPaintForm()"> くり返し</label><label><input type="radio" name="rmType" value="once" ${RM_FORM.type === "once" ? "checked" : ""} onchange="RM_FORM.type='once';rmPaintForm()"> 1回だけ</label></div>
      <div id="rmForm"></div>
      <button type="button" class="btn rmSave" onclick="rmAdd()">💾 保存</button></div></div>`;
  bg.classList.add("show");
  rmPaintForm(); rmPaintSet();
  rmLoad().then(rmPaintSet);
}
function rmPaintForm(){
  const f = $("rmForm"); if(!f) return;
  if(RM_FORM.type === "once"){ f.innerHTML = `<label class="rmL">日にちと時刻 <input type="datetime-local" id="rmAt"></label>`; return; }
  const order = [1, 2, 3, 4, 5, 6, 0];
  f.innerHTML = `<div class="rmL">曜日（何こでも）<button type="button" class="rmAll" onclick="RM_FORM.days=RM_FORM.days.length===7?[]:[0,1,2,3,4,5,6];rmPaintForm()">${RM_FORM.days.length === 7 ? "毎日をはずす" : "毎日"}</button></div>
    <div class="rmDays">${order.map(d => `<button type="button" class="${RM_FORM.days.includes(d) ? "on" : ""}" onclick="rmDay(${d})">${RM_WD[d]}</button>`).join("")}</div>
    <div class="rmL">時刻（何こでも）</div>
    <div class="rmTimes">${RM_FORM.times.map((t, i) => `<span class="rmChip">${esc(t)}<button type="button" onclick="RM_FORM.times.splice(${i},1);rmPaintForm()">×</button></span>`).join("")}<input type="time" id="rmTm"><button type="button" class="rmPlus" onclick="rmTime()">＋ 時刻を足す</button></div>`;
}
function rmDay(d){ const i = RM_FORM.days.indexOf(d); if(i >= 0) RM_FORM.days.splice(i, 1); else RM_FORM.days.push(d); rmPaintForm(); }
function rmTime(){ const v = ($("rmTm") || {}).value; if(!v){ toast("時刻を入れてから「＋」"); return; } if(!RM_FORM.times.includes(v)) RM_FORM.times.push(v); RM_FORM.times.sort(); rmPaintForm(); }
async function rmAdd(){
  const text = ($("rmText").value || "").trim(); if(!text){ toast("内容を入れてください"); return; }
  const me = KB.operatorName() || "";
  const r = { id: "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), text, by: me, made: new Date().toISOString() };
  if(RM_FORM.type === "once"){
    const v = ($("rmAt") || {}).value; if(!v){ toast("日にちと時刻を入れてください"); return; }
    const t = new Date(v); if(!(t.getTime() > Date.now())){ toast("これから先の日時を入れてください"); return; }
    Object.assign(r, { type: "once", at: t.toISOString() });
  }else{
    { const v = ($("rmTm") || {}).value; if(v && !RM_FORM.times.includes(v)) RM_FORM.times.push(v); }   // 「＋」を押し忘れても入れる
    if(!RM_FORM.days.length){ toast("曜日を選んでください"); return; }
    if(!RM_FORM.times.length){ toast("時刻を入れてください"); return; }
    Object.assign(r, { type: "week", days: RM_FORM.days.slice(), times: RM_FORM.times.slice().sort() });
  }
  try{ await rmSave(R => { R.list.push(r); }); toast("⏰ リマインドを保存しました"); RM_FORM = { type: RM_FORM.type, days: [], times: [] }; $("rmText").value = ""; rmPaintForm(); }
  catch(e){ toast("保存できませんでした：" + (e.message || e)); }
  rmPaintSet(); ncPaint();
}
async function rmOff(id, off){ try{ await rmSave(R => { const r = R.list.find(x => x.id === id); if(r) r.off = off || undefined; }); }catch(e){ toast("保存できませんでした：" + (e.message || e)); } rmPaintSet(); ncPaint(); }
async function rmDel(id){
  const r = RM.list.find(x => x.id === id); if(!r || !confirm("このリマインドを消しますか？\n" + r.text)) return;
  try{ await rmSave(R => { R.list = R.list.filter(x => x.id !== id); Object.keys(R.done).forEach(k => { if(k.startsWith(id + "@")) delete R.done[k]; }); }); toast("消しました"); }
  catch(e){ toast("消せませんでした：" + (e.message || e)); }
  rmPaintSet(); ncPaint();
}
function rmLast(id){
  const ks = Object.keys(RM.done).filter(k => k.startsWith(id + "@")).sort((a, b) => String(RM.done[b].at).localeCompare(String(RM.done[a].at)));
  return ks.length ? RM.done[ks[0]] : null;
}
function rmPaintSet(){
  const l = $("rmList"); if(!l) return;
  if(!RM.ok){ l.innerHTML = `<div class="rmHint">読み込み中…</div>`; return; }
  const dueL = rmDue(), due = new Set(dueL.map(x => x.r.id)), dueKey = id => (dueL.find(x => x.r.id === id) || {}).key || "";
  l.innerHTML = RM.list.length ? RM.list.map(r => {
    const last = rmLast(r.id), fin = r.type === "once" && RM.done[r.id + "@once"];
    return `<div class="rmRow${r.off ? " off" : ""}${fin ? " fin" : ""}${due.has(r.id) ? " due" : ""}"><div class="rmB"><b>${esc(r.text)}</b><small>${esc(rmWhen(r))}${r.by ? `・作った人 ${esc(r.by)}` : ""}</small>
      ${last ? `<small>✓ さいごにやった：${esc(last.who || "?")}（${ncHm(last.at)}）</small>` : ""}${due.has(r.id) ? `<small class="rmNow">🔴 いま鳴っています</small>` : ""}</div>
      <div class="rmBt">${due.has(r.id) ? `<button type="button" class="okb" onclick="rmDoneSet('${esc(dueKey(r.id))}')">✓ やった</button>` : ""}${fin ? "" : `<button type="button" onclick="rmOff('${r.id}',${r.off ? "false" : "true"})">${r.off ? "▶ 再開" : "⏸ 止める"}</button>`}<button type="button" class="del" onclick="rmDel('${r.id}')">🗑</button></div></div>`;
  }).join("") : `<div class="rmHint">まだありません。下から足してください</div>`;
}
{ const __oss2 = openSoundSet;
  openSoundSet = function(){
    const r = __oss2.apply(this, arguments);
    const h = document.querySelector("#sndBg .modal h2");
    if(h && !$("rmSetBtn")) h.insertAdjacentHTML("afterend", `<button type="button" id="rmSetBtn" class="rmSetBtn" onclick="openRemind()">⏰ リマインドの設定（毎週・毎日・1回だけ）</button>`);
    return r;
  }; }
setTimeout(() => { rmLoad().then(rmTick); }, 2500);
setInterval(() => { rmLoad().then(rmTick); }, 60000);
setInterval(rmTick, 20000);
document.head.insertAdjacentHTML("beforeend", `<style>
  .rmOpen{font-family:inherit;font-weight:900;border:1.5px solid #F3B7CF;background:#FFF0F6;color:#B8336A;border-radius:99px;padding:4px 10px;cursor:pointer}
  .rmSetBtn{display:block;width:100%;margin:0 0 10px;font-family:inherit;font-weight:900;font-size:14px;border:2px solid #F3B7CF;background:#FFF0F6;color:#B8336A;border-radius:12px;padding:8px 12px;cursor:pointer}
  #rmBg .rmM{max-width:560px}
  .rmHint{font-size:12.5px;color:#8C7B80;margin:2px 0 10px}
  .rmRow{display:flex;gap:8px;align-items:center;border:1.5px solid #F0E0E6;border-radius:12px;padding:8px 10px;margin:0 0 6px;background:#fff}
  .rmRow.due{border-color:#E5484D;background:#FFF1F1} .rmRow.off,.rmRow.fin{opacity:.55}
  .rmRow .rmB{flex:1;min-width:0} .rmRow small{display:block;color:#8C7B80;font-size:12px} .rmRow .rmNow{color:#C62828;font-weight:900}
  .rmBt{display:flex;gap:4px} .rmBt button{font-family:inherit;font-weight:800;border:1.5px solid #E7D5DC;background:#fff;border-radius:99px;padding:4px 10px;cursor:pointer} .rmBt .del{color:#C62828} .rmBt .okb{background:#2e8b57;border-color:#2e8b57;color:#fff}
  .rmAdd{border:2px dashed #F3B7CF;border-radius:14px;padding:10px 12px;margin-top:10px;display:flex;flex-direction:column;gap:8px}
  .rmAdd input[type=text],.rmAdd #rmText{font-family:inherit;font-size:15px;padding:8px 10px;border:1.5px solid #E7D5DC;border-radius:10px}
  .rmType{display:flex;gap:16px;font-weight:800}
  .rmL{font-weight:800;font-size:13px;display:flex;align-items:center;gap:8px}
  .rmDays{display:flex;gap:5px;flex-wrap:wrap} .rmDays button{font-family:inherit;font-weight:900;width:40px;height:36px;border:1.5px solid #E7D5DC;background:#fff;border-radius:10px;cursor:pointer}
  .rmDays button.on{background:#E5638C;border-color:#E5638C;color:#fff}
  .rmAll{font-family:inherit;font-weight:800;border:1.5px solid #E7D5DC;background:#fff;border-radius:99px;padding:2px 10px;cursor:pointer}
  .rmTimes{display:flex;gap:6px;flex-wrap:wrap;align-items:center} .rmTimes input{font-family:inherit;font-size:15px;padding:5px 8px;border:1.5px solid #E7D5DC;border-radius:10px}
  .rmChip{display:inline-flex;align-items:center;gap:4px;background:#FFE4EC;color:#B8336A;font-weight:900;border-radius:99px;padding:3px 4px 3px 10px}
  .rmChip button{border:none;background:#fff;color:#B8336A;border-radius:99px;width:22px;height:22px;cursor:pointer}
  .rmPlus{font-family:inherit;font-weight:800;border:1.5px solid #E7D5DC;background:#fff;border-radius:99px;padding:5px 10px;cursor:pointer}
  .rmSave{align-self:flex-end}
  html.kb-dark .rmRow{background:#2C2C33;border-color:#444} html.kb-dark .rmRow.due{background:#3A2226}
</style>`);
