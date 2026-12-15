/* ============================================================
   ⏸ 精算の一時保存（2026/11/30 店長：キャストの枠の「精算」をしている途中で📞が来ることがよくある）
   ・精算の小窓を、精算済にしないで閉じたら、入れたところまで（精算場所・時刻・精算した人・写真なし・指さし確認・いっしょに精算する未精算）を
     この端末に一時保存して、右下に「⏸ 精算の途中：なお」を出す → 押すと、その子の精算の小窓が続きから開く
   ・投函した額・写真・カメラ確認は、入れたときにもう保存されている（ここでは覚えなくてよい）
   ・精算済にしたら消える。2営業日たったら自動で消える。「🗑」で消せる
   ============================================================ */
const SDR_KEY = "kbSettleDrafts";
let sdrCid = null;   // いま開いている精算の小窓のキャスト
function sdrList(){
  let a = [];
  try{ a = JSON.parse(localStorage.getItem(SDR_KEY) || "[]"); if(!Array.isArray(a)) a = []; }catch(e){ a = []; }
  try{ const lim = (typeof draftAddDay === "function" ? draftAddDay : (d => d))(KB.realBizDateOf(), -1); a = a.filter(x => !x.day || x.day >= lim); }catch(e){}
  return a;
}
function sdrPut(a){ try{ localStorage.setItem(SDR_KEY, JSON.stringify(a.slice(0, 10))); }catch(e){} }
function sdrSnap(cid){
  const set = m => (m && m[cid]) ? [...m[cid]] : [];
  return { pl: (typeof plSel !== "undefined" && plSel[cid]) || "", pv: (typeof ptVal !== "undefined" && ptVal[cid]) || "", pd: (typeof ptDay !== "undefined" && ptDay[cid]) || "",
    pb: (typeof ptBy !== "undefined" && ptBy[cid]) || "", np: !!(typeof noPhoto !== "undefined" && noPhoto[cid]),
    ck: typeof phChk !== "undefined" ? set(phChk) : [], bad: typeof phBad !== "undefined" ? set(phBad) : [],
    uns: typeof unsSel !== "undefined" && unsSel[cid] ? [...unsSel[cid]] : null };
}
function sdrStarted(cid, s){
  if(s.pl || s.pv || s.np || s.ck.length || s.bad.length) return true;
  try{ const c = calcCast(cid); if(c && c.deposited != null) return true; }catch(e){}
  try{ const ph = phCache[phKey(cid)]; if(ph && ph.length) return true; }catch(e){}
  return false;
}
const sdrSettled = cid => { try{ return !!(unsCD()[cid] || {}).settled; }catch(e){ return false; } };
function sdrSave(cid){
  if(!cid || !KB.CAN_EDIT) return;
  const key = day + "|" + cid, a = sdrList().filter(x => x.key !== key);
  const s = sdrSnap(cid);
  if(!sdrSettled(cid) && sdrStarted(cid, s)) a.unshift({ key, day, cid, name: typeof castName === "function" ? castName(cid) : cid, at: new Date().toISOString(), by: KB.operatorName(), s });
  sdrPut(a); sdrPaint();
}
function sdrDrop(key){ sdrPut(sdrList().filter(x => x.key !== key)); sdrPaint(); }
async function sdrResume(key){
  const d = sdrList().find(x => x.key === key); if(!d) return;
  if(d.day && d.day !== day && $("day")){ $("day").value = d.day; await loadDay(); }
  const cid = d.cid, s = d.s || {};
  // 今の画面でまだ入っていないものだけ戻す（入れなおしたものは上書きしない）
  try{ if(s.pl && !plSel[cid]) plSel[cid] = s.pl; }catch(e){}
  try{ if(s.pv && !ptVal[cid]) ptVal[cid] = s.pv; }catch(e){}
  try{ if(s.pd && !ptDay[cid]) ptDay[cid] = s.pd; }catch(e){}
  try{ if(s.pb && !ptBy[cid]) ptBy[cid] = s.pb; }catch(e){}
  try{ if(s.np) noPhoto[cid] = true; }catch(e){}
  try{ if(s.ck && s.ck.length && !(phChk[cid] && phChk[cid].size)) phChk[cid] = new Set(s.ck); }catch(e){}
  try{ if(s.bad && s.bad.length && !(phBad[cid] && phBad[cid].size)) phBad[cid] = new Set(s.bad); }catch(e){}
  try{ if(s.uns && !unsSel[cid]) unsSel[cid] = new Set(s.uns); }catch(e){}
  openSettle(cid);
  toast("⏸ 精算の途中から続けます");
}
function sdrPaint(){
  let el = $("sdrBtn");
  const a = sdrList().filter(x => !(x.day === day && sdrSettled(x.cid))), open = $("castBg") && $("castBg").classList.contains("show");
  if(!a.length || open){ if(el) el.remove(); return; }
  if(!el){ el = document.createElement("div"); el.id = "sdrBtn"; document.body.appendChild(el); }
  const db = $("draftBtn"); el.style.bottom = (70 + (db ? db.offsetHeight + 6 : 0)) + "px";   // 受付の一時保存の札の上に
  el.innerHTML = a.map(d => `<div class="sdr-row"><button type="button" class="sdr-go" onclick="sdrResume('${d.key}')">⏸ 精算の途中：<b>${esc(d.name)}</b><small>（${d.day !== day ? esc(String(d.day).slice(5).replace("-", "/")) + "・" : ""}${typeof KBF !== "undefined" ? KBF.staffTag(d.by) : esc(d.by || "")} ${whenShort(d.at)}・押すと続きから）</small></button><button type="button" class="sdr-x" onclick="if(confirm('${esc(d.name)} の精算の一時保存を消しますか？（入れた額・写真はそのまま）'))sdrDrop('${d.key}')" title="この一時保存を消す">🗑</button></div>`).join("");
}
// 精算の小窓を開いた子を覚える
{ const __osSdr = openSettle; openSettle = function(cid){ const r = __osSdr.apply(this, arguments); sdrCid = cid; try{ sdrPaint(); }catch(e){} return r; }; }
// 小窓が閉じたら（✕・外を押す・受付を開くなど、どの閉じ方でも）一時保存
new MutationObserver(() => {
  const bg = $("castBg"); if(!bg) return;
  if(!bg.classList.contains("show") && sdrCid){ const c = sdrCid; sdrCid = null; try{ sdrSave(c); }catch(e){} }
  else try{ sdrPaint(); }catch(e){}
}).observe($("castBg"), { attributes: true, attributeFilter: ["class"] });
// 別のアプリに移った・ページを閉じるときも、精算の途中なら一時保存（小窓は閉じない）
document.addEventListener("visibilitychange", () => { if(document.visibilityState === "hidden" && sdrCid) try{ sdrSave(sdrCid); }catch(e){} });
window.addEventListener("pagehide", () => { if(sdrCid) try{ sdrSave(sdrCid); }catch(e){} });
// 精算済にしたら、その子の一時保存は消す
{ const __stSdr = settle; settle = async function(id){ const r = await __stSdr.apply(this, arguments); try{ if(sdrSettled(id)) sdrDrop(day + "|" + id); }catch(e){} return r; }; }
{ const __rlSdr = renderListTable; renderListTable = function(){ const r = __rlSdr.apply(this, arguments); try{ sdrPaint(); }catch(e){} return r; }; }
document.head.insertAdjacentHTML("beforeend", `<style>
  #sdrBtn{position:fixed;right:14px;bottom:70px;z-index:960;display:flex;flex-direction:column;gap:4px;align-items:flex-end}
  #sdrBtn .sdr-row{display:flex;gap:4px;align-items:stretch}
  #sdrBtn .sdr-go{border:2px solid #2E9E4A;background:#EAF8EE;color:#1E5F30;border-radius:12px;padding:7px 12px;font-family:inherit;font-weight:800;font-size:13px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.15);text-align:left}
  #sdrBtn .sdr-go small{display:block;font-weight:700;color:#4E7A5A;font-size:11.5px}
  #sdrBtn .sdr-x{border:1.5px solid #ddd;background:#fff;border-radius:12px;padding:0 10px;cursor:pointer;font-size:14px}
</style>`);
setTimeout(() => { try{ sdrPaint(); }catch(e){} }, 3000);
// 12/15 店長：精算の途中の札（✕）と ⬆（上に戻る）がかぶる → 札があるときは ⬆ を札の上へ（札の高さに合わせる）
function sdrTopFix(){
  const b = $("sdrBtn"), on = !!(b && b.offsetHeight && b.querySelector(".sdr-row"));
  document.documentElement.style.setProperty("--sdrTop", on ? (70 + b.offsetHeight + 10) + "px" : "");
  document.body.classList.toggle("has-sdr", on);
}
{ const __sp = sdrPaint; sdrPaint = function(){ const r = __sp.apply(this, arguments); try{ sdrTopFix(); }catch(e){} return r; }; }
document.head.insertAdjacentHTML("beforeend", `<style>body.has-sdr #toTopBtn{bottom:var(--sdrTop,140px)!important}</style>`);
