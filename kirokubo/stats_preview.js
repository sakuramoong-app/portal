/* ============================================================
   🧪 集計のプレビュー（stats_preview.html だけで使う・2026/12/22）
   本番の stats.html は変えずに、新しい数え方をためすためのもの。OK が出たら stats.html に入れて、このファイルは消す
   ・切りかえ：2026/10 からアプリの表（10月はExcelから移した分＝Excelの数字）。画面で変えられないようにする
   ・キャストの名前：Excelの名前 → キャスト対応表（kb_cast_map・SQL 1083）。台帳にいない子はキャスト別の表に出さない（お店全体には入れる）
   ・店落ち：2025/1〜2026/9 は記録簿Excel（暫定的な残額＋雑費、内勤の日払いを引く）。2024年までは売上管理.xlsx のまま（店長 12/22）
   ・🔍 答え合わせ：いまのページ（売上管理）とプレビュー（記録簿Excel）の店落ちの差を月ごとに出す
   ============================================================ */
const PV = { from: "2025-01-01", to: "2026-09-30", live: "2026-10", xn: {}, nocast: new Set(), unknown: new Set(), oldMonth: {}, newMonth: {}, noCastYen: {}, ready: false };

// Excelの名前 → 表示する名前（stats_daily2.js からも使う）
function pvName(n){ const m = PV.xn[n]; if(m) return m.name; if(n == null || n === "") return n; PV.unknown.add(n); return n + "（未確認）"; }
window.kbXName = pvName;

async function pvPrep(){
  const [map, casts, xr, xs] = await Promise.all([
    fetchAll("kb_cast_map", "xl_name,cast_id,agg_name,state,in_cast", "xl_name").catch(() => []),
    fetchAll("master_casts", "id,official_name,temp_name,shift_name", "id"),
    fetchAll("kb_hist_res", "d,seq,cast_name,base,total,zantei,zappi,xl_skip", "d", x => x.gte("d", PV.from).lte("d", PV.to).order("seq")),
    fetchAll("kb_hist_res_staff", "d,seq,zantei", "d", x => x.gte("d", PV.from).lte("d", PV.to).order("seq")).catch(() => []),
  ]);
  const nm = {}; casts.forEach(c => { nm[c.id] = c.official_name || c.temp_name || c.shift_name || c.id; });
  map.forEach(r => {
    const inCast = !!r.in_cast && !!r.cast_id, name = r.cast_id ? (nm[r.cast_id] || r.xl_name) : (r.agg_name || r.xl_name);
    PV.xn[r.xl_name] = { name, inCast };
    if(!inCast) PV.nocast.add(name);
  });
  PV.mapCount = map.length;
  // 名前をそろえる（同じ人の行は1つにまとめる）
  const merge = (rows, keyOf, nums) => {
    const by = {}, out = [];
    rows.forEach(x => {
      const y = Object.assign({}, x, { cast_name: pvName(x.cast_name) }), k = keyOf(y);
      if(!by[k]){ by[k] = y; out.push(y); return; }
      nums.forEach(f => { if(y[f] != null) by[k][f] = n0(by[k][f]) + n0(y[f]); });
    });
    return out;
  };
  const CM = ["work_hours", "drop_yen", "reward", "cnt", "n_new", "n_repeat", "n_honshi", "days_work", "days_ocha", "days_absent"];
  H.cmonth = merge(H.cmonth, x => ymOf(x.ym) + "|" + x.cast_name, CM);
  H.cday = merge(H.cday, x => String(x.d).slice(0, 10) + "|" + x.cast_name, ["work_hours", "late_h", "early_h", "drop_yen", "reward", "n_new", "n_repeat", "n_honshi", "cnt"]);
  H.area = merge(H.area, x => ymOf(x.ym) + "|" + x.cast_name + "|" + x.area, ["cnt", "drop_yen"]);
  H.band = merge(H.band, x => ymOf(x.ym) + "|" + x.cast_name + "|" + x.band, ["cnt", "drop_yen"]);

  // 店落ち（2025/1〜2026/9）：記録簿Excel の日の合計に入れかえる。前の数字（売上管理）は答え合わせ用にとっておく
  H.month.forEach(m => { const ym = ymOf(m.ym); PV.oldMonth[ym] = n0(m.sales); });
  H.daily.forEach(x => { const ym = ymOf(x.d); if(PV.oldMonth[ym] == null) PV.oldMonth["d" + ym] = n0(PV.oldMonth["d" + ym]) + n0(x.sales); });
  const day = {};
  xr.forEach(x => {
    const d = String(x.d).slice(0, 10);
    if(day[d] == null) day[d] = 0;
    day[d] += n0(x.zantei) + n0(x.zappi);   // 基本料金なしの行（キャンセル料・カード清算済・マイナスの直しなど）も入れる。これで売上管理と1円まで同じ（SQL 1085・12/22）
    if(n0(x.base) > 0){
      const m = PV.xn[x.cast_name]; if(m && !m.inCast){ const ym = d.slice(0, 7); PV.noCastYen[ym] = n0(PV.noCastYen[ym]) + (/total/.test(String(x.xl_skip || "")) ? 0 : n0(x.total)); }
    }
  });
  xs.forEach(s => { const d = String(s.d).slice(0, 10); day[d] = n0(day[d]) + n0(s.zantei); });   // 内勤の日払い（マイナスで入っている）
  const dOf = {}; H.daily.forEach(x => { dOf[String(x.d).slice(0, 10)] = x; });
  Object.entries(day).forEach(([d, v]) => {
    if(dOf[d]) dOf[d].sales = v; else { const r = { d, sales: v }; H.daily.push(r); dOf[d] = r; }
    const ym = d.slice(0, 7); PV.newMonth[ym] = n0(PV.newMonth[ym]) + v;
  });
  H.daily.sort((a, b) => String(a.d).localeCompare(String(b.d)));
  Object.entries(PV.newMonth).forEach(([ym, v]) => {
    const m = H.month.find(x => ymOf(x.ym) === ym);
    if(m) m.sales = v; else H.month.push({ ym: ym + "-01", sales: v });
  });
  H.month.sort((a, b) => String(a.ym).localeCompare(String(b.ym)));
  PV.ready = true;
}

// 切りかえ月は 2026/10 に固定（画面で変えられない）
const pvLoadLive0 = loadLive;
let pvPrepped = false;
loadLive = async function(){
  if(!pvPrepped){
    pvPrepped = true;
    try{ await pvPrep(); }catch(e){ toast("🧪 プレビューの準備ができませんでした：" + (e.message || e)); }
    pvBox();
  }
  liveYm = PV.live;
  const sel = $("liveYm"); if(sel){ if(![...sel.options].some(o => o.value === PV.live)) sel.insertAdjacentHTML("beforeend", `<option value="${PV.live}">${ymLabel(PV.live)}から使う</option>`); sel.value = PV.live; sel.disabled = true; sel.title = "プレビューでは 2026年10月から（10月はExcelから移した分）に決まっています"; }
  return pvLoadLive0();
};

// 台帳にいない子は、キャストの表に出さない（お店全体の数字には入っている）
const pvCastTotals0 = castTotals;
castTotals = function(months){
  const r = pvCastTotals0(months);
  r.list = r.list.filter(a => !PV.nocast.has(a.cast_name));
  return r;
};

// 🔍 答え合わせの箱
function pvBox(){
  const host = $("main"); if(!host || $("pvBox")) return;
  const months = ymRange("2025-01", "2026-09");
  const oldOf = ym => PV.oldMonth[ym] != null ? PV.oldMonth[ym] : PV.oldMonth["d" + ym] != null ? PV.oldMonth["d" + ym] : null;
  const rows = months.map(ym => {
    const o = oldOf(ym), n = PV.newMonth[ym] != null ? Math.round(PV.newMonth[ym]) : null, df = o != null && n != null ? n - o : null;
    return `<tr><td class="l">${ymLabel(ym)}</td><td>${o == null ? "—" : yen0(o)}</td><td>${n == null ? "—" : yen0(n)}</td>
      <td class="${df ? (df > 0 ? "pvp" : "pvm") : ""}">${df == null ? "—" : (df > 0 ? "+" : "") + yen0(df)}</td><td>${PV.noCastYen[ym] ? yen0(PV.noCastYen[ym]) : ""}</td></tr>`;
  }).join("");
  const nDiff = months.filter(ym => oldOf(ym) != null && PV.newMonth[ym] != null && Math.round(PV.newMonth[ym]) !== oldOf(ym)).length;
  const unk = [...PV.unknown];
  host.insertAdjacentHTML("afterbegin", `<details class="card pvbox" id="pvBox"><summary>🔍 答え合わせ（いまの集計ページとのちがい）
      <span class="pvsub">店落ちがちがう月：${nDiff}か月／キャスト対応表：${PV.mapCount || 0}名前${unk.length ? `／<b class="pvm">未確認の名前 ${unk.length}</b>` : "／未確認の名前 0"}</span></summary>
    <div class="hint">2025年1月〜2026年9月の店落ちを、売上管理.xlsx（いまの集計ページ）から 記録簿Excel（暫定的な残額＋雑費−内勤の日払い）に入れかえています。
      2024年までは売上管理のまま、2026年10月からはアプリの表（10月はExcelから移した分）です。</div>
    <div class="pvscroll"><table class="pvt"><thead><tr><th class="l">月</th><th>いま（売上管理）</th><th>プレビュー（記録簿Excel）</th><th>差</th><th>台帳にいない子の売上<br><small>（お店全体には入っている）</small></th></tr></thead><tbody>${rows}</tbody></table></div>
    ${unk.length ? `<div class="hint pvm">対応表にない名前（未確認として別に数えています）：${unk.map(esc).join("、")}</div>` : ""}
  </details>`);
}

// 🧪 しるし
(function(){
  const st = document.createElement("style");
  st.textContent = `.pvbanner{background:#fff3cd;border:2px dashed #e0a800;color:#6b4e00;border-radius:10px;padding:8px 12px;margin:8px 0;font-weight:700}
    .pvbox summary{cursor:pointer;font-weight:700}.pvsub{font-weight:400;font-size:12px;margin-left:8px;color:#666}
    .pvscroll{max-height:420px;overflow:auto;margin-top:8px}.pvt{border-collapse:collapse;width:100%;font-size:13px}.pvt th,.pvt td{border-bottom:1px solid #eee;padding:4px 8px;text-align:right}
    .pvt .l{text-align:left}.pvp{color:#1a7f37}.pvm{color:#c62828}`;
  document.head.appendChild(st);
  const g = $("gate"); if(g) g.insertAdjacentHTML("beforebegin", `<div class="pvbanner">🧪 プレビュー（ためし）です。本番の集計ページではありません。数字の出どころとキャストの名前のそろえ方を新しくしています。</div>`);
})();
