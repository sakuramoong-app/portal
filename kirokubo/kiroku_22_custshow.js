/* ============================================================
   📋 手で書く備考（📝）を「顧客台帳（利用履歴）にも出すか」を、書くときに選ぶ（2026/12/3 店長・案A）
   ・チェックは最初から ON（出す）。いらないときだけ外す
   ・外したものは、しるし cust_hide: true を付けて保存 → 受付の「利用履歴とメモ」・顧客台帳の来店履歴に出さない
   ・予約の備考（くわしく・カード）には今までどおり出る（🙈 台帳に出さない の小さい印つき）
   ============================================================ */
const CUSTSHOW_LABEL = "📋 顧客台帳にも出す";
function custShowBox(id){ return `<label class="cshow" style="display:flex;align-items:center;gap:6px;margin-top:6px;cursor:pointer;text-align:left"><input type="checkbox" id="${id}" checked style="transform:scale(1.2);margin:0;flex:none;width:auto;min-width:0"><span class="cshowt" style="font-size:13px;font-weight:800;color:#5E35B1;line-height:1.4">${CUSTSHOW_LABEL}<small style="display:block;font-weight:600;color:#8a7f88;font-size:11.5px">✅のまま＝このメモを顧客台帳（お客さんの履歴）にも出す／外す＝この予約の備考だけに書く</small></span></label>`; }
// 受付の画面の備考欄：入れる欄の下にチェック
{ const __rfl22 = renderFormLog; renderFormLog = function(){
  const keep = $("formLogCust") ? $("formLogCust").checked : true;
  const r = __rfl22.apply(this, arguments);
  try{
    const t = $("formLogText"); if(t && !$("formLogCust")){ t.parentNode.insertAdjacentHTML("afterend", custShowBox("formLogCust")); $("formLogCust").checked = keep; }
    // 出さないにした備考には印
    const logs = editing ? logOf(rows.find(x => x.id === editing.id) || editing) : formPending, rowsEl = document.querySelectorAll("#formLog .mlog > div");
    logs.forEach((l, i) => { if(l && l.cust_hide && rowsEl[i] && !rowsEl[i].querySelector(".cshide")) rowsEl[i].insertAdjacentHTML("beforeend", ` <span class="cshide">🙈 台帳に出さない</span>`); });
  }catch(e){}
  return r;
}; }
const custShowFlag = id => $(id) && !$(id).checked ? { cust_hide: true } : {};
addFormLog = async function(){
  const t = $("formLogText").value.trim(); if(!t) return;
  const fl = custShowFlag("formLogCust");
  if(!editing){ formPending.push(Object.assign({ at: new Date().toISOString(), by: KB.operatorName() || "（担当者なし）", text: t }, fl)); $("formLogText").value = ""; renderFormLog(); return; }
  LOG_NEXT = fl;
  if(await pushLog(editing.id, t)){ $("formLogText").value = ""; renderFormLog(); renderList(); }
};
// 「＋ 書く」を押し忘れて保存したとき（欄に書いてあるもの）も、チェックに合わせる
formPendingNow = function(){
  const t = $("formLogText") ? $("formLogText").value.trim() : "";
  return t ? formPending.concat([Object.assign({ at: new Date().toISOString(), by: KB.operatorName() || "（担当者なし）", text: t }, custShowFlag("formLogCust"))]) : formPending;
};
// 予約カードの「＋ 備考を書く」：書く小窓にもチェック
addLogPrompt = async function(id){
  if(!KB.CAN_EDIT) return;
  const p = kbTextPrompt("📝 備考を書く", "");
  let cb = null;
  try{ const bx = $("logSave") && $("logSave").parentNode; if(bx){ bx.insertAdjacentHTML("beforebegin", custShowBox("logCust")); cb = $("logCust"); } }catch(e){}
  const t = await p;
  if(!t || !t.trim()) return;
  LOG_NEXT = cb && !cb.checked ? { cust_hide: true } : null;
  if(await pushLog(id, t.trim())){ toast("📝 備考に書きました"); renderList(); if(typeof editing !== "undefined" && editing && editing.id === id && typeof renderFormLog === "function") renderFormLog(); }
};
// 予約カードの備考の箱にも 🙈 の印
{ const __mb22 = memoBoxes; memoBoxes = function(r){
  let h = __mb22.apply(this, arguments);
  try{
    const logs = logOf(r).slice().reverse(); if(!logs.some(l => l && l.cust_hide)) return h;
    let i = 0; h = h.replace(/<div class="bk1"><div class="t">/g, m => { const l = logs[i++]; return l && l.cust_hide ? m + `<span class="cshide">🙈 台帳に出さない</span> ` : m; });
  }catch(e){}
  return h;
}; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .cshow{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:800;color:#5E35B1;margin-top:6px;cursor:pointer}
  .cshow input{transform:scale(1.2)}
  .cshide{display:inline-block;font-size:11px;font-weight:800;color:#8a7f88;background:#F1EDF0;border-radius:99px;padding:0 7px}
</style>`);
