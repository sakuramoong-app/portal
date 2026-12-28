/* 📱 スマホの受付・ボタンの重なり（2026/12/29 店長）
   ・受付の「🙋 お客さんのこと」（顧客情報）を、いちばん下から「お客様のこと（外国人・女装…）」のすぐ下へ
   ・「👤 キャストのこと」（台帳の情報・確認事項・タイムライン…）は、キャストを選んだら下から出る小窓に。キャストの欄の下の「👤 キャストの情報」でまた開ける
   ・下にかさなっていたボタン（⬆ いちばん上へ・一時保存・ヘブン予約・つながりの帯）をならべなおす（消さない）
   ・上の「👥 顧客台帳」は小窓で開く
   ・PC は今までどおり。入力欄・チェックは移動するだけ（id も動きも同じ） */
const MF_ON = () => typeof mobOn === "function" && mobOn();
const MF_MARK = {};   // もとの場所（PCにもどすとき用）
function mfMark(node, key){ if(!node || MF_MARK[key]) return; const c = document.createComment("mf:" + key); node.parentNode.insertBefore(c, node); MF_MARK[key] = c; }
function mfBack(node, key){ const c = MF_MARK[key]; if(node && c && c.parentNode && node.previousSibling !== c) c.parentNode.insertBefore(node, c.nextSibling); }
const mfSec = id => { const e = $(id); return e ? e.closest(".v2s") : null; };
function mfPop(){
  let p = $("mfCastPop");
  if(!p){ p = document.createElement("div"); p.id = "mfCastPop";
    p.innerHTML = `<div class="mfbg" onclick="mfCastHide()"></div><div class="mfbox"><div class="mfhd"><b>👤 キャストのこと</b><button type="button" onclick="mfCastHide()">✓ 見た・閉じる</button></div><div class="mfin"></div></div>`;
    document.body.appendChild(p); }
  return p;
}
function mfLayout(){
  const cust = mfSec("custInfo"), cast = mfSec("castInfo"), top = document.querySelector("#v2root .v2top");
  if(!cust || !cast || !top) return;
  mfMark(cust, "cust"); mfMark(cast, "cast");
  if(MF_ON()){
    if(cust.previousSibling !== top && top.nextSibling !== cust) top.parentNode.insertBefore(cust, top.nextSibling);
    cust.classList.add("mfcust");
    const inn = mfPop().querySelector(".mfin"); if(cast.parentNode !== inn) inn.appendChild(cast);
    cast.classList.remove("v2closed");
    mfBtn();
  }else{
    cust.classList.remove("mfcust"); mfBack(cust, "cust"); mfBack(cast, "cast"); mfCastHide();
    const b = $("mfCastBtn"); if(b) b.remove();
  }
}
// キャストの欄の下に「👤 キャストの情報」（小窓をまた開く）
function mfBtn(){
  const f = $("f_cast"); if(!f) return;
  let b = $("mfCastBtn");
  if(!b){ b = document.createElement("button"); b.type = "button"; b.id = "mfCastBtn"; b.onclick = () => mfCastShow(); }
  const host = f.closest(".f") || f.parentNode; if(b.parentNode !== host) host.appendChild(b);
  b.textContent = "👤 キャストの情報（台帳・確認事項）を見る";
  b.style.display = f.value ? "" : "none";
}
function mfCastShow(){ if(!MF_ON()) return; mfLayout(); const p = mfPop(); p.classList.add("show"); const inn = p.querySelector(".mfin"); if(inn) inn.scrollTop = 0; }
function mfCastHide(){ const p = $("mfCastPop"); if(p) p.classList.remove("show"); }
// キャストを選んだら出す（同じキャストのままなら出さない）
let mfLastCast = "";
{ const __oc = onCast; onCast = function(){ const r = __oc.apply(this, arguments); try{ const v = $("f_cast") ? $("f_cast").value : ""; if(MF_ON()){ mfLayout(); if(v && v !== mfLastCast) setTimeout(mfCastShow, 120); } mfLastCast = v; mfBtn(); }catch(e){} return r; }; }
{ const __of = openForm; openForm = function(){ const r = __of.apply(this, arguments); try{ mfLastCast = $("f_cast") ? $("f_cast").value : ""; mfCastHide(); setTimeout(mfLayout, 0); }catch(e){} return r; }; }
{ const __cf = typeof closeForm === "function" ? closeForm : null; if(__cf) closeForm = function(){ mfCastHide(); return __cf.apply(this, arguments); }; }
if(typeof MOB_Q !== "undefined" && MOB_Q.addEventListener) MOB_Q.addEventListener("change", () => setTimeout(mfLayout, 50));
setTimeout(mfLayout, 800);
// 👥 上の「顧客台帳」は小窓で
document.addEventListener("click", ev => {
  const a = ev.target.closest && ev.target.closest("#mob a.mcust"); if(!a || typeof custWin !== "function") return;
  ev.preventDefault(); custWin("");
}, true);
// 🔔 上のベル → 新しい通知の一覧（PCと同じ）。数字もそちらに合わせる
mobBell = function(){ ncOpen = !ncOpen; ncPaint(); };
function mfBellN(){ const i = $("mobBellN"); if(!i || typeof ncCounts !== "function") return; const n = ncCounts().n; i.textContent = n ? (n > 99 ? "99+" : n) : ""; }
{ const __np = ncPaint; ncPaint = function(){ const r = __np.apply(this, arguments); mfBellN(); return r; }; }
{ const __mr = mobRender; mobRender = function(){ const r = __mr.apply(this, arguments); mfBellN(); return r; }; }
document.head.insertAdjacentHTML("beforeend", `<style>
  body.mob .mfcust{border-color:#9cc6ee;background:#F2F8FF;margin-top:10px}
  #mfCastBtn{display:block;width:100%;margin-top:6px;font-family:inherit;font-weight:900;font-size:14px;border:2px solid #8a6fd1;background:#F6F2FF;color:#4B3A8A;border-radius:12px;padding:8px 10px;cursor:pointer}
  #mfCastPop{display:none} #mfCastPop.show{display:block}
  #mfCastPop .mfbg{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:990}
  #mfCastPop .mfbox{position:fixed;left:0;right:0;bottom:0;max-height:82vh;z-index:991;background:#fff;border-radius:18px 18px 0 0;box-shadow:0 -8px 26px rgba(0,0,0,.25);display:flex;flex-direction:column;color:#5C4B4F}
  #mfCastPop .mfhd{display:flex;align-items:center;gap:8px;padding:12px 14px 8px;font-size:16px;border-bottom:1px solid #F0E6EA}
  #mfCastPop .mfhd button{margin-left:auto;font-family:inherit;font-weight:900;font-size:14px;border:none;background:#E5638C;color:#fff;border-radius:99px;padding:8px 14px;cursor:pointer}
  #mfCastPop .mfin{overflow:auto;padding:10px 12px 24px}
  #mfCastPop .v2s>h4 .v2tog{display:none}
  html.kb-dark #mfCastPop .mfbox{background:#24242A;color:#EEE}
  /* ⬇ 下のボタン：重ならないように（スマホだけ） */
  body.mob #toTopBtn{right:10px;bottom:12px;width:44px;height:44px;font-size:19px}
  body.mob #draftBtn, body.mob #sdrBtn{right:10px;bottom:64px}
  body.mob .hnfab{left:10px;right:auto;transform:none;bottom:12px;font-size:13px;padding:7px 12px;max-width:calc(100vw - 80px)}
  body.mob #liveBar{right:auto;left:10px;bottom:58px;font-size:12px;padding:5px 10px}
  /* 顧客台帳の小窓は画面いっぱい */
  @media (max-width:700px){ #cwBg{padding:6px} #cwBg .modal{width:100%;height:calc(100vh - 12px);max-width:none;padding:8px} }
</style>`);
/* ☰ スマホの上のメニュー（12/29 店長：上のボタンの文字がほとんどかくれていた）
   ・上の「シフトを読みなおす・説明・文字の大きさ・テンプレ・通知の設定・取りこぼし」は、スマホでは「☰ メニュー」1つに
   ・押すと下から一覧（文字はぜんぶ見える）。ボタンは移動するだけ（PCでは もとの場所） */
function mfMenuBox(){
  let p = $("mfMenu");
  if(!p){ p = document.createElement("div"); p.id = "mfMenu";
    p.innerHTML = `<div class="mfbg" onclick="mfMenuHide()"></div><div class="mfbox"><div class="mfhd"><b>☰ メニュー</b><button type="button" onclick="mfMenuHide()">閉じる</button></div><div class="mfin" onclick="if(event.target.closest('button.hbtn,a'))setTimeout(mfMenuHide,50)"></div></div>`;
    document.body.appendChild(p); }
  return p;
}
function mfMenuShow(){ mfMenuPlace(); mfMenuBox().classList.add("show"); }
function mfMenuHide(){ const p = $("mfMenu"); if(p) p.classList.remove("show"); }
function mfMenuPlace(){
  const g = $("hdrBtns"); if(!g) return;
  mfMark(g, "hdr");
  if(MF_ON()){
    const inn = mfMenuBox().querySelector(".mfin"); if(g.parentNode !== inn) inn.appendChild(g);
    const hd = document.querySelector("#mob .mhead");
    if(hd && !$("mfMenuBtn")){ const b = document.createElement("button"); b.type = "button"; b.id = "mfMenuBtn"; b.textContent = "☰"; b.title = "メニュー"; b.onclick = mfMenuShow; hd.insertBefore(b, hd.firstChild); }
  }else{ mfBack(g, "hdr"); mfMenuHide(); }
}
{ const __mr2 = mobRender; mobRender = function(){ const r = __mr2.apply(this, arguments); try{ mfMenuPlace(); }catch(e){} return r; }; }
if(typeof MOB_Q !== "undefined" && MOB_Q.addEventListener) MOB_Q.addEventListener("change", () => setTimeout(mfMenuPlace, 60));
setTimeout(mfMenuPlace, 1000); setTimeout(mfMenuPlace, 2500);
document.head.insertAdjacentHTML("beforeend", `<style>
  #mfMenu{display:none} #mfMenu.show{display:block}
  #mfMenu .mfbg{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:990}
  #mfMenu .mfbox{position:fixed;left:0;right:0;bottom:0;max-height:80vh;z-index:991;background:#fff;border-radius:18px 18px 0 0;box-shadow:0 -8px 26px rgba(0,0,0,.25);display:flex;flex-direction:column;color:#5C4B4F}
  #mfMenu .mfhd{display:flex;align-items:center;padding:12px 14px 8px;font-size:16px;border-bottom:1px solid #F0E6EA}
  #mfMenu .mfhd button{margin-left:auto;font-family:inherit;font-weight:900;font-size:14px;border:none;background:#E5638C;color:#fff;border-radius:99px;padding:8px 14px}
  #mfMenu .mfin{overflow:auto;padding:12px 14px 28px}
  #mfMenu #hdrBtns{display:flex !important;flex-direction:column;gap:8px;position:static !important;margin:0 !important;width:auto !important}
  #mfMenu #hdrBtns > *{width:100% !important;max-width:none !important;box-sizing:border-box;white-space:normal !important;overflow:visible !important;text-overflow:clip !important;font-size:15px !important;min-height:46px;justify-content:center;text-align:center}
  #mfMenuBtn{font-family:inherit;font-size:20px;font-weight:900;width:38px;height:38px;border-radius:10px;border:1.5px solid #FFC2D1;background:#fff;color:#E5638C;cursor:pointer;flex:0 0 auto}
  html.kb-dark #mfMenu .mfbox{background:#24242A;color:#EEE} html.kb-dark #mfMenuBtn{background:#2C2C33;border-color:#555}
</style>`);
/* 12/29（2回目）店長：
   ・スマホで予約を開いたら「キャストのこと」が空のまま出ていた → 移したあと「中身があるか」のしるし（v2empty）が古いままで、中身がかくれていた。ここで見なおす
   ・予約を開いたときは小窓を出さない（キャストを選びなおしたときだけ出す。見たいときは「👤 キャストの情報」）
   ・電話番号を入れて「🙋 お客さんのこと」に中身が入ったら、その枠を光らせて知らせる
   ・「＋ 予約を追加」は日付の下へ */
let mfOpening = false;
function mfTidy(){
  if(!MF_ON()) return;
  document.querySelectorAll("#mfCastPop .v2s, .v2s.mfcust").forEach(s => {
    const body = [...s.children].filter(c => c.tagName !== "H4");
    const has = body.some(c => c.style.display !== "none" && (c.textContent.trim() || c.querySelector("img,canvas,svg,input,select,textarea,button")));
    const was = s.dataset.mfHas === "1";
    s.classList.remove("v2empty"); s.classList.remove("v2closed");
    s.classList.toggle("mfnone", !has);
    s.dataset.mfHas = has ? "1" : "0";
    if(has && !was && s.classList.contains("mfcust") && !mfOpening){ s.classList.remove("mfflash"); void s.offsetWidth; s.classList.add("mfflash"); }
  });
}
setInterval(mfTidy, 700);
{ const __cs = mfCastShow; mfCastShow = function(){ if(mfOpening) return; const r = __cs.apply(this, arguments); mfTidy(); return r; }; }
{ const __of2 = openForm; openForm = function(){ mfOpening = true; let r; try{ r = __of2.apply(this, arguments); } finally { setTimeout(() => { mfTidy(); mfOpening = false; }, 300); } return r; }; }
function mfAddPlace(){
  const d = document.querySelector("#mob .mday"); if(!d) return;
  let b = $("mfAdd");
  if(!MF_ON() || !(KB && KB.CAN_EDIT)){ if(b) b.remove(); return; }
  if(!b){ b = document.createElement("button"); b.type = "button"; b.id = "mfAdd"; b.className = "madd"; b.textContent = "＋ 予約を追加"; b.onclick = () => openForm(); }
  if(d.nextSibling !== b) d.parentNode.insertBefore(b, d.nextSibling);
}
{ const __mr3 = mobRender; mobRender = function(){ const r = __mr3.apply(this, arguments); try{ mfAddPlace(); }catch(e){} return r; }; }
setTimeout(mfAddPlace, 900);
document.head.insertAdjacentHTML("beforeend", `<style>
  #mfCastPop .v2s.v2empty, .v2s.mfcust.v2empty{display:block !important}
  #mfCastPop .v2s.mfnone::after{content:"まだ表示する情報がありません（キャストを選ぶと出ます）";display:block;color:#A08890;font-size:13px;padding:6px 2px}
  body.mob .v2s.mfcust.mfnone::after{content:"電話番号・お客さんを入れると、ここに顧客台帳の情報が出ます";display:block;color:#A08890;font-size:13px;padding:4px 2px}
  body.mob .v2s.mfcust.mfflash{animation:mfFl 1.6s ease 2}
  @keyframes mfFl{0%,100%{box-shadow:none}40%{box-shadow:0 0 0 4px #5AA0E0}}
  body.mob #mobBody .madd{display:none}
  body.mob #mob #mfAdd{display:block;margin:6px 0 2px;padding:8px;font-size:15px}
</style>`);
