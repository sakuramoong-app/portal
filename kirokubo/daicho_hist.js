/* 🕘 キャスト台帳：項目ごとの変更の履歴（2026/12/29 店長：バックの履歴のような形で、全部の項目に）
   ・台帳の項目（master_cast_history・SQL 1108）とプロフの項目（prof_history・10/16 から）
   ・項目の名前の横に「🕘 3」→ 押すと、その項目の履歴（いつ・だれが・前 → 後）
   ・いちばん下に「🕘 この子の台帳の変更の履歴（全部）」
   ・📞 連絡先は「🕘 連絡先の変更の履歴」から（見た記録が残る）。1つずつ 🗑 で消せる */
let DH = { cid: null, rows: [], prof: [], no: false };
const DH_COL = {
  official_name: ["e_official", "正式な名前"], temp_name: ["e_temp", "仮の名前"], kana: ["e_kana", "ふりがな"], status: ["e_status", "状態"],
  join_date: ["e_join", "入店日"], leave_date: ["e_leave", "退店日"], aliases: ["e_aliases", "別名"], agg_name: ["e_agg", "集計の名前"],
  special_notes: ["e_special", "特記事項"], ng_notes: ["e_ng", "NG"], note: ["e_note", "メモ"], interval_min: ["e_interval", "インターバル"],
  name_history: ["e_nameHist", "過去の名前"], long_max: ["e_longMax", "長いコースの上限"], long_over: ["e_longOver", "上限をこえたとき"],
  area_note: ["e_station", "最寄り駅・各店までの時間"], look: ["e_lookWrap", "見た目"], stores: ["e_stores", "在籍店舗"], shift_name: ["", "サクラシフトの名前"],
  prof_id: ["", "プロフとのつなぎ"], room_ids: ["", "在籍ルーム"], notes_moved: ["e_notesMove", "メモの移動"], ranks: ["e_terms", "ランク"], onboarding: ["e_onb", "入店時情報"],
};
const DH_PROF = { interviewDate: ["e_interview", "面接日"], joinReason: ["e_joinReason", "入店理由"], leaveReason: ["e_leaveReason", "退店理由"], hotelPrefs: ["e_hotel", "ホテル"],
  comment: ["pf_c", "紹介文"], mgrComment: ["pf_m", "店長コメント"], options: ["", "オプション"], optMemo: ["", "オプションのメモ"], vibes: ["pf_b_vibes", "雰囲気"], castType: ["pf_b_castType", "タイプ"] };
const DH_PRIV = { phone: "📱 電話番号", address: "🏠 住所", station: "🚉 最寄り駅", birthday: "🎂 誕生日", memo: "📝 連絡のときの注意" };
// 項目 → 画面の場所（id）と名前
function dhWhere(h){
  if(h.src === "prof"){
    const p = String(h.field), m = p.match(/^storeProfiles\.([^.]+)\.(.+)$/);
    if(m){ const sk = m[1], f = m[2], st = (typeof stores !== "undefined" ? stores : []).find(s => s.key === sk), sl = st ? st.label : sk;
      const id = typeof pf !== "undefined" && pf && pf.sk === sk ? (f === "comment" ? "pf_c" : f === "mgrComment" ? "pf_m" : $("pf_b_" + f) ? "pf_b_" + f : "") : "";
      const lab = (typeof PF_BASIC !== "undefined" ? (PF_BASIC.find(([k]) => k === f) || [])[1] : "") || (DH_PROF[f] || [])[1] || f;
      return { id, label: "📝 プロフ（" + sl + "）" + lab, key: "p:" + p }; }
    const d = DH_PROF[p] || ["", p];
    return { id: d[0], label: "📝 プロフ " + d[1], key: "p:" + p };
  }
  const f = String(h.field), top = f.split(".")[0], sub = f.slice(top.length + 1);
  if(top === "onboarding" && sub){
    const st = (typeof ONB_STEPS !== "undefined" ? ONB_STEPS.find(([k]) => k === sub) : null);
    const id = $("onb_" + sub) ? "onb_" + sub : sub === "meds" || sub === "meds_other" ? "onb_medOther" : "e_onb";
    return { id, label: "入店時情報 " + (st ? st[1] : { ic: "IC", tabako: "たばこ", email: "メール", memo: "備考", meds: "よく使う薬", meds_other: "薬（そのほか）" }[sub] || sub), key: "m:" + (id === "e_onb" ? f : id) };
  }
  if(top === "stores" && sub){ const st = (typeof stores !== "undefined" ? stores : []).find(s => s.key === sub); return { id: "e_stores", label: "在籍店舗 " + (st ? st.label : sub), key: "m:stores" }; }
  const d = DH_COL[top] || ["", top];
  return { id: d[0], label: d[1] + (sub ? " " + sub : ""), key: "m:" + (d[0] || top) };
}
function dhVal(v){
  if(v == null || v === "") return "（なし）";
  if(typeof v === "boolean") return v ? "✓" : "なし";
  if(Array.isArray(v)) return v.length ? v.map(x => x && typeof x === "object" ? (x.name || JSON.stringify(x)) + (x.from || x.to ? `（${x.from || ""}〜${x.to || ""}）` : "") : String(x)).join("・") : "（なし）";
  if(typeof v === "object"){ if(v.at && Object.keys(v).length <= 2) return "✓ 済" + (v.by ? "（" + v.by + "）" : ""); return Object.entries(v).map(([k, x]) => k + "：" + (x && typeof x === "object" ? JSON.stringify(x) : x)).join("／"); }
  return String(v);
}
const dhWho = s => { let w = String(s || ""); try{ w = decodeURIComponent(w); }catch(e){} return w || "（自動・アプリ）"; };
const dhWhen = s => { const d = new Date(s); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
function dhAll(){ return DH.rows.map(r => Object.assign({ src: "m" }, r)).concat(DH.prof.map(r => ({ src: "prof", id: "p" + r.id, field: r.path, before: r.before, after: r.after, by_name: r.source === "cast" ? "キャスト本人" : r.by_name, at: r.at })))
  .filter(r => !/^\((新しく作成|削除)\)$/.test(r.field)).sort((a, b) => String(b.at).localeCompare(String(a.at))); }
function dhLine(h, withLabel){
  return `<div class="dhRow"><small>${esc(dhWhen(h.at))}・${esc(dhWho(h.by_name))}</small>${withLabel ? `<b>${esc(dhWhere(h).label)}</b>` : ""}<div><span class="dhB">${esc(dhVal(h.before).slice(0, 300))}</span> → <span class="dhA">${esc(dhVal(h.after).slice(0, 300))}</span></div></div>`;
}
async function dhLoad(cid){
  DH = { cid, rows: [], prof: [], no: false };
  if(!cid){ dhPaint(); return; }
  try{ const r = await sb.from("master_cast_history").select("id,field,before,after,by_name,at").eq("cast_id", cid).order("at", { ascending: false }).range(0, 999); if(r.error) DH.no = true; else DH.rows = r.data || []; }catch(e){ DH.no = true; }
  const c = (typeof casts !== "undefined" ? casts : []).find(x => x.id === cid);
  if(c && c.prof_id){ try{ const p = await sb.from("prof_history").select("id,path,before,after,by_name,source,at").eq("cast_id", c.prof_id).order("at", { ascending: false }).range(0, 999); DH.prof = p.error ? [] : (p.data || []); }catch(e){} }
  if(DH.cid === cid) dhPaint();
}
// 項目の名前の横に 🕘
function dhPaint(){
  const bg = $("editBg"); if(!bg) return;
  bg.querySelectorAll(".dhBtn").forEach(b => b.remove());
  const all = dhAll(), by = new Map();
  all.forEach(h => { const w = dhWhere(h); if(!w.id || !$(w.id)) return; if(!by.has(w.id)) by.set(w.id, []); by.get(w.id).push(h); });
  by.forEach((l, id) => {
    const el = $(id), f = el.closest(".f"), er = el.closest(".etRow"), lab = (f && f.querySelector(":scope > label")) || (er && er.querySelector(".etLab b"));
    const b = document.createElement("button"); b.type = "button"; b.className = "dhBtn"; b.dataset.for = id; b.textContent = "🕘 " + l.length; b.title = "この項目の変更の履歴";
    b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); dhOpen(id); };
    if(lab) lab.appendChild(b); else el.parentNode.insertBefore(b, el);
  });
  // いちばん下：全部
  let box = $("dhAllBox");
  const anchor = bg.querySelector('details.acc[data-acc="links"]') || [...bg.querySelectorAll("details.acc")].pop();
  if(!anchor) return;
  if(!box){ box = document.createElement("details"); box.id = "dhAllBox"; box.className = "acc"; }
  if(box.previousElementSibling !== anchor) anchor.parentNode.insertBefore(box, anchor.nextSibling);
  const open = box.open;
  box.innerHTML = `<summary class="sec">🕘 この子の台帳の変更の履歴（全部 ${all.length}）</summary><div class="dhList">${DH.no ? `<div class="hint">まだ使えません（SQL 1108 を実行してください）</div>` : ""}${all.length ? all.slice(0, 300).map(h => dhLine(h, true)).join("") : `<div class="hint">まだ履歴はありません（2026/12/29 から残ります。プロフは 10/16 から）</div>`}</div>`;
  box.open = open;
}
function dhOpen(id){
  const l = dhAll().filter(h => dhWhere(h).id === id);
  let p = $("dhPop");
  if(!p){ p = document.createElement("div"); p.id = "dhPop"; p.className = "modal-bg"; document.body.appendChild(p); p.addEventListener("click", e => { if(e.target === p) p.classList.remove("show"); }); }
  const name = l.length ? dhWhere(l[0]).label : "";
  p.innerHTML = `<div class="modal" style="max-width:560px"><button class="x" onclick="$('dhPop').classList.remove('show')">×</button><h2>🕘 ${esc(name)} の変更の履歴（${l.length}）</h2>
    <div class="dhList">${l.map(h => dhLine(h, l.some(x => dhWhere(x).label !== name))).join("")}</div></div>`;
  p.classList.add("show");
}
// 📞 連絡先の履歴（見たら記録が残る・1つずつ消せる）
async function dhPrivOpen(){
  const cid = editingId; if(!cid) return;
  let l = [];
  try{ l = q(await sb.rpc("cast_private_hist", { p_cast_id: cid, p_by: operatorName() })) || []; }
  catch(e){ toast("連絡先の履歴を開けませんでした（SQL 1108 は実行ずみ？）：" + (e.message || e)); return; }
  const box = $("dhPrivBox"); if(!box) return;
  box.innerHTML = l.length ? l.map(h => `<div class="dhRow"><small>${esc(dhWhen(h.at))}・${esc(dhWho(h.by_name))}</small><b>${esc(DH_PRIV[String(h.field).replace("private.", "")] || h.field)}</b>
      <button type="button" class="dhDel" title="この履歴を消す" onclick="dhPrivDel(${Number(h.id)})">🗑 消す</button>
      <div><span class="dhB">${esc(dhVal(h.before))}</span> → <span class="dhA">${esc(dhVal(h.after))}</span></div></div>`).join("")
    : `<div class="hint">まだ履歴はありません（2026/12/29 から残ります）</div>`;
}
async function dhPrivDel(id){
  if(!confirm("この連絡先の履歴を消しますか？（もとにはもどせません。消したことは記録に残ります）")) return;
  try{ q(await sb.rpc("cast_private_hist_del", { p_id: id, p_by: operatorName() })); toast("履歴を消しました"); dhPrivOpen(); }
  catch(e){ toast("消せませんでした：" + (e.message || e)); }
}
{ const __op = openPrivate; openPrivate = async function(){ const r = await __op.apply(this, arguments);
  const e = $("e_private"); if(e && $("p_phone") && !$("dhPrivBox")) e.insertAdjacentHTML("beforeend", `<details class="dhPriv" ontoggle="if(this.open)dhPrivOpen()"><summary>🕘 連絡先の変更の履歴</summary><div id="dhPrivBox"><div class="hint">読みこみ中…</div></div></details>`);
  return r; }; }
// 台帳を開いた・保存した・プロフのお店を切りかえた → 出しなおす
{ const __oe = openEdit; openEdit = function(id){ const r = __oe.apply(this, arguments); Promise.resolve(r).then(() => dhLoad(id)); return r; }; }
{ const __sa = kbSavedArea; kbSavedArea = function(a){ const r = __sa.apply(this, arguments); if(a === "cast" && editingId) setTimeout(() => dhLoad(editingId), 400); return r; }; }   // 台帳を保存したあと（saveCast の中身はさわらない）
let dhQ = false;
document.addEventListener("DOMContentLoaded", () => { const bg = $("editBg"); if(bg) new MutationObserver(() => { if(dhQ || !DH.cid) return; dhQ = true; setTimeout(() => { dhQ = false; const have = new Set([...bg.querySelectorAll(".dhBtn")].map(b => b.dataset.for)); if(dhAll().some(h => { const w = dhWhere(h); return w.id && $(w.id) && !have.has(w.id); })) dhPaint(); }, 200); }).observe(bg, { childList: true, subtree: true }); });
document.head.insertAdjacentHTML("beforeend", `<style>
  .dhBtn{font-family:inherit;font-size:11px;font-weight:800;border:1.5px solid #D9CFF5;background:#F6F2FF;color:#5E35B1;border-radius:99px;padding:0 7px;margin-left:6px;cursor:pointer;vertical-align:middle;line-height:18px}
  .dhList{display:flex;flex-direction:column;gap:4px;max-height:60vh;overflow:auto;padding:4px 0}
  .dhRow{font-size:12.5px;border-bottom:1px dashed #EEE;padding:4px 2px;word-break:break-all} .dhRow small{color:#9C8B8F;margin-right:6px} .dhRow b{margin-right:6px}
  .dhB{color:#9C8B8F;text-decoration:line-through} .dhA{color:#1a7a3a;font-weight:800}
  .dhDel{font-family:inherit;font-size:11px;border:1.5px solid #F4A3AA;background:#fff;color:#B42318;border-radius:99px;padding:0 7px;cursor:pointer;float:right}
  .dhPriv{margin-top:10px} .dhPriv>summary{cursor:pointer;font-weight:800;font-size:13px;color:#5E35B1}
</style>`);
