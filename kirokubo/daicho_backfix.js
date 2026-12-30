/* 💴 バック・条件を保存したあと、予約のバックを計算しなおす（2026/12/30 店長）
   ① 保存の前：適用開始日より前（1か月まで）に、まだ精算していない予約があれば
      「設定する日をその日からにしますか？」→ OK なら適用開始日をその日にして保存
   ② 保存のあと：前1か月〜これから の予約を候補に出す（精算済みもふくむ）。✅ を入れた予約のバックを計算しなおす
      ・精算済みに ✅ → 「精算済みを解除しますか？」
      ・計算そのものは記録簿（受付の計算）でする：記録簿から開いた小窓なら記録簿にたのむ。ちがうときは、記録簿を開いたときにする
   ・記録簿の「⚠️ バック未設定」から開いたとき（?recalc=予約の番号）は、その予約に最初から ✅ */
const BF_LIVE_NG = ["cancel", "tobi", "flowed"];
const bfYmd = d => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
const bfMonthBefore = ymd => { const d = new Date(ymd + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 10); };
const bfMD = ymd => { const [, m, d] = String(ymd).split("-"); return Number(m) + "/" + Number(d); };
const bfWant = (() => { try{ return new Set(String(new URLSearchParams(location.search).get("recalc") || "").split(",").map(Number).filter(Boolean)); }catch(e){ return new Set(); } })();
async function bfResOf(castId, from, to){
  // 1000件OK（1人のキャストの1か月〜これからの予約）
  let qq = sb.from("kb_reservations").select("id,biz_date,store_key,course,start_at,status,course_back,option_back,extra_back,back_override,deleted").eq("cast_id", castId).eq("deleted", false).gte("biz_date", from);
  if(to) qq = qq.lt("biz_date", to); // 1000件OK
  const l = q(await qq.order("biz_date").order("start_at").range(0, 999)) || [];
  const live = l.filter(r => !BF_LIVE_NG.includes(r.status));
  const days = [...new Set(live.map(r => r.biz_date))];
  const settled = new Set();
  if(days.length){ const cd = q(await sb.from("kb_cast_days").select("biz_date,settled").eq("cast_id", castId).in("biz_date", days)) || []; cd.forEach(x => { if(x.settled) settled.add(x.biz_date); }); }
  return live.map(r => Object.assign({}, r, { settled: settled.has(r.biz_date) }));
}
{ const __bfSt = saveTerms; saveTerms = async function(){
    const c = termsCast; if(!c || !$("t_eff")) return __bfSt.apply(this, arguments);
    // ① 適用開始日より前の、まだ精算していない予約
    try{
      const eff = $("t_eff").value;
      if(eff){
        const before = (await bfResOf(c.id, bfMonthBefore(eff), eff)).filter(r => !r.settled);
        if(before.length){
          const ds = [...new Set(before.map(r => r.biz_date))].sort(), first = ds[0];
          if(confirm(`適用開始日（${bfMD(eff)}）より前に、まだ精算していない予約があります（${ds.map(bfMD).join("・")}　${before.length}件）。\n\n設定する日を ${bfMD(first)} からにしますか？\n（キャンセル ＝ ${bfMD(eff)} のまま保存）`)){
            $("t_eff").value = first; try{ termsSync(); }catch(e){}
          }
        }
      }
    }catch(e){ console.warn("bf before", e); }
    const eff2 = $("t_eff").value, rh0 = rankHist, cr0 = castRules;
    const r = await __bfSt.apply(this, arguments);
    if(rankHist !== rh0 || castRules !== cr0){ try{ await bfOpen(c, eff2); }catch(e){ console.warn("bf open", e); } }   // 保存できたときだけ（失敗したら読みなおさない）
    return r;
  }; }
// ② 候補の小窓
let bfList = [], bfCast = null;
async function bfOpen(c, eff){
  const today = typeof KB !== "undefined" && KB.bizDateOf ? KB.bizDateOf() : bfYmd(new Date());
  const l = await bfResOf(c.id, bfMonthBefore(today), null);
  if(!l.length) return;
  bfCast = c;
  bfList = l.map(r => Object.assign(r, { on: bfWant.has(Number(r.id)) || (!r.settled && (!eff || r.biz_date >= eff)) }));
  bfPaint();
}
function bfPaint(){
  let bg = document.getElementById("bfBg");
  if(!bg){ bg = document.createElement("div"); bg.id = "bfBg"; document.body.appendChild(bg); }
  const st = k => (M_STORE_LABEL()[k] || k || "");
  const back = r => r.back_override != null ? `報酬 ${Number(r.back_override).toLocaleString()}円（手で入れた）` : `バック ${(Number(r.course_back || 0) + Number(r.option_back || 0) + Number(r.extra_back || 0)).toLocaleString()}円`;
  const hm = r => r.start_at ? new Date(new Date(r.start_at).getTime() + 9 * 3600e3).toISOString().slice(11, 16) : "";
  const n = bfList.filter(r => r.on).length;
  bg.innerHTML = `<div class="bfBox"><b>💴 予約のバックも計算しなおしますか？</b>
    <div class="bfSub">${esc(bfCast.official_name || bfCast.temp_name || "")}さんの、前1か月〜これからの予約です。✅ を入れた予約のバックを、新しいバック・条件で計算しなおします。</div>
    <div class="bfL">${bfList.map((r, i) => `<label class="bfR ${r.settled ? "bfS" : ""} ${!Number(r.course_back) && r.back_override == null ? "bfZ" : ""}"><input type="checkbox" data-bf="${i}" ${r.on ? "checked" : ""}>
      <span>${bfMD(r.biz_date)} ${hm(r)}　${esc(st(r.store_key))}　${esc(r.course || "")}${/^\d+$/.test(r.course || "") ? "分" : ""}</span><span class="bfB">${back(r)}${!Number(r.course_back) && r.back_override == null ? " ⚠️未設定" : ""}${r.settled ? " ・🔒精算済み" : ""}</span></label>`).join("")}</div>
    <div class="bfA"><button type="button" data-bfa="skip">計算しなおさない</button><button type="button" data-bfa="go" class="bfGo" ${n ? "" : "disabled"}>💴 ✅ の ${n}件を計算しなおす</button></div></div>`;
  bg.classList.add("show");
}
function M_STORE_LABEL(){ const o = {}; try{ (typeof stores !== "undefined" ? stores : []).forEach(s => { o[s.key] = s.label; }); }catch(e){} return o; }
document.addEventListener("change", e => {
  const i = e.target && e.target.dataset ? e.target.dataset.bf : undefined; if(i == null) return;
  const r = bfList[Number(i)]; if(!r) return;
  if(e.target.checked && r.settled && !confirm(`${bfMD(r.biz_date)} の予約は精算済みです。\n精算済みを解除しますか？\n（解除すると、記録簿でもう一度「精算済」にする必要があります）`)){ e.target.checked = false; return; }
  r.on = e.target.checked; bfPaint();
});
document.addEventListener("click", async e => {
  const a = e.target && e.target.closest ? e.target.closest("[data-bfa]") : null; if(!a) return;
  const bg = document.getElementById("bfBg");
  if(a.dataset.bfa === "skip"){ bg.classList.remove("show"); return; }
  const on = bfList.filter(r => r.on); if(!on.length) return;
  const un = [...new Set(on.filter(r => r.settled).map(r => r.biz_date))];
  if(!confirm(`${on.length}件の予約のバックを、新しいバック・条件で計算しなおします。${un.length ? `\n精算済みを解除する日：${un.map(bfMD).join("・")}` : ""}\nよろしいですか？`)) return;
  const req = { cast_id: bfCast.id, ids: on.map(r => Number(r.id)), unsettle: un, at: Date.now(), by: typeof operatorName === "function" ? operatorName() : "" };
  bg.classList.remove("show");
  const op = (() => { try{ return window.opener && !window.opener.closed && typeof window.opener.kbRecalcBacks === "function" ? window.opener : null; }catch(x){ return null; } })();
  if(op){
    try{ const res = await op.kbRecalcBacks(req); alert("💴 " + ((res && res.msg) || "計算しなおしました")); }
    catch(x){ alert("記録簿で計算できませんでした：" + (x.message || x)); }
    return;
  }
  try{ localStorage.setItem("kbRecalcReq", JSON.stringify(req)); }catch(x){}
  alert("💴 記録簿で計算しなおします。\n記録簿を開いていれば、すぐに直ります。開いていなければ、記録簿を開いてください（開いたときに直します）。");
});
document.head.insertAdjacentHTML("beforeend", `<style>
  #bfBg{display:none;position:fixed;inset:0;background:rgba(40,20,30,.35);z-index:3000;align-items:center;justify-content:center}
  #bfBg.show{display:flex}
  #bfBg .bfBox{background:#fff;border-radius:16px;padding:16px 18px;width:min(640px,94vw);max-height:86vh;display:flex;flex-direction:column;gap:8px;box-shadow:0 10px 40px rgba(0,0,0,.25)}
  #bfBg .bfSub{font-size:12.5px;color:#7a6a70;line-height:1.6}
  #bfBg .bfL{overflow:auto;border:1.5px solid #F3D6E0;border-radius:10px;padding:4px 8px}
  #bfBg .bfR{display:flex;gap:8px;align-items:center;padding:6px 2px;border-bottom:1px dashed #F3D6E0;font-size:13.5px;cursor:pointer}
  #bfBg .bfR input{width:auto;flex:0 0 auto}
  #bfBg .bfR .bfB{margin-left:auto;font-size:12.5px;color:#7a6a70;white-space:nowrap}
  #bfBg .bfR.bfS{background:#F4F4F6} #bfBg .bfR.bfZ .bfB{color:#C62828;font-weight:800}
  #bfBg .bfA{display:flex;gap:8px;justify-content:flex-end}
  #bfBg .bfA button{border-radius:99px;padding:8px 14px;border:1.5px solid #E5638C;background:#fff;color:#C2185B;font-weight:800;cursor:pointer}
  #bfBg .bfA .bfGo{background:#E5638C;color:#fff} #bfBg .bfA .bfGo:disabled{opacity:.4;cursor:default}
</style>`);
