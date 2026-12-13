/* 🌟 台帳：HPピックアップの文（2026/12/13 店長：写真の次に。新人は入店のときここで登録）
   ・🌟 HPピックアップのページのテンプレ（hp_pickup_tpl）と同じところに保存する → どちらで書いても同じ文
   ・お店ごと：タイトル（日付の後ろ）・本文・自由欄。日付と新人の印（🔰）はロボットがつける
   ・その子のお店（台帳の在籍店舗）だけ出す。空のお店は、ほかのお店の文を借りる（18・極門は借りない） */
const DPK_STORES = [["sakuramoon", "サクラムーン池袋"], ["cutie", "キューティー"], ["gyakuanal", "逆AF倶楽部"], ["lana_uguisu", "ラナ鶯谷"], ["lana_kinshi", "ラナ錦糸町"],
  ["dressgarden", "ドレスガーデン"], ["peachmoon", "ピーチムーン"], ["eighteen", "エイティーン"], ["gokumon", "極門"]];
const DPK_DUMMY = ["eighteen", "gokumon"];
const DPK_SAKURA_G = ["sakuramoon", "lana_uguisu", "lana_kinshi", "dressgarden", "peachmoon"];
let dpkCast = null, dpkRows = [], dpkSeq = 0;
function dpkStoresOf(c){
  const mine = Object.keys((c && c.stores) || {});
  const l = DPK_STORES.filter(([k]) => mine.includes(k));
  return l.length ? l : DPK_STORES.filter(([k]) => !DPK_DUMMY.includes(k));
}
function dpkHtml(){
  const c = dpkCast; if(!c) return "";
  const ed = typeof CAN_EDIT !== "undefined" && CAN_EDIT;
  return `<div class="hint" style="margin-bottom:8px">公式HPの「おすすめPICKUP」に毎朝ロボットが入れる文です。日付と新人の印（🔰）はロボットがつけるので、書かなくてOK。🌟 HPピックアップのページのテンプレと同じです（どちらで直しても同じ）。</div>`
    + dpkStoresOf(c).map(([k, label]) => {
      const t = dpkRows.find(r => r.store_key === k) || {}, has = !!(t.title || t.body);
      const borrow = !has && DPK_SAKURA_G.includes(k) ? dpkRows.find(r => DPK_SAKURA_G.includes(r.store_key) && (r.title || r.body)) : null;   // 12/14：サクラGの中だけで借りる
      const note = has ? (t.updated_at ? `${esc(String(t.updated_by || ""))} ${esc(new Date(t.updated_at).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }))}` : "")
        : borrow ? `空なので ${esc((DPK_STORES.find(s => s[0] === borrow.store_key) || ["", borrow.store_key])[1])} の文を借ります` : !DPK_SAKURA_G.includes(k) ? "空だとこのお店では選ばれません（このお店だけの文にします・ほかのお店の文は借りません）" : "空だと選ばれません";
      return `<div class="dpk" data-k="${k}"><div class="dpk-h"><b>${esc(label)}</b><small>${note}</small></div>
        <input class="dpk-t" placeholder="タイトル（日付の後ろ）例：迫力の20cmサイズ！" value="${esc(t.title || "")}" ${ed ? "" : "readonly"}>
        <textarea class="dpk-b" rows="4" placeholder="本文（4行くらい）" ${ed ? "" : "readonly"}>${esc(t.body || "")}</textarea>
        <details ${t.free ? "open" : ""}><summary class="hint" style="cursor:pointer">自由欄（ふだんは空でOK・改行は &lt;br&gt;）</summary><textarea class="dpk-f" rows="2" ${ed ? "" : "readonly"}>${esc(t.free || "")}</textarea></details>
        ${ed ? `<button type="button" class="btn btn-sm" onclick="dpkSave('${k}', this)">💾 保存</button>` : ""}</div>`;
    }).join("");
}
async function dpkLoad(){
  const box = $("dpkBox"); if(!box || !dpkCast) return;
  const seq = ++dpkSeq, id = dpkCast.id;
  try{ const r = q(await sb.from("hp_pickup_tpl").select("*").eq("cast_id", id)) || []; if(seq !== dpkSeq) return; dpkRows = r; }
  catch(e){ box.innerHTML = `<div class="hint">読めませんでした：${esc(e.message || e)}</div>`; return; }
  box.innerHTML = dpkHtml();
}
async function dpkSave(k, btn){
  if(!dpkCast || !(typeof CAN_EDIT !== "undefined" && CAN_EDIT)) return;
  const el = btn.closest(".dpk");
  const row = { store_key: k, cast_id: dpkCast.id, title: el.querySelector(".dpk-t").value.trim(), body: el.querySelector(".dpk-b").value.replace(/\s+$/, ""), free: el.querySelector(".dpk-f").value.trim(), updated_at: new Date().toISOString(), updated_by: operatorName() || "" };
  btn.disabled = true;
  try{ q(await sb.from("hp_pickup_tpl").upsert(row, { onConflict: "store_key,cast_id" })); dpkRows = dpkRows.filter(r => r.store_key !== k).concat([row]); toast("🌟 ピックアップの文を保存しました"); $("dpkBox").innerHTML = dpkHtml(); }
  catch(e){ toast("保存できませんでした：" + (e.message || e)); btn.disabled = false; }
}
// プロフを出したら、📷 写真 の次に「🌟 HPピックアップの文」
{ const __pp = paintProf; paintProf = function(){
  const r = __pp.apply(this, arguments);
  try{
    const ph = document.querySelector('details[data-p="photo"]');
    const c = typeof pf !== "undefined" && pf && pf.c;
    if(ph && c && c.id && !document.querySelector('details[data-p="pickup"]')){
      ph.insertAdjacentHTML("afterend", `<details ${pfAcc("pickup")}><summary class="pfHead">🌟 HPピックアップの文 <small style="font-weight:400;color:#9C8B8F">（公式HPの「おすすめPICKUP」・お店ごと）</small></summary><div class="pfBody"><div id="dpkBox"><div class="hint">⏳ 読んでいます…</div></div></div></details>`);
      if(!dpkCast || dpkCast.id !== c.id){ dpkCast = c; dpkRows = []; dpkLoad(); } else $("dpkBox").innerHTML = dpkHtml();
    }
  }catch(e){}
  return r;
}; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .dpk{border:1px solid #F0E4E8;border-radius:12px;padding:10px;margin-bottom:8px;display:flex;flex-direction:column;gap:6px}
  .dpk-h{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}.dpk-h small{color:#9C8B8F}
  .dpk input,.dpk textarea{width:100%;box-sizing:border-box}
  .dpk .btn{align-self:flex-start}
</style>`);
