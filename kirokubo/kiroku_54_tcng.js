/* ============================================================
   ⏱ タイムカードのずれ（2026/12/30 店長「夜の人のタイムカードミスが多い」・SQL 1114）
   ・回収明細で店長が「❌ ちがった」にした日を数えて、月初に「先月のずれの回数」を本人にお知らせ（1回だけ）
   ・お知らせは回数だけ（中身は店長が本人と直接確かめる）。記録簿の画面には残さない
   ・今月の ❌ は、来月の月初まで出さない。お知らせしたら、先月の ❌ を全部「見た」（tc_ng_seen_at）にする
     （店長が月初のお知らせのあとに先月の ❌ を足したときは、その分でもう1回だけ出る）
   ============================================================ */
const tcnYmd = d => d.toISOString().slice(0, 10);
async function tcnCheck(){
  try{
    if(!M.casts || KB.PRACTICE) return;
    const me = SP_ME(); if(!me) return;
    const thisM = KB.bizDateOf().slice(0, 7) + "-01";
    const p = new Date(thisM + "T12:00:00Z"); p.setUTCMonth(p.getUTCMonth() - 1); const prevM = tcnYmd(p);
    const r = await sb.from("kb_staff_work").select("biz_date,tc_ng_seen_at").eq("staff_id", me).eq("tc_ng", true)
      .gte("biz_date", prevM).lt("biz_date", thisM).order("biz_date").range(0, 999);   // 1000件OK（1人・先月だけ）
    if(r.error) return;   // SQL 1114 がまだ
    const list = r.data || [], yet = list.filter(x => !x.tc_ng_seen_at);
    if(!yet.length) return;
    const mo = Number(prevM.slice(5, 7));
    notify("alarm", { 時間: "⏱ タイムカード", 内容: `${KB.operatorName()}さん、${mo}月にタイムカードとアプリの時刻がちがっていた日が ${list.length}回 ありました。次から、タイムカードと同じ時刻で入れてください`, 名前: "" }, "");
    await sb.from("kb_staff_work").update({ tc_ng_seen_at: new Date().toISOString() }).eq("staff_id", me).in("biz_date", yet.map(x => x.biz_date));   // 1000件OK（日付を名ざし）
  }catch(e){ console.warn("tcnCheck", e); }
}
setTimeout(tcnCheck, 7000); setInterval(tcnCheck, 5 * 60000);
