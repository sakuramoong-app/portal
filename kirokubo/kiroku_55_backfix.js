/* 💴 バック未設定（2026/12/30 店長）
   ① 受付：お店（またはキャスト）を選んだとき、そのお店のランク（バック）が台帳になければ
      「○○さんは『お店』のバックが未設定です。あとで台帳に入れてください」
   ② 予約カード：コースのバックが0円の予約（手で報酬を入れたものはのぞく）に「⚠️ バック未設定」を光らせる
      押すと、そのキャストの台帳の「バック（ランク）・条件」を小窓で開く（?recalc＝この予約に最初から ✅）
   ③ kbRecalcBacks(req)：台帳で ✅ を入れた予約のバックを、受付の計算でもう一度出して入れなおす
      変えるのは バック（course_back・option_back・extra_back・nomi_back）だけ。料金・総額はそのまま
      精算済みを解除する日（req.unsettle）は、先に精算済をもどす */
let bfxBusy = false, bfxOpening = false, bfxWarned = "";
const bfxLive = r => r && !r.deleted && !["cancel", "tobi", "flowed"].includes(r.status);
function bfxUnset(r){ return bfxLive(r) && !r.kari_at && !!r.cast_id && r.back_override == null && !Number(r.course_back); }
// alert は画面が止まるので、ページの中に出すお知らせにする
function bfxPop(text){
  let bg = document.getElementById("bfxPopBg");
  if(!bg){
    bg = document.createElement("div"); bg.id = "bfxPopBg";
    bg.innerHTML = `<div class="bfxPop"><div class="bfxPopT"></div><button type="button" class="bfxPopOk">OK</button></div>`;
    document.body.appendChild(bg);
    bg.querySelector(".bfxPopOk").onclick = () => bg.classList.remove("show");
  }
  bg.querySelector(".bfxPopT").textContent = text;
  bg.classList.add("show");
}
// ① 受付：お店のランクがないとき
function bfxCheckRank(){
  if(bfxBusy || bfxOpening || !$("formBg") || !$("formBg").classList.contains("show")) return;
  const store = $("f_store").value, cid = $("f_cast").value; if(!store || !cid) return;
  const cast = M.casts.find(c => c.id === cid); if(!cast) return;
  const free = $("f_free").value, g = storeGroup(store);
  const rank = (free === "special_free" || free === "event_free") ? ranksOn(cast).event : ranksOn(cast)[g];
  const k = cid + "|" + store + "|" + free; if(rank || bfxWarned === k) return; bfxWarned = k;
  const sl = ((M.stores || []).find(s => s.key === store) || {}).label || store;
  bfxPop(`${castName(cid)}さんは「${sl}」のバックが未設定です。\nあとで台帳に入れてください。\n\n（予約カードに「⚠️ バック未設定」が光ります。押すと台帳の小窓が開きます）`);
}
{ const __of = openForm; openForm = function(){ bfxOpening = true; bfxWarned = ""; try{ return __of.apply(this, arguments); } finally { bfxOpening = false; } }; }
{ const __os = onStore; onStore = function(){ const op = bfxOpening, r = __os.apply(this, arguments); if(!op) setTimeout(bfxCheckRank, 0); return r; }; }
{ const __oc = onCast; onCast = function(){ const op = bfxOpening, r = __oc.apply(this, arguments); if(!op) setTimeout(bfxCheckRank, 0); return r; }; }
// ② 予約カードに「⚠️ バック未設定」
function bfxBadges(){
  rows.forEach(r => {
    const card = document.getElementById("rc-" + r.id); if(!card) return;
    let b = card.querySelector(":scope > .bfxBadge");
    if(!bfxUnset(r)){ if(b) b.remove(); return; }
    if(!b){ b = document.createElement("button"); b.type = "button"; b.className = "bfxBadge"; card.prepend(b); }
    b.textContent = "⚠️ バック未設定（押すと台帳で入れられます）";
    b.onclick = ev => { ev.stopPropagation(); bfxOpenTerms(r); };
  });
}
function bfxOpenTerms(r){
  const w = window.open(`index.html?cast=${encodeURIComponent(r.cast_id)}&sec=terms&recalc=${r.id}`, "kbBackTerms", "width=1100,height=900");
  if(!w) alert("小窓が開けませんでした。アドレスバーの右の「ポップアップ」の印で「常に許可」にしてください");
  else try{ w.focus(); }catch(e){}
}
{ const __rl = renderListTable; renderListTable = function(){ const r = __rl.apply(this, arguments); try{ bfxBadges(); }catch(e){ console.warn("bfxBadges", e); } return r; }; }
// ③ 計算しなおす
window.kbRecalcBacks = async function(req){
  if(bfxBusy) throw new Error("いま計算しなおしています。少し待ってください");
  if($("formBg") && $("formBg").classList.contains("show")) throw new Error("記録簿の受付の画面を閉じてから、もう一度押してください");
  const ids = (req && Array.isArray(req.ids) ? req.ids : []).map(Number).filter(Boolean);
  if(!ids.length) return { msg: "計算しなおす予約がありません" };
  bfxBusy = true;
  const keepDay = day, keepRows = rows, done = [], skip = [];
  try{
    for(const d of (req.unsettle || [])){
      q(await sb.from("kb_cast_days").update({ settled: false, settled_at: null, settle_snapshot: null }).eq("biz_date", d).eq("cast_id", req.cast_id));
    }
    const list = q(await sb.from("kb_reservations").select("*, kb_customers(*)").in("id", ids)) || [];
    for(const r of list){
      if(!bfxLive(r)){ skip.push(`${r.biz_date}：キャンセルなど`); continue; }
      day = r.biz_date; rows = [r];
      let c = null;
      try{ openForm(r.id); if($("f_day")) $("f_day").value = r.biz_date; c = calc(); }
      finally{ closeForm(); }
      if(!c){ skip.push(`${r.biz_date}：計算できませんでした`); continue; }
      if(c.backMissing && !c.courseBack){ skip.push(`${String(r.biz_date).slice(5)}：バック表に「${c.backMissing.rank}・${c.backMissing.key}」がありません`); continue; }
      if(!c.rank && !c.courseBack){ skip.push(`${String(r.biz_date).slice(5)}：まだこのお店のランクがありません`); continue; }
      const up = { course_back: c.courseBack, option_back: c.optionBack, extra_back: c.extra };
      if(typeof HAS_226 !== "undefined" && HAS_226) up.nomi_back = c.nomiBack || 0;
      const same = Object.keys(up).every(k => Number(r[k] || 0) === Number(up[k] || 0));
      if(!same){ up.updated_by = (req.by || KB.operatorName()) + "（💴台帳から計算しなおし）"; q(await sb.from("kb_reservations").update(up).eq("id", r.id)); }
      done.push({ id: r.id, d: r.biz_date, before: Number(r.course_back || 0) + Number(r.option_back || 0) + Number(r.extra_back || 0), after: up.course_back + up.option_back + up.extra_back, same });
    }
  } finally {
    day = keepDay; rows = keepRows; bfxBusy = false;
    try{ await loadDay(); }catch(e){}
  }
  const yen0 = v => Number(v || 0).toLocaleString() + "円";
  const msg = `${done.length}件 計算しなおしました` + (done.length ? "\n" + done.map(x => `・${String(x.d).slice(5)}　${yen0(x.before)} → ${yen0(x.after)}${x.same ? "（同じ）" : ""}`).join("\n") : "")
    + (skip.length ? `\n\nできなかった：${skip.length}件\n` + skip.map(s => "・" + s).join("\n") : "")
    + ((req.unsettle || []).length ? `\n\n精算済みを解除した日：${req.unsettle.join("・")}（もう一度「精算済」にしてください）` : "");
  return { msg, done, skip };
};
// 記録簿から開いていない台帳で ✅ を押したとき：たのまれた分を、ここで計算しなおす
async function bfxPending(){
  let req = null;
  try{ req = JSON.parse(localStorage.getItem("kbRecalcReq") || "null"); }catch(e){ req = null; }
  if(!req || !Array.isArray(req.ids) || Date.now() - Number(req.at || 0) > 24 * 3600e3){ try{ localStorage.removeItem("kbRecalcReq"); }catch(e){} return; }
  if(bfxBusy || ($("formBg") && $("formBg").classList.contains("show"))) { setTimeout(bfxPending, 5000); return; }
  try{ localStorage.removeItem("kbRecalcReq"); }catch(e){}
  try{ const res = await window.kbRecalcBacks(req); bfxPop("💴 台帳でたのまれた予約のバック\n" + res.msg); }
  catch(e){ bfxPop("💴 予約のバックを計算しなおせませんでした：" + (e.message || e)); }
}
window.addEventListener("storage", e => { if(e.key === "kbRecalcReq" && e.newValue) setTimeout(bfxPending, 500); });
setTimeout(function waitM(){ if(typeof M !== "undefined" && M.casts && M.casts.length && M.back && Object.keys(M.back).length) bfxPending(); else setTimeout(waitM, 2000); }, 3000);
document.head.insertAdjacentHTML("beforeend", `<style>
  .rescard > .bfxBadge{display:block;width:100%;margin:0 0 4px;padding:6px 10px;border:2px solid #E5484D;border-radius:10px;background:#FFF1F1;color:#C62828;font-weight:900;font-size:13.5px;cursor:pointer;text-align:left;animation:bfxGlow 1.4s ease-in-out infinite}
  #bfxPopBg{display:none;position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.35);align-items:center;justify-content:center}#bfxPopBg.show{display:flex}.bfxPop{background:#fff;color:#222;border:3px solid #E5484D;border-radius:14px;padding:18px 20px;max-width:420px;box-shadow:0 8px 30px rgba(0,0,0,.3)}.bfxPopT{white-space:pre-wrap;font-weight:800;font-size:15px;line-height:1.6}.bfxPopOk{margin-top:12px;width:100%;padding:8px;border:0;border-radius:10px;background:#E5484D;color:#fff;font-weight:900;font-size:15px;cursor:pointer}
  @keyframes bfxGlow{0%,100%{box-shadow:0 0 0 0 rgba(229,72,77,.0)}50%{box-shadow:0 0 0 5px rgba(229,72,77,.35)}}
</style>`);
