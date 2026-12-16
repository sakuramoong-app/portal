/* 🗂 ①②に分けて精算したとき、精算の画面を「① ／ ②（いま）」「① ／ ② ／ 合計」のタブで見られる（2026/12/17 店長）
   ・タブはキャストの名前のすぐ下。① などの前の精算のタブでは、その精算の明細だけ（②の画面は出さない＝②は②のタブだけ）
   ・前の精算の明細は、精算したときに残した数字（settle_snapshot.parts）から、送った明細の画像と同じ形で作る（見るだけ）
     「🖼 ①の明細コピー」で、そのときの明細の画像をもう一度作れる
   ・記録簿の💴精算・精算ページ（settle.html）の両方（unsettled.js の cardHtml・settleParts をくるむ） */
const ptTab = {};   // キャストID → 見ているタブ（数字＝前の精算の番号／なし＝いま・合計）
let PT_FORCE = null; // { id, i, p, c } … このあいだだけ、計算を「前の精算の数字」にする
function ptSet(id, k){ if(k == null) delete ptTab[id]; else ptTab[id] = k; unsRedraw(id); }
// 前の精算 i で払ったプラス・マイナス（上から順に、その精算までの合計になるところまで）
function ptItemsOf(items, parts, i, key){
  const n0 = v => Number(v) || 0, upto = k => parts.slice(0, k).reduce((a, p) => a + n0(p[key]), 0);
  const cut = sum => { if(!(sum > 0)) return 0; let s = 0; for(let j = 0; j < items.length; j++){ s += n0(items[j].amount); if(s >= sum) return j + 1; } return items.length; };
  return items.slice(cut(upto(i)), cut(upto(i + 1)));
}
function ptCalcOf(c, parts, i){
  const p = parts[i] || {}, n = v => Number(v) || 0, ids = new Set(Array.isArray(p.resIds) ? p.resIds : []);
  const pI = ptItemsOf(c.plusItems || [], parts, i, "plus"), mI = ptItemsOf(c.minusItems || [], parts, i, "minus");
  // all も①の予約だけ（①の画面に「予約がふえました」を出さない）
  const live = (c.all || []).filter(r => ids.has(r.id));
  return Object.assign({}, c, { partNo: 1, prevParts: [], live, all: live, reward: n(p.reward), option: n(p.option), bonus: n(p.bonus), zappi: n(p.zappi), zappiAuto: n(p.zappi),
    transportBack: n(p.transportBack), plusItems: pI, minusItems: mI, plusNewItems: pI, minusNewItems: mI, plusPaidItems: [], minusPaidItems: [], plus: n(p.plus), minus: n(p.minus),
    takeHome: n(p.takeHome), total: n(p.total), cardPaid: n(p.cardPaid), transferPaid: n(p.transferPaid), trIds: p.trIds || [], trPendIds: p.trPendIds || [], drop: n(p.drop),
    deposited: p.deposited != null ? n(p.deposited) : null, withholding: n(p.withholding), shopDrop: n(p.shopDrop), realDrop: n(p.realDrop), why: [], cardUnconfirmed: 0 });
}
// このあいだだけ、calcCast と 明細（settleParts）を前の精算 i のものにする
function ptWith(id, i, c, fn){
  const cd = c.cd || {}, pend = kbPendingAfterSettle(cd, c.all || []), done = !!cd.settled && !pend.length;
  const parts = done ? kbSnapParts(cd) : (c.prevParts || []); if(!parts[i]) return fn();
  const ci = ptCalcOf(c, parts, i), realCalc = calcCast;
  PT_FORCE = { id, i, p: parts[i], c: ci };
  calcCast = x => x === id ? ci : realCalc(x);
  try{ return fn(ci); } finally { calcCast = realCalc; PT_FORCE = null; }
}
{ const __spPT = settleParts;
  settleParts = function(id){
    const P = __spPT.apply(this, arguments);
    if(!PT_FORCE || PT_FORCE.id !== id) return P;
    const p = PT_FORCE.p, c = PT_FORCE.c, ids = new Set(Array.isArray(p.resIds) ? p.resIds : []);
    const uns = (Array.isArray(p.uns) ? p.uns : []).map(x => ({ date: x.date, amount: Number(x.amount) || 0, label: x.label || "" }));
    const sum = uns.map(x => ({ date: x.date, kind: x.amount >= 0 ? "未精算" : "お釣り", amount: x.amount })).concat([{ date: day, kind: "本日精算", amount: c.drop }]).map((x, k) => Object.assign(x, { abc: UNS_ABC[k] || String(k + 1) }));
    const memo = [[day, c.drop]]; uns.forEach(x => { const m = memo.find(y => y[0] === x.date); if(m) m[1] += x.amount; else memo.push([x.date, x.amount]); });
    memo.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    return Object.assign({}, P, { c, uns, sum, memo, due: c.drop + uns.reduce((a, x) => a + x.amount, 0), res: P.res.filter(x => ids.has(x.id)), rest: [] });
  };
  settleParts.orig = __spPT;   // もとの本体（テストが中身を見る）
}
function ptCopyImg(id, i){ const c = calcCast(id); ptWith(id, i, c, () => copyDetailImg(id)); }
function ptPartPanel(id, c, parts, i){
  const p = parts[i] || {}, mk = PART_MARK[i] || String(i + 1);
  const V = ptWith(id, i, c, ci => settleViewHtml(id, ci));
  return `<div class="ptPanel"><div class="ptHead">✅ ${mk} の精算（精算したときの明細・見るだけ）<small>${p.at ? esc(logWhen(p.at)) : ""}${p.place ? "・" + esc(p.place) : ""}${p.by ? "・" + esc(p.by) : ""}${p.deposited != null ? "・実際に投函した額 " + yen(Number(p.deposited) || 0) : ""}</small></div>
    <div class="ptView">${V.view}</div>
    <div class="acts"><button class="linecopy" onclick="ptCopyImg('${id}',${i})"><span>🖼 ${mk}の明細コピー</span><small>${mk}のときの明細の画像</small></button></div></div>`;
}
{ const __chPT = cardHtml;
  cardHtml = function(id, c){
    let html = __chPT.apply(this, arguments);
    try{
      const cd = c.cd || {}, pendAll = kbPendingAfterSettle(cd, c.all || []), done = !!cd.settled && !pendAll.length;
      const parts = done ? kbSnapParts(cd) : (c.prevParts || []);
      if(!(done ? parts.length > 1 : (c.partNo || 1) > 1 && parts.length)) return html;
      const nowLabel = done ? "合計" : (PART_MARK[(c.partNo || 2) - 1] || "次") + "（いま）";
      let sel = ptTab[id]; if(sel != null && !parts[sel]) sel = null;
      const tabs = `<div class="ptTabs">${parts.map((p, i) => `<button type="button" class="${sel === i ? "on" : ""}" onclick="ptSet('${id}',${i})">${PART_MARK[i] || i + 1}${done ? "" : " 精算済"}</button>`).join("")}<button type="button" class="${sel == null ? "on" : ""}" onclick="ptSet('${id}',null)">${nowLabel}</button></div>`;
      const h2 = html.indexOf("</h2>"); if(h2 < 0) return html;
      const head = html.slice(0, h2 + 5);
      if(sel == null) return head + tabs + html.slice(h2 + 5);
      // 前の精算のタブ：その精算の明細だけ（②の画面・直す欄・お店用は出さない）
      return head + tabs + ptPartPanel(id, c, parts, sel) + `</div>`;
    }catch(e){ return html; }
  };
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .ptTabs{display:flex;gap:4px;flex-wrap:wrap;margin:6px 0 8px;border-bottom:2px solid #E7DDF5}
  .ptTabs button{border:1.5px solid #E7DDF5;border-bottom:none;background:#F6F2FC;color:#5b3fa6;font-weight:800;padding:6px 16px;border-radius:10px 10px 0 0;cursor:pointer;font-family:inherit;font-size:14px}
  .ptTabs button.on{background:#5b3fa6;color:#fff;border-color:#5b3fa6}
  .ptHead{font-weight:900;color:#1d6b3a;background:#E6F6EC;border-radius:8px;padding:6px 10px;margin-bottom:6px}.ptHead small{display:block;font-weight:600;color:#3c7a52}
  .ptPanel{max-width:620px}
</style>`);
