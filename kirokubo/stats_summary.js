/* ============================================================
   📊 まとめ（2026/12/22 店長：集計・分析ページの設計案の「まとめ」タブ。本番に直接OK）
   ・今月（きのうまで）と、去年の同じ月の同じ日までを1画面でくらべる：売上総額・本数・店落ち・出勤のべ人数
   ・売上の差を「人数 × 1人あたり本数 × 1本あたりの単価」に分けて、どれがいちばん効いているかを1行で
   ・くわしくは 📅 日ごと（🆚 去年とくらべる）・🏆 ランキング へ
   ・計算は stats_daily2.js（dxMonth・dxDecomp・dxCut）と同じものを使う（数字がタブごとにずれないように）
   ============================================================ */
let smYm = "";   // "" ＝ 今月（1日のときは先月）
(function(){
  const bar = $("tabs"); if(bar) bar.insertAdjacentHTML("afterbegin", `<button type="button" data-t="summary" onclick="tab('summary')">📊 まとめ</button>`);
  const v = $("v_sales"); if(v) v.insertAdjacentHTML("beforebegin", `<div id="v_summary" style="display:none"></div>`);
})();
{
  const smTab0 = tab;
  tab = function(t){
    $("v_summary").style.display = t === "summary" ? "" : "none";
    if(t !== "summary") return smTab0(t);
    curTab = t;
    document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.t === t));
    ["sales", "cast", "area", "media", "daily", "diary"].forEach(k => { const e = $("v_" + k); if(e) e.style.display = "none"; });
    if($("v_anal")) $("v_anal").style.display = "none";
    renderSummary();
  };
  const smRender0 = render;
  render = function(){ if(curTab === "summary") return renderSummary(); return smRender0.apply(this, arguments); };
  tab.__orig = smTab0; render.__orig = smRender0;   // もとの関数（テストで中身を見る）
}
function smYmNow(){
  const t = KB.bizDateOf(), now = t.slice(0, 7);
  return smYm || (Number(t.slice(8)) <= 1 ? dxYmAdd(now, -1) : now);   // 1日はまだ「きのうまで」がないので先月
}
function smSet(ym){ smYm = ym; renderSummary(); }
function smGoDaily(ym){ dailyYm = ym; DX.cmp = true; try{ localStorage.setItem("kbDailyCmp", "1"); }catch(e){} tab("daily"); }
function renderSummary(){
  const box = $("v_summary"); if(!box) return;
  const ym = smYmNow(), ly = dxYmAdd(ym, -12);
  if([ym, ly].some(y => DX.hist[y] === undefined || DX.att[y] === undefined || DX.diary[y] === undefined)){
    box.innerHTML = `<div class="box">数字を読みこみ中…</div>`;
    dxEnsure([ym, ly]).then(ok => { if(curTab === "summary") ok ? renderSummary() : setTimeout(() => { if(curTab === "summary") renderSummary(); }, 400); }).catch(() => {});
    return;
  }
  const cut = dxCut(ym), A = dxMonth(ym, cut), B = dxMonth(ly, cut), T = A.tot, U = B.tot;
  const useWork = A.hasAtt && B.hasAtt && !T.unk && !U.unk, pl = useWork ? "出勤" : "稼働";
  const now = KB.bizDateOf().slice(0, 7), opts = ymRange(dxYmAdd(now, -23), now).reverse();
  const Y = v => v == null ? "−" : yen(Math.round(v));
  const card = (icon, lab, a, b, fmt, note) => {
    const df = a == null || b == null ? null : a - b, pc = a == null || !b ? null : Math.round((a / b - 1) * 1000) / 10;
    return `<div class="smc ${df == null ? "" : df >= 0 ? "up" : "down"}"><div class="sml">${icon} ${lab}</div><div class="smv">${fmt(a)}</div>
      <div class="sms">去年 ${fmt(b)}</div><div class="smd">${df == null ? "去年の数字なし" : `${dxSg(df)}${pc == null ? "" : `（${pc >= 0 ? "▲" : "▼"}${Math.abs(pc)}%）`}`}</div>${note ? `<small>${note}</small>` : ""}</div>`;
  };
  const N = v => v == null ? "−" : dxV(v);
  let h = `<div class="box smbox"><h3>📊 まとめ：${ymLabel(ym)} と 去年の${ymLabel(ly)}
      <select onchange="smSet(this.value)" style="margin-left:8px">${opts.map(o => `<option value="${o}"${o === ym ? " selected" : ""}>${ymLabel(o)}</option>`).join("")}</select></h3>
    <div class="hint">${cut ? `今月は途中なので、どちらも <b>${cut}日（きのう）まで</b> でくらべています。` : "月のはじめから終わりまでくらべています。"}
      2026年10月までは記録簿Excel（10月はアプリの表に取りこんだもの）、11月からはアプリで入力した記録です。</div>
    <div class="smgrid">
      ${card("💴", "売上総額", T.total, U.total, Y)}
      ${card("🎯", "本数", T.cnt, U.cnt, N)}
      ${card("🏪", "店落ち", T.net, U.net, Y)}
      ${card("👥", `${pl}のべ人数`, useWork ? T.work : T.act, useWork ? U.work : U.act, N, useWork ? "欠勤はふくまない（お茶はふくむ）" : "1本以上ついた子（お茶の記録がない月があるため）")}
    </div>`;
  const d = A.hasRes && B.hasRes ? dxDecomp(A, B, useWork) : null;
  if(d){
    const parts = [["people", `👥 ${pl}人数`, `${dxV(d.pb)}人 → ${dxV(d.pa)}人`],
      ["per", "🎯 1人あたりの本数", `${dxV(Math.round(d.cb * 100) / 100)}本 → ${dxV(Math.round(d.ca * 100) / 100)}本`],
      ["price", "💴 1本あたりの単価", `${Y(d.ub)} → ${Y(d.ua)}`]];
    const worst = parts.slice().sort((a, b) => d[a[0]] - d[b[0]])[0], best = parts.slice().sort((a, b) => d[b[0]] - d[a[0]])[0];
    h += `<div class="dxsay">${d.diff < 0
        ? `👉 売上は去年より <b>${dxSg(d.diff)}円</b>。いちばん効いているのは「<b>${worst[1]}</b>」（${dxSg(d[worst[0]])}円）です。`
        : `👉 売上は去年より <b>${dxSg(d.diff)}円</b>。いちばん効いているのは「<b>${best[1]}</b>」（${dxSg(d[best[0]])}円）です。`}</div>
      <h4>売上の差を3つに分けると</h4>
      <div class="dxparts">${parts.map(([k, t, s]) => `<div class="dxp ${d[k] < 0 ? "down" : "up"}"><b>${t}</b><div class="v">${dxSg(d[k])}円</div><small>${s}</small></div>`).join("")}</div>
      <div class="hint">売上 ＝ ${pl}人数 × 1人あたり本数 × 1本あたりの単価。3つを足すと、売上の差とぴったり同じになります。</div>`;
  } else {
    h += `<div class="hint">${!B.hasRes ? "去年のこの月は、予約の数字（記録簿Excel）がないので、差の理由は出せません。" : "この月の予約の数字がまだありません。"}</div>`;
  }
  h += `<div class="smgo"><button type="button" class="btn btn-sm" onclick="smGoDaily('${ym}')">📅 日ごとで見る（どの日でちがうか）</button>
      <button type="button" class="btn btn-sm" onclick="tab('a_rank')">🏆 ランキングで見る（だれでちがうか）</button>
      <button type="button" class="btn btn-sm" onclick="tab('a_store')">🏪 お店の分析で見る</button></div></div>`;
  box.innerHTML = h;
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .smgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:10px 0} @media (max-width:900px){ .smgrid{grid-template-columns:repeat(2,1fr)} }
  .smc{border:2px solid var(--line);border-radius:12px;padding:10px 12px} .smc.down{border-color:#E5486C} .smc.up{border-color:#7BC896}
  .sml{font-weight:700;font-size:13px;color:var(--sub)} .smv{font-size:24px;font-weight:900;margin:2px 0} .sms{font-size:12.5px;color:var(--sub)}
  .smd{font-weight:800;font-size:14px;margin-top:2px} .smc.down .smd{color:#C0392B} .smc.up .smd{color:#1E7A3C} .smc small{color:var(--sub);font-size:11.5px}
  .smbox h4{margin:14px 0 6px;font-size:14.5px} .smgo{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
</style>`);
