// 12/3 店長：利用履歴の 📝（過去の顧客台帳の文）に「☑ 顧客台帳に出す」のチェック。外すと顧客台帳に出さない（消さずに隠す）
//   ・手で書いたメモ（memo_log）→ cust_hide ／ エクセルからうつした台帳のメモ（kb_cust_history.memo）→ cust_hide（SQL 1008）
//   ・予約の備考（note）は顧客台帳には出ないので、チェックなし
const cc2Parts = {};   // お客さんID → { "r123": [{ src, id, i, text, hide }], "x…": [...] }
cc2LoadMemo = async function(c, list){
  if(cc2Memo[c.id]) return;
  cc2Memo[c.id] = {}; cc2Parts[c.id] = {};
  const m = cc2Memo[c.id], P = cc2Parts[c.id];
  try{
    const ids = list.filter(p => !p.excel && p.id).map(p => p.id);
    if(ids.length){ const r = await sb.from("kb_reservations").select("id,note,memo_log").in("id", ids);
      (r.data || []).forEach(x => {
        const parts = [];
        if(x.note) parts.push({ src: "note", id: x.id, text: x.note });
        (Array.isArray(x.memo_log) ? x.memo_log : []).forEach((l, i) => { if(l && l.text && !CC2_AUTO.test(String(l.text).trim())) parts.push({ src: "log", id: x.id, i, text: l.text, hide: !!l.cust_hide }); });
        const t = parts.filter(p => !p.hide).map(p => p.text).join(" ／ ");
        if(t) m["r" + x.id] = t;
        if(parts.length) P["r" + x.id] = parts; }); }
  }catch(e){}
  try{
    if(list.some(p => p.excel)){ const h = await sb.from("kb_cust_history").select("*").eq("customer_id", c.id).order("biz_date", { ascending: false }).limit(60);
      (h.data || []).forEach(x => { if(x.memo){ const k = "x" + x.biz_date + "|" + (x.cast_id || x.cast_raw || ""); if(!x.cust_hide) m[k] = x.memo; P[k] = [{ src: "x", id: x.id, text: x.memo, hide: !!x.cust_hide, can: "cust_hide" in x }]; } }); }
  }catch(e){}
  if(curCustomer && curCustomer.id === c.id) cc2PaintHist();
};
const cc2KeyOf = p => p.excel ? "x" + p.biz_date + "|" + (p.cast_id || p.cast_raw || "") : "r" + p.id;
const _cc2Paint = cc2PaintHist;
cc2PaintHist = function(){
  _cc2Paint();
  const el = $("cc2Hist"), c = curCustomer; if(!el || !c || !Array.isArray(custSeen)) return;
  const list = custSeen.slice(0, cc2More ? 15 : 5), rowsEl = el.querySelectorAll(".cc2hr");
  list.forEach((p, n) => {
    const row = rowsEl[n], parts = (cc2Parts[c.id] || {})[cc2KeyOf(p)]; if(!row || !parts || !parts.length) return;
    if((cc2MemoOf(c, p) || "") !== parts.filter(x => !x.hide).map(x => x.text).join(" ／ ")) return;   // 読みこんだあとにメモが変わった → 前の出し方のまま
    const old = row.querySelector(".cc2hm"); if(old) old.remove();
    row.insertAdjacentHTML("beforeend", `<div class="cc2hm cc2hmx">${parts.map((x, j) => {
      const chk = x.src !== "note" && (x.src !== "x" || x.can) && KB.CAN_EDIT;
      return `<div class="cc2pt ${x.hide ? "off" : ""}">${chk ? `<label title="顧客台帳に出す／出さない"><input type="checkbox" ${x.hide ? "" : "checked"} onchange="cc2HideSet(${n},${j},!this.checked)"></label>` : ""}<span>📝 ${esc(x.text)}${x.hide ? ` <small>🙈 顧客台帳に出さない</small>` : ""}</span></div>`; }).join("")}</div>`);
  });
};
async function cc2HideSet(n, j, hide){
  const c = curCustomer, p = custSeen.slice(0, cc2More ? 15 : 5)[n]; if(!c || !p) return;
  const x = ((cc2Parts[c.id] || {})[cc2KeyOf(p)] || [])[j]; if(!x) return;
  try{
    if(x.src === "log"){
      const r = q(await sb.from("kb_reservations").select("memo_log").eq("id", x.id).single()), ml = (r && Array.isArray(r.memo_log) ? r.memo_log : []).slice();
      const l = ml[x.i]; if(!l || l.text !== x.text){ toast("ほかの人が先に直したので、読みなおします"); }
      else { ml[x.i] = Object.assign({}, l, { cust_hide: hide }); if(!hide) delete ml[x.i].cust_hide; q(await sb.from("kb_reservations").update({ memo_log: ml }).eq("id", x.id)); }
    } else if(x.src === "x") q(await sb.from("kb_cust_history").update({ cust_hide: hide }).eq("id", x.id));
    toast(hide ? "🙈 顧客台帳に出さないにしました" : "顧客台帳に出すにしました");
  }catch(e){ toast("できませんでした：" + (e.message || e)); }
  delete cc2Memo[c.id]; delete cc2Parts[c.id];
  await cc2LoadMemo(c, custSeen.slice(0, 15));
  cc2PaintHist();
}
document.head.insertAdjacentHTML("beforeend", `<style>
.cc2hmx{display:flex;flex-direction:column;gap:2px}.cc2pt{display:flex;gap:4px;align-items:flex-start}.cc2pt input{margin:3px 0 0;cursor:pointer}
.cc2pt.off span{opacity:.5;text-decoration:line-through}.cc2pt.off small{text-decoration:none;display:inline-block}
</style>`);
// 12/3 店長：予約カード・受付の備考の ✏️ でも「📋 顧客台帳にも出す」の ☑ を切りかえられる（文を直さなくても ☑ だけ変えられる）
bikoEdit = async function(id, i){
  if(!KB.CAN_EDIT) return;
  const pending = id == null, r = pending ? null : rows.find(x => x.id === id) || (editing && editing.id === id ? editing : null);
  const list = pending ? formPending : logOf(r || {});
  const l = list[i]; if(!l) return;
  const p = kbTextPrompt("✏️ 備考を直す（消すことはできません）", l.text || "");
  let cb = null;
  try{ const bx = $("logSave") && $("logSave").parentNode; if(bx){ bx.insertAdjacentHTML("beforebegin", custShowBox("logCust")); cb = $("logCust"); cb.checked = !l.cust_hide; } }catch(e){}
  const t = await p;
  if(t == null) return;
  if(!t.trim()){ toast("備考は消せません。直す文を入れてください"); return; }
  const hide = cb ? !cb.checked : !!l.cust_hide, txtChg = t.trim() !== l.text, hideChg = hide !== !!l.cust_hide;
  if(!txtChg && !hideChg) return;
  const by = KB.operatorName() || "（担当者なし）";
  const nl = Object.assign({}, l, txtChg ? { text: t.trim(), orig: l.orig != null ? l.orig : l.text, edited_at: new Date().toISOString(), edited_by: by } : {});
  if(hide) nl.cust_hide = true; else delete nl.cust_hide;
  if(pending){ formPending[i] = nl; renderFormLog(); return; }
  const log = list.slice(); log[i] = nl;
  try{
    q(await sb.from("kb_reservations").update({ memo_log: log, updated_by: by }).eq("id", id));
    if(r) Object.assign(r, { memo_log: log, updated_by: by, updated_at: new Date().toISOString() });
    if(editing && editing.id === id) editing.memo_log = log;
    toast(txtChg ? "備考を直しました" : hide ? "🙈 顧客台帳に出さないにしました" : "📋 顧客台帳に出すにしました");
  }catch(e){ toast("保存できませんでした：" + (e.message || e)); return; }
  if(curCustomer){ delete cc2Memo[curCustomer.id]; delete cc2Parts[curCustomer.id]; }
  renderList(); if(editing && editing.id === id) renderFormLog();
};
