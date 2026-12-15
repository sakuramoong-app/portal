/* 💑🏢 予約カードに「デート（先・後・内容・待ち合わせ）」「ビジホ（2名部屋・下迎え・タオル）」を出して、開かずに直せる（2026/12/15 店長）
   ・デート：その予約にデートの注文があるときだけ。ビジホ：場所の種類がビジホのときだけ
   ・直すと、ほかの「開かずに直す」と同じく、その予約を保存しなおす（quickEdit） */
function rcDateRow(r, ed){
  const ds = (Array.isArray(r.ext_orders) ? r.ext_orders : []).map((o, i) => ({ o, i })).filter(x => x.o && x.o.kind === "date");
  if(!ds.length) return "";
  const dis = ed ? "" : "disabled";
  return `<div class="rc-f rc-date"><span class="rc-fl">💑 デート</span><span class="rc-fv">${ds.map(({ o, i }) => `<span class="rc-di"><b>${+o.min || 0}分</b>
    <select ${dis} onchange="qDate(${r.id},${i},'when',this.value)"><option value="">先？後？</option>${Object.entries(DATE_WHEN).map(([k, l]) => `<option value="${k}" ${o.when === k ? "selected" : ""}>${l}（プレイの${k === "pre" ? "前" : "あと"}）</option>`).join("")}</select>
    <input ${dis} value="${esc(o.memo || "")}" maxlength="80" placeholder="内容（例：食事）" onchange="qDate(${r.id},${i},'memo',this.value)">
    ${o.when === "pre" ? `<input ${dis} value="${esc(o.meet || "")}" maxlength="80" placeholder="📍 待ち合わせ" onchange="qDate(${r.id},${i},'meet',this.value)">` : ""}</span>`).join("")}</span></div>`;
}
function rcBizRow(r, ed){
  if(r.place_kind !== "biz") return "";
  const b = Object.assign({ twin: "", pickup: "", towel: "" }, r.biz_check || {});
  const dis = ed ? "" : "disabled";
  const sel = (k, opts) => `<select ${dis} class="${b[k] ? "" : "rc-miss"}" onchange="qBiz(${r.id},'${k}',this.value)"><option value="">未確認</option>${opts.map(([v, l]) => `<option value="${v}" ${b[k] === v ? "selected" : ""}>${l}</option>`).join("")}</select>`;
  return `<div class="rc-f rc-biz"><span class="rc-fl">🏢 ビジホ</span><span class="rc-fv">
    <label>部屋 ${sel("twin", [["yes", "2名部屋"], ["no", "1名部屋"], ["unknown", "不明"]])}</label>
    ${b.twin === "yes" ? "" : `<label>下迎え ${sel("pickup", [["yes", "あり"], ["no", "なし"], ["unknown", "不明"]])}</label>`}
    <label>タオル ${sel("towel", [["yes", "あり"], ["no", "なし"], ["unknown", "不明"]])}</label></span></div>`;
}
function qDate(id, i, k, v){
  quickEdit(id, () => { const o = extOrders[i]; if(!o || o.kind !== "date") return; o[k] = String(v || "").trim(); if(k === "when" && v !== "pre") delete o.meet; }, "💑 デート → " + (k === "when" ? (DATE_WHEN[v] || "未定") : k === "memo" ? "内容" : "待ち合わせ") + " を直しました");
}
function qBiz(id, k, v){ quickEdit(id, () => { bizState[k] = v; }, "🏢 ビジホの確認を直しました"); }
{ const __rc = resCard; resCard = function(r, i){
  let h = __rc.apply(this, arguments);
  try{
    const cx = ["cancel", "tobi", "flowed"].includes(r.status), ed = KB.CAN_EDIT && !cx;
    const add = rcDateRow(r, ed) + rcBizRow(r, ed);
    if(add){ const at = h.indexOf(`<div class="rc-f"><span class="rc-fl">💗 OP・希望`); h = at >= 0 ? h.slice(0, at) + add + h.slice(at) : h; }
    if(r.place_kind === "biz") h = h.replace(/<small class="bizinfo">[\s\S]*?<\/small>/, "");   // 下の行に出したので、場所の小さい字はいらない
  }catch(e){}
  return h; }; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .rescard .rc-di{display:inline-flex;gap:6px;flex-wrap:wrap;align-items:center;margin-right:8px}
  .rescard .rc-di input{min-width:130px;max-width:200px}
  .rescard .rc-biz label{display:inline-flex;gap:4px;align-items:center;margin-right:8px;font-weight:700;font-size:13px}
  .rescard select.rc-miss{border-color:#E5638C !important;background:#FFF0F5 !important}
</style>`);
