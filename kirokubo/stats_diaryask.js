/* 📣 写メ日記の声かけ（集計・2026/12/29 店長）
   ・記録簿で内勤が押した「声かけ」（kb_diary_ask・SQL 1109）を、写メ日記タブの下に月ごとに
   ・内勤ごと：声かけした回数（時間帯の数）・声をかけた人数・公開／マイガール限定／動画をお願いした数・「待機中の子がいない」の数
   ・効果：声かけのあと1時間以内に、その子がヘブンに日記を上げたか（名前で照らす：記録簿で保存した名前＝サクラでの名前 ↔ ヘブンの名前）
   ・下に、さいきんの声かけの履歴 */
const DQ = { ym: "", rows: null };
const dqKey = s => String(s || "").normalize("NFKC").replace(/[\s　]/g, "");
const DQ_K = { open: "📷 公開", limit: "💗 限定", movie: "🎬 動画" };
const dqSlot = e => (e === 13 ? 11 : (e - 1) % 24) + "〜" + (e % 24) + "時";
async function dqLoad(){
  const days = dyDays(DY.ym), out = [];
  for(let from = 0;; from += 1000){
    const r = await sb.from("kb_diary_ask").select("*").gte("biz_date", days[0]).lte("biz_date", days[days.length - 1]).order("id").range(from, from + 999);
    if(r.error) throw r.error;
    out.push(...(r.data || [])); if((r.data || []).length < 1000) break;
  }
  DQ.rows = out; DQ.ym = DY.ym;
}
// 声かけのあと1時間以内に、その子の日記（お願いした種類・どれでも）
function dqAfter(a){
  const t = Date.parse(a.at), k = dqKey(a.cast_name);
  const ps = (DY.rows || []).filter(p => dqKey(p.name) === k && Date.parse(p.posted_at) >= t && Date.parse(p.posted_at) < t + 3600e3);
  return { any: ps.length > 0, kinds: new Set(ps.map(p => p.kind)) };
}
function dqAgg(rows){
  const by = {};
  rows.forEach(a => {
    const o = by[a.staff || "（名前なし）"] || (by[a.staff || "（名前なし）"] = { staff: a.staff || "（名前なし）", slots: new Set(), casts: 0, open: 0, limit: 0, movie: 0, none: 0, up: 0, upKind: 0, kindAsk: 0 });
    if(a.result === "none"){ o.none++; o.slots.add(a.biz_date + "#" + a.slot); return; }
    o.slots.add(a.biz_date + "#" + a.slot); o.casts++;
    (a.kinds || []).forEach(k => { if(o[k] != null) o[k]++; });
    const f = dqAfter(a); if(f.any) o.up++;
    (a.kinds || []).forEach(k => { o.kindAsk++; if(f.kinds.has(k)) o.upKind++; });
  });
  return Object.values(by).map(o => Object.assign(o, { slotN: o.slots.size })).sort((a, b) => b.slotN - a.slotN || b.casts - a.casts);
}
const dqPct = (a, b) => b ? Math.round(a / b * 100) + "%" : "—";
function dqHtml(){
  if(!DQ.rows) return `<div class="box" id="dqBox"><h3>📣 写メ日記の声かけ</h3><div class="hint">読みこんでいます…</div></div>`;
  const rows = DQ.rows, asks = rows.filter(a => a.result !== "none"), list = dqAgg(rows);
  const tot = list.reduce((t, o) => { ["slotN", "casts", "open", "limit", "movie", "none", "up", "upKind", "kindAsk"].forEach(k => t[k] = (t[k] || 0) + o[k]); return t; }, {});
  const hist = rows.slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 40);
  const hm = s => new Date(s).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return `<div class="box" id="dqBox">
    <h3>📣 写メ日記の声かけ <small>記録簿で「1本も上がっていない時間」に内勤が押した記録（この月）</small></h3>
    ${rows.length ? `
    <div class="cards" style="margin:8px 0">${[["声かけした時間", tot.slotN - 0], ["声をかけた人数", tot.casts], ["📷 公開をお願い", tot.open], ["💗 限定をお願い", tot.limit], ["🎬 動画をお願い", tot.movie], ["1時間以内に上がった", dqPct(tot.up, tot.casts)]].map(([l, n]) => `<div class="c"><div class="k">${l}</div><div class="v">${typeof n === "number" ? n.toLocaleString() + (/人数/.test(l) ? "人" : /時間/.test(l) ? "回" : "件") : n}</div></div>`).join("")}</div>
    <div class="tw"><table class="t dqT">
      <tr><th class="l">内勤</th><th title="声かけを記録した時間帯の数">声かけした時間</th><th>声をかけた人数</th><th>📷 公開</th><th>💗 限定</th><th>🎬 動画</th><th title="「待機中の子がいない」で記録した数">待機の子なし</th><th title="声をかけた子が1時間以内にヘブンに日記を上げた割合（種類はどれでも）">1時間以内に上がった</th><th title="お願いした種類の日記が1時間以内に上がった割合">お願いした種類が上がった</th></tr>
      ${list.map(o => `<tr><td class="l"><b>${esc(o.staff)}</b></td><td>${o.slotN}</td><td>${o.casts}</td><td>${o.open || ""}</td><td>${o.limit || ""}</td><td>${o.movie || ""}</td><td>${o.none || ""}</td><td>${dqPct(o.up, o.casts)}${o.casts ? `<small>（${o.up}/${o.casts}）</small>` : ""}</td><td>${dqPct(o.upKind, o.kindAsk)}</td></tr>`).join("")}
    </table></div>
    <details class="dqH" open><summary>🕘 さいきんの声かけ（${hist.length}件${rows.length > hist.length ? `／全部で${rows.length}件` : ""}）</summary>
      <div class="tw"><table class="t dqT">
        <tr><th class="l">押した時刻</th><th>見た時間帯</th><th class="l">内勤</th><th class="l">キャスト</th><th class="l">お願いしたもの</th><th>1時間以内</th><th class="l">メモ</th></tr>
        ${hist.map(a => { const f = a.result === "none" ? null : dqAfter(a); return `<tr><td class="l">${hm(a.at)}</td><td>${dqSlot(a.slot)}</td><td class="l">${esc(a.staff || "")}</td>
          <td class="l">${a.result === "none" ? `<span class="hint" style="margin:0">待機中の子がいない</span>` : esc(a.cast_name || "")}</td>
          <td class="l">${(a.kinds || []).map(k => DQ_K[k] || k).join("・")}</td><td>${f ? (f.any ? `<b style="color:#2e8b57">✓ 上がった</b>${[...f.kinds].length ? `<small>（${[...f.kinds].map(k => DQ_K[k] || k).join("・")}）</small>` : ""}` : `<span style="color:#B42318">まだ</span>`) : ""}</td>
          <td class="l">${esc(a.memo || "")}</td></tr>`; }).join("")}
      </table></div></details>
    <div class="hint">「1時間以内に上がった」は、声かけを押した時刻から1時間のあいだに、その子の名前でヘブンに日記が上がったかを見ています（名前で照らすので、ヘブンと名前がちがう子は数えられません）。</div>`
    : `<div class="hint">この月の声かけの記録はまだありません。記録簿で、写メ日記が1本も上がっていない時間に「📷 声かけを記録」を押すと、ここに出ます。</div>`}
  </div>`;
}
function dqPaint(){
  const v = $("v_diary"); if(!v) return;
  const old = $("dqBox"); if(old) old.remove();
  v.insertAdjacentHTML("beforeend", dqHtml());
}
{ const __rd = renderDiary;
  renderDiary = async function(){
    const r = await __rd.apply(this, arguments);
    try{
      dqPaint();
      if(DQ.ym !== DY.ym || !DQ.rows){ await dqLoad(); dqPaint(); }
    }catch(e){ const b = $("dqBox"); if(b) b.innerHTML = `<h3>📣 写メ日記の声かけ</h3><div class="hint">声かけの表が読めません（SQL 1109 をまだ流していないかもしれません）：${esc(e.message || e)}</div>`; }
    return r;
  }; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .dqT td small{color:#8C7B80;margin-left:3px}
  .dqH{margin-top:10px} .dqH summary{cursor:pointer;font-weight:900}
</style>`);
