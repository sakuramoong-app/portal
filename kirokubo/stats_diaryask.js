/* 📣 写メ日記の声かけ（集計・2026/12/29 店長）
   ・記録簿で内勤が押した「声かけ」（kb_diary_ask・SQL 1109／1110）を、写メ日記タブの下に月ごとに
   ・内勤ごと：声かけした回数（時間帯の数）・声をかけた人数・公開／マイガール限定／動画をお願いした数・声かけできなかった数・未実施
   ・未実施＝1本も上がっていない時間なのに、その時間に何も記録されなかった（声かけ不要の記録もない）。その時間に出勤していた内勤（内勤の勤怠）を出す
   ・効果：声かけのあと1時間以内に、その子がヘブンに日記を上げたか（名前で照らす）
   ・下に、さいきんの声かけの履歴 */
const DQ = { ym: "", rows: null, work: [], rates: [] };
const DQ_START = "2026-12-29";   // この日（営業日）から記録している
const dqKey = s => String(s || "").normalize("NFKC").replace(/[\s　]/g, "");
const DQ_K = { open: "📷 公開", limit: "💗 限定", movie: "🎬 動画" };
const DQ_SLOTS = [13, 15, 17, 19, 21, 22, 23, 24, 25, 26, 27, 28];   // 12/29 店長（2回め）：声かけは21時まで2時間ごと・そのあと1時間ごと（記録簿の kiroku_52 と同じ）
const dqStart = e => e === 13 ? 11 : e <= 21 ? e - 2 : e - 1;   // 21時までは2時間分・22時からは1時間分（記録簿と同じ）
const dqSlot = e => dqStart(e) % 24 + "〜" + (e % 24) + "時";
const dqBase = d => { const [y, m, x] = String(d).split("-").map(Number); return new Date(y, m - 1, x); };
const dqAt = (d, h) => dqBase(d).getTime() + h * 3600e3;
const dqSlots = d => DQ_SLOTS.filter(e => e <= (dqBase(d).getDay() === 1 ? 22 : 29) - 1);   // 月曜は22時まで・ふだんは翌5時まで
const dqNext = (d, e) => { const ss = dqSlots(d), i = ss.indexOf(e); return i >= 0 && i < ss.length - 1 ? ss[i + 1] : e + 1; };   // つぎの声かけの時刻まで＝声かけする時間
async function dqLoad(){
  const days = dyDays(DY.ym), out = [];
  for(let from = 0;; from += 1000){
    const r = await sb.from("kb_diary_ask").select("*").gte("biz_date", days[0]).lte("biz_date", days[days.length - 1]).order("id").range(from, from + 999);
    if(r.error) throw r.error;
    out.push(...(r.data || [])); if((r.data || []).length < 1000) break;
  }
  let work = [], rates = [];
  try{ const w = await sb.from("kb_staff_work").select("biz_date,staff_id,clock_in,clock_out").gte("biz_date", days[0]).lte("biz_date", days[days.length - 1]).order("biz_date").range(0, 999); work = w.data || []; }catch(e){}
  try{ const r = await sb.from("kb_staff_rates").select("staff_id,record_name,from_date").order("from_date"); rates = r.data || []; }catch(e){}
  Object.assign(DQ, { rows: out, ym: DY.ym, work, rates });
}
const dqName = id => (DQ.rates.filter(r => r.staff_id === id).slice(-1)[0] || {}).record_name || id;
// その時間（見る時刻から1時間＝声かけする時間）に出勤していた内勤
const dqOnDuty = (d, e) => DQ.work.filter(w => w.biz_date === d && w.clock_in != null && Number(w.clock_in) < dqNext(d, e) && (w.clock_out == null || Number(w.clock_out) > e)).map(w => dqName(w.staff_id));
// 未実施：0本の時間・時間がすぎた・何も記録がない
function dqMissed(){
  const now = Date.now(), days = dyDays(DY.ym).filter(d => d >= DQ_START), out = [];
  days.forEach(d => dqSlots(d).forEach(e => {
    if(dqAt(d, dqNext(d, e)) > now) return;
    const s = dqAt(d, dqStart(e)), t = dqAt(d, e);
    const n = (DY.rows || []).filter(p => { const x = Date.parse(p.posted_at); return x >= s && x < t; }).length;
    if(n) return;
    if((DQ.rows || []).some(a => a.biz_date === d && a.slot === e)) return;
    out.push({ d, e, staff: dqOnDuty(d, e) });
  }));
  return out;
}
// 声かけのあと1時間以内に、その子の日記（お願いした種類・どれでも）
function dqAfter(a){
  const t = Date.parse(a.at), k = dqKey(a.cast_name);
  const ps = (DY.rows || []).filter(p => dqKey(p.name) === k && Date.parse(p.posted_at) >= t && Date.parse(p.posted_at) < t + 3600e3);
  return { any: ps.length > 0, kinds: new Set(ps.map(p => p.kind)) };
}
function dqAgg(rows, missed){
  const by = {}, get = s => by[s || "（名前なし）"] || (by[s || "（名前なし）"] = { staff: s || "（名前なし）", slots: new Set(), casts: 0, open: 0, limit: 0, movie: 0, fail: 0, none: 0, skip: 0, miss: 0, up: 0, upKind: 0, kindAsk: 0 });
  rows.forEach(a => {
    const o = get(a.staff);
    if(a.result === "skip"){ o.skip++; return; }
    o.slots.add(a.biz_date + "#" + a.slot);
    if(a.result === "none"){ o.none++; return; }
    if(a.result === "fail"){ o.fail++; return; }
    o.casts++;
    (a.kinds || []).forEach(k => { if(o[k] != null) o[k]++; });
    const f = dqAfter(a); if(f.any) o.up++;
    (a.kinds || []).forEach(k => { o.kindAsk++; if(f.kinds.has(k)) o.upKind++; });
  });
  missed.forEach(m => (m.staff.length ? m.staff : ["（勤怠なし）"]).forEach(s => get(s).miss++));
  return Object.values(by).map(o => Object.assign(o, { slotN: o.slots.size })).sort((a, b) => b.slotN - a.slotN || b.casts - a.casts || b.miss - a.miss);
}
const dqPct = (a, b) => b ? Math.round(a / b * 100) + "%" : "—";
function dqHtml(){
  if(!DQ.rows) return `<div class="box" id="dqBox"><h3>📣 写メ日記の声かけ</h3><div class="hint">読みこんでいます…</div></div>`;
  const rows = DQ.rows, missed = dqMissed(), list = dqAgg(rows, missed);
  const tot = list.reduce((t, o) => { ["slotN", "casts", "open", "limit", "movie", "fail", "up"].forEach(k => t[k] = (t[k] || 0) + o[k]); return t; }, {});
  const hist = rows.slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 40);
  const hm = s => new Date(s).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const md = d => Number(d.slice(5, 7)) + "/" + Number(d.slice(8));
  const res = a => a.result === "skip" ? `<span class="hint" style="margin:0" title="記録簿が自動で記録（内勤が選んだのではありません）">🤖自動 声かけ不要</span>` : a.result === "none" ? `<span class="hint" style="margin:0">待機中の子がいない</span>` : a.result === "fail" ? `<b style="color:#B42318">❌ できなかった</b>` : (a.kinds || []).map(k => DQ_K[k] || k).join("・");
  return `<div class="box" id="dqBox">
    <h3>📣 写メ日記の声かけ <small>記録簿で「1本も上がっていない時間」に内勤が押した記録（この月・${md(DQ_START)}から）</small></h3>
    ${rows.length || missed.length ? `
    <div class="cards" style="margin:8px 0">${[["声かけした時間", tot.slotN || 0, "回"], ["声をかけた人数", tot.casts || 0, "人"], ["📷 公開をお願い", tot.open || 0, "件"], ["💗 限定をお願い", tot.limit || 0, "件"], ["🎬 動画をお願い", tot.movie || 0, "件"], ["❌ 声かけできなかった", tot.fail || 0, "人"], ["⚠ 未実施", missed.length, "回"], ["1時間以内に上がった", dqPct(tot.up || 0, tot.casts || 0), ""]].map(([l, n, u]) => `<div class="c"><div class="k">${l}</div><div class="v">${typeof n === "number" ? n.toLocaleString() + u : n}</div></div>`).join("")}</div>
    <div class="tw"><table class="t dqT">
      <tr><th class="l">内勤</th><th title="声かけを記録した時間帯の数">声かけした時間</th><th>声をかけた人数</th><th>📷 公開</th><th>💗 限定</th><th>🎬 動画</th><th>❌ できなかった</th><th title="「待機中の子がいない」で記録した数">待機の子なし</th><th title="0本の時間なのに何も記録されなかったとき、その時間に出勤していた内勤（内勤の勤怠から）">⚠ 未実施</th><th title="声をかけた子が1時間以内にヘブンに日記を上げた割合（種類はどれでも）">1時間以内に上がった</th><th title="お願いした種類の日記が1時間以内に上がった割合">お願いした種類が上がった</th></tr>
      ${list.map(o => `<tr><td class="l"><b>${esc(o.staff)}</b></td><td>${o.slotN || ""}</td><td>${o.casts || ""}</td><td>${o.open || ""}</td><td>${o.limit || ""}</td><td>${o.movie || ""}</td><td>${o.fail || ""}</td><td>${o.none || ""}</td><td>${o.miss ? `<b style="color:#B42318">${o.miss}</b>` : ""}</td><td>${dqPct(o.up, o.casts)}${o.casts ? `<small>（${o.up}/${o.casts}）</small>` : ""}</td><td>${dqPct(o.upKind, o.kindAsk)}</td></tr>`).join("")}
    </table></div>
    ${missed.length ? `<details class="dqH dqMiss" open><summary>⚠ 未実施（${missed.length}回）：0本の時間なのに、声かけの記録がなかった</summary>
      <div class="tw"><table class="t dqT"><tr><th class="l">日</th><th>時間帯</th><th class="l">その時間に出勤していた内勤</th></tr>
        ${missed.slice().reverse().map(m => `<tr><td class="l">${md(m.d)}</td><td>${dqSlot(m.e)}</td><td class="l">${m.staff.length ? m.staff.map(esc).join("・") : `<span class="hint" style="margin:0">内勤の勤怠が入っていません</span>`}</td></tr>`).join("")}
      </table></div></details>` : ""}
    ${hist.length ? `<details class="dqH" open><summary>🕘 さいきんの声かけ（${hist.length}件${rows.length > hist.length ? `／全部で${rows.length}件` : ""}）</summary>
      <div class="tw"><table class="t dqT">
        <tr><th class="l">押した時刻</th><th>見た時間帯</th><th class="l">内勤</th><th class="l">キャスト</th><th class="l">お願いしたもの</th><th>1時間以内</th><th class="l">理由・メモ</th></tr>
        ${hist.map(a => { const f = a.result === "ask" ? dqAfter(a) : null; return `<tr><td class="l">${hm(a.at)}</td><td>${dqSlot(a.slot)}</td><td class="l">${esc(a.staff || "")}${a.result === "skip" ? `<br><small class="hint" style="margin:0">（開いていた人）</small>` : ""}</td>
          <td class="l">${esc(a.cast_name || "")}</td><td class="l">${res(a)}</td>
          <td>${f ? (f.any ? `<b style="color:#2e8b57">✓ 上がった</b>${[...f.kinds].length ? `<small>（${[...f.kinds].map(k => DQ_K[k] || k).join("・")}）</small>` : ""}` : `<span style="color:#B42318">まだ</span>`) : ""}</td>
          <td class="l">${esc(a.memo || "")}</td></tr>`; }).join("")}
      </table></div></details>` : ""}
    <div class="hint">「1時間以内に上がった」は、声かけを押した時刻から1時間のあいだに、その子の名前でヘブンに日記が上がったかを見ています（名前で照らすので、ヘブンと名前がちがう子は数えられません）。「未実施」の内勤は、内勤の勤怠（出勤・退勤の時刻）から出しています。</div>`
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
  .dqMiss summary{color:#B42318}
</style>`);
