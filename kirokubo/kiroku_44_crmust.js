/* ============================================================
   📌 次回案内・確認してほしいこと を「必ず ✅ しないと登録できない」に（2026/12/22 店長）
   ・このお客さんの 次回案内（kb_cust_rules・SQL 971）のうち、店全体のもの＋選んでいるキャストのもの（済みでないもの）
   ・上の必須項目リストのすぐ下（🚧 の枠・kiroku_21_rqcast.js）に ✅ で出す。✅ するまで保存できない（📣 案内と同じきまり）
   ・✅ した記録は、予約の「チェックしたこと」に残る（📌 次回案内：…）。次回案内そのものは「✅ 済み」を押すまで消えない
   ============================================================ */
function crMustRows(){
  if(typeof CR === "undefined" || !CR.ok || typeof curCustomer === "undefined" || !curCustomer || CR.cust !== curCustomer.id) return [];
  const cid = $("f_cast") ? $("f_cast").value : "";
  return CR.rows.filter(x => !x.done && (!x.cast_id || x.cast_id === cid));
}
const crMustText = x => "📌 次回案内（" + (x.cast_id ? crCastName(x.cast_id) : "店全体") + "）：" + x.text;
function crMustInject(){
  const src = $("castChecks"); if(!src) return;
  src.querySelectorAll(".crmust").forEach(n => n.remove());
  const rows = crMustRows(); if(!rows.length) return;
  const keep = new Set([...document.querySelectorAll("#formBg .cchk[data-cr]:checked")].map(b => b.dataset.text));
  if(typeof editing !== "undefined" && editing) (editing.checks || []).forEach(x => keep.add(x.text));
  src.insertAdjacentHTML("afterbegin", `<div class="crmust"><b>📌 次回案内・確認してほしいこと（案内・確認したら ✅）</b>${rows.map(x => { const t = crMustText(x);
    return `<label><input type="checkbox" class="cchk" data-cr="1" data-kind="announce" data-text="${esc(t)}" ${keep.has(t) ? "checked" : ""}> <span>${x.cast_id ? "💃 " + esc(crCastName(x.cast_id)) : "🏠 店全体"}｜${esc(x.text)}</span></label>`; }).join("")}</div>`);
}
{ const __rcm44 = rqCastMove; rqCastMove = function(){ try{ crMustInject(); }catch(e){} return __rcm44.apply(this, arguments); }; }
// キャストを選んでいないとき（店全体の次回案内だけ）も上に出す
{ const __rcc44 = renderCastChecks; renderCastChecks = function(c){
  const r = __rcc44.apply(this, arguments);
  try{ if(!c && crMustRows().length){ const src = $("castChecks"); if(src){ src.innerHTML = ""; src.dataset.cast = ""; } rqCastMove(); } }catch(e){}
  return r;
}; }
// お客さんが決まった・次回案内を足した／済みにした → 出しなおす
{ const __crp44 = crPaintRes; crPaintRes = function(){
  const r = __crp44.apply(this, arguments);
  try{ const cid = $("f_cast") ? $("f_cast").value : ""; renderCastChecks(cid ? M.casts.find(x => x.id === cid) : null); }catch(e){}
  return r;
}; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .crmust{background:#EEF6FF;border:2px solid #5B9BE0;border-radius:12px;padding:8px 10px;margin:6px 0}
  .crmust > b{display:block;color:#1f5d99;font-size:13px;margin-bottom:2px}
  .crmust label{display:flex;gap:8px;align-items:flex-start;font-size:14px;font-weight:800;padding:3px 0;cursor:pointer}
  .crmust input{margin-top:3px;transform:scale(1.25)}
</style>`);
