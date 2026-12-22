/* ============================================================
   🗂 集計：キャストの名前をそろえる・数字の出どころ（2026/12/22 店長 OK。プレビューで答え合わせしてから本番に入れた）
   ・切りかえ：2026/10 からアプリの表（10月はExcelから移した分＝Excelの数字）。画面で変えられないようにする
   ・キャストの名前：Excelの名前 → キャスト対応表（kb_cast_map・SQL 1083）。台帳にいない子はキャスト別の表に出さない（お店全体には入れる）
   ・店落ち：売上管理.xlsx（記録簿Excelの全部の行の 暫定的な残額＋雑費−内勤の日払い と1円まで同じことを SQL 1085 で確認ずみ）。
     前は 記録簿Excel の予約を2年分読んで入れかえていたが、同じ数字なのに読みこみが長くなるのでやめた（12/22 店長「読み込みが長い」）
   ・🔍 データの出どころ：どこからの数字か・キャスト対応表・台帳にいない子（たたんである）
   ============================================================ */
const PV = { live: "2026-10", xn: {}, nocast: new Set(), unknown: new Set(), ready: false };

// Excelの名前 → 表示する名前（stats_daily2.js からも使う）
function pvName(n){ const m = PV.xn[n]; if(m) return m.name; if(n == null || n === "") return n; PV.unknown.add(n); return n + "（未確認）"; }
window.kbXName = pvName;

async function pvPrep(){
  const [map, casts] = await Promise.all([
    fetchAll("kb_cast_map", "xl_name,cast_id,agg_name,state,in_cast", "xl_name").catch(() => []),
    fetchAll("master_casts", "id,official_name,temp_name,shift_name", "id"),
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

  PV.ready = true;
}

// 切りかえ月は 2026/10 に固定（画面で変えられない）
function pvSel(){
  const sel = $("liveYm"); if(!sel) return;
  if(![...sel.options].some(o => o.value === PV.live)) sel.insertAdjacentHTML("beforeend", `<option value="${PV.live}">${ymLabel(PV.live)}から使う</option>`);
  sel.value = PV.live; sel.disabled = true; sel.title = "2026年10月から（10月はExcelから移した分）に決まっています（2026/12/22）";
}
const pvLoadLive0 = loadLive;
let pvPrepped = false;
loadLive = async function(){
  liveYm = PV.live;
  if(pvPrepped) return pvLoadLive0();
  pvPrepped = true;
  // 対応表の読みこみと 新しい記録簿の読みこみを いっしょに（早くするため・12/22）
  const [p] = await Promise.allSettled([pvPrep(), pvLoadLive0()]);
  if(p.status === "rejected") toast("🗂 キャストの名前の準備ができませんでした：" + ((p.reason && p.reason.message) || p.reason));
  pvBox(); pvSel();
};

// 台帳にいない子は、キャストの表に出さない（お店全体の数字には入っている）
const pvCastTotals0 = castTotals;
castTotals = function(months){
  const r = pvCastTotals0(months);
  r.list = r.list.filter(a => !PV.nocast.has(a.cast_name));
  return r;
};

// 🔍 データの出どころの箱
function pvBox(){
  const host = $("main"); if(!host || $("pvBox")) return;
  const unk = [...PV.unknown], noc = [...PV.nocast].sort((a, b) => a.localeCompare(b, "ja"));
  host.insertAdjacentHTML("afterbegin", `<details class="card pvbox" id="pvBox"><summary>🔍 データの出どころ
      <span class="pvsub">キャスト対応表：${PV.mapCount || 0}名前${unk.length ? `／<b class="pvm">未確認の名前 ${unk.length}</b>` : "／未確認の名前 0"}</span></summary>
    <div class="hint">・2026年10月までは Excel（10月はアプリの表に取りこんだもの。店落ちは売上管理.xlsx。記録簿Excelの「暫定的な残額＋雑費−内勤の日払い」と1円まで同じことを確認ずみ）。<br>
      ・2026年11月からはアプリで入力した記録。<br>
      ・キャストの名前は キャスト対応表 でそろえています（例：ムム→近藤ムム、セリナ1・セリナ2→セリナ）。<br>
      ・台帳にいない子は、キャストの表・ランキングに出しません（お店全体の数字には入っています）：${noc.map(esc).join("、") || "なし"}</div>
    ${unk.length ? `<div class="hint pvm">対応表にない名前（未確認として別に数えています）：${unk.map(esc).join("、")}</div>` : ""}
  </details>`);
}

// 見た目
(function(){
  const st = document.createElement("style");
  st.textContent = `.pvbanner{background:#fff3cd;border:2px dashed #e0a800;color:#6b4e00;border-radius:10px;padding:8px 12px;margin:8px 0;font-weight:700}
    .pvbox summary{cursor:pointer;font-weight:700}.pvsub{font-weight:400;font-size:12px;margin-left:8px;color:#666}
    .pvscroll{max-height:420px;overflow:auto;margin-top:8px}.pvt{border-collapse:collapse;width:100%;font-size:13px}.pvt th,.pvt td{border-bottom:1px solid #eee;padding:4px 8px;text-align:right}
    .pvt .l{text-align:left}.pvp{color:#1a7f37}.pvm{color:#c62828}`;
  document.head.appendChild(st);
})();
