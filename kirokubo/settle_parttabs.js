/* 🗂 ①②に分けて精算したとき、精算の中身を「① ／ ②（いま）」「① ／ ② ／ 合計」のタブで見られる（2026/12/17 店長）
   ・① などの前の精算は、精算したときに残した数字（settle_snapshot.parts）をそのまま出す（見るだけ・直せない）
   ・いまの精算（②の途中）や、ぜんぶ精算ずみの「合計」は、今までの画面のまま
   ・記録簿の💴精算・精算ページ（settle.html）の両方（unsettled.js の cardHtml をくるむ） */
const ptTab = {};   // キャストID → 見ているタブ（数字＝前の精算の番号／なし＝いま・合計）
function ptJst(iso){ if(!iso) return ""; const d = new Date(new Date(iso).getTime() + 9 * 3600e3); let h = d.getUTCHours(); if(h < 6) h += 24; return h + ":" + String(d.getUTCMinutes()).padStart(2, "0"); }
function ptSet(id, k){ if(k == null) delete ptTab[id]; else ptTab[id] = k; unsRedraw(id); }
function ptPartHtml(id, c, p, i){
  const R = (k, v, cls) => `<div class="r ${cls || ""}"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
  const n = v => Number(v) || 0, ids = new Set(Array.isArray(p.resIds) ? p.resIds : []);
  const res = (c.all || []).filter(r => ids.has(r.id)).sort((a, b) => String(a.start_at).localeCompare(String(b.start_at)));
  let h = `<div class="ptHead">✅ ${PART_MARK[i] || i + 1} の精算（精算したときの数字・見るだけ）<small>${p.at ? esc(logWhen(p.at)) : ""}${p.place ? "・" + esc(p.place) : ""}${p.by ? "・" + esc(p.by) : ""}</small></div>`;
  h += res.length ? res.map((r, j) => `<div class="job"><span class="no">${j + 1}本目</span><span>${esc(ptJst(r.start_at))}〜${esc(ptJst(r.end_at))}　${esc(r.course || "")}　総額 ${yen(n(r.total))}</span></div>`).join("")
    : `<div class="hint2">（どの予約を精算したかは残っていません）</div>`;
  h += `<div class="dl"></div>` + R("報酬総額", yen(n(p.reward)), "big") + R("OP総額", yen(n(p.option)), "big")
    + (n(p.bonus) ? R("🏠 待機場所ボーナス（報酬）", "＋" + yen(n(p.bonus)), "big") : "")
    + R("雑費", "−" + yen(n(p.zappi)), "big zp")
    + (n(p.transportBack) ? R("交通費バック", "＋" + yen(n(p.transportBack)), "big") : "")
    + (n(p.plus) ? R("プラス（交通費など）", "＋" + yen(n(p.plus)), "big") : "")
    + (n(p.minus) ? R("マイナス", "−" + yen(n(p.minus)), "big") : "") + `<div class="dl"></div>`;
  h += `<div class="pb"><div class="k">手取り額</div><div class="v">${yen(n(p.takeHome))}</div></div>`;
  h += R("お客さんの総額", yen(n(p.total))) + (n(p.cardPaid) ? R("カード", "−" + yen(n(p.cardPaid))) : "") + (n(p.transferPaid) ? R("振込", "−" + yen(n(p.transferPaid))) : "");
  h += `<div class="bb ${n(p.drop) < 0 ? "give" : ""}"><div class="k">${n(p.drop) < 0 ? "💴 お店からキャストに渡した" : "💰 投函額"}</div><div class="v">${yen(Math.abs(n(p.drop)))}</div></div>`;
  if(p.deposited != null) h += R("実際に投函した額", yen(n(p.deposited)), "ans");
  if(Array.isArray(p.uns) && p.uns.length) h += `<div class="hd">📒 いっしょに精算した未精算</div>` + p.uns.map(x => `<div class="sub2">${esc(x.label || (unsMd(x.date) + " " + yen(n(x.amount))))}</div>`).join("");
  return h;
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
      const a = html.indexOf('<details class="svf"'); if(a < 0) return html;
      const s = html.indexOf("</summary>", a), e = html.indexOf("</details>", s); if(s < 0 || e < 0) return html;
      const inner = html.slice(s + 10, e);
      html = html.slice(0, s + 10) + tabs + (sel == null ? inner : `<div class="ptPanel">${ptPartHtml(id, c, parts[sel], sel)}</div>`) + html.slice(e);
    }catch(e){}
    return html;
  };
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .ptTabs{display:flex;gap:4px;flex-wrap:wrap;margin:6px 0 8px;border-bottom:2px solid #E7DDF5}
  .ptTabs button{border:1.5px solid #E7DDF5;border-bottom:none;background:#F6F2FC;color:#5b3fa6;font-weight:800;padding:5px 14px;border-radius:10px 10px 0 0;cursor:pointer;font-family:inherit}
  .ptTabs button.on{background:#5b3fa6;color:#fff;border-color:#5b3fa6}
  .ptHead{font-weight:900;color:#1d6b3a;background:#E6F6EC;border-radius:8px;padding:5px 10px;margin-bottom:6px}.ptHead small{display:block;font-weight:600;color:#3c7a52}
</style>`);
