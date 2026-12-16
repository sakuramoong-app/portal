/* 🗂 ①②に分けて精算したとき、1つずつの精算画面をタブで（2026/12/17 店長）
   「封筒が別だから、同じ日でも ①は①、②は②の精算画面に」
   ・①のタブ：①を精算したときの画面そのまま（予約・明細・交通費などのプラス・お店用・投函した額・写真・精算の履歴）。見るだけ
   ・②のタブ：②だけの精算画面（②の予約・②で足したプラス・②の写真・②の履歴）。いつもどおり精算できる
   ・ぜんぶ精算ずみ：①・②…のタブ（さいしょは最後の精算）
   ・写真と履歴は、精算した時刻で分ける（12/17 からは、精算したときの写真の名前も残す＝snapshot.photos・realAt）
   ・記録簿の💴精算・精算ページ（settle.html）の両方（unsettled.js の cardHtml・settleParts・resPickHtml・settleLogHtml をくるむ） */
const ptTab = {};    // キャストID → 見ているタブ（数字＝その精算／なし＝いま）
let PT_FORCE = null; // { id, i, p, c } … 前の精算の画面を作るあいだだけ
function ptSet(id, k){ if(k == null) delete ptTab[id]; else ptTab[id] = k; unsRedraw(id); }
const ptMs = v => { const t = v ? new Date(v).getTime() : NaN; return isFinite(t) ? t : null; };
// その日の精算（①②…）。②の途中は前の精算、ぜんぶ精算ずみなら snapshot の parts
function ptInfo(id, c){
  const cd = (c && c.cd) || unsCD()[id] || {}, all = (c && c.all) || [];
  const pend = cd.settled ? kbPendingAfterSettle(cd, all) : [], done = !!cd.settled && !pend.length;
  const parts = done || !cd.settled || pend.length ? kbSnapParts(cd) : [];
  const multi = done ? parts.length > 1 : parts.length > 0;
  return { cd, done, parts, multi };
}
// 精算 i がおわった時刻（写真・履歴を分ける）：realAt → 「次の精算をはじめました」の記録 → 精算済にした記録 → 精算した時刻
function ptBounds(cd, parts){
  const logs = (Array.isArray(cd.settle_log) ? cd.settle_log : []).slice().sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const starts = logs.filter(l => /の精算をはじめました/.test(l.text || "")), sets = logs.filter(l => l.kind === "settle");
  return parts.map((p, i) => ptMs(p.realAt) ?? (starts[i] ? ptMs(starts[i].at) : null) ?? (sets[i] ? ptMs(sets[i].at) : null) ?? ptMs(p.at) ?? 0);
}
const ptPhotoMs = name => { const m = String(name || "").match(/^(\d{12,})_/); return m ? Number(m[1]) : null; };
// 写真の区切り：12/17 より前の精算（realAt がない）は、次の精算の最初の予約がはじまる時刻までを前の精算に
//   （写真はその精算の仕事のあとで撮る。②の写真は②の予約のあと。12/17 ゆきな：①を15:40ごろ撮ったのに、手で入れた精算の時刻が早くて②に出ていた）
function ptPhotoBounds(cd, parts, all){
  const b = ptBounds(cd, parts), used = new Set(parts.flatMap(p => Array.isArray(p.resIds) ? p.resIds : []));
  return b.map((t, i) => {
    if(ptMs(parts[i].realAt) != null) return t;
    const next = parts[i + 1] ? (all || []).filter(r => (parts[i + 1].resIds || []).includes(r.id)) : (all || []).filter(r => !used.has(r.id) && !['cancel', 'tobi', 'flowed'].includes(r.status));
    const st = next.map(r => ptMs(r.start_at)).filter(v => v != null && v > t);   // 精算より前にはじまった予約は見ない
    return st.length ? Math.min(...st) : t;
  });
}
// 写真：精算 i（null＝いまの精算）の分だけ
function ptPhotosOf(cd, parts, list, i, all){
  const b = ptPhotoBounds(cd, parts, all), named = new Set(parts.flatMap(p => Array.isArray(p.photos) ? p.photos : []));
  return (list || []).filter(ph => {
    if(i != null && Array.isArray(parts[i].photos)) return parts[i].photos.includes(ph.name);
    if(named.has(ph.name)) return false;   // ほかの精算のもの
    const t = ptPhotoMs(ph.name); if(t == null) return i == null;
    const lo = i == null ? (b.length ? b[b.length - 1] : 0) : (i > 0 ? b[i - 1] : 0), hi = i == null ? Infinity : b[i];
    return t > lo && t <= hi;
  });
}
// phLoad から：いまの精算の写真だけ（①②に分けていないときは全部）
function ptPhotoFilter(id, list){
  const all = (typeof rows !== "undefined" ? rows : []).filter(r => r.cast_id === id);
  try{ const x = ptInfo(id, { cd: unsCD()[id] || {}, all });
    if(!x.multi) return list;
    if(x.done) return ptPhotosOf(x.cd, x.parts, list, x.parts.length - 1, all);   // ぜんぶ精算ずみ：最後の精算の分
    return ptPhotosOf(x.cd, x.parts, list, null, all);
  }catch(e){ return list; }
}
function ptLogsOf(cd, parts, i){
  const b = ptBounds(cd, parts), lo = i == null ? (b.length ? b[b.length - 1] + 60000 : 0) : (i > 0 ? b[i - 1] + 60000 : 0), hi = i == null ? Infinity : b[i] + 60000;   // 精算済の記録は押したすぐあと（1分まで）
  return (Array.isArray(cd.settle_log) ? cd.settle_log : []).filter(l => { const t = ptMs(l.at) || 0; return t > lo && t <= hi; });
}
// 前の精算 i で払ったプラス・マイナス（上から順に、その精算までの合計になるところまで）
function ptItemsOf(items, parts, i, key){
  const n0 = v => Number(v) || 0, upto = k => parts.slice(0, k).reduce((a, p) => a + n0(p[key]), 0);
  const cut = sum => { if(!(sum > 0)) return 0; let s = 0; for(let j = 0; j < items.length; j++){ s += n0(items[j].amount); if(s >= sum) return j + 1; } return items.length; };
  return items.slice(cut(upto(i)), cut(upto(i + 1)));
}
function ptCalcOf(c, parts, i){
  const p = parts[i] || {}, n = v => Number(v) || 0, ids = new Set(Array.isArray(p.resIds) ? p.resIds : []);
  const pI = ptItemsOf(c.plusItems || [], parts, i, "plus"), mI = ptItemsOf(c.minusItems || [], parts, i, "minus");
  const live = (c.all || []).filter(r => ids.has(r.id));   // all も、その精算の予約だけ
  return Object.assign({}, c, { partNo: 1, prevParts: [], live, all: live, reward: n(p.reward), option: n(p.option), bonus: n(p.bonus), zappi: n(p.zappi), zappiAuto: n(p.zappi),
    transportBack: n(p.transportBack), plusItems: pI, minusItems: mI, plusNewItems: pI, minusNewItems: mI, plusPaidItems: [], minusPaidItems: [], plus: n(p.plus), minus: n(p.minus),
    takeHome: n(p.takeHome), total: n(p.total), cardPaid: n(p.cardPaid), transferPaid: n(p.transferPaid), trIds: p.trIds || [], trPendIds: p.trPendIds || [], drop: n(p.drop),
    deposited: p.deposited != null ? n(p.deposited) : null, withholding: n(p.withholding), shopDrop: n(p.shopDrop), realDrop: n(p.realDrop), why: [], cardUnconfirmed: 0 });
}
// 前の精算 i の画面を作るあいだだけ：計算・その日の行（cd）・写真を、その精算のものにする
function ptWith(id, i, c, fn){
  const x = ptInfo(id, c); if(!x.parts[i]) return fn(c);
  const p = x.parts[i], ci = ptCalcOf(c, x.parts, i), realCalc = calcCast, map = unsCD(), realCd = map[id], k = phKey(id), realPh = phCache[k];
  ci.cd = Object.assign({}, x.cd, { settled: true, direct_home: false, deposited: null, settle_place: p.place || x.cd.settle_place, settled_at: p.realAt || p.at || x.cd.settled_at, settled_by: p.by || x.cd.settled_by,
    settle_snapshot: Object.assign({}, p, { parts: x.parts.slice(0, i + 1) }), plus_items: ci.plusItems, minus_items: ci.minusItems, settle_log: ptLogsOf(x.cd, x.parts, i),
    zappi_override: null });
  PT_FORCE = { id, i, p, c: ci };
  calcCast = y => y === id ? ci : realCalc(y);
  map[id] = ci.cd;
  if(k in phAll) phCache[k] = ptPhotosOf(x.cd, x.parts, phAll[k], i, c.all);
  try{ return fn(ci); } finally { calcCast = realCalc; map[id] = realCd; if(k in phAll) phCache[k] = realPh; PT_FORCE = null; }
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
// 📜 履歴：いまの精算（②）の画面には、②の分だけ
{ const __slPT = settleLogHtml;
  settleLogHtml = function(id){
    if(PT_FORCE) return __slPT.apply(this, arguments);
    const x = ptInfo(id, { cd: unsCD()[id] || {}, all: (typeof rows !== "undefined" ? rows : []).filter(r => r.cast_id === id) });
    if(!x.multi || x.done) return __slPT.apply(this, arguments);
    const map = unsCD(), real = map[id];
    map[id] = Object.assign({}, real, { settle_log: ptLogsOf(x.cd, x.parts, null) });
    try{ return __slPT.apply(this, arguments); } finally { map[id] = real; }
  };
}
function ptCopyImg(id, i){ const c = calcCast(id); ptWith(id, i, c, () => copyDetailImg(id)); }
// 前の精算の画面は見るだけ：精算・もどす・修正・直帰・写真を消す・貼る のボタンをはずす
function ptReadOnly(h, i){
  return h.replace(/<button[^>]*onclick="(?:unsettle|fixStart|setDirectHome|castShareSend|settle|settleLogAdd|startNextPart)\([^"]*"[^>]*>[\s\S]*?<\/button>/g, "")
    .replace(/<button type="button" class="phd[\s\S]*?<\/button>/g, "").replace(/<div class="phbtns">[\s\S]*?<\/div>/g, "").replace(/onpaste="[^"]*"/g, "")
    .replace(/onclick="copyDetailImg\('([^']*)'\)"/g, `onclick="ptCopyImg('$1',${i})"`)
    .replace(/id="(ph|pl|zo|zr|ptt|camw|csb|phchk)-/g, `id="pt$1-`);   // いまの精算の部品と、まちがえないように
}
{ const __chPT = cardHtml;
  cardHtml = function(id, c){
    if(PT_FORCE) return __chPT.apply(this, arguments);
    try{
      const x = ptInfo(id, c);
      if(!x.multi) return __chPT.apply(this, arguments);
      let sel = ptTab[id]; if(sel != null && !x.parts[sel]) sel = null;
      if(x.done && sel == null) sel = x.parts.length - 1;   // ぜんぶ精算ずみ：さいしょは最後の精算
      const nowLabel = (PART_MARK[x.parts.length] || "次") + "（いま）";
      const tabs = `<div class="ptTabs">${x.parts.map((p, i) => `<button type="button" class="${sel === i ? "on" : ""}" onclick="ptSet('${id}',${i})">${PART_MARK[i] || i + 1} 精算済</button>`).join("")}${x.done ? "" : `<button type="button" class="${sel == null ? "on" : ""}" onclick="ptSet('${id}',null)">${nowLabel}</button>`}</div>`;
      let html;
      if(sel == null) html = __chPT.call(this, id, c);
      else {
        html = ptReadOnly(ptWith(id, sel, c, ci => __chPT.call(this, id, ci)), sel);
        html = html.replace(/<span class="st">精算済/, `<span class="st">${PART_MARK[sel] || sel + 1} 精算済`);
      }
      const h2 = html.indexOf("</h2>"); if(h2 < 0) return html;
      return html.slice(0, h2 + 5) + tabs + html.slice(h2 + 5);
    }catch(e){ return __chPT.apply(this, arguments); }
  };
}
// いまの精算（②）の「精算する予約」には、前の精算の予約を出さない（②だけの画面）
{ const __rpPT = resPickHtml;
  resPickHtml = function(id, c){
    try{ if(!PT_FORCE && c && (c.partNo || 1) > 1 && Array.isArray(c.all)){ const doneIds = kbPartIds(c.cd || {}, c.all, c.prevParts || []); return __rpPT.call(this, id, Object.assign({}, c, { all: c.all.filter(r => !doneIds.has(r.id)) })); } }catch(e){}
    return __rpPT.apply(this, arguments);
  };
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .ptTabs{display:flex;gap:4px;flex-wrap:wrap;margin:6px 0 8px;border-bottom:2px solid #E7DDF5}
  .ptTabs button{border:1.5px solid #E7DDF5;border-bottom:none;background:#F6F2FC;color:#5b3fa6;font-weight:800;padding:6px 16px;border-radius:10px 10px 0 0;cursor:pointer;font-family:inherit;font-size:14px}
  .ptTabs button.on{background:#5b3fa6;color:#fff;border-color:#5b3fa6}
</style>`);
