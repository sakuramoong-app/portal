/* ============================================================
   💬 種別「オキニトーク本指名」（2026/11/30 店長）
   ・オキニトーク（チャット）から来た本指名は、受付のときに電話番号がわからない → 電話番号なしでも保存できる
   ・種別は「本指名」として保存（数字・分析は本指名と同じ）。電話番号がまだなら、予約カードのやること（上の行）に
     「📞 電話番号を入れる（ホテル📞までに）」を出す → 開かなくても番号がまだだとわかる。番号を入れて保存すると消える
   ============================================================ */
const OKINI_TODO = "📞 電話番号を入れる（ホテル📞までに）";
let okini = false;
// 👸 姫予約（媒体 hime）も、電話番号なしで登録できる（オキニトーク本指名と同じ。2026/12/10 店長）
const himeSel = () => { try{ return typeof mediaSel !== "undefined" && Array.isArray(mediaSel) && mediaSel.includes("hime"); }catch(e){ return false; } };
const noPhoneOK = () => okini || himeSel();
function okiniPaint(){
  const box = $("f_visit"); if(!box) return;
  // ボタンは #f_visit のすぐ横に（#f_visit の中だと、もとの setVisit が「何番目のボタンか」で見ているのでずれる）
  let b = $("okiniBtn");
  if(!b){ b = document.createElement("button"); b.type = "button"; b.id = "okiniBtn"; b.className = "chip okini"; b.textContent = "💬 オキニトーク本指名"; b.onclick = () => okiniOn(); box.after(b); }
  b.classList.toggle("on", okini);
  // 本指名のボタンは、オキニトークのときは光らせない（どちらか1つ）
  const hon = [...box.querySelectorAll(".chip")].find(x => /本指名/.test(x.textContent)); if(hon && okini) hon.classList.remove("on");
  let h = $("okiniHint");
  const need = noPhoneOK() && digits($("f_phone").value).length < 6;
  if(need && !h){ h = document.createElement("div"); h.id = "okiniHint"; h.textContent = (okini ? "💬 オキニトーク本指名" : "👸 姫予約") + "：電話番号はあとでOK。ホテル📞までに電話番号を入れてください"; const ph = $("f_phone"); (ph.closest(".f") || ph).appendChild(h); }
  if(!need && h) h.remove();
}
function okiniOn(){ setVisit("honshi"); okini = true; okiniPaint(); try{ refreshNeed(); }catch(e){} }
// ほかの種別を押したら、オキニトークはやめる（setVisit を外からよんだとき）
{ const __svOk = setVisit; setVisit = function(v){ const keep = okini && v === "honshi" && setVisit.__fromOkini; okini = keep; const r = __svOk.apply(this, arguments); okiniPaint(); return r; }; }
{ const __on = okiniOn; okiniOn = function(){ setVisit.__fromOkini = true; try{ setVisit("honshi"); } finally { setVisit.__fromOkini = false; } okini = true; okiniPaint(); try{ refreshNeed(); }catch(e){} }; }
// 受付を開いたとき：前に保存した予約で「電話番号を入れる」がまだなら、オキニトーク
{ const __ofOk = openForm; openForm = function(id){
  okini = false;
  const r = __ofOk.apply(this, arguments);
  try{ const e = typeof editing !== "undefined" && editing; okini = !!(e && (e.todos || []).some(t => t.text === OKINI_TODO && !t.done_at)) && !himeSel(); }catch(e){}
  try{ okiniPaint(); }catch(e){}
  return r;
}; }
// 必須：オキニトーク本指名なら、電話番号はなくてもよい
{ const __mrOk = missingRequired; missingRequired = function(){ const a = __mrOk.apply(this, arguments); return noPhoneOK() ? a.filter(x => x[1] !== "f_phone" && x[2] !== "f_phone") : a; }; }
// 保存：番号がまだなら、やることに「📞 電話番号を入れる」。番号を入れたら消す
{ const __cfsOk = checksForSave; checksForSave = function(){
  const o = __cfsOk.apply(this, arguments);
  const has = digits($("f_phone").value).length >= 6;
  o.todos = (o.todos || []).filter(t => t.text !== OKINI_TODO);
  if(noPhoneOK() && !has){ const prev = typeof editing !== "undefined" && editing && (editing.todos || []).find(t => t.text === OKINI_TODO); o.todos.push(prev && !prev.done_at ? prev : { text: OKINI_TODO, done_at: null, done_by: "" }); }
  return o;
}; checksForSave.__orig = __cfsOk; }   // もとの中身（テストで見る）
$("f_phone").addEventListener("input", () => { try{ okiniPaint(); }catch(e){} });
document.head.insertAdjacentHTML("beforeend", `<style>
  #okiniBtn{margin-top:6px} #okiniBtn.on{background:#E5638C;color:#fff;border-color:#E5638C}
  #okiniHint{margin-top:6px;background:#FFF1D6;border:1.5px solid #F2B705;color:#7A4E00;border-radius:10px;padding:6px 10px;font-size:13px;font-weight:800}
</style>`);
// 種別のボタンが描きなおされても、オキニトークのボタンを足しなおす
new MutationObserver(() => { try{ okiniPaint(); }catch(e){} }).observe($("f_visit"), { childList: true });
// オキニトークのときは、電話番号の欄を赤くしない（必須ではないので）
{ const __rnOk = refreshNeed; refreshNeed = function(){ const r = __rnOk.apply(this, arguments); if(noPhoneOK()) $("f_phone").classList.remove("need"); return r; }; }
// 媒体を押したら（姫予約のON/OFF）ヒント・赤い枠をかきなおす
if(typeof toggleMedia === "function"){ const __tmOk = toggleMedia; toggleMedia = function(){ const r = __tmOk.apply(this, arguments); try{ okiniPaint(); refreshNeed(); }catch(e){} return r; }; }
