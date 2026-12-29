/* ============================================================
   ⏱ タイムカードのずれ（2026/12/30 店長「夜の人のタイムカードミスが多い」・SQL 1114）
   ・回収明細で店長が「❌ ちがった」にした日 → 本人が記録簿を開いたときに、お知らせを1回だけ（見たら tc_ng_seen_at）
   ・お知らせは「ずれていた回数」だけ（中身は店長が本人と直接確かめる）。記録簿の画面には残さない（12/30 店長）
   ============================================================ */
async function tcnCheck(){
  try{
    if(!M.casts || KB.PRACTICE) return;
    const me = SP_ME(); if(!me) return;
    const r = await sb.from("kb_staff_work").select("biz_date").eq("staff_id", me).eq("tc_ng", true).is("tc_ng_seen_at", null)
      .order("biz_date").range(0, 999);   // 1000件OK（まだ見ていない分だけ）
    if(r.error) return;   // SQL 1114 がまだ
    const yet = r.data || [];
    if(!yet.length) return;
    notify("alarm", { 時間: "⏱ タイムカード", 内容: `${KB.operatorName()}さん、タイムカードとアプリの時刻がちがっていた日が ${yet.length}回 ありました。次から、タイムカードと同じ時刻で入れてください`, 名前: "" }, "");
    await sb.from("kb_staff_work").update({ tc_ng_seen_at: new Date().toISOString() }).eq("staff_id", me).in("biz_date", yet.map(x => x.biz_date));   // 1000件OK（日付を名ざし）
  }catch(e){ console.warn("tcnCheck", e); }
}
setTimeout(tcnCheck, 7000); setInterval(tcnCheck, 5 * 60000);
