/* ============================================================
   📷 写メ日記（2026/12/5 店長）：ヘブン（サクラムーン池袋）の写メ日記の本数を、キャストごと・営業日ごとに
   ・種類：🌐 全体公開／💗 マイガール限定／🎬 動画日記（それぞれと合計）
   ・データ：kb_heaven_diary（SQL 1015）。ロボットが1時間ごとに「きのう・きょう」を入れる
   ・「⬇ この月をヘブンから取りこむ」：その月の日を7日ずつロボットに読ませる（ヘブンは約3か月前まで）
   ・営業日は朝6時で切りかえ（記録簿と同じ）
   ============================================================ */
const DY = { ym: "", kind: "all", rows: null, loadedYm: "", busy: false, store: "sakuramoon" };
const DY_KINDS = [["all", "合計"], ["open", "🌐 全体公開"], ["limit", "💗 マイガール限定"], ["movie", "🎬 動画日記"]];
const dyYmNow = () => (KB.bizDateOf() || new Date().toISOString().slice(0, 10)).slice(0, 7);
const dyDays = ym => { const [y, m] = ym.split("-").map(Number), n = new Date(Date.UTC(y, m, 0)).getUTCDate(); return [...Array(n).keys()].map(i => ym + "-" + String(i + 1).padStart(2, "0")); };
async function dyLoad(force){
  if(!DY.ym) DY.ym = dyYmNow();
  if(!force && DY.loadedYm === DY.ym && DY.rows) return;
  const days = dyDays(DY.ym), out = [];
  for(let from = 0;; from += 1000){
    const r = await sb.from("kb_heaven_diary").select("pd,girl_id,name,biz_date,kind,posted_at").eq("store_key", DY.store)
      .gte("biz_date", days[0]).lte("biz_date", days[days.length - 1]).order("pd").range(from, from + 999);
    if(r.error) throw r.error;
    out.push(...(r.data || [])); if((r.data || []).length < 1000) break;
  }
  DY.rows = out; DY.loadedYm = DY.ym;
}
// 集計：キャスト（ヘブンの番号）ごと × 営業日 × 種類
function dyAgg(rows){
  const g = {};
  rows.forEach(r => {
    const k = r.girl_id || r.name, o = g[k] || (g[k] = { id: r.girl_id, name: r.name, last: "", by: {}, open: 0, limit: 0, movie: 0 });
    if(String(r.posted_at) > o.last){ o.last = String(r.posted_at); o.name = r.name || o.name; }   // 名前は いちばん新しい日記の名前
    const d = o.by[r.biz_date] || (o.by[r.biz_date] = { open: 0, limit: 0, movie: 0 });
    if(d[r.kind] == null) return;
    d[r.kind]++; o[r.kind]++;
  });
  return Object.values(g).map(o => Object.assign(o, { all: o.open + o.limit + o.movie, daysOn: Object.keys(o.by).length }));
}
const dyVal = (d, k) => !d ? 0 : k === "all" ? d.open + d.limit + d.movie : d[k];
// 🕘 21時まで／🌙 21時以降（12/29 店長：夜の本数が少ないので分けて見る）。営業日の0時から数えて21時より前か後か（朝6時〜20:59／21:00〜翌5:59）
const dyLate = r => { const [y, m, d] = String(r.biz_date).split("-").map(Number); return Date.parse(r.posted_at) - new Date(y, m - 1, d).getTime() >= 21 * 3600e3; };
function dyPart(rows, late){ const o = { open: 0, limit: 0, movie: 0, by: {} }; rows.forEach(r => { if(dyLate(r) !== late || o[r.kind] == null) return; o[r.kind]++; const d = o.by[r.biz_date] || (o.by[r.biz_date] = { open: 0, limit: 0, movie: 0 }); d[r.kind]++; }); o.all = o.open + o.limit + o.movie; return o; }
async function renderDiary(){
  const v = $("v_diary"); if(!v) return;
  if(!DY.ym) DY.ym = dyYmNow();
  if(DY.loadedYm !== DY.ym || !DY.rows){
    v.innerHTML = `<div class="box">読みこんでいます…</div>`;
    try{ await dyLoad(); }
    catch(e){ v.innerHTML = `<div class="box">📷 写メ日記の表が読めません（SQL 1015 をまだ流していないかもしれません）：${esc(e.message || e)}</div>`; return; }
  }
  const days = dyDays(DY.ym), list = dyAgg(DY.rows), K = DY.kind, today = KB.bizDateOf();
  list.sort((a, b) => b[K] - a[K] || b.all - a.all || a.name.localeCompare(b.name, "ja"));
  const tot = { open: 0, limit: 0, movie: 0 }; list.forEach(o => { tot.open += o.open; tot.limit += o.limit; tot.movie += o.movie; }); tot.all = tot.open + tot.limit + tot.movie;
  const dayTot = days.map(d => list.reduce((a, o) => a + dyVal(o.by[d], K), 0));
  const pE = dyPart(DY.rows, false), pL = dyPart(DY.rows, true);
  const max = Math.max(1, ...list.map(o => Math.max(0, ...days.map(d => dyVal(o.by[d], K)))));
  const wk = d => new Date(d + "T00:00:00Z").getUTCDay();
  const last = DY.rows.reduce((a, r) => String(r.posted_at) > a ? String(r.posted_at) : a, "");
  const heat = n => n ? `background:rgba(229,99,140,${(0.12 + 0.6 * n / max).toFixed(2)})` : "";
  const tip = (o, d) => { const x = o.by[d]; return x ? `${o.name} ${Number(d.slice(5, 7))}/${Number(d.slice(8))}：全体公開 ${x.open}・限定 ${x.limit}・動画 ${x.movie}` : ""; };
  v.innerHTML = `
    <div class="box">
      <h3>📷 ヘブンの写メ日記（サクラムーン池袋） <small>営業日ごと（朝6時で切りかえ）</small></h3>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:6px 0 4px">
        <input type="month" id="dy_ym" value="${DY.ym}" onchange="DY.ym=this.value||dyYmNow();renderDiary()">
        <span class="seg">${DY_KINDS.map(([k, l]) => `<button type="button" class="${K === k ? "on" : ""}" onclick="DY.kind='${k}';renderDiary()">${l}</button>`).join("")}</span>
        <button type="button" class="btn btn-sm" id="dy_pull" onclick="dyPull()">⬇ この月をヘブンから取りこむ</button>
        <span class="hint" id="dy_msg" style="margin:0"></span>
      </div>
      <div class="cards" style="margin:8px 0">
        ${[["合計", tot.all], ["🌐 全体公開", tot.open], ["💗 マイガール限定", tot.limit], ["🎬 動画日記", tot.movie], ["🕘 21時まで", pE.all], ["🌙 21時以降", pL.all], ["書いたキャスト", list.length]].map(([l, n]) => `<div class="c"><div class="k">${l}</div><div class="v">${n.toLocaleString("ja-JP")}${l === "書いたキャスト" ? "人" : "本"}</div></div>`).join("")}
      </div>
      ${list.length ? `
      <div class="dyCharts">
        <div><div class="dyCh">📊 日ごとの本数</div><div class="chartwrap"><canvas id="dy_chDay"></canvas></div></div>
        <div><div class="dyCh">📊 キャストごとの本数</div><div class="chartwrap" style="height:${Math.max(220, list.length * 22 + 60)}px"><canvas id="dy_chCast"></canvas></div></div>
      </div>
      <div class="tw"><table class="t dyT">
        <tr><th class="l dyN">キャスト</th><th>全体公開</th><th>限定</th><th>動画</th><th>合計</th><th title="1本以上書いた営業日の数">書いた日</th>
          ${days.map(d => `<th class="dyD ${wk(d) === 0 ? "sun" : wk(d) === 6 ? "sat" : ""} ${d === today ? "now" : ""}">${Number(d.slice(8))}<br><small>${"日月火水木金土"[wk(d)]}</small></th>`).join("")}</tr>
        ${list.map(o => `<tr><td class="l dyN">${o.id ? `<a href="https://www.cityheaven.net/tokyo/A1305/A130506/sakura_moon/girlid-${esc(o.id)}/diary/" target="_blank" rel="noopener">${esc(o.name)}</a>` : esc(o.name)}</td>
          <td>${o.open || ""}</td><td>${o.limit || ""}</td><td>${o.movie || ""}</td><td><b>${o.all}</b></td><td>${o.daysOn}</td>
          ${days.map(d => { const n = dyVal(o.by[d], K); return `<td class="dyC" style="${heat(n)}" title="${esc(tip(o, d))}">${n || ""}</td>`; }).join("")}</tr>`).join("")}
        <tr class="sum"><td class="l dyN">日ごとの合計</td><td>${tot.open}</td><td>${tot.limit}</td><td>${tot.movie}</td><td>${tot.all}</td><td></td>${dayTot.map(n => `<td class="dyC">${n || ""}</td>`).join("")}</tr>
        ${[["🕘 21時まで", pE, "朝6時〜20:59"], ["🌙 21時以降", pL, "21:00〜翌5:59"]].map(([l, p, t]) => `<tr class="sum dyPart"><td class="l dyN" title="${t}">${l}</td><td>${p.open}</td><td>${p.limit}</td><td>${p.movie}</td><td>${p.all}</td><td></td>${days.map(d => { const n = dyVal(p.by[d], K); return `<td class="dyC">${n || ""}</td>`; }).join("")}</tr>`).join("")}
      </table></div>` : `<div class="hint">この月の日記はまだ入っていません。「⬇ この月をヘブンから取りこむ」を押してください（ヘブンは約3か月前まで見られます）。</div>`}
      <div class="hint">右の日の数字は「${esc((DY_KINDS.find(x => x[0] === K) || [, ""])[1])}」の本数です（上のボタンで切りかえ）。数字にマウスをのせると、3種類の内わけが出ます。名前を押すと、ヘブンのその子の日記が開きます。<br>
        ロボットが1時間ごとに、きのう・きょうの分を入れています。${last ? `いちばん新しい日記：${esc(new Date(last).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }))}` : ""}</div>
    </div>`;
  if(list.length) dyCharts(days, list, K);
}
// 📊 棒グラフ（2026/12/16 店長）：A 日ごと（種類で色分けして積む）／B キャストごと（横向き）。上の種類ボタンで、その種類だけにもなる
const DY_COLORS = { open: "rgba(229,99,140,.85)", limit: "rgba(155,107,214,.85)", movie: "rgba(242,163,60,.9)" };
const DY_LABEL = { open: "🌐 全体公開", limit: "💗 マイガール限定", movie: "🎬 動画日記" };
function dyCharts(days, list, K){
  if(typeof chart !== "function") return;
  const ks = K === "all" ? ["open", "limit", "movie"] : [K];
  const sumDay = (d, k) => list.reduce((a, o) => a + ((o.by[d] || {})[k] || 0), 0);
  const stack = { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } };
  chart("dy_chDay", { type: "bar", data: { labels: days.map(d => Number(d.slice(8)) + "(" + "日月火水木金土"[new Date(d + "T00:00:00Z").getUTCDay()] + ")"),
    datasets: ks.map(k => ({ label: DY_LABEL[k], data: days.map(d => sumDay(d, k)), backgroundColor: DY_COLORS[k] })) }, options: { scales: stack } });
  chart("dy_chCast", { type: "bar", data: { labels: list.map(o => o.name),
    datasets: ks.map(k => ({ label: DY_LABEL[k], data: list.map(o => o[k] || 0), backgroundColor: DY_COLORS[k] })) },
    options: { indexAxis: "y", interaction: { mode: "index", intersect: false, axis: "y" },
      scales: { x: { stacked: true, beginAtZero: true, ticks: { precision: 0 } }, y: { stacked: true, ticks: { autoSkip: false } } } } });
}
// ⬇ この月をヘブンから取りこむ（7日ずつ。きょうより先の日は読まない）
async function dyPull(){
  if(DY.busy) return; DY.busy = true;
  const msg = t => { const m = $("dy_msg"); if(m) m.textContent = t; };
  const btn = $("dy_pull"); if(btn) btn.disabled = true;
  try{
    // 営業日の月 → カレンダーの日（月の1日〜月末の次の日の朝まで）。きょう（日本時間）より先はなし
    const nowYmd = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
    const days = dyDays(DY.ym); const next = new Date(Date.UTC(+DY.ym.slice(0, 4), +DY.ym.slice(5, 7), 1)).toISOString().slice(0, 10);
    const cal = days.concat([next]).filter(d => d <= nowYmd).map(d => d.replace(/-/g, ""));
    let n = 0, err = [];
    for(let i = 0; i < cal.length; i += 7){
      const part = cal.slice(i, i + 7);
      msg(`ヘブンから読んでいます… ${Math.min(i + 7, cal.length)} / ${cal.length} 日`);
      const { data, error } = await sb.functions.invoke("hp-shift-sync", { body: { action: "hv_diary", store: DY.store, days: part } });
      if(error || !data || !data.ok) throw new Error((data && data.error) || (error && error.message) || "ロボットから返事がありません");
      (data.days || []).forEach(x => { if(x.error) err.push(x.ymd + "：" + x.error); else n += x.n || 0; });
    }
    await dyLoad(true);
    renderDiary();
    msg(`取りこみました（${n}本）` + (err.length ? `／読めなかった日：${err.slice(0, 3).join("、")}` : ""));
  }catch(e){ msg("取りこめませんでした：" + (e.message || e)); }
  finally{ DY.busy = false; const b = $("dy_pull"); if(b) b.disabled = false; }
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .dyT th.dyD,.dyT td.dyC{min-width:26px;padding:4px 3px;text-align:center}
  .dyT th.dyD{line-height:1.15} .dyT th.dyD small{font-weight:600}
  .dyT th.sun{color:#d33} .dyT th.sat{color:#2f6fd0} .dyT th.now{box-shadow:inset 0 -3px 0 var(--pink-deep)}
  .dyT .dyN{position:sticky;left:0;background:#fff;z-index:2;max-width:160px;overflow:hidden;text-overflow:ellipsis}
  .dyT th.dyN{z-index:3;background:#FBF3F6} .dyT tr.sum .dyN{background:#FFF8FA}
  .dyCharts{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:6px 0 12px} .dyCh{font-weight:800;font-size:13px;margin:0 0 4px}
  @media (max-width:900px){ .dyCharts{grid-template-columns:1fr} }
</style>`);
