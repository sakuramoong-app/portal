/* ⭐ 12/9 店長：エイティーンの指名料は、公式HPの★の数 × 1,000円（★5 → 5,000円）
   ・前は 10/27 の公式HPを見て手で入れただけ（SQL 155）。あとから足した子（あっちゃんなど）は空 → ふつうの指名料 2,000円になっていた
   ・「⭐ ★から指名料をそろえる」：番号がある子ぜんぶ、公式HPのその子のページの★を読んで、ちがう子だけ直す
   ・「📥 公式HPからプロフを読む」のときも、★から指名料を入れる */
const STAR_SITE = { eighteen: "18-josokko-gakuen" };
// 公式HPのページの「★」：alt="★5" か alt="★★★"
function starOf(html){
  const m = String(html || "").match(/alt="★(\d+)"/) || String(html || "").match(/alt="(★+)"/);
  if(!m) return 0;
  return /^\d+$/.test(m[1]) ? Number(m[1]) : m[1].length;
}
async function starFee(storeKey, no){
  const site = STAR_SITE[storeKey]; if(!site || !no) return null;
  const r = await hpFn({ action: "hp_page", site, no: String(no) });
  if(!r || !r.ok) throw new Error((r && r.error) || "公式HPが読めませんでした");
  const n = starOf(r.html);
  return n ? n * 1000 : null;
}
async function starSyncAll(){
  if(!STAR_SITE[dmStore]) return;
  const list = dmList.filter(d => d.store_key === dmStore && d.active !== false && d.hp_no);
  if(!list.length){ toast("公式HPの番号が入っている子がいません"); return; }
  const btn = $("starAllBtn"); if(btn) btn.disabled = true;
  const changed = [], same = [], ng = [];
  for(const [i, d] of list.entries()){
    if(btn) btn.textContent = `⭐ 読んでいます… ${i + 1} / ${list.length}`;
    try{
      const fee = await starFee(d.store_key, d.hp_no);
      if(fee == null){ ng.push(d.name + "（★がない）"); continue; }
      if(Number(d.nomination_fee) === fee){ same.push(d.name); continue; }
      q(await sb.from("kb_dummy_names").update({ nomination_fee: fee }).eq("id", d.id));
      changed.push(`${d.name}：${d.nomination_fee != null ? Number(d.nomination_fee).toLocaleString() + "円" : "空（2,000円）"} → ${fee.toLocaleString()}円`);
      d.nomination_fee = fee;
    }catch(e){ ng.push(d.name + "（" + (e.message || e) + "）"); }
  }
  if(btn){ btn.disabled = false; btn.textContent = "⭐ 公式HPの★から指名料をそろえる"; }
  dmPaint();
  alert(`⭐ 公式HPの★から指名料をそろえました\n\n直した子（${changed.length}人）：\n${changed.join("\n") || "なし"}\n\nそのまま（${same.length}人）` + (ng.length ? `\n\n読めなかった子：\n${ng.join("\n")}` : ""));
}
{ const __p = dmPaint; dmPaint = function(){
  const r = __p.apply(this, arguments);
  try{
    if(CAN_EDIT && STAR_SITE[dmStore] && !$("starAllBtn") && $("dmBody"))
      $("dmBody").insertAdjacentHTML("afterbegin", `<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><button type="button" class="btn btn-ghost btn-sm" id="starAllBtn" onclick="starSyncAll()">⭐ 公式HPの★から指名料をそろえる</button><small style="color:var(--sub)">★の数 × 1,000円（★5 → 5,000円）。番号がある子ぜんぶ</small></div>`);
  }catch(e){}
  return r;
}; }
{ const __r = dmReadHp; dmReadHp = async function(id, quiet){
  const r = await __r.apply(this, arguments);
  try{
    const d = dmList.find(x => x.id === id); if(!d || !STAR_SITE[d.store_key]) return r;
    const no = Number(($("dm_hp_no") && $("dm_hp_no").value) || d.hp_no);
    const fee = await starFee(d.store_key, no), el = $("dm_nomination_fee");
    if(fee != null && el && Number(el.value) !== fee){ el.value = fee; toast(`⭐ 公式HPの★から、指名料を ${fee.toLocaleString()}円 にしました（「💾 保存」で決まります）`); }
  }catch(e){}
  return r;
}; }
