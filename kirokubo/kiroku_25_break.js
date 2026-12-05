/* ============================================================
   🟧 中抜けをタイムラインに出す（2026/12/5 店長）
   ・状態を「中抜け」にした時刻と、もどった時刻（中抜けから別の状態にした時刻）を kb_cast_days.breaks に残す（SQL 1012）
     [{ from: ISO, to: ISO（もどったら）, back: "21:00"（もどる予定）, place }]
   ・タイムライン（⏱ 全体）と、受付のキャストのタイムラインに、しましまの「中抜け」を出す
     まだもどっていない：もどる予定の時刻まで（なければ、いままで）
   ・SQL 1012 をまだ流していないときは、今の中抜けだけ（更新した時刻から、もどる予定まで）
   ============================================================ */
let HAS_1012 = null;
(async () => { try{ const r = await sb.from("kb_cast_days").select("breaks").limit(1); HAS_1012 = !r.error; }catch(e){ HAS_1012 = false; } })();
{ const __sdpBrk = saveDayPart; saveDayPart = async function(cid, patch){
  try{
    if(HAS_1012 && patch && patch.status !== undefined){
      const cd0 = castDays[cid] || {}, list = Array.isArray(cd0.breaks) ? cd0.breaks.slice() : [], now = new Date().toISOString();
      if(patch.status === "中抜け" && cd0.status !== "中抜け"){ list.push({ from: now, back: patch.break_back || "", place: patch.break_place || "" }); patch = Object.assign({}, patch, { breaks: list }); }
      else if(cd0.status === "中抜け" && patch.status !== "中抜け"){ const i = list.length - 1; if(i >= 0 && !list[i].to){ list[i] = Object.assign({}, list[i], { to: now }); patch = Object.assign({}, patch, { breaks: list }); } }
    }
  }catch(e){}
  return __sdpBrk.call(this, cid, patch);
}; }
// 「21:00」「21時」「翌1:30」→ タイムラインの時（8時より前は +24）
function brkBackH(s){
  const m = String(s || "").normalize("NFKC").match(/(\d{1,2})\s*[:時]\s*(\d{1,2})?/); if(!m) return null;
  let h = Number(m[1]) + Number(m[2] || 0) / 60; if(h < 8) h += 24; return h;
}
// その子の中抜け [{ s, e, label, open }]
function brkSegs(cid, nowH){
  const cd = castDays[cid] || {}, out = [];
  const list = Array.isArray(cd.breaks) ? cd.breaks.filter(b => b && b.from) : [];
  const seg = (s, b, to) => {
    const bh = brkBackH(b.back);
    const e = to != null ? to : bh != null && bh > s ? bh : nowH != null && nowH > s ? nowH : s + 0.5;
    out.push({ s, e: Math.max(e, s + 0.25), open: to == null, label: "中抜け" + (to == null && b.back ? "（〜" + b.back + "にもどる）" : "") });
  };
  list.forEach(b => seg(hourOf(b.from), b, b.to ? hourOf(b.to) : null));
  // SQL 1012 の前に中抜けにした（記録がない）→ いまの中抜けだけ
  if(!list.some(b => !b.to) && cd.status === "中抜け" && cd.updated_at) seg(hourOf(cd.updated_at), { back: cd.break_back }, null);
  return out;
}
const brkToday = () => typeof KB !== "undefined" && day === KB.bizDateOf();
// ⏱ 全体のタイムライン
{ const __rtBrk = renderTL; renderTL = function(){
  const r = __rtBrk.apply(this, arguments);
  try{
    const nowH = brkToday() ? nowHour() : null, p = h => Math.max(0, Math.min(100, (h - TL_FROM) / (TL_TO - TL_FROM) * 100));
    document.querySelectorAll("#tlGrid .tlg .r").forEach(row => {
      const nm = row.querySelector(".nm[onclick]"), m = nm && nm.getAttribute("onclick").match(/jumpCast\('([^']+)'\)/); if(!m || !m[1]) return;
      const cells = row.querySelector(".cells"); if(!cells) return;
      brkSegs(m[1], nowH).forEach(b => cells.insertAdjacentHTML("beforeend", `<div class="tlbrk" style="left:${p(b.s)}%;width:${Math.max(1, p(b.e) - p(b.s))}%" title="${esc(b.label)}">${esc(b.label)}</div>`));
    });
  }catch(e){}
  return r;
}; }
// 受付のキャストのタイムライン（その日のときだけ）
{ const __dtBrk = drawTimeline; drawTimeline = function(){
  const r = __dtBrk.apply(this, arguments);
  try{
    const el = $("castTimeline"), cid = $("f_cast") && $("f_cast").value, bar = el && el.querySelector(".bar");
    const other = $("f_day") && $("f_day").value && $("f_day").value !== day;
    if(bar && cid && !other) brkSegs(cid, brkToday() ? nowHour() : null).forEach(b => bar.insertAdjacentHTML("beforeend", `<div class="tlbrk" style="left:${pct(b.s)}%;width:${Math.max(1, pct(b.e) - pct(b.s))}%" title="${esc(b.label)}">${esc(b.label)}</div>`));
  }catch(e){}
  return r;
}; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .tlbrk{position:absolute;top:2px;bottom:2px;z-index:3;border-radius:6px;border:1.5px dashed #E08A00;color:#8A4B00;font-size:11px;font-weight:900;overflow:hidden;white-space:nowrap;padding:1px 4px;pointer-events:auto;
    background:repeating-linear-gradient(-45deg,rgba(255,200,90,.85) 0 6px,rgba(255,236,190,.85) 6px 12px)}
</style>`);
