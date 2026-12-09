/* 📞 前日の確認電話がぜんぶ来たら、キャストに送る文をコピー（2026/12/10 店長）
   ・明日より先の日を開いているとき、キャストの枠の上に出す
   ・その子のその日の予約（キャンセル・トビ・流れたは除く）に「📞 前日確認電話／✉️ 前日確認メール」が1つも残っていなければ → 📋 ボタン
     まだ残っていれば「📞 前日確電 あと○件」
   ・文：お疲れさまです！ → 予約の詳しいこと（時間の順）→ 盗難の文（受付の「キャストに送る文」と同じ文） */
const PC_WAIT = ["pre_call", "pre_mail"];
const pcLive = cid => (rows || []).filter(r => r.cast_id === cid && !["cancel", "tobi", "flowed"].includes(r.status)).sort((a, b) => String(a.start_at).localeCompare(String(b.start_at)));
function pcFuture(){ try{ return day > KB.bizDateOf(); }catch(e){ return false; } }
function pcState(cid){ const l = pcLive(cid); return { l, left: l.filter(r => PC_WAIT.includes(r.status)).length }; }
function pcResText(r, i){
  const c = r.kb_customers || {}, yen0 = n => Number(n || 0).toLocaleString("ja-JP");
  const opTxt = o => String(o.label || "").replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "").trim() + (o.qty > 1 ? "×" + o.qty : "");   // キャストに送る文は絵文字なし
  const ops = (r.options || []).map(opTxt).filter(Boolean).join("・") || "なし";
  const store = storeLabel(r.store_key).replace(/[（(]?(池袋|五反田|鶯谷|錦糸町|渋谷|新宿|上野|秋葉原|大塚|巣鴨)[）)]?/g, "").trim() || storeLabel(r.store_key);
  const card = r.payment === "card" || r.payment === "card_paid", split = !card && Number(r.card_total) > 0;
  const pay = card ? "【お支払い】カード決済の為、お金はいただかずスタートしてください"
    : split ? `【料金総額】${yen0(r.total)}円（現金 ${yen0(Number(r.total) - Number(r.card_total))}円＋カード ${yen0(r.card_total)}円）` : `【料金総額】${yen0(r.total)}円`;
  return [`${"①②③④⑤⑥⑦⑧⑨⑩"[i] || "(" + (i + 1) + ")"} ${hm(r.start_at)}〜${hm(r.end_at)}`,
    `【店名】${store}${r.dummy_name ? "（ダミー名「" + r.dummy_name + "」）" : ""}`,
    `【名前】${c.name || "お客"}様`,
    `【コース】${r.course || ""}${/^\d+$/.test(r.course || "") ? "分" : ""}${Number(r.extension_count) ? "＋延長" + Number(r.extension_count) * 30 + "分" : ""}`,
    `【場所】${[r.area, r.address].filter(Boolean).join(" ")}`,
    `【オプション】${ops}`, pay].join("\n");
}
function pcText(cid){
  const { l } = pcState(cid), card = l.length && l.every(r => r.payment === "card" || r.payment === "card_paid");
  const theft = card ? "※【盗難対策】部屋内ではキャストさん及びお客様どちらもお風呂やトイレにも貴重品を肌身離さず持ち歩くよう心がけてください。\n【お金を盗られる事件が実際にありました。気を付けましょう】"
    : "※【盗難・料金貰い忘れ対策】料金はお会いして最初にいただいてください。\n部屋内ではキャストさん及びお客様どちらもお風呂やトイレにも貴重品を肌身離さず持ち歩くよう心がけてください。\n【お金を盗られる事件が実際にありました。気を付けましょう】";
  return `お疲れさまです！\n明日の前日の確認電話全ていただきました。\n明日もよろしくお願いいたします！\n\n${l.map(pcResText).join("\n\n")}\n\n${theft}`;
}
function pcCopy(cid){
  const t = pcText(cid), ok = () => toast(`📋 ${castName(cid)} さんに送る文（前日確電ぜんぶ来た）をコピーしました`);
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, () => window.prompt("ここから選んでコピーしてください", t));
  else window.prompt("ここから選んでコピーしてください", t);
}
function pcPaint(){
  document.querySelectorAll(".pcchip").forEach(e => e.remove());
  if(!pcFuture() || !KB.CAN_EDIT) return;
  [...new Set((rows || []).map(r => r.cast_id).filter(Boolean))].forEach(cid => {
    const box = document.querySelector(`#cb-${CSS.escape(cid)} .chL`); if(!box) return;
    const { l, left } = pcState(cid); if(!l.length) return;
    box.insertAdjacentHTML("beforeend", left ? `<span class="pcchip wait" title="前日確認電話・メールがまだの予約">📞 前日確電 あと${left}件</span>`
      : `<button type="button" class="pcchip ok" onclick="event.stopPropagation();pcCopy('${cid}')" title="前日の確認電話がぜんぶ来ました。キャストに送る文（予約の詳しいこと・盗難の文）をコピー">📋 前日確電ぜんぶ来た文</button>`);
  });
}
{ const __rlPc = renderListTable; renderListTable = function(){ const r = __rlPc.apply(this, arguments); try{ pcPaint(); }catch(e){} return r; }; }
// 最後の1件の前日確電が来たら知らせる
{ const __qsPc = quickStatus; quickStatus = async function(id, st){
  const r0 = (rows || []).find(x => x.id === id), cid = r0 && r0.cast_id, was = r0 && r0.status, before = cid ? pcState(cid).left : 0;
  const res = await __qsPc.apply(this, arguments);
  try{ if(cid && PC_WAIT.includes(was) && before > 0 && pcFuture() && pcState(cid).left === 0) toast(`📞 ${castName(cid)} さんの前日確電がぜんぶ来ました。枠の「📋 前日確電ぜんぶ来た文」でコピーできます`); }catch(e){}
  return res; }; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .pcchip{display:inline-block;margin-left:6px;font-family:inherit;font-weight:800;font-size:12px;border-radius:99px;padding:2px 10px;white-space:nowrap;vertical-align:middle}
  .pcchip.wait{background:#F3EEF0;color:#8a6b75;border:1.5px solid #E6DADE}
  .pcchip.ok{background:#E3F6E8;color:#1E7A3C;border:2px solid #2E9E4A;cursor:pointer} .pcchip.ok:hover{background:#CDEFD6}
</style>`);
