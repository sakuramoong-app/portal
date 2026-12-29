/* 👤 自分の 写メ日記の声かけ「未実施」（2026/12/29 店長）
   ・ログインしている内勤（アカウントごと）の分だけ。🔔 の通知の上（📷 写メ日記の枠）にいつも出す
   ・「前回の出勤」の未実施の回数（と時間）はいつも見える。今日の分（ここまで）も出す
   ・それより前の出勤日は「▶ それより前の出勤日」（ふだん閉じる）を開くと、日ごとの回数の一覧
   ・未実施の数え方は 集計（stats_diaryask の dqMissed）と同じ：
       声かけの時間がすぎた・その前の1時間（11〜13時は13時）が0本・何も記録がない → その時間（声かけの時刻〜つぎの声かけの時刻）に出勤していた内勤の未実施
   ・記録は kb_diary_ask（SQL 1109）、出勤は kb_staff_work、本数は kb_heaven_diary */
const DM = { ok: false, me: "", days: [], at: 0, open: false, busy: false };
const DM_FROM = "2026-12-29";   // 声かけの記録をはじめた日
const dmSlots = d => DA_SLOTS.filter(e => e <= daClose(d) - 1);
const dmNext = (d, e) => { const ss = dmSlots(d), i = ss.indexOf(e); return i >= 0 && i < ss.length - 1 ? ss[i + 1] : e + 1; };
async function dmPage(make){
  const out = [];
  for(let from = 0;; from += 1000){
    const r = await make().range(from, from + 999);
    if(r.error) throw r.error;
    out.push(...(r.data || [])); if((r.data || []).length < 1000) break;
  }
  return out;
}
async function dmLoad(force){
  const me = typeof SP_ME === "function" ? SP_ME() : "";
  if(!me || DM.busy) return;
  if(!force && DM.me === me && Date.now() - DM.at < 10 * 60000) return;
  DM.busy = true;
  try{
    const today = KB.bizDateOf(), from = [addDays(today, -60), DM_FROM].sort().pop();
    const work = (await dmPage(() => sb.from("kb_staff_work").select("biz_date,clock_in,clock_out").eq("staff_id", me).gte("biz_date", from).lte("biz_date", today).order("biz_date")))   // 1000件OK（dmPage が range で全部読む）
      .filter(w => w.clock_in != null && w.clock_in !== "");
    const ds = [...new Set(work.map(w => w.biz_date))];
    let asks = [], posts = [];
    if(ds.length){
      asks = await dmPage(() => sb.from("kb_diary_ask").select("biz_date,slot").gte("biz_date", ds[0]).lte("biz_date", ds[ds.length - 1]).order("id"));   // 1000件OK（dmPage が range で全部読む）
      posts = await dmPage(() => sb.from("kb_heaven_diary").select("biz_date,posted_at").eq("store_key", "sakuramoon").gte("biz_date", ds[0]).lte("biz_date", ds[ds.length - 1]).order("pd"));   // 1000件OK（dmPage が range で全部読む）
    }
    DM.days = dmCalc(work, asks, posts, Date.now());
    Object.assign(DM, { ok: true, me, at: Date.now() });
  }catch(e){ console.warn("dmLoad", e); }
  finally{ DM.busy = false; }
  try{ if(typeof ncPaint === "function") ncPaint(); }catch(e){}
}
// 出勤した日ごとの未実施（新しい日が先）
function dmCalc(work, asks, posts, now){
  const ps = posts.map(p => ({ d: p.biz_date, t: Date.parse(p.posted_at) }));
  return work.map(w => {
    const d = w.biz_date, cin = Number(w.clock_in), cout = w.clock_out == null || w.clock_out === "" ? 99 : Number(w.clock_out);
    const miss = dmSlots(d).filter(e => {
      const nx = dmNext(d, e);
      if(daAt(d, nx).getTime() > now) return false;                  // まだ声かけの時間の中
      if(!(cin < nx && cout > e)) return false;                       // その時間に出勤していない
      const s = daAt(d, daStartOf(e)).getTime(), t = daAt(d, e).getTime();
      if(ps.some(p => p.t >= s && p.t < t)) return false;             // 1本でも上がっていた
      return !asks.some(a => a.biz_date === d && a.slot === e);        // 何か記録があればOK
    });
    return { d, miss };
  }).sort((a, b) => a.d < b.d ? 1 : -1);
}
const dmMd = d => { const x = daBase(d); return (x.getMonth() + 1) + "/" + x.getDate() + "(" + "日月火水木金土"[x.getDay()] + ")"; };
const dmTimes = l => l.map(e => daHm(e)).join("・");
function dmHtml(){
  if(!DM.ok) return "";
  const today = KB.bizDateOf(), t = DM.days.find(x => x.d === today), past = DM.days.filter(x => x.d < today);
  const prev = past[0], older = past.slice(1);
  const n = x => x.miss.length ? `<b class="dmN">${x.miss.length}回</b> <small>（${dmTimes(x.miss)}）</small>` : `<span class="dmOk">0回 ✓</span>`;
  return `<div class="dmBox"><div class="dmH">👤 ${esc(KB.operatorName() || "")}さんの 声かけ未実施 <small>（通知に記録しなかった回数）</small></div>
    <div class="dmL">前回の出勤 ${prev ? `${dmMd(prev.d)}：${n(prev)}` : "：<small>まだありません</small>"}</div>
    ${t ? `<div class="dmL">今日（ここまで）：${n(t)}</div>` : ""}
    ${older.length ? `<details class="dmOld" ${DM.open ? "open" : ""} ontoggle="DM.open=this.open"><summary>それより前の出勤日（${older.length}日・未実施 ${older.reduce((a, x) => a + x.miss.length, 0)}回）</summary>
      <table class="dmT"><tr><th>出勤日</th><th>未実施</th><th>時間</th></tr>${older.map(x => `<tr${x.miss.length ? ` class="ng"` : ""}><td>${dmMd(x.d)}</td><td>${x.miss.length}回</td><td>${dmTimes(x.miss)}</td></tr>`).join("")}</table></details>` : ""}
  </div>`;
}
{ const __sum = daSumHtml; daSumHtml = function(){ const h = __sum.apply(this, arguments); if(!h) return h; const m = dmHtml(); return m ? h.replace(/<\/div>\s*$/, () => m + "</div>") : h; }; }
setTimeout(() => dmLoad(true), 6000);
setInterval(() => dmLoad(), 5 * 60000);
document.head.insertAdjacentHTML("beforeend", `<style>
  .dmBox{border-top:1px dashed #F3D6E0;margin-top:6px;padding-top:5px;font-size:12.5px}
  .dmH{font-weight:800;margin-bottom:2px} .dmL{margin:2px 0}
  .dmN{color:#B42318} .dmOk{color:#2E7D4F;font-weight:700}
  .dmOld summary{cursor:pointer;font-weight:700;color:#7A6670;margin-top:3px}
  .dmT{border-collapse:collapse;margin-top:4px;font-size:12px;width:100%}
  .dmT th,.dmT td{border:1px solid #F3D6E0;padding:2px 6px;text-align:left} .dmT tr.ng td{background:#FFF1F1}
  html.kb-dark .dmT th,html.kb-dark .dmT td{border-color:#555} html.kb-dark .dmT tr.ng td{background:#4a2626}
</style>`);
