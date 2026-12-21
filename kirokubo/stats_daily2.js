/* ============================================================
   📅 日ごと の追加（2026/12/21 店長）
   ・キャストの出勤人数（うちお茶）を日ごとに
   ・📷 写メ日記の1日の本数（ヘブン・サクラ。営業日の中で 21時で 昼／夜 に分ける）※数字をとりはじめた日から
   ・🆚 去年とくらべる：左＝えらんだ月、右＝去年の同じ月（2分割）
   ・📉 去年とのちがい：売上の差を「人数」「1人あたり本数」「1本あたりの単価」に分けて、どれで下がったかを出す
   データ
   ・新しい記録簿の月：L.res（予約）・L.days（出勤・欠勤・お茶）
   ・前の月：kb_hist_res（記録簿エクセルの予約）・H.cday（キャスト×日。2026/1〜）
     2025年はお茶の子が記録にないので、人数は「稼働（1本以上ついた子）」でくらべる
   ・写メ日記：kb_heaven_diary（store_key sakuramoon）
   ============================================================ */
const DX = { cmp: (() => { try{ return localStorage.getItem("kbDailyCmp") === "1"; }catch(e){ return false; } })(), hist: {}, diary: {}, att: {}, busy: {} };   // att：kb_hist_att（2025年の出勤・お茶・欠勤。SQL 1080）
const DX_VISIT = { "新": "new", "店リ": "repeat", "本指": "honshi" };
const dxYmAdd = (ym, n) => { const [y, m] = ym.split("-").map(Number), t = new Date(Date.UTC(y, m - 1 + n, 1)); return t.toISOString().slice(0, 7); };
const dxLast = ym => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
function dxStore(s){
  s = String(s || "").normalize("NFKC");
  return /サクラ/.test(s) ? "サクラ" : /鶯谷/.test(s) ? "Lana鶯谷" : /錦糸町/.test(s) ? "Lana錦糸町" : /ピーチ|五反田/.test(s) ? "ピーチ" : /ドレス|渋谷/.test(s) ? "ドレス"
    : /キューティ/.test(s) ? "キューティー" : /18|エイティーン/.test(s) ? "18" : /極門/.test(s) ? "極門" : /逆/.test(s) ? "逆AF" : (s.trim() || "（店なし）");
}
// 写メ日記の昼／夜：営業日（朝6時〜）の中で 6〜21時＝昼、21時〜翌6時＝夜（日本時間）
const dxNight = posted => { const t = new Date(posted); if(isNaN(t)) return false; const h = (t.getUTCHours() + 9) % 24; return h >= 21 || h < 6; };
async function dxEnsure(yms){
  const need = yms.filter(ym => ym && !DX.busy[ym] && (DX.hist[ym] === undefined || DX.diary[ym] === undefined || DX.att[ym] === undefined));
  if(!need.length) return false;
  await Promise.all(need.map(async ym => {
    DX.busy[ym] = true;
    const a = ym + "-01", b = ym + "-" + String(dxLast(ym)).padStart(2, "0");
    try{
      if(DX.hist[ym] === undefined) DX.hist[ym] = isLive(ym) ? [] : await fetchAll("kb_hist_res", "d,seq,cast_name,status,kind,store,base,total,xl_skip", "d", x => x.gte("d", a).lte("d", b).order("seq")).catch(() => []);
      if(DX.att[ym] === undefined) DX.att[ym] = isLive(ym) ? [] : await fetchAll("kb_hist_att", "d,cast_name,n_res,status", "d", x => x.gte("d", a).lte("d", b).order("cast_name")).catch(() => []);
      if(DX.diary[ym] === undefined) DX.diary[ym] = await fetchAll("kb_heaven_diary", "pd,biz_date,posted_at", "biz_date", x => x.eq("store_key", "sakuramoon").gte("biz_date", a).lte("biz_date", b).order("pd")).catch(() => []);
    }finally{ DX.busy[ym] = false; }
  }));
  return true;
}
// その月の日ごとの数字（cut：この日まで。0 ＝ 月末まで）
function dxMonth(ym, cut){
  const live = isLive(ym), last = dxLast(ym), today = KB.bizDateOf(), base = dailyRows(ym).rows;
  const res = live ? L.res.filter(r => r.ym === ym && !r.fee).map(r => ({ d: r.d, cast: r.cast, total: n0(r.total), visit: r.visit || "", store: dxStore(r.store) }))
    : (DX.hist[ym] || []).filter(x => n0(x.base) > 0).map(x => ({ d: String(x.d).slice(0, 10), cast: window.kbXName ? window.kbXName(x.cast_name) : x.cast_name, total: /total/.test(String(x.xl_skip || "")) ? 0 : n0(x.total), visit: DX_VISIT[String(x.kind || "").trim()] || "", store: dxStore(x.store) }));
  // 出勤：新しい記録簿 → L.days ／ 2026/1〜 → H.cday（【名前】のシート）／ 2025年 → kb_hist_att（SQL 1080。不明＝お茶か欠勤かわからない）
  const cdM = live ? [] : (H.cday || []).filter(x => ymOf(x.d) === ym);
  const att = (live ? L.days.filter(x => ymOf(x.d) === ym) : cdM.length ? cdM : (DX.att[ym] || []).map(x => ({ d: x.d, status: x.status === "出勤" ? "" : x.status }))).map(x => ({ d: String(x.d).slice(0, 10), st: String(x.status || "") }));
  const dy = DX.diary[ym] || [];
  const hasRes = live || (DX.hist[ym] || []).length > 0, hasAtt = att.length > 0, hasDy = dy.length > 0;
  const days = [];
  for(let i = 1; i <= last; i++){
    if(cut && i > cut) break;
    const d = ym + "-" + String(i).padStart(2, "0"), rs = res.filter(r => r.d === d), at = att.filter(x => x.d === d), dd = dy.filter(x => x.biz_date === d), b = base[i - 1] || {};
    const night = dd.filter(x => dxNight(x.posted_at)).length;
    days.push({ d, i, w: new Date(d + "T12:00:00Z").getUTCDay(), future: d > today,
      work: hasAtt ? at.filter(x => !/欠勤|不明/.test(x.st)).length : null, unk: hasAtt ? at.filter(x => x.st === "不明").length : null, ocha: hasAtt ? at.filter(x => /お茶/.test(x.st)).length : null, absent: hasAtt ? at.filter(x => /欠勤/.test(x.st)).length : null,
      act: hasRes ? new Set(rs.map(r => r.cast).filter(Boolean)).size : null, cnt: hasRes ? rs.length : null, total: hasRes ? rs.reduce((a, r) => a + r.total, 0) : null, net: b.net == null ? null : b.net,
      dyDay: hasDy ? dd.length - night : null, dyNight: hasDy ? night : null, rs });
  }
  const sum = k => days.some(x => x[k] != null) ? days.reduce((a, x) => a + (x[k] || 0), 0) : null;
  const all = days.flatMap(x => x.rs), vis = k => hasRes ? all.filter(r => r.visit === k).length : null;
  const stores = {}; all.forEach(r => { const s = stores[r.store] || (stores[r.store] = { cnt: 0, total: 0 }); s.cnt++; s.total += r.total; });
  const dowAvg = [0, 1, 2, 3, 4, 5, 6].map(w => { const l = days.filter(x => x.w === w && !x.future && x.total != null); return l.length ? Math.round(l.reduce((a, x) => a + x.total, 0) / l.length) : null; });
  return { ym, live, hasRes, hasAtt, hasDy, days, stores, dowAvg,
    tot: { work: sum("work"), unk: sum("unk"), ocha: sum("ocha"), absent: sum("absent"), act: sum("act"), cnt: sum("cnt"), total: sum("total"), net: sum("net"), dyDay: sum("dyDay"), dyNight: sum("dyNight"), nNew: vis("new"), nRep: vis("repeat"), nHon: vis("honshi") } };
}
// くらべる日：今の月なら きのうまで（両方そろえる）
function dxCut(ym){ const t = KB.bizDateOf(); return t.slice(0, 7) === ym ? Math.max(0, Number(t.slice(8)) - 1) : 0; }
/* 📉 売上の差を3つに分ける：売上 ＝ 人数 × 1人あたり本数 × 1本あたりの単価
   人数の影響 ＋ 1人あたり本数の影響 ＋ 単価の影響 ＝ 売上の差（ぴったり同じになる） */
function dxDecomp(A, B, useWork){
  const pa = useWork ? A.tot.work : A.tot.act, pb = useWork ? B.tot.work : B.tot.act;
  if(!pa || !pb || !A.tot.cnt || !B.tot.cnt) return null;
  const ca = A.tot.cnt / pa, cb = B.tot.cnt / pb, ua = A.tot.total / A.tot.cnt, ub = B.tot.total / B.tot.cnt;
  const people = (pa - pb) * cb * ub, per = pa * (ca - cb) * ub, price = pa * ca * (ua - ub);
  return { pa, pb, ca, cb, ua, ub, people: Math.round(people), per: Math.round(per), price: Math.round(price), diff: A.tot.total - B.tot.total };
}
const dxSg = v => v == null ? "−" : (v > 0 ? "＋" : v < 0 ? "−" : "±") + Math.abs(Math.round(v)).toLocaleString("ja-JP");
const dxPc = (a, b) => a == null || !b ? "" : `<small class="${a >= b ? "up" : "down"}">（${a >= b ? "▲" : "▼"}${Math.abs(Math.round((a / b - 1) * 1000) / 10)}%）</small>`;
const dxV = v => v == null ? "−" : Number(v).toLocaleString("ja-JP");
function dxWhyHtml(A, B){
  if(!A.hasRes || !B.hasRes) return `<div class="box dxwhy"><h3>📉 去年とのちがい</h3><div class="hint">${!B.hasRes ? "去年のこの月は、予約の数字（記録簿エクセル）がありません。" : "この月の予約の数字がありません。"}</div></div>`;
  const useWork = A.hasAtt && B.hasAtt && !A.tot.unk && !B.tot.unk, d = dxDecomp(A, B, useWork), pl = useWork ? "出勤" : "稼働";   // 不明（お茶か欠勤かわからない日）がある月は、稼働でくらべる
  const row = (lab, a, b, fmt) => `<tr><td class="l">${lab}</td><td>${fmt(a)}</td><td>${fmt(b)}</td><td>${a == null || b == null ? "−" : dxSg(a - b)}${dxPc(a, b)}</td></tr>`;
  const Y = v => v == null ? "−" : yen(Math.round(v)), N = v => v == null ? "−" : dxV(Math.round(v * 100) / 100);
  const T = A.tot, U = B.tot;
  let h = `<div class="box dxwhy"><h3>📉 去年とのちがい（${ymLabel(A.ym)} と ${ymLabel(B.ym)}）</h3>
    ${dxCut(A.ym) ? `<div class="hint">今月は途中なので、どちらも ${dxCut(A.ym)}日 までの数字でくらべています</div>` : ""}
    <div class="tw"><table class="t dxcmpT"><tr><th class="l"></th><th>${ymLabel(A.ym)}</th><th>${ymLabel(B.ym)}</th><th>ちがい</th></tr>
      ${row("売上総額", T.total, U.total, Y)}${row("本数", T.cnt, U.cnt, dxV)}
      ${row(`${pl}のべ人数` + (useWork ? "" : "（1本以上ついた子）"), useWork ? T.work : T.act, useWork ? U.work : U.act, dxV)}
      ${useWork ? row("└ お茶（のべ）", T.ocha, U.ocha, dxV) + row("欠勤（のべ）", T.absent, U.absent, dxV) : ""}
      ${d ? row(`1人あたり本数（本数 ÷ ${pl}のべ人数）`, d.ca, d.cb, N) + row("1本あたりの単価（売上 ÷ 本数）", d.ua, d.ub, Y) : ""}
      ${row("新規", T.nNew, U.nNew, dxV)}${row("店リピ", T.nRep, U.nRep, dxV)}${row("本指名", T.nHon, U.nHon, dxV)}
      ${row("店落ち", T.net, U.net, Y)}</table></div>`;
  if(d){
    const parts = [["people", `👥 ${pl}人数が${d.pa >= d.pb ? "ふえた" : "へった"}`, `${pl}のべ人数 ${dxV(d.pb)}人 → ${dxV(d.pa)}人`],
      ["per", `🎯 1人あたりの本数が${d.ca >= d.cb ? "ふえた" : "へった"}`, `1人 ${N(d.cb)}本 → ${N(d.ca)}本（お客さんが入ったか・お茶）`],
      ["price", `💴 1本あたりの単価が${d.ua >= d.ub ? "上がった" : "下がった"}`, `1本 ${Y(d.ub)} → ${Y(d.ua)}（コースの長さ・指名料・OP・割引）`]];
    const worst = parts.slice().sort((a, b) => d[a[0]] - d[b[0]])[0];
    h += `<h4>売上の差 ${dxSg(d.diff)}円 を3つに分けると</h4><div class="dxparts">${parts.map(([k, t, s]) => `<div class="dxp ${d[k] < 0 ? "down" : "up"}"><b>${t}</b><div class="v">${dxSg(d[k])}円</div><small>${s}</small></div>`).join("")}</div>
      ${d.diff < 0 && d[worst[0]] < 0 ? `<div class="dxsay">👉 いちばん大きいのは「<b>${worst[1]}</b>」で ${dxSg(d[worst[0]])}円 です。</div>` : d.diff >= 0 ? `<div class="dxsay">👉 去年より売上が上がっています。</div>` : ""}
      <div class="hint">売上 ＝ ${pl}人数 × 1人あたり本数 × 1本あたりの単価。3つを足すと、売上の差とぴったり同じになります。${useWork ? "" : "お茶の子の記録がない（または、お茶か欠勤かわからない日がある）月なので、人数は「1本以上ついた子」でくらべています。"}</div>`;
  }
  const sk = [...new Set(Object.keys(A.stores).concat(Object.keys(B.stores)))].map(k => ({ k, a: A.stores[k] || { cnt: 0, total: 0 }, b: B.stores[k] || { cnt: 0, total: 0 } }))
    .sort((x, y) => (x.a.total - x.b.total) - (y.a.total - y.b.total));
  h += `<h4>🏪 お店ごと（売上の差が大きく下がった順）</h4><div class="tw"><table class="t"><tr><th class="l">お店</th><th>本数</th><th>去年</th><th>売上</th><th>去年</th><th>売上の差</th></tr>
    ${sk.map(x => `<tr><td class="l">${esc(x.k)}</td><td>${x.a.cnt}</td><td>${x.b.cnt}</td><td>${yen(x.a.total)}</td><td>${yen(x.b.total)}</td><td class="${x.a.total >= x.b.total ? "up" : "down"}">${dxSg(x.a.total - x.b.total)}</td></tr>`).join("")}</table></div>`;
  const DW = "日月火水木金土";
  h += `<h4>📆 曜日ごとの1日平均の売上</h4><div class="tw"><table class="t"><tr><th class="l"></th>${[...DW].map(w => `<th>${w}</th>`).join("")}</tr>
    <tr><td class="l">${ymLabel(A.ym)}</td>${A.dowAvg.map(v => `<td>${dxV(v)}</td>`).join("")}</tr><tr><td class="l">${ymLabel(B.ym)}</td>${B.dowAvg.map(v => `<td>${dxV(v)}</td>`).join("")}</tr>
    <tr><td class="l">ちがい</td>${A.dowAvg.map((v, i) => `<td class="${v == null || B.dowAvg[i] == null ? "" : v >= B.dowAvg[i] ? "up" : "down"}">${v == null || B.dowAvg[i] == null ? "−" : dxSg(v - B.dowAvg[i])}</td>`).join("")}</tr></table></div></div>`;
  return h;
}
// 2分割の表（片方の月）
function dxSideHtml(M){
  const DW = "日月火水木金土", Y = v => v == null ? "−" : dxV(v);
  const head = `<tr><th class="l">日</th><th>出勤</th><th>稼働</th><th>本数</th><th>売上総額</th><th>店落ち</th><th>日記<br>昼/夜</th></tr>`;
  const line = x => `<tr class="${x.future ? "fut" : ""}"><td class="l ${x.w === 0 ? "sun" : x.w === 6 ? "sat" : ""}">${x.i}（${DW[x.w]}）</td>
    <td>${x.future ? "−" : x.work == null ? "−" : x.work + (x.ocha ? `<small>（茶${x.ocha}）</small>` : "") + (x.unk ? `<small title="お茶か欠勤かわからない">（?${x.unk}）</small>` : "")}</td><td>${x.future ? "−" : Y(x.act)}</td><td>${x.future ? "−" : Y(x.cnt)}</td><td>${x.future ? "−" : Y(x.total)}</td><td>${x.future ? "−" : Y(x.net)}</td>
    <td>${x.future || x.dyDay == null ? "−" : x.dyDay + "/" + x.dyNight}</td></tr>`;
  const T = M.tot;
  return `<div class="dxside"><h4>${ymLabel(M.ym)}</h4><div class="tw"><table class="t daily dxT">${head}${M.days.map(line).join("")}
    <tr class="tot"><td class="l">合計</td><td>${T.work == null ? "−" : dxV(T.work)}</td><td>${Y(T.act)}</td><td>${Y(T.cnt)}</td><td>${Y(T.total)}</td><td>${Y(T.net)}</td><td>${T.dyDay == null ? "−" : T.dyDay + "/" + T.dyNight}</td></tr></table></div>
    ${M.hasAtt ? (M.tot.unk ? `<div class="hint">?＝本数0で「お茶／欠勤」のしるしがない子（2025年1〜2月の記録簿にはその欄がない）。出勤には入れていません</div>` : "") : `<div class="hint">この月は出勤（お茶をふくむ）の記録がありません。稼働＝1本以上ついた子</div>`}${M.hasDy ? "" : `<div class="hint">写メ日記の数字は、とりはじめた日からです</div>`}</div>`;
}
function dxToggleHtml(){ return `<button type="button" class="btn btn-sm dxbtn ${DX.cmp ? "on" : ""}" onclick="dxSetCmp(${DX.cmp ? "false" : "true"})">${DX.cmp ? "✖ くらべるのをやめる" : "🆚 去年とくらべる"}</button>`; }
function dxSetCmp(on){ DX.cmp = !!on; try{ localStorage.setItem("kbDailyCmp", on ? "1" : "0"); }catch(e){} renderDaily(); }
// ふだんの表に「出勤（お茶）」「写メ日記 昼/夜」の列を足す。前の月は「本数」「売上総額」も
function dxInject(M){
  const tb = document.querySelector("#v_daily table.daily"); if(!tb) return;
  const trs = [...tb.querySelectorAll("tr")], addBefore = !M.live && M.hasRes;
  trs.forEach((tr, k) => {
    const first = tr.children[0]; if(!first) return;
    const cell = (html, th) => { const c = document.createElement(th ? "th" : "td"); c.innerHTML = html; return c; };
    if(k === 0){
      const a = [cell("出勤<small>（お茶）</small>", 1)]; if(addBefore) a.push(cell("本数", 1), cell("売上総額", 1));
      a.reverse().forEach(c => first.after(c)); tr.appendChild(cell("写メ日記<br>昼/夜", 1)); return;
    }
    const isTot = tr.classList.contains("tot"), i = parseInt(first.textContent, 10), x = isTot ? null : M.days[i - 1];
    const T = M.tot, fut = x && x.future;
    const w = isTot ? (T.work == null ? "−" : dxV(T.work) + (T.ocha ? `<small>（${T.ocha}）</small>` : "")) : (!x || fut || x.work == null ? "−" : x.work + (x.ocha ? `<small>（${x.ocha}）</small>` : ""));
    const a = [cell(w)];
    if(addBefore) a.push(cell(isTot ? dxV(T.cnt) : !x || fut ? "−" : dxV(x.cnt)), cell(isTot ? dxV(T.total) : !x || fut ? "−" : dxV(x.total)));
    a.reverse().forEach(c => first.after(c));
    tr.appendChild(cell(isTot ? (T.dyDay == null ? "−" : T.dyDay + "/" + T.dyNight) : !x || fut || x.dyDay == null ? "−" : x.dyDay + "/" + x.dyNight));
  });
}
{
  const __rd = renderDaily;
  renderDaily = function(){
    const ym0 = dailyYm || KB.bizDateOf().slice(0, 7), want = DX.cmp ? [ym0, dxYmAdd(ym0, -12)] : [ym0];
    if(want.some(ym => DX.hist[ym] === undefined || DX.diary[ym] === undefined || DX.att[ym] === undefined)){
      if(!DX.cmp) __rd.apply(this, arguments);
      else $("v_daily").innerHTML = `<div class="box">読み込み中…</div>`;
      dxEnsure(want).then(ok => { if(ok && curTab === "daily") renderDaily(); }).catch(() => {});
      return;
    }
    const r = __rd.apply(this, arguments), ym = dailyYm, sel = $("dailyYm");
    if(!ym || !sel) return r;
    if(!DX.cmp){
      sel.insertAdjacentHTML("afterend", dxToggleHtml());
      try{ dxInject(dxMonth(ym, 0)); }catch(e){ console.warn("dxInject", e); }
      return r;
    }
    const cut = dxCut(ym), A = dxMonth(ym, cut), B = dxMonth(dxYmAdd(ym, -12), cut), Afull = dxMonth(ym, 0), Bfull = dxMonth(dxYmAdd(ym, -12), 0);
    $("v_daily").innerHTML = `<div class="box"><h3>📅 日ごと：🆚 去年とくらべる
        <select id="dailyYm" onchange="dailyYm=this.value;renderDaily()" style="margin-left:8px">${sel.innerHTML}</select>${dxToggleHtml()}</h3>
      <div class="dxsplit">${dxSideHtml(Afull)}${dxSideHtml(Bfull)}</div>
      <div class="hint">出勤＝欠勤でない子（茶＝お茶）、稼働＝1本以上ついた子。写メ日記＝ヘブン（サクラ）の本数、昼＝6〜21時・夜＝21時〜朝6時</div></div>
      ${dxWhyHtml(A, B)}`;
    $("dailyYm").value = ym;
    return r;
  };
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .dxbtn{margin-left:8px;font-size:13px} .dxbtn.on{background:var(--pink);color:#fff;border-color:var(--pink)}
  .dxsplit{display:grid;grid-template-columns:1fr 1fr;gap:12px} @media (max-width:900px){ .dxsplit{grid-template-columns:1fr} }
  .dxside h4{margin:4px 0 6px;font-size:15px} .dxT td,.dxT th{padding:4px 6px;font-size:12.5px} .dxT small{color:var(--sub)}
  .dxwhy h4{margin:14px 0 6px;font-size:14.5px} .dxwhy .up{color:#1E7A3C} .dxwhy .down{color:#C0392B}
  .dxparts{display:grid;grid-template-columns:repeat(3,1fr);gap:8px} @media (max-width:700px){ .dxparts{grid-template-columns:1fr} }
  .dxp{border:2px solid var(--line);border-radius:12px;padding:8px 10px} .dxp.down{border-color:#E5486C;background:#FFF1F3} .dxp.up{border-color:#7BC896;background:#F1FBF4}
  .dxp .v{font-size:20px;font-weight:900;margin:2px 0} .dxp.down .v{color:#C0392B} .dxp.up .v{color:#1E7A3C} .dxp small{color:var(--sub)}
  .dxsay{margin:10px 0 4px;font-size:15px;background:#FFF8D6;border:2px solid #F2C94C;border-radius:10px;padding:8px 12px}
</style>`);
