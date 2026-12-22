/* ============================================================
   🔎 まとめ 第3版（プレビュー：stats_preview.html だけで動く。2026/12/22 店長「プレビュー用ページで確認したい」）
   設計書：掘り下げ分析 第2版・第3版（Claude Docs）
   ・重要な変化の自動発見：去年の同じ期間とくらべて、売上への影響が大きい順に「悪くなった」「良くなった」を出す
   ・押すと、その場で掘り下げ（全体 → 要因 → 曜日・お店… → キャスト・顧客種別・コース・媒体）。条件はつみ上げ
   ・事実（数字）と推測（〜かもしれません）を分ける。データがないところは「データなし」と書く（0 とはちがう）
   ・売上の差の分け方：出勤のべ → 稼働率 → 1人あたり本数 → 単価 の順に1つずつ置きかえる（足すと差とぴったり同じ）
   ・軸（曜日・お店・キャスト…）ごとの影響額は、その軸の中だけで合計する（ちがう軸どうしは足さない）
   ・退店した子・台帳にない子もキャスト別に入れる（状態：現役・退店済み・台帳なし・未確認）
   ・店落ち：売上 − キャスト報酬 ＋ 雑費 ＋ キャンセル料などの行 − 内勤の日払い に分ける
   データ：記録簿Excel（kb_hist_res・kb_hist_res_staff・H.cday・kb_hist_att）2025/1〜2026/9 ／ アプリ（L.res・L.days・L.pay）2026/10〜
           2024年までは予約の明細がない（売上管理の店落ちだけ）→ その月は「データなし」としてくらべない
   ============================================================ */
const IN = { mon: {}, busy: null, st: null, path: [], axis: null, focus: null, stat: null, prog: "", openAll: {} };
const IN_DW = "日月火水木金土";
const IN_BANDS = [["朝〜昼（6〜15時）", 6, 15], ["夕方（15〜19時）", 15, 19], ["夜（19〜23時）", 19, 23], ["深夜（23〜朝6時）", 23, 30]];
const IN_AX = {
  ym:     { lab: "月", day: true },
  wgrp:   { lab: "金土／日〜木", day: true },
  w:      { lab: "曜日", day: true },
  band:   { lab: "時間帯" },
  store:  { lab: "お店" },
  area:   { lab: "エリア" },
  visit:  { lab: "新規・店リピ・本指名" },
  course: { lab: "コースの長さ" },
  media:  { lab: "媒体" },
  cast:   { lab: "キャスト" },
};
const inPad = i => String(i).padStart(2, "0");
const inW = d => new Date(d + "T12:00:00Z").getUTCDay();
const inGrp = w => (w === 5 || w === 6) ? "金・土" : "日〜木";
const inMan = v => v == null ? "—" : (v > 0 ? "＋" : v < 0 ? "−" : "±") + (Math.abs(v) / 10000).toLocaleString("ja-JP", { maximumFractionDigits: 1 }) + "万円";
const inY = v => v == null ? `<span class="inna">データなし</span>` : yen(Math.round(v));
const inN = (v, k) => v == null ? `<span class="inna">データなし</span>` : (Math.round(v * (k || 1)) / (k || 1)).toLocaleString("ja-JP");
const inP = v => v == null ? `<span class="inna">データなし</span>` : (Math.round(v * 1000) / 10) + "%";
function inBand(h){
  if(h == null || isNaN(h)) return "（時間の記録なし）";
  h = ((Number(h) % 24) + 24) % 24; if(h < 6) h += 24;
  const b = IN_BANDS.find(x => h >= x[1] && h < x[2]); return b ? b[0] : "（時間の記録なし）";
}
function inHourXl(t){ t = String(t || "").normalize("NFKC").replace(/[^0-9]/g, ""); if(!t) return null; const n = Number(t); return t.length <= 2 ? n : Math.floor(n / 100); }
function inCourse(c){
  const m = String(c || "").normalize("NFKC").match(/(\d{2,3})/), v = m ? Number(m[1]) : null;
  if(!v || v < 30 || v > 600) return "（コースの長さ不明）";
  return v <= 60 ? "60分以下" : v <= 90 ? "70〜90分" : v <= 120 ? "100〜120分" : "130分以上";
}
function inMedia(m){ m = String(m || "").normalize("NFKC").trim(); return m ? m.split(/[・,、\/\s]+/)[0] : "（媒体の記録なし）"; }
const IN_VISIT = { "新": "新規", "店リ": "店リピ", "本指": "本指名", new: "新規", repeat: "店リピ", honshi: "本指名" };
function inSt(s){ s = String(s || ""); return /欠勤/.test(s) ? "欠勤" : /お茶/.test(s) ? "お茶" : /不明/.test(s) ? "不明" : "出勤"; }
const inName = n => window.kbXName ? window.kbXName(n) : n;

/* ---------- キャストの状態（現役・退店済み・台帳なし・未確認） ---------- */
async function inLoadStat(){
  const [map, casts] = await Promise.all([
    fetchAll("kb_cast_map", "xl_name,cast_id,agg_name,state,in_cast", "xl_name").catch(() => []),
    fetchAll("master_casts", "id,official_name,temp_name,shift_name,status", "id").catch(() => []),
  ]);
  const st = {}, lab = s => s === "active" || s === "new" ? "現役" : s === "left" ? "退店済み" : "そのほか（" + (s || "?") + "）";
  casts.forEach(c => { [c.official_name, c.temp_name, c.shift_name].forEach(n => { if(n && !st[n]) st[n] = lab(c.status); }); });
  const byId = {}; casts.forEach(c => { byId[c.id] = c; });
  map.forEach(r => {
    if(!r.in_cast || !r.cast_id){ st[r.agg_name || r.xl_name] = "台帳なし"; return; }
    const c = byId[r.cast_id]; if(c) st[c.official_name || c.temp_name || c.shift_name || r.xl_name] = lab(c.status);
  });
  IN.stat = st;
}
function inStatus(n){ if(/（未確認）$/.test(String(n))) return "未確認"; return (IN.stat && IN.stat[n]) || "未確認"; }
const inStCls = s => s === "現役" ? "ok" : s === "退店済み" ? "left" : s === "台帳なし" ? "none" : "unk";

/* ---------- 月ごとの数字を読む（1回読んだら覚えておく） ---------- */
function inEmpty(ym, err){ return { ym, src: "", hasRes: false, res: [], att: [], hasAtt: false, fin: {}, finKind: "", err: err || "" }; }
function inFin(M, d){ return M.fin[d] || (M.fin[d] = { sales: 0, reward: 0, zappi: 0, pay: 0, net: 0 }); }
function inDedupAtt(rows){   // 同じ日に同じ人が2行（中抜けで名前を分けていた）→ 1人にする（出勤＞お茶＞不明＞欠勤）
  const pr = { "出勤": 4, "お茶": 3, "不明": 2, "欠勤": 1 }, by = {};
  rows.forEach(x => { const k = x.d + "|" + x.cast; if(!by[k] || pr[x.st] > pr[by[k].st]) by[k] = x; });
  return Object.values(by);
}
async function inFromXl(ym){
  const a = ym + "-01", b = ym + "-" + inPad(dxLast(ym));
  const cd = (H.cday || []).filter(x => ymOf(x.d) === ym);
  const [rows, staff, att0] = await Promise.all([
    fetchAll("kb_hist_res", "d,seq,cast_name,kind,store,area,start_t,course,media,base,discount,total,zantei,zappi,xl_skip", "d", x => x.gte("d", a).lte("d", b).order("seq")),
    fetchAll("kb_hist_res_staff", "d,seq,zantei", "d", x => x.gte("d", a).lte("d", b).order("seq")).catch(() => []),
    cd.length ? Promise.resolve([]) : fetchAll("kb_hist_att", "d,cast_name,status", "d", x => x.gte("d", a).lte("d", b).order("cast_name")).catch(() => []),
  ]);
  const M = inEmpty(ym); M.src = "xl"; M.finKind = rows.length ? "full" : "";
  rows.forEach(x => {
    const d = String(x.d).slice(0, 10), f = inFin(M, d), zt = n0(x.zantei), zp = n0(x.zappi);
    f.net += zt + zp; f.zappi += zp;
    if(n0(x.base) > 0){
      const tot = /total/.test(String(x.xl_skip || "")) ? 0 : n0(x.total);
      f.sales += tot; f.reward += n0(x.total) - zt;
      M.res.push({ d, w: inW(d), raw: x.cast_name, cast: inName(x.cast_name), total: tot, visit: IN_VISIT[String(x.kind || "").trim()] || "そのほか",
        store: dxStore(x.store), area: String(x.area || "").trim() || "（エリアの記録なし）", band: inBand(inHourXl(x.start_t)), course: inCourse(x.course), media: inMedia(x.media), disc: n0(x.discount) });
    }
  });
  staff.forEach(s => { const f = inFin(M, String(s.d).slice(0, 10)); f.pay += -n0(s.zantei); f.net += n0(s.zantei); });
  M.hasRes = rows.length > 0;
  M.att = inDedupAtt(cd.length ? cd.map(x => ({ d: String(x.d).slice(0, 10), cast: x.cast_name, st: inSt(x.status) }))
                               : att0.map(x => ({ d: String(x.d).slice(0, 10), cast: inName(x.cast_name), st: inSt(x.status) })));
  M.hasAtt = M.att.length > 0;
  return M;
}
function inFromLive(ym){
  const M = inEmpty(ym); M.src = "app"; M.finKind = "full"; M.hasRes = ym <= KB.bizDateOf().slice(0, 7);
  L.res.filter(r => r.ym === ym).forEach(r => {
    const f = inFin(M, r.d); f.net += n0(r.drop);
    if(r.fee) return;   // キャンセル料の振込：本数に入れない（店落ちの「キャンセル料などの行」に入る）
    f.sales += n0(r.total); f.reward += n0(r.total) - n0(r.prov); f.zappi += n0(r.drop) - n0(r.prov);
    M.res.push({ d: r.d, w: inW(r.d), raw: r.cast, cast: r.cast, total: n0(r.total), visit: IN_VISIT[r.visit] || "そのほか", store: dxStore(r.store),
      area: r.area || "（エリアの記録なし）", band: r.hr == null ? (r.band === "深夜" ? IN_BANDS[3][0] : "（時間の記録なし）") : inBand(r.hr), course: inCourse(r.course), media: inMedia((r.media || [])[0]), disc: n0(r.disc) });
  });
  Object.entries(L.pay || {}).forEach(([d, v]) => { if(d.slice(0, 7) === ym){ const f = inFin(M, d); f.pay += n0(v); f.net -= n0(v); } });
  M.att = inDedupAtt(L.days.filter(x => ymOf(x.d) === ym).map(x => ({ d: x.d, cast: x.cast, st: inSt(x.status) })));
  M.hasAtt = M.att.length > 0;
  return M;
}
function inFromOld(ym){   // 2024年まで：売上管理の店落ちだけ（予約の明細なし）
  const M = inEmpty(ym); M.src = "old";
  (H.daily || []).filter(x => ymOf(x.d) === ym).forEach(x => { inFin(M, String(x.d).slice(0, 10)).net = n0(x.sales); });
  M.finKind = Object.keys(M.fin).length ? "net" : "";
  return M;
}
async function inEnsure(yms){
  while(IN.busy) await IN.busy;
  const need = [...new Set(yms)].filter(ym => !IN.mon[ym]);
  if(!need.length && IN.stat) return false;
  IN.busy = (async () => {
    if(!IN.stat) await inLoadStat().catch(() => { IN.stat = {}; });
    let done = 0;
    for(let i = 0; i < need.length; i += 4){   // 4か月ずつ（いっぺんに読みすぎない）
      await Promise.all(need.slice(i, i + 4).map(async ym => {
        try{ IN.mon[ym] = isLive(ym) ? inFromLive(ym) : ym < "2025-01" ? inFromOld(ym) : await inFromXl(ym); }
        catch(e){ IN.mon[ym] = inEmpty(ym, (e && e.message) || String(e)); }
        done++; IN.prog = `${done}／${need.length}か月`; const g = $("inProg"); if(g) g.textContent = IN.prog;
      }));
    }
  })();
  try{ await IN.busy; } finally { IN.busy = null; }
  return true;
}

/* ---------- 期間 → 日のならび（今年／去年）。今月はきのうまで。片方に明細がない月はくらべない ---------- */
function inDays(st){
  const cur = KB.bizDateOf(), curM = cur.slice(0, 7), cutD = Number(cur.slice(8)) - 1;
  const A = [], B = [], pairs = [], dropped = [];
  ymRange(st.from, st.to).forEach(ym => {
    if(ym > curM) return;
    const end = ym === curM ? cutD : dxLast(ym); if(end < 1) return;
    const ly = dxYmAdd(ym, -12), MA = IN.mon[ym], MB = IN.mon[ly];
    if(!MA || !MB || !MA.hasRes || !MB.hasRes){ dropped.push({ ym, ly, why: !MA || !MA.hasRes ? ym : ly }); return; }
    pairs.push({ ym, ly, end, part: end < dxLast(ym) });
    for(let i = 1; i <= end; i++){ A.push(ym + "-" + inPad(i)); if(i <= dxLast(ly)) B.push(ly + "-" + inPad(i)); }
  });
  return { A, B, pairs, dropped };
}
// 条件（上の条件＋掘り下げの道すじ）→ その側（今年 a／去年 b）のしぼりこみ
function inFilter(st, path, side){
  const all = path.slice(); if(st.store) all.unshift({ ax: "store", k: st.store });
  const ws = st.w && st.w.length ? new Set(st.w) : null;
  const rowLevel = all.some(p => !IN_AX[p.ax].day && p.ax !== "cast");
  const dayOk = d => {
    const w = inW(d); if(ws && !ws.has(w)) return false;
    return all.every(p => p.ax === "w" ? w === p.k : p.ax === "wgrp" ? inGrp(w) === p.k : p.ax === "ym" ? d.slice(0, 7) === (side === "a" ? p.k : dxYmAdd(p.k, -12)) : true);
  };
  const rowOk = r => all.every(p => IN_AX[p.ax].day || r[p.ax] === p.k);
  const castF = all.find(p => p.ax === "cast");
  return { dayOk, rowOk, attOk: x => !castF || x.cast === castF.k, rowLevel, castOnly: !!castF };
}
function inSlice(days, F){
  const P = { days: [], res: [], att: [], fin: { sales: 0, reward: 0, zappi: 0, pay: 0, net: 0 }, finOk: !F.rowLevel && !F.castOnly, finNetOnly: false,
    noAtt: new Set(), unk: 0, dow: [0, 0, 0, 0, 0, 0, 0], months: new Set() };
  const by = {};
  days.forEach(d => { if(!F.dayOk(d)) return; P.days.push(d); P.dow[inW(d)]++; (by[d.slice(0, 7)] = by[d.slice(0, 7)] || new Set()).add(d); });
  Object.entries(by).forEach(([ym, ds]) => {
    const M = IN.mon[ym]; if(!M) return; P.months.add(ym);
    M.res.forEach(r => { if(ds.has(r.d) && F.rowOk(r)) P.res.push(r); });
    if(!M.hasAtt) P.noAtt.add(ym);
    M.att.forEach(x => { if(ds.has(x.d) && F.attOk(x)){ P.att.push(x); if(x.st === "不明") P.unk++; } });
    if(M.finKind !== "full") P.finOk = false;
    ds.forEach(d => { const f = M.fin[d]; if(f) Object.keys(P.fin).forEach(k => { P.fin[k] += f[k]; }); });
  });
  if(!P.finOk) P.fin = null;
  return P;
}
function inMet(P){
  const m = { sales: 0, cnt: 0, disc: 0, nNew: 0, nRep: 0, nHon: 0, nDays: P.days.length, dow: P.dow, fin: P.fin };
  const act = new Set();
  P.res.forEach(r => { m.sales += r.total; m.cnt++; m.disc += r.disc; act.add(r.d + "|" + r.cast);
    if(r.visit === "新規") m.nNew++; else if(r.visit === "店リピ") m.nRep++; else if(r.visit === "本指名") m.nHon++; });
  m.act = act.size;
  // 不明（お茶か欠勤かわからない子）が少ない（2%まで）なら出勤で分ける。不明は出勤に入れず、画面に人数を書く（推測で決めない。12/22 店長「不明だな」）
  const attOk = !P.noAtt.size && P.months.size > 0 && P.unk <= Math.max(0, P.att.length * 0.02);   // 記録がある月なら、0人は「0」（データなしではない）
  m.unk = P.unk;
  m.attOk = attOk;
  m.work = attOk ? P.att.filter(x => x.st === "出勤" || x.st === "お茶").length : null;
  m.ocha = attOk ? P.att.filter(x => x.st === "お茶").length : null;
  m.absent = attOk ? P.att.filter(x => x.st === "欠勤").length : null;
  return m;
}
/* 売上の差を分ける：去年の数字から、左から順に1つずつ今年の数字に置きかえる（足すと差とぴったり同じ） */
function inDec(a, b, useWork){
  const F = useWork
    ? [["work", "👥 出勤のべ人数"], ["rate", "🙋 稼働率（出勤した子のうち1本以上ついた割合）"], ["per", "🎯 1人あたりの本数（1本以上ついた子）"], ["price", "💴 1本あたりの単価"]]
    : [["act", "👥 稼働のべ人数（1本以上ついた子）"], ["per", "🎯 1人あたりの本数"], ["price", "💴 1本あたりの単価"]];
  const val = (m, k) => k === "work" ? m.work : k === "rate" ? (m.work ? m.act / m.work : 0) : k === "act" ? m.act : k === "per" ? (m.act ? m.cnt / m.act : 0) : (m.cnt ? m.sales / m.cnt : 0);
  if(F.some(f => !val(a, f[0]) || !val(b, f[0]))) return null;
  const cur = F.map(f => val(b, f[0])), prod = x => x.reduce((p, v) => p * v, 1);
  let prev = prod(cur);
  const parts = F.map((f, i) => { cur[i] = val(a, f[0]); const p = prod(cur), e = p - prev; prev = p; return { k: f[0], lab: f[1], a: val(a, f[0]), b: val(b, f[0]), eff: e }; });
  const diff = a.sales - b.sales; let acc = 0;
  parts.forEach((p, i) => { p.eff = i < parts.length - 1 ? Math.round(p.eff) : diff - acc; acc += p.eff; });   // 端数は最後で合わせる
  return { parts, diff, useWork };
}
/* 店落ちの差を分ける：店落ち ＝ 売上 ×（1 − 報酬の割合）＋ 雑費 ＋ キャンセル料などの行 − 内勤の日払い */
function inNetDec(fa, fb){
  if(!fa || !fb || !fa.sales || !fb.sales) return null;
  const oth = f => f.net - (f.sales - f.reward + f.zappi - f.pay), ra = fa.reward / fa.sales, rb = fb.reward / fb.sales;
  const parts = [
    { k: "sales", lab: "💴 売上がかわった分", eff: Math.round((fa.sales - fb.sales) * (1 - rb)), a: fa.sales, b: fb.sales, fmt: "yen" },
    { k: "rate", lab: "🎀 キャスト報酬の割合がかわった分", eff: Math.round(-fa.sales * (ra - rb)), a: ra, b: rb, fmt: "pct" },
    { k: "zappi", lab: "🧾 雑費", eff: Math.round(fa.zappi - fb.zappi), a: fa.zappi, b: fb.zappi, fmt: "yen" },
    { k: "other", lab: "📎 キャンセル料・直しの行など", eff: Math.round(oth(fa) - oth(fb)), a: oth(fa), b: oth(fb), fmt: "yen" },
    { k: "pay", lab: "🧑‍💼 内勤の日払い", eff: Math.round(-(fa.pay - fb.pay)), a: fa.pay, b: fb.pay, fmt: "yen" },
  ];
  const diff = Math.round(fa.net - fb.net); let acc = 0;
  parts.forEach((p, i) => { if(i < parts.length - 1) acc += p.eff; else p.eff = diff - acc; });
  return { parts, diff };
}

/* ---------- 1つの条件で、今年・去年をつくる ---------- */
function inCtx(st, path){
  const D = inDays(st), FA = inFilter(st, path, "a"), FB = inFilter(st, path, "b");
  const PA = inSlice(D.A, FA), PB = inSlice(D.B, FB), a = inMet(PA), b = inMet(PB);
  const useWork = !FA.rowLevel && a.attOk && b.attOk && a.work > 0 && b.work > 0;
  const ctx = { st, path, D, PA, PB, a, b, useWork, rowLevel: FA.rowLevel, dec: inDec(a, b, useWork), net: inNetDec(PA.fin, PB.fin) };
  // 出勤の記録がない月があるとき：両方の年に記録がそろっている月だけでもう一度（分子と分母を同じ期間に）
  if(!useWork && !FA.rowLevel && D.pairs.length){
    const uOk = M => M.hasAtt && M.att.filter(x => x.st === "不明").length <= M.att.length * 0.02;
    const ok = D.pairs.filter(p => uOk(IN.mon[p.ym]) && uOk(IN.mon[p.ly]));
    if(ok.length){
      const sa = new Set(ok.map(p => p.ym)), sb = new Set(ok.map(p => p.ly));
      const a2 = inMet(inSlice(D.A.filter(d => sa.has(d.slice(0, 7))), FA)), b2 = inMet(inSlice(D.B.filter(d => sb.has(d.slice(0, 7))), FB));
      if(a2.attOk && b2.attOk) ctx.sub = { months: ok.map(p => p.ym), a: a2, b: b2, dec: inSens(a2, b2, inDec(a2, b2, true)) };
    }
  }
  if(useWork) inSens(a, b, ctx.dec);
  return ctx;
}
// 軸で分ける：その軸の中だけで合計すると、売上の差と同じになる
function inSplit(ctx, ax){
  const key = r => ax === "w" ? r.w : ax === "wgrp" ? inGrp(r.w) : ax === "ym" ? r.d.slice(0, 7) : r[ax];
  const g = {};
  const add = (r, side) => {
    let k = key(r); if(ax === "ym" && side === "b") k = dxYmAdd(k, 12);
    const s = g[k] || (g[k] = { k, sa: 0, sb: 0, ca: 0, cb: 0, da: new Set(), db: new Set() });
    s["s" + side] += r.total; s["c" + side]++; s["d" + side].add(r.d + "|" + r.cast);
  };
  ctx.PA.res.forEach(r => add(r, "a")); ctx.PB.res.forEach(r => add(r, "b"));
  return Object.values(g).map(s => Object.assign(s, { imp: s.sa - s.sb, acta: s.da.size, actb: s.db.size })).sort((x, y) => x.imp - y.imp);
}
const inKeyLab = (ax, k) => ax === "w" ? IN_DW[k] + "曜" : ax === "ym" ? ymLabel(k) : String(k);
// その条件で、月ごとに同じ向きか（続いているか）
function inCont(st, path, sign){
  const D = inDays(st); if(D.pairs.length < 2) return null;
  let same = 0, n = 0;
  D.pairs.forEach(p => {
    const c = inCtx(Object.assign({}, st, { from: p.ym, to: p.ym }), path);
    if(!c.a.cnt && !c.b.cnt) return;
    n++; if(Math.sign(c.a.sales - c.b.sales) === sign) same++;
  });
  return n >= 2 ? { same, n } : null;
}

/* ---------- 重要な変化を見つける ---------- */
function inFind(ctx){
  const out = [], tot = Math.abs(ctx.b.sales) || 1, D = ctx.D;
  const push = f => { f.tier = f.small || Math.abs(f.imp) < Math.max(100000, tot * 0.01) ? "参考" : "主"; out.push(f); };
  // ① 売上の差の分け方（要因）
  (ctx.dec ? ctx.dec.parts : []).forEach(p => {
    const t = p.k === "work" ? `出勤のべ人数 ${inN(p.b)}人 → ${inN(p.a)}人`
      : p.k === "rate" ? `稼働率 ${inP(p.b)} → ${inP(p.a)}（お茶率 ${inP(ctx.b.ocha / ctx.b.work)} → ${inP(ctx.a.ocha / ctx.a.work)}）`
      : p.k === "act" ? `稼働のべ人数 ${inN(p.b)}人 → ${inN(p.a)}人`
      : p.k === "per" ? `1人あたりの本数 ${inN(p.b, 100)}本 → ${inN(p.a, 100)}本` : `1本あたりの単価 ${yen(Math.round(p.b))} → ${yen(Math.round(p.a))}`;
    push({ id: "f_" + p.k, kind: "factor", ax: "要因", title: p.lab.replace(/（.*）/, ""), sub: t + (p.unsure ? "・⚠ お茶か欠勤かわからない子しだいで向きが逆になる" : ""), imp: p.eff, path: [], focus: p.k, unsure: !!p.unsure });
  });
  // ② 軸ごと（いちばん大きい2つずつ・悪い／良い）
  const axes = ["wgrp", "w", "band", "store", "visit", "course", "media", "area"].concat(D.pairs.length > 1 ? ["ym"] : []);
  axes.forEach(ax => {
    if(ctx.path.some(p => p.ax === ax) || (ax === "store" && ctx.st.store)) return;
    const segs = inSplit(ctx, ax).filter(s => !/記録なし|不明/.test(String(s.k)));
    if(ax === "area" && segs.length < 2) return;
    if(ax === "wgrp"){
      const fs = segs.find(s => s.k === "金・土"), wd = segs.find(s => s.k === "日〜木");
      if(fs && wd && Math.sign(fs.imp) !== Math.sign(wd.imp)){
        push({ id: "rel_wgrp", kind: "wgrp", ax: "曜日", title: `金土は${fs.imp < 0 ? "下がり" : "上がり"}、日〜木は${wd.imp < 0 ? "下がった" : "上がった"}`,
          sub: `金土 ${inMan(fs.imp)}／日〜木 ${inMan(wd.imp)}（逆向き）`, imp: fs.imp, path: [{ ax: "wgrp", k: "金・土" }], seg: fs, rel: true });
      }
      return;
    }
    const neg = segs.filter(s => s.imp < 0).slice(0, 2), pos = segs.filter(s => s.imp > 0).sort((x, y) => y.imp - x.imp).slice(0, 2);
    neg.concat(pos).forEach(s => {
      const per = ax === "w" ? `（${IN_DW[s.k]}曜は ${ctx.b.dow[s.k]}回 → ${ctx.a.dow[s.k]}回。1日平均 ${ctx.b.dow[s.k] ? yen(Math.round(s.sb / ctx.b.dow[s.k])) : "—"} → ${ctx.a.dow[s.k] ? yen(Math.round(s.sa / ctx.a.dow[s.k])) : "—"}）` : "";
      push({ id: ax + "_" + s.k, kind: "axis", ax: IN_AX[ax].lab, title: inKeyLab(ax, s.k), sub: `売上 ${inMan(s.sb)} → ${inMan(s.sa)}・本数 ${s.cb} → ${s.ca}${per}`,
        imp: s.imp, path: [{ ax, k: s.k }], small: Math.min(s.ca, s.cb) < 20 });
    });
  });
  // ③ キャストの入れかわり（去年だけの子・今年からの子・両方いる子。3つを足すと売上の差）
  if(!ctx.path.some(p => p.ax === "cast")){
    const ch = inChurn(ctx);
    if(ch.gone.n) push({ id: "ch_gone", kind: "churn", ax: "キャスト", title: "去年いて、今年この期間にいない子", sub: `${ch.gone.n}人（去年の売上 ${inMan(ch.gone.sb)}）。うち 退店済み ${ch.gone.left}人・台帳なし ${ch.gone.none}人`, imp: -ch.gone.sb, path: [], focus: "churn" });
    if(ch.add.n) push({ id: "ch_add", kind: "churn", ax: "キャスト", title: "今年この期間に新しくいる子", sub: `${ch.add.n}人（今年の売上 ${inMan(ch.add.sa)}）`, imp: ch.add.sa, path: [], focus: "churn" });
    const top = inSplit(ctx, "cast").filter(s => s.sa && s.sb);
    top.slice(0, 2).concat(top.slice(-2).reverse()).forEach(s => { if(s.imp) push({ id: "cast_" + s.k, kind: "axis", ax: "キャスト（両方いる子）", title: `${s.k}（${inStatus(s.k)}）`,
      sub: `売上 ${inMan(s.sb)} → ${inMan(s.sa)}・稼働した日 ${s.actb} → ${s.acta}`, imp: s.imp, path: [{ ax: "cast", k: s.k }], small: Math.min(s.ca, s.cb) < 20 }); });
  }
  // ④ 店落ち（売上と向きがちがうときは目立たせる）
  if(ctx.net){
    const n = ctx.net, opp = Math.sign(n.diff) !== Math.sign(ctx.a.sales - ctx.b.sales) && n.diff !== 0;
    push({ id: "net", kind: "net", ax: "店落ち", title: opp ? `売上は${ctx.a.sales >= ctx.b.sales ? "上がった" : "下がった"}のに、店落ちは${n.diff >= 0 ? "上がった" : "下がった"}` : "店落ち",
      sub: `店落ち ${inMan(ctx.PB.fin.net)} → ${inMan(ctx.PA.fin.net)}`, imp: n.diff, path: [], focus: "net", rel: opp });
  }
  // ⑤ 割引
  if(ctx.a.disc || ctx.b.disc) push({ id: "disc", kind: "axis", ax: "単価のうちわけ", title: "割引の合計", sub: `${yen(ctx.b.disc)} → ${yen(ctx.a.disc)}（売上からは逆の向き）`, imp: -(ctx.a.disc - ctx.b.disc), path: [], focus: "price", small: Math.abs(ctx.a.disc - ctx.b.disc) < 50000 });
  // 並べ方：影響額 ×（参考なら小さく）×（続いていれば大きく）
  out.forEach(f => {
    f.cont = f.kind === "axis" || f.kind === "wgrp" ? inCont(ctx.st, ctx.path.concat(f.path), Math.sign(f.imp)) : null;
    f.score = Math.abs(f.imp) * (f.tier === "参考" ? 0.3 : 1) * (f.cont ? 0.75 + 0.25 * f.cont.same / f.cont.n : 1);
  });
  return out.sort((x, y) => y.score - x.score);
}
function inChurn(ctx){
  const sa = {}, sb = {};
  ctx.PA.res.forEach(r => { sa[r.cast] = (sa[r.cast] || 0) + r.total; }); ctx.PB.res.forEach(r => { sb[r.cast] = (sb[r.cast] || 0) + r.total; });
  const gone = Object.keys(sb).filter(c => !(c in sa)), add = Object.keys(sa).filter(c => !(c in sb)), both = Object.keys(sa).filter(c => c in sb);
  const S = (l, o) => l.reduce((t, c) => t + o[c], 0);
  return { gone: { n: gone.length, sb: S(gone, sb), list: gone.sort((x, y) => sb[y] - sb[x]).map(c => ({ c, v: sb[c] })), left: gone.filter(c => inStatus(c) === "退店済み").length, none: gone.filter(c => inStatus(c) === "台帳なし").length },
    add: { n: add.length, sa: S(add, sa), list: add.sort((x, y) => sa[y] - sa[x]).map(c => ({ c, v: sa[c] })) },
    both: { n: both.length, diff: S(both, sa) - S(both, sb) } };
}
/* 曜日を移したか：両方いる子の「その曜日の出勤日」と「ほかの曜日の出勤日」をくらべる */
function inShift(ctx, grpKey){
  const st = Object.assign({}, ctx.st, { w: null }), base = ctx.path.filter(p => !IN_AX[p.ax].day);
  const c = inCtx(st, base), useAtt = c.a.attOk && c.b.attOk;
  const tgt = w => inGrp(w) === grpKey, per = {};
  const take = (P, side) => {
    const days = useAtt ? P.att.filter(x => x.st === "出勤" || x.st === "お茶").map(x => ({ d: x.d, cast: x.cast })) : [...new Set(P.res.map(r => r.d + "|" + r.cast))].map(s => ({ d: s.split("|")[0], cast: s.split("|")[1] }));
    days.forEach(x => { const o = per[x.cast] || (per[x.cast] = { c: x.cast, ta: 0, tb: 0, oa: 0, ob: 0, sa: 0, sb: 0 }); o[(tgt(inW(x.d)) ? "t" : "o") + side]++; });
    P.res.forEach(r => { if(tgt(r.w)){ const o = per[r.cast] || (per[r.cast] = { c: r.cast, ta: 0, tb: 0, oa: 0, ob: 0, sa: 0, sb: 0 }); o["s" + side] += r.total; } });
  };
  take(c.PA, "a"); take(c.PB, "b");
  const L_ = Object.values(per), inA = o => o.ta + o.oa > 0, inB = o => o.tb + o.ob > 0;
  const cls = { moved: [], down: [], up: [], gone: [], add: [] };
  L_.forEach(o => {
    if(inB(o) && !inA(o)) cls.gone.push(o); else if(inA(o) && !inB(o)) cls.add.push(o);
    else if(o.ta < o.tb && o.oa > o.ob) cls.moved.push(o); else if(o.ta < o.tb) cls.down.push(o); else if(o.ta > o.tb) cls.up.push(o);
  });
  Object.values(cls).forEach(l => l.sort((x, y) => (x.sa - x.sb) - (y.sa - y.sb)));
  const sum = l => l.reduce((t, o) => t + o.sa - o.sb, 0);
  return { useAtt, cls, sum, grpKey };
}

/* ---------- 推測・改善の候補・先に確かめること（事実とは分けて出す） ---------- */
function inAdvice(ctx){
  const g = [], fix = [], chk = [], keep = [], d = ctx.dec, a = ctx.a, b = ctx.b;
  if(d){
    const big = p => Math.abs(p.eff) >= Math.max(50000, Math.abs(d.diff) * 0.2);
    d.parts.forEach(p => {
      if(!big(p)) return;
      if(p.unsure){ chk.push(`「${p.lab.replace(/^\S+ /, "").replace(/（.*）/, "")}」は、お茶か欠勤かわからない子しだいで向きが逆になるので、良くなった・悪くなったとは言えません（わからない子がわかれば、はっきりします）`); return; }
      const dn = p.eff < 0;
      if(p.k === "work" || p.k === "act"){
        if(dn){ g.push(`${p.k === "work" ? "出勤" : "1本以上ついた子"}ののべ人数がへっています。退店した子や、休みが多かった子がいたのかもしれません。`);
          fix.push("その曜日・期間の出勤をふやしてもらう（出勤を促す）"); chk.push("キャスト別に、出勤日数がへった子・いなくなった子を見る（下の「キャスト別」）");
          if(p.k === "act") chk.push("この期間は出勤（お茶をふくむ）の記録がない月があるので、人数がへったのか、お茶がふえたのかはまだわかりません"); }
        else keep.push(`${p.k === "work" ? "出勤" : "稼働"}のべ人数がふえたのが効いています。出てくれる子を保つ（シフトの声かけを続ける）`);
      }
      if(p.k === "rate"){
        if(dn){ g.push("出勤しているのにお客さんがつかない日（お茶）がふえています。集客が足りていないのかもしれません。");
          fix.push("集客（媒体・写メ日記・上位表示）の見直し"); chk.push("新規の数・媒体別の本数（下の「新規・店リピ・本指名」「媒体」）"); chk.push("写メ日記の本数（📅 日ごと）"); }
        else keep.push("お茶がへって、出た子にお客さんがつくようになっています。いまの集客のやり方を続ける");
      }
      if(p.k === "per"){
        if(dn){ g.push("1人の子につくお客さんの数がへっています。お客さんの数がへったか、出勤がお客さんより多かったのかもしれません。");
          fix.push("集客の見直し"); chk.push("新規・本指名の数（下の「新規・店リピ・本指名」）"); }
        else keep.push("1人あたりの本数がふえています。どの子でふえたか（キャスト別）を見て、ほかの子にも同じやり方が使えるか確かめる");
      }
      if(p.k === "price"){
        if(dn){ g.push("1本あたりの単価が下がっています。短いコースがふえたか、割引がふえたのかもしれません。");
          fix.push("コース構成・割引の見直し"); chk.push("コースの長さ別・割引の合計（下の「コースの長さ」）"); }
        else keep.push("単価が上がっています。長いコース・オプションのすすめ方を続ける");
      }
    });
  }
  if(b.nNew && a.nNew < b.nNew * 0.9){ g.push(`新規が ${b.nNew}本 → ${a.nNew}本 にへっています。`); fix.push("広告・媒体の見直し"); chk.push("媒体別の本数（下の「媒体」）"); }
  if(b.nHon && a.nHon < b.nHon * 0.9){ g.push(`本指名が ${b.nHon}本 → ${a.nHon}本 にへっています。`); fix.push("リピートの状況を確認（本指名がへった子）"); chk.push("キャスト別の本指名"); }
  if(b.nNew && a.nNew > b.nNew * 1.1) keep.push(`新規が ${b.nNew}本 → ${a.nNew}本 にふえています。どの媒体でふえたか見て、続ける`);
  if(!ctx.path.some(p => p.ax === "cast")){
    const ch = inChurn(ctx);
    if(ch.gone.sb > Math.max(300000, Math.abs(b.sales) * 0.05)){ g.push(`去年いて今年いない子の分だけで ${inMan(-ch.gone.sb)} です。`); fix.push("人の補充・ほかの子を育てる（人材不足への対応）"); }
  }
  const sh = ctx.rel && ctx.rel.shift;
  if(sh && sh.cls.moved.length && sh.sum(sh.cls.moved) < 0){ fix.push("出勤曜日の相談（金土にも出てもらえるか）"); }
  if(ctx.net && ctx.net.diff < 0 && a.sales >= b.sales){ const r = ctx.net.parts.find(p => p.k === "rate"); if(r && r.eff < 0){ g.push("売上はふえたのに、キャスト報酬の割合が上がって店落ちがへっています。バックの高いコース・オプションがふえたのかもしれません。"); chk.push("💴 店落ち の内訳（報酬・雑費・日払い）"); } }
  return { g: [...new Set(g)], fix: [...new Set(fix)], chk: [...new Set(chk)], keep: [...new Set(keep)] };
}

/* ============================================================
   画面
   ============================================================ */
function inStNow(){
  if(!IN.st){ const r = range(); IN.st = { from: r.from, to: r.to, w: null, store: "" }; }   // はじめて開いたときは上の期間を引きつぐ
  return IN.st;
}
function inNeed(st){ const ms = ymRange(st.from, st.to).filter(ym => ym <= KB.bizDateOf().slice(0, 7)); return ms.concat(ms.map(ym => dxYmAdd(ym, -12))); }
function renderSummary(){
  const box = $("v_summary"); if(!box) return;
  const st = inStNow(), need = inNeed(st);
  if(need.some(ym => !IN.mon[ym]) || !IN.stat){
    box.innerHTML = `<div class="box">数字を読みこみ中…（<span id="inProg">${IN.prog || "はじめ"}</span>）<div class="hint">1年分なら、はじめの1回だけ少し時間がかかります。2回目からはすぐ出ます。</div></div>`;
    inEnsure(need).then(() => { if(curTab === "summary") renderSummary(); }).catch(e => { box.innerHTML = `<div class="box">読みこめませんでした：${esc((e && e.message) || e)}</div>`; });
    return;
  }
  const ctx = inCtx(st, []);
  box.innerHTML = inCondHtml(st, ctx) + inTopHtml(ctx) + `<div id="inDrill"></div>`;
  if(IN.focus != null || IN.path.length) inDrillRender();
}
function inCondHtml(st, ctx){
  const now = KB.bizDateOf().slice(0, 7), opts = ymRange("2025-01", now).reverse(), D = ctx.D;
  const sel = (id, v) => `<select id="${id}" onchange="inSetSt()">${opts.map(o => `<option value="${o}"${o === v ? " selected" : ""}>${ymLabel(o)}</option>`).join("")}</select>`;
  const ws = st.w || [], stores = [...new Set(Object.values(IN.mon).flatMap(M => M.res.map(r => r.store)))].sort();
  const last = D.pairs[D.pairs.length - 1], first = D.pairs[0];
  const perTxt = p => p ? `${ymLabel(first[p])}1日〜${ymLabel(last[p])}${last.end}日` : "—";
  return `<div class="box inCond"><div class="inRow"><b>📌 条件</b>
      期間 ${sel("inFrom", st.from)}〜${sel("inTo", st.to)}
      <span class="inWs">${[1, 2, 3, 4, 5, 6, 0].map(w => `<button type="button" class="${ws.includes(w) ? "on" : ""}" onclick="inToggleW(${w})">${IN_DW[w]}</button>`).join("")}</span>
      <select id="inStore" onchange="inSetSt()"><option value="">お店：全部</option>${stores.map(s => `<option${s === st.store ? " selected" : ""}>${esc(s)}</option>`).join("")}</select>
      <button type="button" class="btn btn-sm" onclick="inFromTop()">↩ 上の期間にもどす</button></div>
    <div class="inChips">いま見ている条件：<span>今年 ${first ? perTxt("ym") : "—"}</span><span>くらべる相手：去年 ${first ? perTxt("ly") : "—"}</span>
      <span>曜日：${ws.length ? [1, 2, 3, 4, 5, 6, 0].filter(w => ws.includes(w)).map(w => IN_DW[w]).join("・") : "全部"}</span><span>お店：${esc(st.store || "全部")}</span>
      ${last && last.part ? `<span class="inWarn">${ymLabel(last.ym)}は途中なので、どちらも${last.end}日（きのう）まで</span>` : ""}</div>
    ${D.dropped.length ? `<div class="hint inna">予約の明細がない月はくらべていません（0円ではなく「データなし」）：${D.dropped.map(x => ymLabel(x.why)).join("、")}</div>` : ""}
    <div class="hint">数字の出どころ：2026年10月まではExcel（10月はアプリの表に取りこんだもの）、11月からはアプリで入力した記録。</div></div>`;
}
function inSetSt(){
  const st = inStNow(); let a = $("inFrom").value, b = $("inTo").value; if(a > b) [a, b] = [b, a];
  Object.assign(st, { from: a, to: b, store: $("inStore").value }); IN.path = []; IN.focus = null; IN.axis = null; renderSummary();
}
function inToggleW(w){ const st = inStNow(), s = new Set(st.w || []); s.has(w) ? s.delete(w) : s.add(w); st.w = s.size ? [...s] : null; IN.path = []; IN.focus = null; IN.axis = null; renderSummary(); }
function inFromTop(){ IN.st = null; IN.path = []; IN.focus = null; IN.axis = null; renderSummary(); }

function inCardsHtml(ctx){
  const a = ctx.a, b = ctx.b, Y = v => v == null ? "データなし" : yen(Math.round(v)), N = v => v == null ? "データなし" : dxV(v);
  const card = (icon, lab, x, y, fmt, note) => {
    const df = x == null || y == null ? null : x - y, pc = x == null || !y ? null : Math.round((x / y - 1) * 1000) / 10;
    return `<div class="smc ${df == null ? "" : df >= 0 ? "up" : "down"}"><div class="sml">${icon} ${lab}</div><div class="smv">${fmt(x)}</div>
      <div class="sms">去年 ${fmt(y)}</div><div class="smd">${df == null ? "くらべられません" : `${dxSg(df)}${pc == null ? "" : `（${pc >= 0 ? "▲" : "▼"}${Math.abs(pc)}%）`}`}</div>${note ? `<small>${note}</small>` : ""}</div>`;
  };
  return `<div class="smgrid">${card("💴", "売上総額", a.sales, b.sales, Y)}${card("🎯", "本数", a.cnt, b.cnt, N)}
    ${card("🏪", "店落ち", ctx.PA.fin && ctx.PA.fin.net, ctx.PB.fin && ctx.PB.fin.net, Y, ctx.PA.fin ? "" : "お店・キャストでしぼると出せません")}
    ${ctx.useWork ? card("👥", "出勤のべ人数", a.work, b.work, N, "欠勤はふくまない（お茶はふくむ）" + (a.unk || b.unk ? `。お茶か欠勤かわからない子（今年 ${a.unk}・去年 ${b.unk}）は入れていません` : "")) : card("👥", "稼働のべ人数", a.act, b.act, N, "1本以上ついた子（出勤の記録がない月があるため）")}</div>`;
}
/* 不明の子（お茶か欠勤かわからない）を「全部お茶」「全部欠勤」にしても、向き・いちばん大きい要因が変わらないか（12/22 店長）
   今年・去年それぞれ お茶／欠勤 の4とおりでためす。向きが変わる項目は unsure（良くなった・悪くなったと言わない） */
function inSens(a, b, dec){
  if(!dec || !dec.useWork || (!a.unk && !b.unk)) return dec;
  const as = x => Object.assign({}, x, { work: x.work + x.unk, ocha: x.ocha + x.unk });
  const decs = [[a, b], [as(a), b], [a, as(b)], [as(a), as(b)]].map(([x, y]) => inDec(x, y, true));
  if(decs.some(d => !d)) return dec;
  const main = d => d.parts.slice().sort((x, y) => Math.abs(y.eff) - Math.abs(x.eff))[0].k;
  const opp = l => l.some(v => v > 0) && l.some(v => v < 0);   // プラスとマイナスの両方が出たら「逆になる」（0 は逆ではない）
  const flip = dec.parts.filter(p => opp(decs.map(d => d.parts.find(q => q.k === p.k).eff)));
  flip.forEach(p => { p.unsure = true; });
  const rate = x => x.work ? x.ocha / x.work : 0;
  const ochaFlip = opp([[a, b], [as(a), b], [a, as(b)], [as(a), as(b)]].map(([x, y]) => rate(x) - rate(y)));
  dec.sens = { unkA: a.unk, unkB: b.unk, flip: flip.map(p => p.lab.replace(/^\S+ /, "").replace(/（.*）/, "")), mainChange: new Set(decs.map(main)).size > 1, ochaFlip,
    range: dec.parts.map(p => ({ k: p.k, lo: Math.min(...decs.map(d => d.parts.find(q => q.k === p.k).eff)), hi: Math.max(...decs.map(d => d.parts.find(q => q.k === p.k).eff)) })) };
  return dec;
}
function inSensHtml(dec){
  const s = dec && dec.sens; if(!s) return "";
  const bad = s.flip.length || s.mainChange || s.ochaFlip;
  return `<div class="${bad ? "inRel inUnsure" : "hint"}">${bad ? "⚠ " : ""}お茶か欠勤かわからない子（今年 ${s.unkA}・去年 ${s.unkB}）を「全部お茶」「全部欠勤」にしてためしました：
    ${bad ? `<b>${[s.flip.length ? `「${s.flip.join("」「")}」は増えたか減ったかが逆になることがあります` : "", s.mainChange ? "いちばん大きい要因が入れかわることがあります" : "", s.ochaFlip ? "お茶率が上がったか下がったかが逆になることがあります" : ""].filter(Boolean).join("。")}。</b>この項目は、良くなった・悪くなったとは言えません。`
      : "増えた・減ったの向きも、いちばん大きい要因も変わりません。"}
    <small>（影響額のはば：${s.range.map(r => `${dec.parts.find(p => p.k === r.k).lab.replace(/^\S+ /, "").replace(/（.*）/, "")} ${dxSg(r.lo)}〜${dxSg(r.hi)}円`).join("、")}）</small></div>`;
}
function inDecHtml(dec, title){
  if(!dec) return `<div class="hint inna">どちらかの年が0（またはデータなし）なので、差を分けられません。売上・本数・単価は上の数字で確かめられます。</div>`;
  const fv = p => p.k === "rate" ? `${inP(p.b)} → ${inP(p.a)}` : p.k === "price" ? `${yen(Math.round(p.b))} → ${yen(Math.round(p.a))}` : p.k === "per" ? `${inN(p.b, 100)}本 → ${inN(p.a, 100)}本` : `${inN(p.b)}人 → ${inN(p.a)}人`;
  return `<h4>${title || `売上の差 ${dxSg(dec.diff)}円 を${dec.parts.length}つに分けると`}</h4>
    <div class="dxparts inParts${dec.parts.length}">${dec.parts.map(p => `<div class="dxp ${p.unsure ? "unsure" : p.eff < 0 ? "down" : "up"}"><b>${p.lab}</b><div class="v">${dxSg(p.eff)}円</div><small>${fv(p)}${p.unsure ? "<br>⚠ わからない子しだいで向きが逆になります" : ""}</small></div>`).join("")}</div>${inSensHtml(dec)}
    <details class="inWhy"><summary>🧮 この金額の出し方（根拠）</summary><div class="hint">
      売上 ＝ ${dec.parts.map(p => p.lab.replace(/^\S+ /, "").replace(/（.*）/, "")).join(" × ")}。<br>
      去年の数字から、<b>左から順に1つずつ</b>今年の数字に置きかえて、そのたびにかわった売上を その項目の影響にしています（順番：${dec.parts.map(p => p.lab.replace(/^\S+ /, "").replace(/（.*）/, "")).join(" → ")}）。<br>
      ${dec.parts.map((p, i) => `${i + 1}. ${p.lab.replace(/^\S+ /, "").replace(/（.*）/, "")}：${dxSg(p.eff)}円`).join("<br>")}<br>
      合計 ${dxSg(dec.parts.reduce((t, p) => t + p.eff, 0))}円 ＝ 売上の差 ${dxSg(dec.diff)}円（端数は最後の項目で合わせています）。順番を入れかえると1つずつの金額は少しかわりますが、合計はいつも同じです。</div></details>`;
}
function inTopHtml(ctx){
  if(!ctx.D.pairs.length) return `<div class="box"><div class="hint inna">この期間は、今年と去年の両方に予約の明細がある月がないので、くらべられません。</div></div>`;
  const fs = inFind(ctx); IN.finds = fs;
  const neg = fs.filter(f => f.imp < 0 && !f.unsure), pos = fs.filter(f => f.imp > 0 && !f.unsure), uns = fs.filter(f => f.unsure);
  const item = f => `<button type="button" class="inF ${f.imp < 0 ? "down" : "up"} ${f.tier === "参考" ? "ref" : ""} ${f.rel ? "rel" : ""}" onclick="inOpenF('${esc(f.id)}')">
      <span class="inAx">${esc(f.ax)}</span><b>${esc(f.title)}</b><span class="inImp">${inMan(f.imp)}</span>
      <small>${f.sub}${f.cont ? `・${f.cont.n}か月中${f.cont.same}か月で同じ向き${f.cont.same / f.cont.n >= 0.7 ? "（続いている）" : ""}` : ""}${f.tier === "参考" ? "・件数か金額が小さいので参考" : ""}</small></button>`;
  const list = (l, key) => { const main = l.filter(f => f.tier === "主"), ref = l.filter(f => f.tier === "参考"), show = IN.openAll[key] ? main : main.slice(0, 6);
    return show.map(item).join("") + (main.length > 6 ? `<button type="button" class="btn btn-sm" onclick="IN.openAll['${key}']=!IN.openAll['${key}'];renderSummary()">${IN.openAll[key] ? "たたむ" : `ほか ${main.length - 6}件も見る`}</button>` : "")
      + (ref.length ? `<details class="inRef"><summary>参考（件数か金額が小さいもの） ${ref.length}件</summary>${ref.map(item).join("")}</details>` : "")
      || `<div class="hint">ありません</div>`; };
  const rel = inRelHtml(ctx);
  return `<div class="box smbox"><h3>📊 まとめ：今年と去年の同じ期間</h3>${inCardsHtml(ctx)}
    ${inDecHtml(ctx.dec)}${ctx.sub ? inDecHtml(ctx.sub.dec, `参考：出勤の記録が両方の年にそろっている月（${ctx.sub.months.map(ymLabel).join("・")}）だけでくらべると`) : ""}
    ${inDowBarsHtml(ctx)}</div>
  ${rel}
  <div class="box"><h3>🔍 今年の重要な変化（売上への影響が大きい順）</h3>
    <div class="hint">押すと、その場で掘り下げます。<b>ちがう見方（要因・曜日・お店・キャスト…）の金額は、同じ売上を別の角度から分けたものなので、足し算しません。</b>同じ見方の中だけで合計すると、売上の差と同じになります。</div>
    <div class="inCols"><div><h4 class="down">⬇ 悪くなったこと</h4>${list(neg, "neg")}</div><div><h4 class="up">⬆ 良くなったこと</h4>${list(pos, "pos")}</div></div>${uns.length ? `<h4>⚖ どちらとも言えないこと（お茶か欠勤かわからない子しだいで向きが逆になる）</h4>${uns.map(item).join("")}` : ""}</div>`;
}
function inDowBarsHtml(ctx){
  const segs = inSplit(ctx, "w"); if(!segs.length) return "";
  const mx = Math.max(1, ...segs.map(s => Math.abs(s.imp)));
  const row = w => { const s = segs.find(x => x.k === w) || { imp: 0, sa: 0, sb: 0 }, pc = Math.abs(s.imp) / mx * 50;
    return `<div class="inBar" onclick="inGo([{ax:'w',k:${w}}])" title="押すと掘り下げ"><span class="l ${w === 0 ? "sun" : w === 6 ? "sat" : ""}">${IN_DW[w]}</span>
      <span class="track"><i class="${s.imp < 0 ? "down" : "up"}" style="${s.imp < 0 ? `right:50%;width:${pc}%` : `left:50%;width:${pc}%`}"></i></span>
      <span class="v ${s.imp < 0 ? "down" : "up"}">${inMan(s.imp)}</span><small>${ctx.b.dow[w]}回→${ctx.a.dow[w]}回</small></div>`; };
  return `<h4>📆 曜日ごとの売上の差（押すと掘り下げ）</h4><div class="inBars">${[1, 2, 3, 4, 5, 6, 0].map(row).join("")}</div>
    <div class="hint">「○回→○回」＝ 去年と今年で、その曜日が何回あったか（回数がちがうと、それだけで差が出ます。掘り下げると1日平均も出ます）</div>`;
}
// ② 関連づけ：金土と日〜木が逆向き → 同じ子が曜日を移したか
function inRelHtml(ctx){
  const out = [], segs = inSplit(ctx, "wgrp"), fs = segs.find(s => s.k === "金・土"), wd = segs.find(s => s.k === "日〜木");
  if(fs && wd && Math.sign(fs.imp) !== Math.sign(wd.imp)){
    const down = fs.imp < 0 ? "金・土" : "日〜木", sh = inShift(ctx, down); ctx.rel = { shift: sh };
    out.push(inShiftHtml(sh, `${down === "金・土" ? "金土が下がって、日〜木が上がっている" : "日〜木が下がって、金土が上がっている"} → 同じ子が曜日を移したか`));
  }
  if(ctx.net && Math.sign(ctx.net.diff) !== Math.sign(ctx.a.sales - ctx.b.sales) && ctx.net.diff) out.push(`<div class="inRel"><b>💡 売上と店落ちが逆向き</b>：売上 ${inMan(ctx.a.sales - ctx.b.sales)}、店落ち ${inMan(ctx.net.diff)}。<a href="javascript:void 0" onclick="inOpenF('net')">店落ちの内訳を見る</a></div>`);
  if(ctx.dec && ctx.useWork){ const w = ctx.dec.parts.find(p => p.k === "work"), r = ctx.dec.parts.find(p => p.k === "rate");
    if(w && r && w.eff >= 0 && r.eff < 0) out.push(`<div class="inRel"><b>💡 人はいるのに、お茶がふえている</b>：出勤のべ ${inN(w.b)}人→${inN(w.a)}人、お茶率 ${inP(ctx.b.ocha / ctx.b.work)}→${inP(ctx.a.ocha / ctx.a.work)}。新規 ${ctx.b.nNew}本→${ctx.a.nNew}本。<span class="inGuess">集客が足りていないのかもしれません（推測）</span></div>`); }
  return out.length ? `<div class="box"><h3>🔗 いっしょに起きている変化</h3>${out.join("")}</div>` : "";
}
function inShiftHtml(sh, title){
  const C = sh.cls, k = sh.grpKey, row = (lab, l, note) => l.length ? `<tr><td class="l">${lab}<br><small>${note}</small></td><td>${l.length}人</td><td class="${sh.sum(l) < 0 ? "down" : "up"}">${inMan(sh.sum(l))}</td>
      <td class="l"><small>${l.slice(0, 6).map(o => `${esc(o.c)}<span class="inSt ${inStCls(inStatus(o.c))}">${inStatus(o.c)}</span>（${k} ${o.tb}→${o.ta}日・ほか ${o.ob}→${o.oa}日）`).join("、")}${l.length > 6 ? ` ほか${l.length - 6}人` : ""}</small></td></tr>` : "";
  return `<div class="inRel"><b>🔗 ${title}</b>
    <div class="tw"><table class="t inT"><tr><th class="l">分け方（事実）</th><th>人数</th><th>${k}の売上の差</th><th class="l">おもな子</th></tr>
      ${row(`${k}がへって、ほかの曜日がふえた子`, C.moved, "曜日を移した")}${row(`${k}がへった子（ほかもへった）`, C.down, "出勤そのものがへった")}
      ${row(`${k}がふえた子`, C.up, "")}${row("去年だけいた子", C.gone, "退店・休みなど")}${row("今年からの子", C.add, "")}</table></div>
    <div class="hint">日数は${sh.useAtt ? "出勤した日（お茶をふくむ）" : "1本以上ついた日（この期間は出勤の記録がない月があるため）"}で数えています。</div>
    ${C.moved.length ? `<div class="inGuess">推測：${C.moved.length}人が ${k} から別の曜日に移っています。その子たちの${k}の売上の差は ${inMan(sh.sum(C.moved))}。本人の都合なのか、お店の声かけで変わったのかは、まだ確かめていません。</div>` : `<div class="inGuess">曜日を移した子は見つかりませんでした。${k}の差は、出勤そのものの増減や、入れかわりによるものです。</div>`}</div>`;
}

/* ---------- 掘り下げ ---------- */
function inOpenF(id){
  const f = (IN.finds || []).find(x => x.id === id); if(!f) return;
  IN.path = f.path.slice(); IN.focus = f.focus || null; IN.axis = f.kind === "wgrp" ? "cast" : f.focus === "churn" ? "cast" : null;
  inDrillRender(true);
}
function inGo(path){ IN.path = path; IN.focus = null; IN.axis = null; inDrillRender(true); }
function inPush(ax, k){ IN.path = IN.path.concat([{ ax, k }]); IN.focus = null; IN.axis = null; inDrillRender(true); }
function inCut(n){ IN.path = IN.path.slice(0, n); IN.focus = null; IN.axis = null; if(!n && !IN.focus) { IN.axis = null; } inDrillRender(true); }
function inAxis(ax){ IN.axis = IN.axis === ax ? null : ax; inDrillRender(); const e = $("inSub"); if(e && IN.axis) e.scrollIntoView({ block: "nearest" }); }
function inClose(){ IN.path = []; IN.focus = null; IN.axis = null; const e = $("inDrill"); if(e) e.innerHTML = ""; }
function inDrillRender(scroll){
  const el = $("inDrill"); if(!el) return;
  const st = inStNow(), ctx = inCtx(st, IN.path), a = ctx.a, b = ctx.b;
  if(ctx.useWork || ctx.path.some(p => p.ax === "wgrp")){ const g = ctx.path.find(p => p.ax === "wgrp"); if(g) ctx.rel = { shift: inShift(ctx, g.k) }; }
  const crumbs = [`<a href="javascript:void 0" onclick="inCut(0)">全体</a>`].concat(IN.path.map((p, i) => `<a href="javascript:void 0" onclick="inCut(${i + 1})">${esc(IN_AX[p.ax].lab)}：${esc(inKeyLab(p.ax, p.k))}${p.ax === "cast" ? `<span class="inSt ${inStCls(inStatus(p.k))}">${inStatus(p.k)}</span>` : ""}</a>`));
  const row = (lab, x, y, fmt, sign) => { const df = x == null || y == null ? null : x - y;
    return `<tr><td class="l">${lab}</td><td>${fmt(x)}</td><td>${fmt(y)}</td><td class="${df == null ? "" : (df >= 0) === (sign !== -1) ? "up" : "down"}">${df == null ? "—" : fmt === inP ? (df >= 0 ? "＋" : "−") + Math.abs(Math.round(df * 1000) / 10) + "ポイント" : dxSg(df)}</td></tr>`; };
  const Yr = v => v == null ? inY(null) : yen(Math.round(v)), Nr = v => inN(v), N2 = v => inN(v, 100);
  const avg = (s, n) => n ? s / n : null;
  let h = `<div class="box inDrillBox"><div class="inCrumb">🔎 掘り下げ：${crumbs.join(" › ")}<button type="button" class="btn btn-sm" style="margin-left:auto" onclick="inClose()">✖ とじる</button></div>`;
  // 1. 事実
  h += `<h4>① 事実（数字）</h4><div class="tw"><table class="t inT"><tr><th class="l"></th><th>今年</th><th>去年</th><th>ちがい</th></tr>
    ${row("売上総額", a.sales, b.sales, Yr)}${row("本数", a.cnt, b.cnt, Nr)}
    ${ctx.useWork ? row("出勤のべ人数（お茶をふくむ）", a.work, b.work, Nr) + row("└ お茶（のべ）", a.ocha, b.ocha, Nr, -1) + row("お茶率", avg(a.ocha, a.work), avg(b.ocha, b.work), inP, -1) + row("稼働率", avg(a.act, a.work), avg(b.act, b.work), inP) : ""}
    ${row("稼働のべ人数（1本以上ついた子）", a.act, b.act, Nr)}${row("1人あたりの本数", avg(a.cnt, a.act), avg(b.cnt, b.act), N2)}${row("1本あたりの単価", avg(a.sales, a.cnt), avg(b.sales, b.cnt), Yr)}
    ${row("日数（この条件の日）", a.nDays, b.nDays, Nr)}${row("1日平均の売上", avg(a.sales, a.nDays), avg(b.sales, b.nDays), Yr)}
    ${row("新規", a.nNew, b.nNew, Nr)}${row("店リピ", a.nRep, b.nRep, Nr)}${row("本指名", a.nHon, b.nHon, Nr)}${row("割引の合計", a.disc, b.disc, Yr, -1)}
    ${ctx.PA.fin && ctx.PB.fin ? row("店落ち", ctx.PA.fin.net, ctx.PB.fin.net, Yr) : `<tr><td class="l">店落ち</td><td colspan="3" class="inna">お店・時間帯・キャストなどでしぼったときは出せません（内勤の日払い・雑費は日ごとにしかないため）</td></tr>`}
    </table></div>`;
  if(ctx.path.some(p => p.ax === "w")){ const w = ctx.path.find(p => p.ax === "w").k; h += `<div class="hint">${IN_DW[w]}曜は 去年 ${b.dow[w]}回・今年 ${a.dow[w]}回 ありました。回数がちがう分は「1日平均の売上」で見てください。</div>`; }
  if(!ctx.useWork) h += `<div class="hint">${!ctx.rowLevel && a.attOk && b.attOk ? "今年か去年の出勤が0人なので、出勤では分けられません。" : ctx.rowLevel ?"お店・時間帯などでしぼっているので、出勤（お茶）はお店ごとに分けられません。人数は「1本以上ついた子」で数えています。" : !ctx.PA.noAtt.size && !ctx.PB.noAtt.size ? `この条件では、お茶か欠勤かわからない子が多い（2%より多い：今年 ${a.unk}・去年 ${b.unk}）ので、出勤・お茶率では分けません。人数は「1本以上ついた子」で数えています。` : "この期間は出勤（お茶）の記録がない月があるので、人数は「1本以上ついた子」で数えています。"}売上・本数・単価・新規などは、そのまま確かめられます。</div>`;
  // 2. 分け方
  if(IN.focus === "net" && ctx.net){
    const n = ctx.net, fv = p => p.fmt === "pct" ? `${inP(p.b)} → ${inP(p.a)}` : `${yen(Math.round(p.b))} → ${yen(Math.round(p.a))}`;
    h += `<h4>② 店落ちの差 ${dxSg(n.diff)}円 を分けると</h4><div class="dxparts inParts5">${n.parts.map(p => `<div class="dxp ${p.eff < 0 ? "down" : "up"}"><b>${p.lab}</b><div class="v">${dxSg(p.eff)}円</div><small>${fv(p)}</small></div>`).join("")}</div>
      <details class="inWhy" open><summary>🧮 この金額の出し方（根拠）</summary><div class="hint">店落ち ＝ 売上 ×（1 − キャスト報酬の割合）＋ 雑費 ＋ キャンセル料・直しの行など − 内勤の日払い。<br>
      売上の分 ＝（今年の売上 − 去年の売上）×（1 − 去年の報酬の割合）、報酬の割合の分 ＝ −今年の売上 ×（今年の割合 − 去年の割合）。5つを足すと店落ちの差と同じです（端数は最後で合わせています）。<br>
      「キャンセル料・直しの行など」＝ 予約の本数に入らない行（キャンセル料・カード清算・マイナス直しなど）の暫定的な残額。</div></details>`;
  } else h += inDecHtml(ctx.dec, ctx.dec ? `② 売上の差 ${dxSg(ctx.dec.diff)}円 を${ctx.dec.parts.length}つに分けると` : "");
  if(ctx.sub && !ctx.path.length) h += inDecHtml(ctx.sub.dec, `参考：出勤の記録がそろっている月（${ctx.sub.months.map(ymLabel).join("・")}）だけでくらべると`);
  // 3. 関連
  if(ctx.rel && ctx.rel.shift) h += `<h4>③ いっしょに起きている変化</h4>` + inShiftHtml(ctx.rel.shift, `${ctx.rel.shift.grpKey}：同じ子が曜日を移したか`);
  if(IN.focus === "churn" || (!ctx.path.length && IN.axis === "cast")){ const ch = inChurn(ctx);
    h += `<h4>③ キャストの入れかわり（3つを足すと売上の差 ${dxSg(a.sales - b.sales)}円）</h4><div class="tw"><table class="t inT"><tr><th class="l"></th><th>人数</th><th>売上の差への影響</th><th class="l">おもな子</th></tr>
      <tr><td class="l">去年だけいた子</td><td>${ch.gone.n}</td><td class="down">${dxSg(-ch.gone.sb)}</td><td class="l"><small>${ch.gone.list.slice(0, 8).map(o => `${esc(o.c)}<span class="inSt ${inStCls(inStatus(o.c))}">${inStatus(o.c)}</span>${inMan(o.v).replace("＋", "")}`).join("、")}</small></td></tr>
      <tr><td class="l">今年からの子</td><td>${ch.add.n}</td><td class="up">${dxSg(ch.add.sa)}</td><td class="l"><small>${ch.add.list.slice(0, 8).map(o => `${esc(o.c)}<span class="inSt ${inStCls(inStatus(o.c))}">${inStatus(o.c)}</span>`).join("、")}</small></td></tr>
      <tr><td class="l">両方いる子の増減</td><td>${ch.both.n}</td><td class="${ch.both.diff < 0 ? "down" : "up"}">${dxSg(ch.both.diff)}</td><td></td></tr></table></div>`; }
  // 4. 推測・改善
  const ad = inAdvice(ctx);
  h += `<h4>④ 考えられること・改善の候補</h4><div class="inAdv">
    ${ad.g.length ? `<div><b>考えられる原因（推測・まだ確かめていません）</b><ul>${ad.g.map(x => `<li>${x}</li>`).join("")}</ul></div>` : ""}
    ${ad.fix.length ? `<div><b>改善の候補</b>（原因がはっきりしてから決めてください）<ul>${ad.fix.map(x => `<li>${x}</li>`).join("")}</ul></div>` : ""}
    ${ad.chk.length ? `<div><b>先に確かめること</b><ul>${ad.chk.map(x => `<li>${x}</li>`).join("")}</ul></div>` : ""}
    ${ad.keep.length ? `<div><b>良かったこと・続けること</b><ul>${ad.keep.map(x => `<li>${x}</li>`).join("")}</ul><div class="hint">ほかの曜日・お店でも同じやり方が使えるか、下の「お店別」「曜日別」で確かめられます。</div></div>` : ""}
    ${!ad.g.length && !ad.fix.length && !ad.keep.length ? `<div class="hint">大きな変化はありません。</div>` : ""}</div>`;
  // 5. 次の質問
  const used = new Set(IN.path.map(p => p.ax)); if(st.store) used.add("store");
  const Q = [["cast", "だれで？（キャスト別）"], ["w", "どの曜日で？"], ["band", "どの時間帯で？"], ["store", "どのお店で？"], ["visit", "新規・本指名は？"], ["course", "コースの長さは？"], ["media", "どの媒体で？"], ["area", "どのエリアで？"], ["ym", "どの月で？"]]
    .filter(([ax]) => !used.has(ax) && !(ax === "w" && used.has("wgrp") && false) && !(ax === "ym" && ctx.D.pairs.length < 2));
  h += `<h4>⑤ この変化をさらに分析する</h4><div class="inQs">${Q.map(([ax, t]) => `<button type="button" class="btn btn-sm ${IN.axis === ax ? "on" : ""}" onclick="inAxis('${ax}')">${t}</button>`).join("")}</div>`;
  if(IN.axis) h += inSubHtml(ctx, IN.axis);
  // 6. データの注意
  h += `<h4>⑥ データについて</h4><div class="hint">${inNotes(ctx).map(x => "・" + x).join("<br>")}</div></div>`;
  el.innerHTML = h;
  if(scroll) el.scrollIntoView({ behavior: "smooth", block: "start" });
}
function inSubHtml(ctx, ax){
  const segs = inSplit(ctx, ax), sum = segs.reduce((t, s) => t + s.imp, 0), isCast = ax === "cast";
  const show = IN.openAll["sub_" + ax] ? segs : segs.slice(0, 12).concat(segs.length > 24 ? segs.slice(-12) : segs.slice(12));
  const uniq = [...new Set(show)];
  return `<div id="inSub"><div class="tw"><table class="t inT"><tr><th class="l">${IN_AX[ax].lab}</th>${isCast ? `<th>状態</th>` : ""}<th>今年の売上</th><th>去年の売上</th><th>売上の差</th><th>本数</th><th>去年</th><th>稼働した日</th><th>去年</th>${ax === "w" ? "<th>1日平均</th><th>去年</th>" : ""}</tr>
    ${uniq.map(s => `<tr class="inClick" onclick="inPush(${esc(JSON.stringify(ax))},${esc(JSON.stringify(s.k))})"><td class="l">${esc(inKeyLab(ax, s.k))} ›</td>${isCast ? `<td><span class="inSt ${inStCls(inStatus(s.k))}">${inStatus(s.k)}</span></td>` : ""}
      <td>${s.ca ? yen(s.sa) : `<span class="inna">${s.cb ? "0（いない・0本）" : "—"}</span>`}</td><td>${s.cb ? yen(s.sb) : `<span class="inna">0（いない・0本）</span>`}</td><td class="${s.imp < 0 ? "down" : "up"}">${dxSg(s.imp)}</td>
      <td>${s.ca}</td><td>${s.cb}</td><td>${s.acta}</td><td>${s.actb}</td>${ax === "w" ? `<td>${ctx.a.dow[s.k] ? yen(Math.round(s.sa / ctx.a.dow[s.k])) : "—"}</td><td>${ctx.b.dow[s.k] ? yen(Math.round(s.sb / ctx.b.dow[s.k])) : "—"}</td>` : ""}</tr>`).join("")}
    <tr class="tot"><td class="l">合計（この見方の中だけ）</td>${isCast ? "<td></td>" : ""}<td>${yen(ctx.a.sales)}</td><td>${yen(ctx.b.sales)}</td><td>${dxSg(sum)}</td><td>${ctx.a.cnt}</td><td>${ctx.b.cnt}</td><td></td><td></td>${ax === "w" ? "<td></td><td></td>" : ""}</tr></table></div>
    ${uniq.length < segs.length ? `<button type="button" class="btn btn-sm" onclick="IN.openAll['sub_${ax}']=true;inDrillRender()">全部（${segs.length}件）見る</button>` : ""}
    <div class="hint">行を押すと、その中をさらに掘り下げます。${isCast ? "退店した子・台帳にない子もふくめています（状態：現役・退店済み・台帳なし・未確認）。0（いない・0本）＝ その年は記録上1本もない（データがないのとはちがいます）。" : ""}</div></div>`;
}
function inNotes(ctx){
  const n = [], D = ctx.D;
  n.push(`くらべた月：${D.pairs.map(p => `${ymLabel(p.ym)}（去年 ${ymLabel(p.ly)}）`).join("、") || "なし"}`);
  if(D.dropped.length) n.push(`予約の明細がないのでくらべていない月（データなし・0円ではない）：${D.dropped.map(x => ymLabel(x.why)).join("、")}`);
  const noAtt = [...ctx.PA.noAtt, ...ctx.PB.noAtt]; if(noAtt.length) n.push(`出勤（お茶）の記録がない月：${noAtt.sort().map(ymLabel).join("、")}`);
  if(ctx.PA.unk || ctx.PB.unk) n.push(`お茶か欠勤かわからない子（2025年1〜2月。名前に色がない・グレー）：今年 ${ctx.PA.unk}・去年 ${ctx.PB.unk}（のべ）。出勤のべ人数には入れていません（全部お茶だったとしても、出勤のべは今年 ＋${ctx.PA.unk}・去年 ＋${ctx.PB.unk} までのちがい）`);
  // 名寄せの影響：名前をそろえた予約・同じ日に2つの名前があった子（1人にまとめた）
  const nm = P => { let ren = 0, merged = 0; const by = {};
    P.res.forEach(r => { if(r.raw !== r.cast) ren++; const k = r.d + "|" + r.cast; (by[k] = by[k] || new Set()).add(r.raw); });
    Object.values(by).forEach(s => { if(s.size > 1) merged += s.size - 1; }); return { ren, merged }; };
  const x = nm(ctx.PA), y = nm(ctx.PB);
  n.push(`名寄せ（キャスト対応表で名前をそろえた）：名前をそろえた予約 今年 ${x.ren}件・去年 ${y.ren}件。同じ日に2つの名前（例：セリナ1・セリナ2）があって1人にまとめたのべ人数 今年 ${x.merged}・去年 ${y.merged}（そのぶん稼働のべ人数が少なくなっています）`);
  const unk = new Set([...ctx.PA.res, ...ctx.PB.res].map(r => r.cast).filter(c => inStatus(c) === "未確認"));
  n.push(`状態が未確認のキャスト：${unk.size ? [...unk].map(esc).join("、") : "なし"}`);
  n.push("時間帯は 記録簿Excelの「開始」、アプリの開始時刻から（記録がない予約は「時間の記録なし」）。媒体は1つ目に書いてある媒体。");
  return n;
}

/* プレビュー：はじめは まとめ を開く・台帳にいない子もキャスト別の表に出す（④） */
{
  const inStart0 = start;
  start = async function(){ await inStart0(); try{ tab("summary"); }catch(e){} };
  if(typeof pvCastTotals0 === "function") castTotals = pvCastTotals0;
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .inna{color:#9C8B8F;font-style:normal}
  .inCond .inRow{display:flex;flex-wrap:wrap;align-items:center;gap:6px} .inWs{display:inline-flex;gap:2px} .inWs button{border:1px solid var(--line);background:#fff;border-radius:6px;padding:3px 7px;cursor:pointer;font-weight:700}
  .inWs button.on{background:var(--pink);color:#fff;border-color:var(--pink)}
  .inChips{margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;font-size:13px;align-items:center} .inChips span{background:#F3EEF0;border-radius:999px;padding:2px 10px;font-weight:700} .inChips .inWarn{background:#FFF3CD}
  .inCols{display:grid;grid-template-columns:1fr 1fr;gap:12px} @media (max-width:900px){ .inCols{grid-template-columns:1fr} }
  .inCols h4.down{color:#C0392B} .inCols h4.up{color:#1E7A3C}
  .inF{display:grid;grid-template-columns:auto 1fr auto;gap:2px 8px;width:100%;text-align:left;border:2px solid var(--line);border-radius:12px;background:#fff;padding:8px 10px;margin:0 0 6px;cursor:pointer;font:inherit}
  .inF.down{border-color:#F2A7B6} .inF.up{border-color:#A9DDB9} .inF.rel{box-shadow:0 0 0 3px #FFE08A} .inF.ref{opacity:.75} .inF:hover{background:#FFF8FA}
  .inF .inAx{font-size:11px;background:#F3EEF0;border-radius:6px;padding:1px 6px;align-self:center} .inF .inImp{font-weight:900;font-size:16px} .inF.down .inImp{color:#C0392B} .inF.up .inImp{color:#1E7A3C}
  .inF small{grid-column:1/-1;color:var(--sub)}
  .inRef summary{cursor:pointer;color:var(--sub);font-size:13px;margin:4px 0}
  .inRel{border:2px dashed #F2C94C;border-radius:12px;padding:8px 12px;margin:6px 0;background:#FFFCEF}
  .inGuess{margin-top:6px;color:#6b4e00}
  .inBars{display:grid;gap:3px;max-width:640px} .inBar{display:grid;grid-template-columns:28px 1fr 90px 80px;align-items:center;gap:6px;cursor:pointer;font-size:13px}
  .inBar .l{font-weight:800;text-align:center} .inBar .sun{color:#d9534f} .inBar .sat{color:#2f6fd0}
  .inBar .track{position:relative;height:16px;background:linear-gradient(90deg,transparent calc(50% - 1px),#ccc calc(50% - 1px),#ccc calc(50% + 1px),transparent calc(50% + 1px))}
  .inBar i{position:absolute;top:2px;height:12px;border-radius:3px} .inBar i.down{background:#E5486C} .inBar i.up{background:#5FB97F}
  .inBar .v{font-weight:800;text-align:right} .inBar .v.down{color:#C0392B} .inBar .v.up{color:#1E7A3C} .inBar small{color:var(--sub)}
  .inDrillBox{border:2px solid var(--pink)} .inCrumb{display:flex;flex-wrap:wrap;gap:4px;align-items:center;font-weight:800} .inCrumb a{color:var(--pink)}
  .inDrillBox h4{margin:14px 0 6px;font-size:14.5px}
  .inT .up{color:#1E7A3C} .inT .down{color:#C0392B} .inT tr.inClick{cursor:pointer} .inT tr.inClick:hover td{background:#FFF1F5} .inT tr.tot td{border-top:2px solid var(--line);font-weight:800}
  .inSt{font-size:10.5px;border-radius:6px;padding:0 5px;margin-left:4px;font-weight:700;white-space:nowrap} .inSt.ok{background:#E3F6EA;color:#1E7A3C} .inSt.left{background:#EEE;color:#555} .inSt.none{background:#FFF0D9;color:#8a5a00} .inSt.unk{background:#FFE3E8;color:#B0213F}
  .inQs{display:flex;flex-wrap:wrap;gap:6px} .inQs .on{background:var(--pink);color:#fff;border-color:var(--pink)}
  .inAdv ul{margin:4px 0 8px 1.2em;padding:0} .inAdv b{font-size:13.5px}
  .inWhy summary{cursor:pointer;font-size:13px;color:var(--sub);margin-top:6px}
  .inParts4{grid-template-columns:repeat(4,1fr)} .inParts5{grid-template-columns:repeat(5,1fr)} @media (max-width:900px){ .inParts4,.inParts5{grid-template-columns:1fr 1fr} }
  .dxp.unsure{border-color:#E0A800;background:#FFFBE6} .dxp.unsure .v{color:#6b4e00} .inUnsure{border-color:#E0A800;background:#FFF8E1}
  .pvPrevBanner{background:#E8F0FF;border:2px dashed #5B8DEF;color:#1d3d8f;border-radius:10px;padding:8px 12px;margin:8px 0;font-weight:700}
</style>`);
