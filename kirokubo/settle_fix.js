/* ============================================================
   ✏️ 精算済を修正する（2026/12/5 店長）
   ・精算済は外さずに、プラス・マイナス・雑費（と記録簿の予約の金額・バック）を直す
   ・前の数字と新しい数字をならべて（~~前~~ → 新）、差額を出す
   ・「修正を確定」で：精算の記録（settle_snapshot）を新しい数字に。前の数字は fix に残す
     差額は未精算（キャストからもらう）／お釣り（キャストに返す）にして、つぎの精算でいっしょに
   ・キャストに送る明細（画像・文）の上に「✏️ 精算の修正」を出す（前の数字に線 → 正しい数字・差額）
   ・分けた精算（①②）・返金の精算・精算のあとで予約がふえた日は、ここでは直さない（精算済をもどして直す）
   ============================================================ */
const FIX_NOTE = "✏️ 精算の修正：";
const FIX_KEYS = ["reward", "option", "transportBack", "plus", "zappi", "minus", "takeHome", "total", "cardPaid", "transferPaid", "drop", "withholding", "shopDrop", "bonus", "realDrop"];
const FIX_ROWS = [["total", "お客さんの総額", 0], ["reward", "報酬", 0], ["option", "OP", 0], ["transportBack", "交通費バック", 1], ["plus", "プラス（交通費など）", 1], ["zappi", "雑費", -1], ["minus", "マイナス", -1],
  ["takeHome", "手取り", 0], ["cardPaid", "カード払い", 0], ["drop", "投函額", 0]];
const FIX = {};   // キャストID → 直しはじめたときの { plus_items, minus_items, zappi_override, zappi_note }
const fixSnap = id => ((unsCD()[id] || {}).settle_snapshot) || null;
function fixCan(id, c){
  const cd = unsCD()[id] || {}, s = cd.settle_snapshot;
  if(!cd.settled || !s) return "";
  if(Array.isArray(s.parts) && s.parts.length > 1) return "①②と分けて精算した日";
  if(s.refund) return "返金の精算";
  if(typeof kbPendingAfterSettle === "function" && kbPendingAfterSettle(cd, (c && c.all) || []).length) return "精算のあとで予約がふえている日";
  return "";
}
// 前（精算したとき・いちばん最初の修正の前）と、今の計算
function fixBefore(s){ return s.fix && s.fix.length ? s.fix[0].before : s; }
function fixDiffRows(before, after){
  return FIX_ROWS.map(([k, l, sg]) => ({ k, l, sg, a: Number(before[k] || 0), b: Number(after[k] || 0) })).filter(x => x.a !== x.b);
}
const fixYen = (v, sg) => (sg > 0 ? "＋" : sg < 0 ? "−" : v < 0 ? "−" : "") + yen(Math.abs(v));
function fixStart(id){
  const cd = unsCD()[id] || {};
  FIX[id] = { plus_items: cd.plus_items || [], minus_items: cd.minus_items || [], zappi_override: cd.zappi_override == null ? null : cd.zappi_override, zappi_note: cd.zappi_note };
  render();
}
async function fixCancel(id){
  const o = FIX[id]; if(!o) return;
  if(!confirm("修正をやめて、プラス・マイナス・雑費を直す前にもどしますか？\n（記録簿で直した予約の金額・バックは、記録簿で直しなおしてください）")) return;
  delete FIX[id];
  const patch = { plus_items: o.plus_items, minus_items: o.minus_items, zappi_override: o.zappi_override };
  if("zappi_note" in (unsCD()[id] || {})) patch.zappi_note = o.zappi_note || "";
  await saveDay(id, patch);
}
function fixPanelHtml(id, c){
  const s = fixSnap(id); if(!s) return "";
  const cd = unsCD()[id] || {}, before = { ...s, transportBack: s.transportBack || 0 }, rows = fixDiffRows(before, c), dd = Number(c.drop || 0) - Number(s.drop || 0);
  const items = (list, kind) => (list || []).map((x, i) => `<div class="it"><input class="lbl" value="${esc(x.label || "")}" onchange="setItem('${id}','${kind}',${i},'label',this.value)">
      <input class="amt" type="number" value="${Number(x.amount) || 0}" onchange="setItem('${id}','${kind}',${i},'amount',this.value)">
      <button class="btn btn-ghost btn-sm" onclick="delItem('${id}','${kind}',${i})">🗑</button></div>`).join("");
  return `<div class="fixp">
    <div class="fixh">✏️ 精算済を修正中（精算済のまま）</div>
    <div class="hint2">① まちがっているところを直す：プラス・マイナス・雑費はここで。<b>予約の金額・バック</b>は記録簿で直してください <a href="kiroku.html?d=${day}" target="_blank" rel="noopener">↗ ${esc(day)} の記録簿</a>（直すとここの数字も変わります）</div>
    <div class="hint2" style="margin-top:6px">② プラス（交通費など）</div><div class="items">${items(c.plusItems, "plus")}</div>
    <button class="btn btn-ghost btn-sm" onclick="addItem('${id}','plus')">＋ プラスを足す</button>
    <div class="hint2" style="margin-top:8px">マイナス（雑費以外）</div><div class="items">${items(c.minusItems, "minus")}</div>
    <button class="btn btn-ghost btn-sm" onclick="addItem('${id}','minus')">＋ マイナスを足す</button>
    <div class="hint2" style="margin-top:8px">雑費（自動：${yen(c.zappiAuto)}）</div>
    <div class="it" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><input type="number" id="zo-${id}" value="${cd.zappi_override != null ? cd.zappi_override : ""}" placeholder="空なら自動" style="width:120px"><input id="zr-${id}" value="${esc(cd.zappi_note || "")}" maxlength="100" placeholder="理由" style="flex:1;min-width:160px">
      <button class="btn btn-ghost btn-sm" onclick="setZappi('${id}')">雑費を直す</button></div>
    <div class="fixh2">② 前の精算とくらべる</div>
    ${rows.length ? `<table class="fixt">${rows.map(x => `<tr><td>${esc(x.l)}</td><td><s>${fixYen(x.a, x.sg)}</s></td><td>→</td><td><b>${fixYen(x.b, x.sg)}</b></td></tr>`).join("")}</table>`
      : `<div class="hint2">まだ何も変わっていません</div>`}
    <div class="fixd ${dd > 0 ? "m" : dd < 0 ? "p" : ""}">${dd > 0 ? `差額：キャストから <b>${yen(dd)}</b> もらう（未精算にして、つぎの精算でいっしょに）` : dd < 0 ? `差額：キャストに <b>${yen(-dd)}</b> 返す（お釣りにして、つぎの精算でいっしょに）` : "差額はありません（投函額は同じ）"}</div>
    <div class="fixa"><button class="btn btn-primary btn-sm" onclick="fixSave('${id}')">💾 修正を確定する</button>
      <button class="btn btn-ghost btn-sm" onclick="fixCancel('${id}')">やめる（直す前にもどす）</button></div>
    <div class="hint2">確定したら、「🖼 明細コピー」（アプリの子は「📲 送りなおす」）でキャストに送りなおしてください。明細のいちばん上に「✏️ 精算の修正」（前の数字に線 → 正しい数字・差額）が出ます</div>
  </div>`;
}
async function fixSave(id){
  const cd = unsCD()[id] || {}, s = cd.settle_snapshot; if(!s){ toast("精算の記録がありません"); return; }
  const c = calcCast(id), before = {}, after = {};
  FIX_KEYS.forEach(k => { before[k] = Number(s[k] || 0); after[k] = Number(c[k] || 0); });
  const dd = after.drop - before.drop, rows = fixDiffRows(before, after);
  if(!rows.length && !FIX_KEYS.some(k => before[k] !== after[k])){ if(confirm("何も変わっていません。修正をおわりますか？")){ delete FIX[id]; render(); } return; }
  if(!confirm(`${castName(id)} の精算を修正します。\n${rows.map(x => `${x.l}：${fixYen(x.a, x.sg)} → ${fixYen(x.b, x.sg)}`).join("\n")}\n\n${dd > 0 ? `差額 ${yen(dd)} を未精算（キャストからもらう）にします` : dd < 0 ? `差額 ${yen(-dd)} をお釣り（キャストに返す）にします` : "差額はありません"}`)) return;
  const by = KB.operatorName() || "（担当者なし）", at = new Date().toISOString();
  let unsId = null;
  try{
    if(dd){ const r = q(await sb.from("kb_unsettled").insert({ cast_id: id, biz_date: day, amount: dd, source: "manual", created_by: by,
        note: FIX_NOTE + `投函額 ${yen(before.drop)} → ${yen(after.drop)}（${dd > 0 ? "もらう" : "返す"} ${yen(Math.abs(dd))}）` }).select("id").single()); unsId = r && r.id; }
  }catch(e){ toast("差額を未精算に入れられませんでした：" + (e.message || e)); return; }
  const ns = Object.assign({}, s, after, { fix: (Array.isArray(s.fix) ? s.fix : []).concat([{ at, by, before, after, delta: dd, uns_id: unsId }]) });
  const logs = (Array.isArray(cd.settle_log) ? cd.settle_log : []).concat([{ at, by, kind: "memo", text: `✏️ 精算を修正しました（精算済のまま）\n${rows.map(x => `${x.l} ${fixYen(x.a, x.sg)} → ${fixYen(x.b, x.sg)}`).join("／")}${dd ? `\n差額 ${yen(Math.abs(dd))} を${dd > 0 ? "未精算（もらう）" : "お釣り（返す）"}に` : ""}` }]);
  delete FIX[id];
  await saveDay(id, Object.assign({ settle_snapshot: ns }, typeof HAS_SLOG === "undefined" || HAS_SLOG ? { settle_log: logs } : {}));
  try{ if(typeof unsLoad === "function") await unsLoad(); }catch(e){}
  toast("✏️ 修正しました。キャストに明細を送りなおしてください");
}
// カード：精算済に「✏️ 精算済を修正する」。修正中は下に修正の枠
{ const __cardFx = cardHtml; cardHtml = function(id, c){
  let h = __cardFx.apply(this, arguments);
  try{
    const cd = unsCD()[id] || {}; if(!KB.CAN_EDIT || !cd.settled) return h;
    const why = fixCan(id, c), s = cd.settle_snapshot || {};
    const btn = why ? `<span class="hint2" title="${esc(why)}は、精算済をもどして直してください">（${esc(why)}は ↩ でもどして直す）</span>`
      : FIX[id] ? "" : `<button class="btn btn-primary btn-sm" onclick="fixStart('${id}')">✏️ 精算済を修正する</button>`;
    const mark = `onclick="unsettle('${id}')">↩ 精算済をもどす</button>`, i = h.indexOf(mark);
    if(i >= 0) h = h.slice(0, i + mark.length) + btn + h.slice(i + mark.length);
    const fixed = Array.isArray(s.fix) && s.fix.length ? `<div class="fixdone">✏️ 精算済を修正 ${s.fix.length}回（さいごに ${esc(s.fix[s.fix.length - 1].by || "")}）・差額 ${s.fix.map(f => f.delta ? (f.delta > 0 ? "もらう " : "返す ") + yen(Math.abs(f.delta)) : "なし").join("・")}</div>` : "";
    if(FIX[id] && !why) h = h.replace(/<\/div>\s*$/, fixed + fixPanelHtml(id, c) + "</div>");
    else if(fixed) h = h.replace(/<\/div>\s*$/, fixed + "</div>");
  }catch(e){ console.warn("fix card", e); }
  return h;
}; }
// 🖼 明細（画像）：上に「✏️ 精算の修正」
{ const __scFx = settleCanvas; settleCanvas = function(id){
  const base = __scFx.apply(this, arguments), s = fixSnap(id);
  if(!s || !Array.isArray(s.fix) || !s.fix.length) return base;
  const before = fixBefore(s), rows = fixDiffRows(before, s), dd = s.fix.reduce((a, f) => a + Number(f.delta || 0), 0);
  const S = 2, W = base.width / S, PAD = 28, FONT = '"Hiragino Maru Gothic ProN","M PLUS Rounded 1c","Yu Gothic","Meiryo",sans-serif';
  const top = 72, HH = 60 + rows.length * 32 + 70;
  const cv = document.createElement("canvas"); cv.width = base.width; cv.height = base.height + HH * S;
  if(base.marks){ cv.marks = base.marks.map(m => ({ ...m, y: m.y + HH })); cv.marksH = base.marksH + HH; }   // 修正の枠の分だけ下へ
  const g = cv.getContext("2d");
  g.drawImage(base, 0, 0, base.width, top * S, 0, 0, base.width, top * S);   // 上の帯（日付・名前）
  g.drawImage(base, 0, top * S, base.width, base.height - top * S, 0, (top + HH) * S, base.width, base.height - top * S);
  g.scale(S, S);
  g.fillStyle = "#FFF8E1"; g.fillRect(0, top, W, HH);
  g.strokeStyle = "#E0A800"; g.lineWidth = 3; g.strokeRect(PAD / 2, top + 8, W - PAD, HH - 16);
  const txt = (t, x, y, f, col, al) => { g.font = `${f} ${FONT}`; g.fillStyle = col; g.textAlign = al || "left"; g.fillText(t, x, y); };
  txt("✏️ 精算の修正（まちがっていたので直しました）", PAD, top + 40, "bold 17px", "#8a5a00");
  let y = top + 56;
  rows.forEach(x => {
    txt(x.l, PAD + 6, y + 22, "bold 15px", "#5C4B4F");
    const ov = fixYen(x.a, x.sg), nv = fixYen(x.b, x.sg);
    g.font = `bold 15px ${FONT}`; const nw = g.measureText(nv).width, ax = W - PAD - nw - 30;
    txt(ov, ax - 6, y + 22, "15px", "#9C8B8F", "right");
    const ow = (g.font = `15px ${FONT}`, g.measureText(ov).width);
    g.strokeStyle = "#D0121B"; g.lineWidth = 2; g.beginPath(); g.moveTo(ax - 6 - ow - 2, y + 17); g.lineTo(ax - 4, y + 17); g.stroke();
    txt("→", ax + 12, y + 22, "bold 15px", "#5C4B4F", "center");
    txt(nv, W - PAD, y + 22, "bold 16px", "#D0121B", "right");
    y += 32;
  });
  txt(dd > 0 ? `差額 ${yen(dd)} は、つぎの精算でいっしょにお願いします（未精算）` : dd < 0 ? `差額 ${yen(-dd)} は、つぎの精算でお返しします（お釣り）` : "差額はありません", PAD + 6, y + 30, "bold 15px", dd ? "#D0121B" : "#2f9e6e");
  return cv;
}; }
// 📋 明細（文）：上に「✏️ 精算の修正」
{ const __cdFx = copyDetail; copyDetail = function(id){
  const s = fixSnap(id);
  if(!s || !Array.isArray(s.fix) || !s.fix.length || !navigator.clipboard) return __cdFx.apply(this, arguments);
  const before = fixBefore(s), rows = fixDiffRows(before, s), dd = s.fix.reduce((a, f) => a + Number(f.delta || 0), 0);
  const head = ["✏️ 精算の修正（まちがっていたので直しました）", ...rows.map(x => `${x.l}　${fixYen(x.a, x.sg)} → ${fixYen(x.b, x.sg)}`),
    dd > 0 ? `差額 ${yen(dd)} は、つぎの精算でいっしょにお願いします（未精算）` : dd < 0 ? `差額 ${yen(-dd)} は、つぎの精算でお返しします（お釣り）` : "差額はありません", "――――――――――"];
  const w = navigator.clipboard.writeText.bind(navigator.clipboard);
  navigator.clipboard.writeText = t => { navigator.clipboard.writeText = w; const L = String(t).split("\n"); L.splice(1, 0, "", ...head); return w(L.join("\n")); };
  try{ return __cdFx.apply(this, arguments); }finally{ setTimeout(() => { navigator.clipboard.writeText = w; }, 0); }
}; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .fixp{margin-top:10px;border:2.5px solid #E0A800;background:#FFFBEA;border-radius:14px;padding:10px 12px}
  .fixh{font-weight:900;color:#8a5a00;font-size:15px;margin-bottom:4px} .fixh2{font-weight:900;color:#5C4B4F;margin:10px 0 4px}
  .fixt{border-collapse:collapse;font-size:14px} .fixt td{padding:3px 8px} .fixt s{color:#9C8B8F;text-decoration-color:#D0121B;text-decoration-thickness:2px} .fixt b{color:#D0121B}
  .fixd{margin:8px 0;font-weight:800} .fixd.m{color:#c0392b} .fixd.p{color:#2f7fd0}
  .fixa{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
  .fixdone{margin-top:8px;font-size:12.5px;font-weight:800;color:#8a5a00;background:#FFF4D0;border-radius:10px;padding:5px 10px}
</style>`);
/* 12/5 店長「差額〜円だけにしよう・説明を毎回」：修正した日の明細は、投函・精算メモのお手本を差額だけに。説明を毎回出す */
function fixOut(id){
  const s = fixSnap(id); if(!s || !Array.isArray(s.fix) || !s.fix.length) return null;
  const delta = s.fix.reduce((a, f) => a + Number(f.delta || 0), 0), paid = Number(fixBefore(s).drop || 0);
  const why = delta > 0 ? `前に投函した ${yen(paid)} はそのままでOK。差額 ${yen(delta)} だけを、つぎの精算でいっしょに入れてください`
    : delta < 0 ? `前に投函した ${yen(paid)} はそのままでOK。多かった ${yen(-delta)} は、つぎの精算でお返しします`
    : `前に投函した ${yen(paid)} のままでOK。差額はないので、投函はいりません`;
  return { delta, paid, why };
}
{ const __spFx = settleParts; settleParts = Object.assign(function(id){
  const P = __spFx.apply(this, arguments);
  try{ const FX = fixOut(id); if(FX && P) P.memo = FX.delta > 0 ? [[day, FX.delta]] : []; }catch(e){}
  return P;
}, { orig: __spFx }); }
