/* 🏦 振込の見え方と売上（2026/12/9 店長）
   ④ 振込待ち：売上に入れない（計算は kb_money.js の trSalesAdj）。振込処理完了にしたら売上に入る →「社長へ売り上げを再度報告してください」
      振込待ちの予約カードは色をつける（ただのキャンセル・終了に見えないように）。額・キャストバックの入力を光らせる
   ⑤ カードの空いているところにハンコ：振込待ち／社長の確認待ち／振込済み 処理完了 */
const TR_STAMP = { wait: ["振込待ち", "w"], owner: ["社長の確認待ち", "o"], done: ["振込済み<br>処理完了", "d"] };
function trStampHtml(r){
  const s = r && TR_STAMP[r.transfer_status || ""];
  return s ? `<div class="trstamp trs-${s[1]}" aria-label="${s[0].replace("<br>", " ")}">${s[0]}</div>` : "";
}
// 予約カード：振込のときは色＋ハンコ
if(typeof resCard === "function"){ const __rcTr = resCard; resCard = function(r){
  const h = __rcTr.apply(this, arguments), st = r && r.transfer_status;
  if(!st || !TR_STAMP[st]) return h;
  return h.replace(/^(\s*<div class="rescard)([^"]*")([^>]*>)/, `$1 trc trc-${TR_STAMP[st][1]}$2$3${trStampHtml(r)}`);
}; }
// 額・キャストバックの入力：振込待ち・社長の確認待ちのあいだは光らせる。キャンセルの一覧（表）にもハンコ
if(typeof trRow === "function"){ const __trRowS = trRow; trRow = function(r, ed){
  const h = __trRowS.apply(this, arguments); if(!h) return h;
  const st = r.transfer_status || "", s = TR_STAMP[st];
  return h.replace('<div class="rc-tr">', `<div class="rc-tr ${st !== "done" ? "trneed" : ""}">${s ? `<span class="trchip trs-${s[1]}">${s[0].replace("<br>", " ")}</span>` : ""}`);
}; }
// 振込処理完了にした／もどした → 売上が変わる → 社長へ再報告の知らせ
if(typeof trStatus === "function"){ const __trSt = trStatus; trStatus = async function(id, st){
  const r0 = (rows || []).find(x => x.id === id), was = r0 ? r0.transfer_status || "" : "", bd = r0 && r0.biz_date, amt = r0 ? Number(r0.transfer_amount) || 0 : 0;
  const res = await __trSt.apply(this, arguments);
  const r1 = (rows || []).find(x => x.id === id), now = r1 ? r1.transfer_status || "" : st;
  if(bd && amt && (was === "done") !== (now === "done")) trResalesNotice(bd, now === "done");
  return res;
}; }
function trResalesNotice(bd, done){
  try{ if(typeof salesPrev !== "undefined") salesPrev = null; if(typeof renderToday === "function") renderToday(); }catch(e){}
  const md = (Number(bd.slice(5, 7))) + "/" + Number(bd.slice(8));
  let today = ""; try{ today = KB.bizDateOf(); }catch(e){}
  if(today && bd >= today){ toast(`🏦 振込${done ? "が完了したので" : "をもどしたので"}、今日（${md}）の売上が変わりました`); return; }
  alert(`📋 社長へ売り上げを再度報告してください\n\n${md} の振込を「${done ? "✅ 振込処理完了" : "完了ではない"}」にしたので、${md} の売上が変わりました。\n\n記録簿で ${md} の次の日を開くと、「📋 前日の売上報告」に新しい売上が出ます。コピーして社長へ送ってください。`);
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .rescard.trc{position:relative}
  .rescard.trc-w{border:3px solid #F2994A !important;background:#FFF6EC !important;opacity:1 !important}
  .rescard.trc-o{border:3px solid #9B6BD3 !important;background:#F6F0FF !important;opacity:1 !important}
  .rescard.trc-d{border:3px solid #6FBF73 !important;opacity:1 !important}
  .trstamp{position:absolute;right:18px;bottom:12px;z-index:2;pointer-events:none;transform:rotate(-12deg);border:3px double currentColor;border-radius:10px;padding:4px 12px;font-size:20px;font-weight:900;line-height:1.15;text-align:center;letter-spacing:.06em;opacity:.8;background:rgba(255,255,255,.55)}
  .trstamp.trs-w{color:#D9480F} .trstamp.trs-o{color:#7B3FC4} .trstamp.trs-d{color:#2B8A3E;font-size:16px}
  .trchip{display:inline-block;border:2px solid currentColor;border-radius:8px;padding:0 8px;font-weight:900;transform:rotate(-4deg)}
  .trchip.trs-w{color:#D9480F;background:#FFF0E0} .trchip.trs-o{color:#7B3FC4;background:#F3EAFF} .trchip.trs-d{color:#2B8A3E;background:#EAF8EC}
  .rc-tr.trneed{background:#FFF3C4 !important;color:#8A4B00 !important}
  .rc-tr.trneed input{background:#FFFBE0;border:2.5px solid #F2A900 !important;box-shadow:0 0 0 3px #FFE8A3;animation:svrBlink 1.4s ease-in-out infinite}
</style>`);
