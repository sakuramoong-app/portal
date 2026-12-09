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
  const nums = l.map((r, i) => PC_WAIT.includes(r.status) ? "①②③④⑤⑥⑦⑧⑨⑩"[i] || "(" + (i + 1) + ")" : "").filter(Boolean);
  let head;
  if(!nums.length) head = "明日の前日の確認電話全ていただきました。";
  else {
    const s = pcSel(cid), why = (s.why || "").trim();   // 自由に書く欄（note）は内勤の共有だけ。文には入れない（12/10 店長）
    head = `明日の前日の確認電話${nums.join("と")}がまだきていません\n` + (s.none ? `${why || "（理由）"}の為連絡していませんが念のため共有です。進捗あればまた連絡いたします`
      : `お客様へ連絡済みですが、進捗あればまた連絡いたします`);
  }
  return `お疲れさまです！\n${head}\n明日もよろしくお願いいたします！\n\n${l.map(pcResText).join("\n\n")}\n\n${theft}`;
}
/* 📞 まだ来ていないとき：お客さんへの連絡（複数えらべる）・連絡していない理由（文に入る）・自由に書く欄（内勤の共有だけ。文には入れない）12/10 店長
   ・内勤みんなで同じものが見えるように kb_settings 'precall_share'＝{ "日|キャスト": { call, rusu, sms, none, why, note, by, at } } に入れる
   ・予約の備考にも残す（顧客台帳には出さない：cust_hide） */
const PC_ACT = [["call", "📞 電話した"], ["rusu", "📼 留守電入れた"], ["sms", "💬 SMS送った"], ["none", "🚫 連絡していない"]];
let PCS = {}, PCS_AT = 0;
const pcKey = cid => day + "|" + cid;
function pcSel(cid){ return Object.assign({}, PCS[pcKey(cid)] || {}); }
async function pcLoad(){ try{ const r = q(await sb.from("kb_settings").select("value").eq("key", "precall_share").maybeSingle()); PCS = (r && r.value) || {}; PCS_AT = Date.now(); }catch(e){} }
let pcTimer = {};
async function pcSave(cid){
  try{
    await pcLoad();   // ほかの内勤が入れた分を消さないように、読みなおしてから
    const v = Object.assign({}, PCS), cut = (() => { const d = new Date(); d.setDate(d.getDate() - 7); return d.toISOString().slice(0, 10); })();
    Object.keys(v).forEach(k => { if(k.slice(0, 10) < cut) delete v[k]; });   // 1週間より前は消す
    v[pcKey(cid)] = Object.assign({}, pcLocal[pcKey(cid)] || {}, { by: KB.operatorName(), at: new Date().toISOString() });
    q(await sb.from("kb_settings").upsert({ key: "precall_share", value: v, note: "📞 前日確電まだ：お客さんへの連絡（内勤の共有）" })); PCS = v;
  }catch(e){ toast("保存できませんでした：" + (e.message || e)); }
}
const pcLocal = {};
function pcSet(cid, k, v){
  const key = pcKey(cid), s = pcLocal[key] = Object.assign(pcSel(cid), pcLocal[key] || {}); s[k] = v; PCS[key] = Object.assign({}, PCS[key] || {}, s);
  clearTimeout(pcTimer[key]); pcTimer[key] = setTimeout(() => pcSave(cid), k === "note" || k === "why" ? 1200 : 0);
  if(k !== "note" && k !== "why") pcPaint();
}
async function pcCopy(cid){
  const t = pcText(cid), { l, left } = pcState(cid);
  const ok = () => toast(`📋 ${castName(cid)} さんに送る文（${left ? "前日確電まだ" : "前日確電ぜんぶ来た"}）をコピーしました`);
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, () => window.prompt("ここから選んでコピーしてください", t));
  else window.prompt("ここから選んでコピーしてください", t);
  if(left && KB.CAN_EDIT && typeof pushLog === "function"){   // まだの予約の備考に、お客さんへの連絡を残す（顧客台帳には出さない）
    const s = pcSel(cid), acts = PC_ACT.filter(([k]) => s[k]).map(([, lb]) => lb.replace(/^\S+\s/, "")), why = (s.why || "").trim();
    const txt = `📞 前日確電まだ：${acts.join("・") || "（連絡の記録なし）"}${s.none && why ? "（理由：" + why + "）" : ""}／キャストに共有`;
    for(const r of l.filter(r => PC_WAIT.includes(r.status))){ try{ LOG_NEXT = { cust_hide: true }; await pushLog(r.id, txt); }catch(e){} }
  }
}
function pcPaint(){
  if(pcFuture() && Date.now() - PCS_AT > 30000){ PCS_AT = Date.now(); pcLoad().then(pcPaint); }   // ほかの内勤が入れた分も出す
  document.querySelectorAll(".pcchip,.pcbar").forEach(e => e.remove());
  if(!pcFuture() || !KB.CAN_EDIT) return;
  [...new Set((rows || []).map(r => r.cast_id).filter(Boolean))].forEach(cid => {
    const blk = document.getElementById("cb-" + cid), box = blk && blk.querySelector(".chL"); if(!box) return;
    const { l, left } = pcState(cid); if(!l.length) return;
    box.insertAdjacentHTML("beforeend", left ? `<button type="button" class="pcchip wait" onclick="event.stopPropagation();pcCopy('${cid}')" title="前日確認電話がまだの予約があります。キャストに共有する文（まだの番号・お客さんへの連絡・予約の詳しいこと・盗難の文）をコピー">📞 前日確電 あと${left}件 📋</button>`
      : `<button type="button" class="pcchip ok" onclick="event.stopPropagation();pcCopy('${cid}')" title="前日の確認電話がぜんぶ来ました。キャストに送る文（予約の詳しいこと・盗難の文）をコピー">📋 前日確電ぜんぶ来た文</button>`);
    if(left){
      const s = pcSel(cid), ch = blk.querySelector(".ch");
      (ch || box).insertAdjacentHTML("afterend", `<div class="pcbar" onclick="event.stopPropagation()"><b>📞 前日確電まだ・お客さんへ：</b>${PC_ACT.map(([k, lb]) => `<label class="${s[k] ? "on" : ""}"><input type="checkbox" ${s[k] ? "checked" : ""} onchange="pcSet('${cid}','${k}',this.checked)">${lb}</label>`).join("")}
        ${s.none ? `<input class="pcwhy" maxlength="100" placeholder="連絡していない理由（キャストに送る文に入ります）" value="${esc(s.why || "")}" oninput="pcSet('${cid}','why',this.value)">` : ""}
        <input class="pcnote" maxlength="200" placeholder="📝 内勤の共有（キャストに送る文には入りません）" value="${esc(s.note || "")}" oninput="pcSet('${cid}','note',this.value)" onchange="pcNoteLog('${cid}',this.value)">
        ${s.by ? `<small class="pcby">${esc(s.by)} ${typeof whenShort === "function" && s.at ? esc(whenShort(s.at)) : ""}</small>` : ""}</div>`);
    }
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
  .pcchip.wait{background:#FFF3C4;color:#8A6100;border:2px solid #F2C94C;cursor:pointer} .pcchip.wait:hover{background:#FFE9A0}
  .pcbar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 10px 6px;padding:6px 10px;background:#FFFBEA;border:1.5px dashed #F2C94C;border-radius:12px;font-size:12.5px}
  .pcbar label{display:inline-flex;gap:3px;align-items:center;border:1.5px solid #E6DADE;background:#fff;border-radius:99px;padding:2px 10px;font-weight:800;cursor:pointer} .pcbar label.on{background:#FFE3EC;border-color:#E9A3BA;color:#B0213F}
  .pcbar .pcby{color:#8a6b75;font-weight:700} .pcbar .pcwhy{min-width:200px;font-family:inherit;font-size:13px;padding:4px 8px;border:2px solid #E9A3BA;border-radius:8px}
  .pcbar input[type=checkbox]{width:15px;height:15px} .pcbar .pcnote{flex:1;min-width:180px;font-family:inherit;font-size:13px;padding:4px 8px;border:1.5px solid #E6DADE;border-radius:8px}
  .pcchip.ok{background:#E3F6E8;color:#1E7A3C;border:2px solid #2E9E4A;cursor:pointer} .pcchip.ok:hover{background:#CDEFD6}
</style>`);
// 自由に書いたこと → 書きおわったら（欄から出たら）まだの予約の備考に残す（顧客台帳には出さない）
async function pcNoteLog(cid, v){
  const t = String(v || "").trim(); if(!t || typeof pushLog !== "function") return;
  for(const r of pcState(cid).l.filter(r => PC_WAIT.includes(r.status))){ try{ LOG_NEXT = { cust_hide: true }; await pushLog(r.id, "📞 前日確電まだ（内勤の共有）：" + t); }catch(e){} }
}
