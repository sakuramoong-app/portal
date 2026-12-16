/* 📸 受付のキャスト一覧（写真）：今日の予約の見せ方・待機中（2026/12/17 店長）
   ・今より前に終わった予約は出さない（今仕事中ならその予約から、そうでなければ今からあと）
   ・出している予約のうち、もう「完了」にしたものは横線
   ・待機中の子は「⏳ 鶯谷で待機中」のように場所も出す
   ・ほかの日は今までどおり */
const cgH = iso => { const j = new Date(Date.parse(iso) + 9 * 3600e3); let h = j.getUTCHours() + j.getUTCMinutes() / 60; if(h < 8) h += 24; return h; };
{ const __cgJobs0 = cgJobs;
  cgJobs = function(cid){
    const bd = ($("f_day") && $("f_day").value) || day;
    if(bd !== day || day !== KB.bizDateOf() || typeof nowHour !== "function") return __cgJobs0.apply(this, arguments);
    const n = nowHour();
    const list = rows.filter(r => r.cast_id === cid && r.start_at && !["cancel", "tobi", "flowed"].includes(r.status) && !(editing && r.id === editing.id))
      .sort((a, b) => String(a.start_at).localeCompare(String(b.start_at)));
    const vis = list.filter(r => cgH(r.end_at || r.start_at) > n);   // まだ終わっていない（仕事中の予約も入る）
    const full = (castDays[cid] || {}).full_at;
    const chip = r => `<i class="${r.status === "done" ? "cg-done" : ""}" title="${esc((r.area || "") + " " + hm(r.start_at) + "〜" + hm(r.end_at))}${r.status === "done" ? "（完了）" : ""}">${esc(cgShort(r))}</i>`;
    const body = vis.length ? vis.slice(0, 3).map(chip).join("") + (vis.length > 3 ? `<i>＋${vis.length - 3}</i>` : "")
      : list.length ? `<i class="cg-none">このあと予約なし</i>` : `<i class="cg-none">予約なし</i>`;
    return `<span class="cg-jobs">${full ? `<b class="cg-full">🈵満了</b>` : ""}${body}${cgWaitTag(cid)}</span>`;
  }; }
// ⏳ 待機中（ボードと同じ判断）
function cgWaitTag(cid){
  try{
    if(day !== KB.bizDateOf() || typeof tlRows !== "function") return "";
    const x = tlRows().find(r => r.c && r.c.id === cid); if(!x) return "";
    const st = boardState(x); if(st !== "wait") return "";
    const col = boardCol(x, st) || "";
    return `<b class="cg-wait">⏳ ${esc(col ? col + "で" : "")}待機中</b>`;
  }catch(e){ return ""; }
}
document.head.insertAdjacentHTML("beforeend", `<style>
  #castGrid .cg-jobs i.cg-done{text-decoration:line-through;opacity:.6}
  #castGrid .cg-wait{flex-basis:100%;text-align:center;background:#FFF6D6;color:#8A6100;border-radius:6px;padding:0 4px}
</style>`);
// 🔎 探すのカード（12/17 店長）：前・次のかわりに、その日の予約の一覧（場所 時刻〜時刻。完了は横線）・待機中は場所も
function fsWaitTxt(cid){
  try{
    const x = typeof tlRows === "function" ? tlRows().find(r => r.c && r.c.id === cid) : null; if(!x) return "🏠 待機";
    const st = boardState(x), col = st === "wait" ? (boardCol(x, st) || "") : "";
    return st === "wait" ? `⏳ ${esc(col ? col + "で" : "")}待機中` : "🏠 待機";
  }catch(e){ return "🏠 待機"; }
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .fscard .fsc-jobs{display:flex;flex-wrap:wrap;gap:3px;align-items:center}
  .fscard .fsc-jobs span{background:#EEF4FF;color:#2b5aa8;border-radius:6px;padding:0 5px;font-weight:800;font-size:12px}
  .fscard .fsc-jobs span.dn{text-decoration:line-through;opacity:.6}
</style>`);
