/* ============================================================
   🚧 キャストの受付ルールで「必ず ✅ しないと登録できないもの」は、右の「キャストのこと」ではなく
      上の必須項目リスト（キープアウトのテープ）のすぐ下に出す（2026/12/3 店長）
   ・上に出すもの：🚫 受けられない理由（NG・ダミー・長いコース）／🤔 キャストNG？／📣 お客様に案内／✅ キャストに確認
   ・右（タイムラインの上）にのこすもの：⏳ 予約のあとにやること・🤫 知っておくこと・お知らせ
   ・チェックの中身・保存のきまりは今までと同じ（場所だけ移す）。まだのものは必須項目リストにも出る
   ============================================================ */
function rqCastBox(){
  let b = $("rqCast"); if(b) return b;
  const fb = $("formBg"); if(!fb) return null;
  const at = $("reqBar") || $("formTitle"); if(!at) return null;
  at.insertAdjacentHTML("afterend", `<div id="rqCast" class="rqcast"></div>`);
  return $("rqCast");
}
// 必ずチェックする枠か（チェックボックス・NG の赤い枠）
function rqCastMust(n){
  return n.nodeType === 1 && (n.querySelector(".cchk") || n.classList.contains("ngask") || /^\s*🚫/.test(n.textContent || ""));
}
function rqCastMove(){
  const box = rqCastBox(), src = $("castChecks"); if(!box || !src) return;
  box.innerHTML = "";
  const must = [...src.children].filter(rqCastMust);
  const info = [...src.children].filter(n => n.nodeType === 1 && n.classList.contains("infonote"));   // 📌 今日のこと も上に（12/5 店長）
  if(!must.length && !info.length){ box.classList.remove("on"); return; }
  const nm = esc(typeof castName === "function" ? castName(src.dataset.cast) || "" : "");
  box.innerHTML = `<div class="rq-tape"></div><div class="rqc-i"></div>${must.length ? `<div class="rqc-h">🚧 ${nm} の受付ルール（チェックしないと登録できない）</div><div class="rqc-b"></div>` : ""}<div class="rq-tape"></div>`;
  const i = box.querySelector(".rqc-i"); info.forEach(n => i.appendChild(n));
  const b = box.querySelector(".rqc-b"); if(b) must.forEach(n => b.appendChild(n));
  box.classList.add("on");
}
{ const __rcc21 = renderCastChecks; renderCastChecks = function(c){
  const r = __rcc21.apply(this, arguments);
  try{ if(!c){ const b = $("rqCast"); if(b){ b.innerHTML = ""; b.classList.remove("on"); } } else rqCastMove(); }catch(e){}
  return r;
}; }
// 必須項目リストにも出す（保存のきまりと同じ：案内・NG はいつも、キャストに確認は「待ち」の状態でなければ）
{ const __mr21 = missingRequired; missingRequired = function(){
  const l = __mr21.apply(this, arguments);
  try{
    if(KB.CAN_EDIT === false) return l;
    const bx = [...document.querySelectorAll("#formBg .cchk")];
    const waiting = String(($("f_status") || {}).value || "").startsWith("wait_");
    if($("castChecks") && $("castChecks").dataset.longng === "1") l.push(["🚫 このキャストでは受けられない", "rqCast"]);
    if(bx.some(b => b.dataset.kind === "announce" && !b.checked)) l.push(["📣 お客様に案内 ✅", "rqCast"]);
    if(!waiting && bx.some(b => b.dataset.kind === "confirm" && !b.checked)) l.push(["✅ キャストに確認", "rqCast"]);
  }catch(e){}
  return l;
}; }
// フォームを閉じた・新しく開いたときは空に
if(typeof openForm === "function"){ const __of21 = openForm; openForm = function(){ const b = $("rqCast"); if(b){ b.innerHTML = ""; b.classList.remove("on"); } return __of21.apply(this, arguments); }; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .rqcast{display:none;margin:-2px 0 10px;background:#FFFBE6;border-radius:12px;overflow:hidden}
  .rqcast.on{display:block}
  .rqcast .rq-tape{height:7px;background:repeating-linear-gradient(-45deg,#1b1b1b 0 12px,#FFD400 12px 24px)}
  .rqcast .rqc-h{text-align:center;font-weight:900;font-size:14.5px;color:#1b1b1b;margin:6px 10px 2px}
  .rqcast .rqc-b{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:0 10px;padding:0 10px 4px}
  .rqcast .rqc-b>*{margin:4px 0 !important}
  .rqcast .rqc-i:empty{display:none} .rqcast .rqc-i{padding:6px 10px 0} .rqcast .rqc-i .infonote{margin:0 !important;font-size:15px;font-weight:900}
</style>`);
