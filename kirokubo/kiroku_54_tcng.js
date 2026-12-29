/* ============================================================
   ⏱ タイムカードのずれ（2026/12/30 店長「夜の人のタイムカードミスが多い」・SQL 1114）
   ・回収明細で店長が「❌ ちがった」にした日 → 本人が記録簿を開いたときにお知らせ（1回。見たら tc_ng_seen_at）
   ・「💴 内勤の日払い」に、今月のタイムカードのずれの回数（自分の分だけ。店長 OK「本人に見せて」）
   ============================================================ */
const TCN = { n: 0, me: "" };
const tcnMonth = () => KB.bizDateOf().slice(0, 7) + "-01";
const tcnMd = d => Number(String(d).slice(5, 7)) + "/" + Number(String(d).slice(8));
async function tcnCheck(){
  try{
    if(!M.casts || KB.PRACTICE) return;
    const me = SP_ME(); if(!me) return;
    TCN.me = me;
    const r = await sb.from("kb_staff_work").select("biz_date,tc_ng_note,tc_ng_seen_at").eq("staff_id", me).eq("tc_ng", true)
      .gte("biz_date", addDays(tcnMonth(), -62)).order("biz_date").range(0, 999);   // 1000件OK（1人・2か月ぶん）
    if(r.error) return;   // SQL 1114 がまだ
    const list = r.data || [];
    TCN.n = list.filter(x => x.biz_date >= tcnMonth()).length;
    tcnPaint();
    const yet = list.filter(x => !x.tc_ng_seen_at);
    if(!yet.length) return;
    const what = yet.map(x => `${tcnMd(x.biz_date)}（${x.tc_ng_note || "ちがっていました"}）`).join("・");
    notify("alarm", { 時間: "⏱ タイムカード", 内容: `${KB.operatorName()}さん、タイムカードとアプリの時刻がちがっていました：${what}。次から、タイムカードと同じ時刻で入れてください`, 名前: "" }, "");
    await sb.from("kb_staff_work").update({ tc_ng_seen_at: new Date().toISOString() }).eq("staff_id", me).in("biz_date", yet.map(x => x.biz_date));   // 1000件OK（日付を名ざし）
  }catch(e){ console.warn("tcnCheck", e); }
}
function tcnPaint(){
  const box = $("staffPayGrid"); if(!box || !TCN.me) return;
  const old = box.querySelector(".tcnCount"); if(old) old.remove();
  if(!TCN.n) return;
  box.insertAdjacentHTML("afterbegin", `<div class="warn tcnCount" style="margin-bottom:6px;font-weight:800">⏱ 今月のタイムカードのずれ：${TCN.n}回（店長が見くらべて、ちがっていた日）</div>`);
}
{ const __pSP54 = paintStaffPay; paintStaffPay = function(){ const r = __pSP54.apply(this, arguments); try{ tcnPaint(); }catch(e){} return r; }; }
setTimeout(tcnCheck, 7000); setInterval(tcnCheck, 5 * 60000);
