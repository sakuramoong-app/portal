/* 📌 日にちキープ（2026/12/15 店長）
   ・何日か案内できるとき、キャストごとに「この日」をキープできる（1人でも何人でも）。小窓の「📌 この日をキープ」で
   ・キープした日は、見比べ表・札で 金色＋📌 で目立つ。上に「📌 キープした日」の一覧（この日にする／はずす）
   ・（12/17 店長）キープが残るのは「⏸ 一時保存」と「📌 仮予約で登録」したときだけ。新しく受付を開いたら、キープはなし
   ・一時保存：その一時保存といっしょに残る（続きから開くと元どおり）／仮予約：その予約（電話番号）といっしょに残る（開きなおすと元どおり。ふつうに登録したら消える）
   ・📸 スクショ：見比べ表を画像にしてコピー（キャストに送る用。マッチ率・お客様の希望は写さない） */
let ND_DK = [];
try{ localStorage.removeItem("fsNdDayKeep"); }catch(e){}   // 12/17：前の「この端末にずっと残る」キープは使わない
function ndDkPrune(){ const t = KB.bizDateOf(); ND_DK = ND_DK.filter(k => typeof k === "string" && k.split("|")[1] >= t); }
ndDkPrune();
function ndDkSave(){ try{ if(typeof draftCur !== "undefined" && draftCur){ const a = draftList(), d = a.find(x => x.key === draftCur); if(d){ d.dk = ND_DK.slice(); draftPut(a); } } }catch(e){} }   // 続きを書いている一時保存があれば、そこへ
const ndDkHas = (cid, d) => ND_DK.includes(cid + "|" + d);
function ndDkCasts(){ [...new Set(ND_DK.map(k => k.split("|")[0]))].forEach(cid => { if(!FS_KEEP.includes(cid)) FS_KEEP.push(cid); }); }
function ndDkToggle(cid, d){
  const k = cid + "|" + d, i = ND_DK.indexOf(k);
  if(i >= 0) ND_DK.splice(i, 1); else { ND_DK.push(k); if(!FS_KEEP.includes(cid)) FS_KEEP.push(cid); }
  ndDkSave(); fsKeepPaint(); ndDkMark();
  const b = $("ndDkBtn"); if(b){ const on = ndDkHas(cid, d); b.textContent = on ? "📌 キープをはずす" : "📌 この日をキープ"; b.classList.toggle("on", on); }
}
function ndDkClear(){ if(ND_DK.length && !confirm("キープした日を、ぜんぶはずしますか？")) return; ND_DK = []; ndDkSave(); fsKeepPaint(); ndDkMark(); }
// この日にする：キープはぜんぶはずして、その日・その子で探す
{ const __go = fsNdGo; fsNdGo = function(d, cid){ ND_DK = []; ndDkSave(); return __go.apply(this, arguments); }; }
// 受付を開きなおしても、キープした日の子はキープ（☆）のまま
// 受付を開いたら、キープはなし。仮予約を開いたときだけ、その予約のキープを元どおり（12/17 店長）
{ const __of = openForm; openForm = function(id){ ND_DK = []; const r = __of.apply(this, arguments); try{ const k = ndDkResGet(id); if(k.length){ ND_DK = k; ndDkPrune(); ndDkCasts(); fsKeepPaint(); ndDkMark(); } }catch(e){} return r; }; }
// 小窓に「📌 この日をキープ」
{ const __no = ndOpen; ndOpen = function(cid, d){
  const r = __no.apply(this, arguments);
  const row = $("ndBody") && [...$("ndBody").querySelectorAll("div")].reverse().find(x => x.querySelector("button"));
  if(row && KB.CAN_EDIT){ const on = ndDkHas(cid, d);
    row.insertAdjacentHTML("afterbegin", `<button type="button" id="ndDkBtn" class="btn ndkbtn ${on ? "on" : ""}" onclick="ndDkToggle('${cid}','${d}')">${on ? "📌 キープをはずす" : "📌 この日をキープ"}</button>`);
    const go = [...row.querySelectorAll("button")].find(b => /この日で予約/.test(b.textContent)); if(go) go.textContent = "✅ この日にする（この日で予約）"; }
  return r; }; }
// 見比べ表・札・日付の行に 📌 の印
function ndDkMark(){
  document.querySelectorAll("#fsOut .ndcell, #fsOut .nddm, #fsOut .ndrow").forEach(b => {
    const m = String(b.getAttribute("onclick") || "").match(/ndOpen\('([^']+)','(\d{4}-\d{2}-\d{2})'\)/); if(!m) return;
    const on = ndDkHas(m[1], m[2]); b.classList.toggle("dk", on);
    const t = b.querySelector(".dkpin"); if(on && !t) b.insertAdjacentHTML("beforeend", `<span class="dkpin">📌キープ</span>`); else if(!on && t) t.remove();
  });
  const cmp = document.querySelector("#ndCmp .ndcmp"); if(!cmp) return;
  let box = $("ndDkBox"); if(box) box.remove();
  const ks = ND_DK.slice().sort((a, b) => a.split("|")[1].localeCompare(b.split("|")[1]) || castName(a.split("|")[0]).localeCompare(castName(b.split("|")[0])));
  const dl = d => { const x = new Date(d + "T12:00:00Z"); return `${x.getUTCMonth() + 1}/${x.getUTCDate()}(${DOW[x.getUTCDay()]})`; };
  cmp.querySelector(".ndcmp-h").insertAdjacentHTML("afterend", `<div id="ndDkBox" class="ndkbox">
    <div class="ndkh">📌 キープした日 <b>${ks.length}</b>${ks.length ? "" : `<small>（マスを押して「📌 この日をキープ」）</small>`}
      <span class="ndkact"><button type="button" class="btn btn-sm" onclick="ndShot()">📸 スクショ</button>${ks.length ? `<button type="button" class="btn btn-sm btn-ghost" onclick="ndDkClear()">ぜんぶはずす</button>` : ""}</span></div>
    ${ks.map(k => { const [cid, d] = k.split("|"), sh = ND_SH[k], bk = ND_BK[k];
      const info = sh ? ndInfo(sh, bk || []) : null;
      return `<div class="ndkit"><b>${esc(dl(d))}</b><span class="nm">${esc(castName(cid))}</span>${sh ? `<span>出勤 ${fmtHour(sh.start)}〜${fmtHour(sh.end)}</span><span class="fr">空き ${info.gaps.length ? info.gaps.map(g => `${fmtHour(g[0])}〜${fmtHour(g[1])}`).join("／") : "なし"}</span>` : ""}
        <span class="ndkact">${KB.CAN_EDIT ? `<button type="button" class="btn btn-sm btn-primary" onclick="fsNdGo('${d}','${cid}')">✅ この日にする</button>` : ""}<button type="button" class="btn btn-sm btn-ghost" onclick="ndDkToggle('${cid}','${d}')">✖</button></span></div>`; }).join("")}</div>`);
}
{ const __cp = ndCmpPaint; ndCmpPaint = function(){ const r = __cp.apply(this, arguments); try{ ndDkMark(); }catch(e){} return r; }; }
{ const __cd = ndCmpDate; ndCmpDate = async function(){ const r = await __cd.apply(this, arguments); try{ ndDkMark(); }catch(e){} return r; }; }
{ const __nd = fsNoDatePaint; fsNoDatePaint = async function(){ const r = await __nd.apply(this, arguments); try{ ndDkMark(); }catch(e){} return r; }; }
// 📸 見比べ表を画像に（キャストに送る用）→ コピー（できなければ保存）
function ndShotLib(){
  if(window.html2canvas) return Promise.resolve();
  return new Promise((ok, ng) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js"; s.onload = () => ok(); s.onerror = () => ng(new Error("スクショの道具が読めませんでした")); document.head.appendChild(s); });
}
// スクショはキープした日だけ（12/15 店長）：キープのない日の列・キープのない子の行はかくす。のこった列でも、キープしていないマスは写さない
function ndShotMark(el, on){
  el.querySelectorAll(".ndsh-x").forEach(x => x.classList.remove("ndsh-x"));
  if(!on) return;
  const tb = el.querySelector("table");
  if(tb){
    const rows = [...tb.rows], keepCol = new Set();
    rows.slice(1).forEach(tr => [...tr.cells].forEach((td, i) => { if(td.querySelector(".dk")) keepCol.add(i); }));
    rows.forEach((tr, ri) => {
      if(ri && !tr.querySelector(".dk")){ tr.classList.add("ndsh-x"); return; }
      [...tr.cells].forEach((td, i) => { if(i && !keepCol.has(i)) td.classList.add("ndsh-x"); else if(ri && i && !td.querySelector(".dk")) td.classList.add("ndsh-x", "ndsh-blank"); });
    });
  }
  el.querySelectorAll(".ndrow:not(.ax)").forEach(r => { if(!r.classList.contains("dk")) r.classList.add("ndsh-x"); });
}
async function ndShot(){
  const el = document.querySelector("#ndCmp .ndcmp"); if(!el) return;
  try{
    toast("📸 画像を作っています…");
    await ndShotLib();
    if(!ND_DK.length){ toast("先に「📌 この日をキープ」で日にちをキープしてください"); return; }
    ndShotMark(el, true);
    el.classList.add("ndshot");
    const bg = getComputedStyle(document.body).backgroundColor || "#fff";
    let cv;
    try{ cv = await html2canvas(el, { backgroundColor: bg, scale: 2, useCORS: true, windowWidth: Math.max(document.documentElement.clientWidth, el.scrollWidth + 40) }); }
    finally{ el.classList.remove("ndshot"); ndShotMark(el, false); }
    const blob = await new Promise(ok => cv.toBlob(ok, "image/png"));
    try{ await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); toast("📋 画像をコピーしました。LINEに貼りつけて送ってね"); }
    catch(e){ const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "keep_" + KB.bizDateOf() + ".png"; a.click(); toast("画像を保存しました（コピーできなかったので）"); }
  }catch(e){ toast("スクショできませんでした：" + (e.message || e)); }
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .ndcell,.nddm,.ndrow{position:relative}
  .ndcell.dk,.nddm.dk,.ndrow.dk{border:3px solid #F5B800!important;background:rgba(245,184,0,.18)!important;box-shadow:0 0 0 3px rgba(245,184,0,.35)}
  .dkpin{position:absolute;top:-9px;right:-6px;background:#F5B800;color:#3a2a00;font-size:10px;font-weight:900;border-radius:99px;padding:1px 6px;white-space:nowrap;line-height:1.5}
  .ndrow .dkpin{top:-9px;right:8px}
  .ndkbtn{border:2px solid #F5B800!important;color:#8a6500;background:#FFF8DD!important;font-weight:900}
  .ndkbtn.on{background:#F5B800!important;color:#3a2a00}
  .ndkbox{border:2px solid #F5B800;border-radius:12px;padding:8px 10px;margin:6px 0 8px;background:rgba(245,184,0,.08)}
  .ndkh{font-weight:900;font-size:14px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}.ndkh small{font-weight:400;color:var(--sub)}
  .ndkact{margin-left:auto;display:inline-flex;gap:6px;align-items:center}
  .ndkit{display:flex;flex-wrap:wrap;gap:10px;align-items:center;border-top:1px dashed rgba(245,184,0,.5);padding:6px 0 2px;font-size:13.5px}
  .ndkit .nm{font-weight:900}.ndkit .fr{color:#3E9E78;font-weight:800}
  .ndshot .ndcmp-w{overflow:visible!important;width:max-content}
  .ndshot .fsrate2,.ndshot .ndres,.ndshot .ndkact,.ndshot .ndcmp-h small,.ndshot .ndkh small{display:none!important}
  .ndshot .ndsh-x{display:none!important}
  .ndshot td.ndsh-x.ndsh-blank{display:table-cell!important;visibility:hidden}
  .ndshot .ndrow.ax{display:none!important}
</style>`);

/* 📌 キープを、一時保存・仮予約といっしょに残す（2026/12/17 店長：新規の受付では不要。残ってほしいのは仮予約・一時保存したとき） */
const ND_DK_RES = "fsNdDayKeepRes";   // { "res:予約ID" or "tel:電話": ["キャストID|日にち", …] }
const ndDkDigits = s => String(s || "").replace(/\D/g, "");
function ndDkMap(){ try{ return JSON.parse(localStorage.getItem(ND_DK_RES) || "{}") || {}; }catch(e){ return {}; } }
function ndDkMapPut(m){
  const t = KB.bizDateOf();
  Object.keys(m).forEach(k => { m[k] = (m[k] || []).filter(x => typeof x === "string" && x.split("|")[1] >= t); if(!m[k].length) delete m[k]; });   // 過ぎた日は消す
  try{ localStorage.setItem(ND_DK_RES, JSON.stringify(m)); }catch(e){}
}
function ndDkResGet(id){
  if(id == null) return [];
  const r = (typeof rows !== "undefined" ? rows : []).find(x => x.id === id); if(!r || !r.kari_at) return [];
  const m = ndDkMap(), tel = ndDkDigits((r.kb_customers || {}).phone);
  return (m["res:" + id] || (tel ? m["tel:" + tel] : null) || []).slice();
}
// 一時保存：その一時保存に入れる
{ const __ds = draftSave; draftSave = function(){ const r = __ds.apply(this, arguments); ndDkSave(); return r; }; }
// 続きから開く：その一時保存のキープを元どおり
{ const __dr = draftResume; draftResume = async function(key){
    const a = draftList(), d = key ? a.find(x => x.key === key) : a[0];
    const r = await __dr.apply(this, arguments);
    if(d && Array.isArray(d.dk) && d.dk.length){ ND_DK = d.dk.slice(); ndDkPrune(); ndDkCasts(); try{ fsKeepPaint(); ndDkMark(); }catch(e){} }
    return r; }; }
// 仮予約で登録したら、その予約（電話番号）に残す。ふつうに登録したら消す
{ const __sr = saveRes; saveRes = async function(){
    const kari = typeof KARI !== "undefined" && KARI, id = typeof editing !== "undefined" && editing ? editing.id : null, tel = ndDkDigits($("f_phone") && $("f_phone").value), dk = ND_DK.slice();
    const r = await __sr.apply(this, arguments);
    try{
      if($("formBg").classList.contains("show")) return r;   // 登録できなかった（受付が開いたまま）
      const m = ndDkMap();
      if(kari && dk.length){ if(id != null) m["res:" + id] = dk; if(tel) m["tel:" + tel] = dk; }
      else { if(id != null) delete m["res:" + id]; if(tel) delete m["tel:" + tel]; }
      ndDkMapPut(m);
    }catch(e){}
    return r; }; }
