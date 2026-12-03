// 12/3 店長：過去の顧客台帳の文（利用履歴の 📝）を、受付画面で直す・顧客台帳に出さないようにする
//   ・予約の備考（note）／手で書いたメモ（memo_log）／エクセルからうつした台帳のメモ（kb_cust_history.memo）を、1つずつ直せる
//   ・メモ（memo_log）は「🙈 顧客台帳に出さない」も選べる（消さずに隠す。cust_hide）
const cc2Parts = {};   // お客さんID → { "r123": [{ src, id, i, text }], "x…": [...] }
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
        (Array.isArray(x.memo_log) ? x.memo_log : []).forEach((l, i) => { if(l && !l.cust_hide && l.text && !CC2_AUTO.test(String(l.text).trim())) parts.push({ src: "log", id: x.id, i, text: l.text }); });
        if(parts.length){ m["r" + x.id] = parts.map(p => p.text).join(" ／ "); P["r" + x.id] = parts; } }); }
  }catch(e){}
  try{
    if(list.some(p => p.excel)){ const h = await sb.from("kb_cust_history").select("id,biz_date,cast_id,cast_raw,memo").eq("customer_id", c.id).order("biz_date", { ascending: false }).limit(60);
      (h.data || []).forEach(x => { if(x.memo){ const k = "x" + x.biz_date + "|" + (x.cast_id || x.cast_raw || ""); m[k] = x.memo; P[k] = [{ src: "x", id: x.id, text: x.memo }]; } }); }
  }catch(e){}
  if(curCustomer && curCustomer.id === c.id) cc2PaintHist();
};
const cc2KeyOf = p => p.excel ? "x" + p.biz_date + "|" + (p.cast_id || p.cast_raw || "") : "r" + p.id;
const _cc2Paint = cc2PaintHist;
cc2PaintHist = function(){
  _cc2Paint();
  const el = $("cc2Hist"), c = curCustomer; if(!el || !c || !Array.isArray(custSeen) || !KB.CAN_EDIT) return;
  const list = custSeen.slice(0, cc2More ? 15 : 5), rowsEl = el.querySelectorAll(".cc2hr");
  list.forEach((p, n) => {
    const hm = rowsEl[n] && rowsEl[n].querySelector(".cc2hm"), parts = (cc2Parts[c.id] || {})[cc2KeyOf(p)];
    if(!hm || !parts || hm.querySelector(".cc2ed")) return;
    hm.insertAdjacentHTML("beforeend", ` <button type="button" class="cc2ed" title="この文を直す・顧客台帳に出さない" onclick="cc2EditOpen(${n})">✏️</button>`);
  });
};
function cc2EditOpen(n){
  const c = curCustomer, p = custSeen.slice(0, cc2More ? 15 : 5)[n]; if(!c || !p) return;
  const parts = (cc2Parts[c.id] || {})[cc2KeyOf(p)] || [], hm = $("cc2Hist").querySelectorAll(".cc2hr")[n].querySelector(".cc2hm");
  const lab = { note: "予約の備考", log: "メモ", x: "台帳（エクセル）のメモ" };
  hm.innerHTML = `<div class="cc2edbox">${parts.map((x, j) => `<div class="cc2edrow"><small>${lab[x.src]}</small>
      <textarea rows="2" data-j="${j}">${esc(x.text)}</textarea>
      ${x.src === "log" ? `<label><input type="checkbox" data-hide="${j}"> 🙈 顧客台帳に出さない</label>` : `<small style="color:var(--sub)">空にすると消えます</small>`}</div>`).join("")}
    <div><button type="button" class="btn btn-primary btn-sm" onclick="cc2EditSave(${n})">保存</button> <button type="button" class="btn btn-ghost btn-sm" onclick="cc2PaintHist()">やめる</button></div></div>`;
}
async function cc2EditSave(n){
  const c = curCustomer, p = custSeen.slice(0, cc2More ? 15 : 5)[n]; if(!c || !p) return;
  const key = cc2KeyOf(p), parts = (cc2Parts[c.id] || {})[key] || [], box = $("cc2Hist").querySelectorAll(".cc2hr")[n].querySelector(".cc2edbox");
  const val = j => box.querySelector(`textarea[data-j="${j}"]`).value.trim(), hide = j => { const h = box.querySelector(`input[data-hide="${j}"]`); return !!(h && h.checked); };
  try{
    const note = parts.find(x => x.src === "note"), logs = parts.map((x, j) => Object.assign({ j }, x)).filter(x => x.src === "log"), xs = parts.map((x, j) => Object.assign({ j }, x)).filter(x => x.src === "x");
    if(note && val(parts.indexOf(note)) !== note.text) q(await sb.from("kb_reservations").update({ note: val(parts.indexOf(note)) }).eq("id", note.id));
    const chg = logs.filter(x => val(x.j) !== x.text || hide(x.j));
    if(chg.length){
      const r = q(await sb.from("kb_reservations").select("memo_log").eq("id", chg[0].id).single()), ml = (r && Array.isArray(r.memo_log) ? r.memo_log : []).slice();
      for(const x of chg){
        const l = ml[x.i]; if(!l || l.text !== x.text){ toast("ほかの人が先に直したので、読みなおします"); break; }
        const t = val(x.j);
        ml[x.i] = Object.assign({}, l, { text: t || l.text, edited_by: KB.operatorName(), edited_at: new Date().toISOString() }, hide(x.j) || !t ? { cust_hide: true } : {});
      }
      q(await sb.from("kb_reservations").update({ memo_log: ml }).eq("id", chg[0].id));
    }
    for(const x of xs) if(val(x.j) !== x.text) q(await sb.from("kb_cust_history").update({ memo: val(x.j) }).eq("id", x.id));
    toast("顧客台帳の文を直しました");
  }catch(e){ toast("直せませんでした：" + (e.message || e)); return; }
  delete cc2Memo[c.id]; delete cc2Parts[c.id];
  await cc2LoadMemo(c, custSeen.slice(0, 15));
  cc2PaintHist();
}
document.head.insertAdjacentHTML("beforeend", `<style>
.cc2ed{border:none;background:none;cursor:pointer;font-size:12px;padding:0 2px;opacity:.7}.cc2ed:hover{opacity:1}
.cc2edbox{display:flex;flex-direction:column;gap:6px;margin-top:4px}.cc2edrow{display:flex;flex-direction:column;gap:2px}
.cc2edrow textarea{width:100%;font-size:12.5px;border:1.5px solid #E7C3D3;border-radius:8px;padding:4px 6px}.cc2edrow label{font-size:12px}
</style>`);
