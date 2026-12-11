/* 🩷 ヘブン 即ヒメ 連動（2026/11/18 店長）
   記録簿の「今どこに誰が」に合わせて、シティヘブンの即ヒメ登録（サクラムーン池袋・ラナ鶯谷）を自動で変える
   ・⏳ 待機中 → ヘブン「待機中」
   ・💼 仕事中 → ヘブン「接客中」（次回 終わりの時刻＋インターバル〜）
   ・▶️ 予約スタート・📞 出勤前連絡・🈵 満了 → 「接客中」（次回＝最初の予約の終わり＋インターバル／出勤時刻／退勤時刻）
   ・今いない（お茶・欠勤・不在・精算済・直帰・まだ来ていない）→ 待機中・接客中を解除
   ・⏹ 仕事終了（振り分け待ち）→ 仕事中と同じ「接客中」（次回 終わった予約の終わり＋インターバル〜）2026/11/26
   ・変わったときだけ送る（その日・このPCで最後に送った形をおぼえておく）。ヘブンの画面にいない子（その日の出勤なし）はさわらない
   ・ON/OFF は内勤みんな共通（kb_settings 'heaven_sokuhime' = { on }）。今日のページで、編集できる人の画面からだけ送る
*/
const HV_SK_STORES = { sakuramoon: "サクラ", lana_uguisu: "ラナ鶯谷" };
let HV_SK_BUSY = false, HV_SK_TIMER = 0, HV_SK_LAST = "", HV_SK_ERR = "", HV_SK_BACKOFF = 0;
const hvSkOn = () => !!(M.set && M.set.heaven_sokuhime && M.set.heaven_sokuhime.on);
const hvSkMemKey = () => "hvSk:" + day;
function hvSkMem(){ try{ return JSON.parse(localStorage.getItem(hvSkMemKey()) || "{}") || {}; }catch(e){ return {}; } }
function hvSkMemSet(o){ try{ localStorage.setItem(hvSkMemKey(), JSON.stringify(o)); }catch(e){} }
// 1人分：この子をヘブンでどうしたいか（null ＝ さわらない）
// 次回の時刻（2026/11/18 店長）：
//   ・💼 仕事中 → 予約の終わり ＋ その子のインターバル（台帳。ない子は15分）
//   ・▶️ 予約スタート → 最初の予約の終わり ＋ インターバル
//   ・📞 出勤前連絡 → 出勤の時刻
//   ・🈵 満了 → 退勤の時刻（ヘブンで受付終了になる）
const hvSkGap = c => Number(c && c.interval_min) > 0 ? Number(c.interval_min) : 15;
// 次回の時刻：予約が長引いて終わりの時刻をすぎていたら、今の時刻から（15分きざみで切り上げ）＋インターバル。すぎた時刻を送ると、ヘブンですぐ消える（2026/11/24）
const hvSkEnd = (e, gap) => { const n = Math.ceil(nowHour() * 4) / 4; return fromHour(Math.max(e, n) + gap); };
const hvSkLive = x => x.bks.filter(b => !["done", "cancel", "tobi", "flowed"].includes(b.r.status)).sort((a, b) => a.s - b.s);
function hvSkWant(x){
  if(!x.c) return null;
  const st = boardState(x), cd = x.cd || {}, sh = x.shift, gap = hvSkGap(x.c) / 60;
  if(st === "gone") return { state: "off" };
  if(cd.full_at && sh && sh.end != null) return { state: "work", end: fromHour(Number(sh.end)), why: "満了" };
  // ⏳ 待機中でも、次の予約まで60分を切ったら → 仕事中と同じ：その予約の終わり＋インターバルを次回に（2026/11/26 店長）
  if(st === "wait"){ const n = nowHour(), nx = hvSkLive(x).find(b => b.s >= n - 0.02 && b.s - n <= 1);
    return nx ? { state: "work", end: hvSkEnd(nx.e, gap), why: "次の仕事まで60分以内" } : { state: "wait" }; }
  if(st === "work"){
    const aw = autoWork(x);
    const r = (aw && aw.r) || (x.bks.find(b => b.r.status === "working") || {}).r;
    // 12/11 店長（あすか）：予約の前に手で仕事中にしたときは、次の予約（まだ終わっていない最初の予約）の終わり＋インターバルを次回に
    const b = (r && x.bks.find(z => z.r === r)) || hvSkLive(x).find(z => z.e > nowHour());
    return b ? { state: "work", end: hvSkEnd(b.e, gap) } : null;   // 予約がわからない（手で仕事中にしただけ）ときは、さわらない
  }
  if(st === "start"){ const b = hvSkLive(x)[0]; return b ? { state: "work", end: hvSkEnd(b.e, gap), why: "予約スタート" } : null; }
  if(st === "precall") return sh && sh.start != null ? { state: "work", end: fromHour(Number(sh.start)), why: "出勤前連絡" } : null;
  // ⏹ 仕事終了（振り分け待ち）→ 仕事中と同じ：終わった予約の終わり＋インターバル（すぎていたら今から）（2026/11/26 店長）
  if(st === "ended"){ const en = endedOf(x), b = en && x.bks.find(z => z.r === en.r); return b ? { state: "work", end: hvSkEnd(b.e, gap), why: "仕事終了" } : null; }
  return null;
}
const hvSkSig = w => w.state + (w.end ? "@" + w.end : "");
// お店ごとに、送るもの（前に送った形とちがうものだけ。all ＝ ぜんぶ）
function hvSkPlan(all){
  const mem = all ? {} : hvSkMem(), plan = {};
  tlRows().forEach(x => {
    const w = hvSkWant(x); if(!w) return;
    Object.keys(HV_SK_STORES).forEach(k => {
      if(!(x.c.stores && x.c.stores[k])) return;
      const key = k + "|" + x.c.id; if(mem[key] === hvSkSig(w)) return;
      const nm = [x.c.official_name, x.c.temp_name, x.c.stores[k] && x.c.stores[k].name].map(s => String(s || "").trim()).filter(Boolean);
      if(!nm.length) return;
      (plan[k] = plan[k] || []).push({ key, sig: hvSkSig(w), names: [...new Set(nm)], state: w.state, end: w.end || "" });
    });
  });
  return plan;
}
async function hvSkSync(all, dry, quiet){   // quiet：10分ごとの見なおし（画面に結果を出さない）
  if(HV_SK_BUSY) return;
  const plan = hvSkPlan(all);
  if(!Object.keys(plan).length){ if((dry || all) && !quiet) hvSkShow("変えるところはありません"); return; }
  HV_SK_BUSY = true; hvSkPaint();
  const mem = hvSkMem(), lines = [], bad = [];
  let err = "";
  for(const [k, list] of Object.entries(plan)){
    try{
      const { data, error } = await sb.functions.invoke("hp-shift-sync", { body: { action: "heaven_sokuhime", store: k, dry: !!dry, by: KB.operatorName(), want: list.map(w => ({ names: w.names, state: w.state, end: w.end })) } });
      if(error || !data) throw new Error((data && data.error) || (error && error.message) || "つながりませんでした");
      if(data.error) throw new Error(data.error);
      (data.results || []).forEach((r, i) => {
        const w = list.find(z => z.names[0] === r.name) || list[i];
        if(!dry && w && r.ok) mem[w.key] = w.sig;   // うまくいった・ヘブンにいない子は、おぼえる（もう送らない）
        if(!dry && r.did && r.did.length && !r.ok) bad.push(`${HV_SK_STORES[k]} ${r.heaven}（${r.after || "?"}）`);
        if(r.did && r.did.length) lines.push(`${HV_SK_STORES[k]} ${r.heaven}：${r.before} → ${dry ? "（ためし）" + r.did.join("・") : (r.after || r.did.join("・"))}${r.ok ? "" : " ⚠️うまくいかなかった"}`);
        else if(dry) lines.push(`${HV_SK_STORES[k]} ${r.heaven || r.name}：${r.why || "そのまま（" + r.before + "）"}`);
      });
      if(dry && data.girls) lines.push(`（${HV_SK_STORES[k]}のヘブンの即ヒメ画面：${data.girls.length}人・ヘブンのお店の記号 ${data.shopdir || "?"}）`);
    }catch(e){ err += `${HV_SK_STORES[k]}：${e.message || e}　`; }
  }
  if(!dry) hvSkMemSet(mem);
  HV_SK_BUSY = false;
  HV_SK_ERR = err + (bad.length ? "ヘブンに入らなかった：" + bad.join("、") : ""); HV_SK_BACKOFF = err ? Date.now() + 3 * 60000 : 0;   // エラーのときは3分あけてから。入らなかった子は画面に出す（2026/11/24）
  HV_SK_LAST = new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
  if(lines.length && !dry) toast("🩷 ヘブン即ヒメ：" + lines.length + "件 変えました");
  if((dry || all) && !quiet) hvSkShow((lines.join("\n") || "変えるところはありません") + (err ? "\n⚠️ " + err : ""));
  hvSkPaint();
}
function hvSkShow(t){ const el = $("hvSkOut"); if(el){ el.textContent = t; el.style.display = "block"; } }
async function hvSkToggle(){
  const v = { on: !hvSkOn() };
  if(v.on && !confirm("ヘブンの即ヒメ（サクラ・ラナ鶯谷）を、記録簿の「今どこに誰が」に合わせて自動で変えます。\nはじめる前に「🔍 ためし」で、何が変わるか見てください。\nONにしますか？")) return;
  try{ q(await sb.from("kb_settings").upsert({ key: "heaven_sokuhime", value: v, note: "🩷 ヘブン即ヒメ連動（記録簿の今どこに誰が → 待機中／接客中）" })); M.set.heaven_sokuhime = v; toast(v.on ? "🩷 ヘブン即ヒメ連動を ON にしました" : "ヘブン即ヒメ連動を OFF にしました"); }
  catch(e){ toast("保存できませんでした：" + (e.message || e)); }
  hvSkPaint(); if(v.on) hvSkSync(false, false);
}
function hvSkPaint(){
  const g = $("boardGrid"); if(!g) return;
  let bar = $("hvSkBar");
  const wrap = g.closest(".wrapx") || g;
  if(!bar){ wrap.insertAdjacentHTML("beforebegin", `<div id="hvSkBar" class="hvskbar"></div><pre id="hvSkOut" class="hvskout" style="display:none"></pre>`); bar = $("hvSkBar"); }
  const isToday = day === KB.bizDateOf();
  if(!isToday){ bar.style.display = "none"; return; }
  bar.style.display = "";
  const on = hvSkOn();
  bar.innerHTML = `<span class="hvsk-t">🩷 ヘブン即ヒメ連動 <b class="${on ? "on" : "off"}">${on ? "ON" : "OFF"}</b></span>`
    + (KB.CAN_EDIT ? `<button class="btn btn-sm" onclick="hvSkToggle()">${on ? "OFFにする" : "ONにする"}</button>`   /* 🔍 ためし（読むだけ）は11/27になくした */
       + (on ? `<button class="btn btn-sm" onclick="hvSkSync(true, false)">🔁 今すぐ全員あわせる</button>` : "") : "")
    + (HV_SK_BUSY ? `<span class="hint2">ヘブンに送っています…</span>` : HV_SK_LAST ? `<span class="hint2">最後に見た ${esc(HV_SK_LAST)}</span>` : "")
    + (HV_SK_ERR ? `<span class="hvsk-err">⚠️ ${esc(HV_SK_ERR)}</span>` : "");
}
// 札が動くたびに（描きなおすたびに）5秒まとめてから、変わった子だけ送る
{ const __rbHv = renderBoard; renderBoard = function(){
  const r = __rbHv.apply(this, arguments);
  try{
    hvSkPaint();
    if(hvSkOn() && KB.CAN_EDIT && day === KB.bizDateOf() && Date.now() > HV_SK_BACKOFF){
      clearTimeout(HV_SK_TIMER); HV_SK_TIMER = setTimeout(() => { if(Object.keys(hvSkPlan(false)).length) hvSkSync(false, false); }, 5000);
    }
  }catch(e){ console.warn("hvSk", e); }
  return r;
}; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .hvskbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:4px 0 8px;font-size:13px}
  .hvskbar .hvsk-t{font-weight:800}
  .hvskbar b.on{color:#fff;background:#e0457b;border-radius:8px;padding:1px 8px}
  .hvskbar b.off{color:#666;background:#eee;border-radius:8px;padding:1px 8px}
  .hvskbar .hvsk-err{color:#c00;font-weight:700}
  .hvskout{white-space:pre-wrap;font-family:inherit;font-size:13px;background:#fff6fa;border:1px solid #f3c2d6;border-radius:10px;padding:8px 10px;margin:0 0 8px}
</style>`);
/* 🔁 10分ごとに、ヘブンの今の状態とくらべて直す（2026/11/24 店長「即ヒメ・満了が消えていた」）
   ・今までは「このPCで前に送った形」と同じなら送らなかった → ヘブン側で時間がたって消えた（待機中が切れた・次回の時刻をすぎた）／
     あとから即ヒメの画面に出てきた子（出勤があとで入った）を、その日のうちに入れなおさなかった
   ・全員分をヘブンの今の状態とくらべて、ちがう子だけ直す（同じなら何も送らない）。ONで・今日のページで・編集できる人の画面から */
setInterval(() => {
  try{
    if(hvSkOn() && KB.CAN_EDIT && day === KB.bizDateOf() && !HV_SK_BUSY && Date.now() > HV_SK_BACKOFF) hvSkSync(true, false, true);
  }catch(e){ console.warn("hvSk 10分", e); }
}, 10 * 60000);

/* 💬 即ヒメのコメントが未登録の子（2026/11/29 店長）：ヘブンの即ヒメ画面で「コメント未登録」の子を、即ヒメ連動の下に出す
   ・その場でコメントを書いて「登録」→ ロボットがヘブンに登録して、読みなおして確かめる（30文字まで）
   ・サクラムーン池袋・ラナ鶯谷。今日のページで、編集できる人の画面だけ。15分ごとに見なおす */
let HV_CM = { list: [], at: 0, busy: false, err: "", sending: {} };
async function hvCmLoad(force){
  if(HV_CM.busy || !KB.CAN_EDIT || day !== KB.bizDateOf()) return;
  if(!force && Date.now() - HV_CM.at < 14 * 60000) return;
  HV_CM.busy = true; let err = "";
  const list = [];
  for(const k of Object.keys(HV_SK_STORES)){
    try{
      const { data, error } = await sb.functions.invoke("hp-shift-sync", { body: { action: "heaven_sokuhime", store: k, mode: "comments" } });
      if(error || !data || data.ok === false) throw new Error((data && data.error) || (error && error.message) || "つながりませんでした");
      (data.girls || []).filter(g => !g.has).forEach(g => list.push({ store: k, id: g.id, name: g.name }));
    }catch(e){ err += HV_SK_STORES[k] + "：" + (e.message || e) + "　"; }
  }
  HV_CM = Object.assign(HV_CM, { list, at: Date.now(), busy: false, err });
  hvCmPaint();
}
function hvCmPaint(){
  const bar = $("hvSkBar"); if(!bar) return;
  let el = $("hvCmBox");
  if(!HV_CM.list.length && !HV_CM.err){ if(el) el.remove(); return; }
  if(!el){ bar.insertAdjacentHTML("afterend", `<div id="hvCmBox" class="hvcm"></div>`); el = $("hvCmBox"); }
  el.innerHTML = HV_CM.list.length ? `<div class="hvcm-h">💬 ヘブン即ヒメのコメントが未登録（${HV_CM.list.length}人）<span class="hint2">書いて「登録」を押すと、ヘブンに入ります（30文字まで）</span></div>`
      + HV_CM.list.map((x, i) => `<div class="hvcm-row"><b>${esc(x.name)}</b><small>${esc(HV_SK_STORES[x.store])}</small>
        <input id="hvcm_${i}" maxlength="30" placeholder="例：落ち着いた日本美人NH（30文字まで）" ${HV_CM.sending[x.store + x.id] ? "disabled" : ""}>
        <button class="btn btn-primary btn-sm" onclick="hvCmSend(${i})" ${HV_CM.sending[x.store + x.id] ? "disabled" : ""}>${HV_CM.sending[x.store + x.id] ? "登録しています…" : "登録"}</button></div>`).join("")
    : `<div class="hvcm-err">⚠️ 即ヒメのコメントを読めませんでした：${esc(HV_CM.err)}</div>`;
}
async function hvCmSend(i){
  const x = HV_CM.list[i], inp = $("hvcm_" + i); if(!x || !inp) return;
  const text = inp.value.trim(); if(!text){ toast("コメントを書いてください"); inp.focus(); return; }
  HV_CM.sending[x.store + x.id] = true; hvCmPaint(); $("hvcm_" + i) && ($("hvcm_" + i).value = text);
  try{
    const { data, error } = await sb.functions.invoke("hp-shift-sync", { body: { action: "heaven_sokuhime", store: x.store, mode: "comment_set", id: x.id, name: x.name, text, by: KB.operatorName() } });
    if(error || !data || !data.ok) throw new Error((data && data.error) || (error && error.message) || "つながりませんでした");
    toast("💬 " + x.name + " の即ヒメコメントを登録しました：" + data.after);
    HV_CM.list = HV_CM.list.filter(y => y !== x);
  }catch(e){ toast("ヘブンに登録できませんでした：" + (e.message || e)); }
  delete HV_CM.sending[x.store + x.id]; hvCmPaint();
}
{ const __hpCm = hvSkPaint; hvSkPaint = function(){ const r = __hpCm.apply(this, arguments); try{ hvCmPaint(); hvCmLoad(false); }catch(e){} return r; }; }
setInterval(() => { try{ hvCmLoad(false); }catch(e){} }, 15 * 60000);
document.head.insertAdjacentHTML("beforeend", `<style>
  .hvcm{background:#FFF6FA;border:2px solid #F3A6C4;border-radius:12px;padding:8px 10px;margin:0 0 8px;font-size:13px}
  .hvcm-h{font-weight:900;color:#B0215A;margin-bottom:4px;display:flex;flex-wrap:wrap;gap:8px;align-items:baseline}
  .hvcm-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:3px 0}
  .hvcm-row small{color:#9C6B80} .hvcm-row input{flex:1;min-width:14em;font-family:inherit;font-size:13px;padding:4px 8px;border:1.5px solid #F3C2D6;border-radius:9px}
  .hvcm-err{color:#c00;font-weight:700}
</style>`);
