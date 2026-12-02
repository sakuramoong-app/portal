/* ============================================================
   ☕ 営業時間がおわっても仕事が1本もない子は、自動で「お茶」→ 今いない（2026/12/3 店長）
   ・営業時間のおわり：ふだんは 翌5:00、月曜は 22:00（その営業日の曜日で決める）
   ・その日に出勤（シフト）があって、予約が1本もない子（キャンセル・トビ・流れたは数えない）
   ・もうお茶・欠勤・中抜け・精算済・直帰の子はそのまま
   ・営業時間のおわりのあとで、だれかが手でその子の状態を変えていたら、もう自動ではさわらない（手で直したほうが勝ち）
   ・見るのは、今日と、きのうの営業日だけ（前の日を開いても、むかしの記録は変えない）
   ・記録簿を開いているパソコン（直せる人）が1分ごとに見る。何台で開いていても、同じことを2回はしない
   ============================================================ */
const AUTOTEA_CLOSE = { mon: 22, other: 29 };   // 営業時間のおわり（時。29 ＝ 翌5:00）
function autoTeaClose(d){ const w = new Date(d + "T12:00:00Z").getUTCDay(); return w === 1 ? AUTOTEA_CLOSE.mon : AUTOTEA_CLOSE.other; }
// その営業日の「営業時間のおわり」の時刻（ミリ秒）
function autoTeaCloseAt(d){ return Date.parse(d + "T00:00:00+09:00") + autoTeaClose(d) * 3600e3; }
function autoTeaTargets(){
  if(typeof tlRows !== "function" || !KB.CAN_EDIT) return [];
  const today = KB.bizDateOf(), y = new Date(Date.parse(today + "T12:00:00Z") - 864e5).toISOString().slice(0, 10);
  if(day !== today && day !== y) return [];
  const closeAt = autoTeaCloseAt(day);
  if(Date.now() < closeAt) return [];
  return tlRows().filter(x => {
    if(!x.c || !x.shift) return false;
    const cd = x.cd || {};
    if(cd.settled || ["お茶", "欠勤", "中抜け", "直帰"].includes(cd.status) || cd.direct_home) return false;
    const n = (x.bks || []).filter(b => b.r && !["cancel", "tobi", "flowed"].includes(b.r.status)).length;
    if(n > 0) return false;
    if(cd.updated_at && Date.parse(cd.updated_at) >= closeAt) return false;   // おわったあとに手で変えた
    return true;
  });
}
let autoTeaBusy = false;
async function autoTeaRun(){
  if(autoTeaBusy) return; autoTeaBusy = true;
  try{
    const list = autoTeaTargets();
    for(const x of list){
      const cid = x.c.id, cd = castDays[cid] || {};
      if(cd.status === "お茶") continue;
      try{
        const seat = typeof seatsOk !== "undefined" && seatsOk && typeof seatOf === "function" ? seatOf(cid) : null;
        if(seat) await leaveSeat(seat.id, true, "自動：営業時間がおわっても仕事なし → お茶");
        await saveDayPart(cid, { status: "お茶", standby: "" });
      }catch(e){ console.warn("autoTea", cid, e); }
    }
    if(list.length) toast(`☕ 営業時間がおわっても仕事がなかった ${list.length}人を「お茶」にしました（${list.map(castLabel).join("・")}）`);
  } finally { autoTeaBusy = false; }
}
setInterval(() => { try{ autoTeaRun(); }catch(e){} }, 60000);
setTimeout(() => { try{ autoTeaRun(); }catch(e){} }, 8000);
