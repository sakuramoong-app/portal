/* ============================================================
   🗓 シフトが公式HP・媒体に入っていない子を、記録簿の「📢 お知らせ」に出す（2026/11/29 店長）
   ・内勤はサクラシフト・ポータルをわざわざ見ないので、いちばん見る記録簿に
   ・数えるもの（サクラシフトの「⚠️ 公式HP・媒体でやること」と同じ）
     ① 入らなかったシフト（hp_sync_log：14日・キャスト×媒体×週のいちばん新しい記録が失敗）
     ② 朝のチェック（SQL 981）で見つけた、入っていないシフト（そのあと入れたものはのぞく）
   ・入れられる日の外（口コミ情報局28日・駅チカ4日先から）だけの失敗は数えない
   ・押すとサクラシフトが開く（直すのはサクラシフトの「🌐 もう一度入れる」）
   ============================================================ */
const SC_URL = "https://sakuramoong-app.github.io/sakurashift-staff/index.html";
const scBiz = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const scAdd = (ds, n) => { const d = new Date(ds + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const scMon = ds => { const d = new Date(ds + "T12:00:00Z"), w = d.getUTCDay(); return scAdd(ds, w === 0 ? -6 : 1 - w); };
function scRangeOnly(r){
  const e = String(r.error_text || "");
  if(/出勤画面にない日です[^／]*28日先まで/.test(e)) return true;
  return false;   // 駅チカは 2026/11/30 から7日ぜんぶ入れる → 4日先からの失敗も、かくさずに出す
}
// 結果 → { casts: [{ cast, what: ["駅チカ（サクラムーン池袋）", …] }], au: 朝のチェックの状態 }
function scCollect(logs, run, jobs, okLogs, queue){
  // 11/30 店長：シフトアプリの紫「入れる待ち」にいる子・週は数えない（まとめて入れるで直る）
  const inQ = (cast, wk) => !!wk && (queue || []).some(q => q.cast_name === cast && q.wk === wk);
  const by = new Map(), add = (cast, what) => { if(!cast) return; if(!by.has(cast)) by.set(cast, new Set()); by.get(cast).add(what); };
  const seen = new Set();
  (logs || []).forEach(r => {
    const c = (r.casts && r.casts[0]) || {}, cast = c.cast || String(r.cast_name || "").replace(/（.*$/, "");
    const d0 = c.days && c.days[0] && c.days[0].date, key = r.store_key + "|" + cast + "|" + (d0 ? scMon(d0) : "");
    if(seen.has(key)) return; seen.add(key);
    if(r.ok === false && !scRangeOnly(r) && !inQ(cast, d0 ? scMon(d0) : "")) add(cast, r.store_label || r.store_key);
  });
  (jobs || []).forEach(j => {
    const key = j.kind === "hp" ? j.store : j.kind + ":" + j.store;
    ((j.result && j.result.issues) || []).forEach(is => {
      if((is.diffs || []).length && is.diffs.every(d => inQ(is.cast, (is.wk || {})[d.date]))) return;
      const fixed = (okLogs || []).some(l => l.store_key === key && String(l.at) > String(j.finished_at || "") && (l.casts || []).some(c => c && c.cast === is.cast));
      if(!fixed) add(is.cast, j.label);
    });
  });
  const au = !run ? "" : run.finished_at ? "done" : "running";
  return { casts: [...by.entries()].map(([cast, s]) => ({ cast, what: [...s] })), au, nJobs: (jobs || []).length, nDone: (jobs || []).filter(j => j.state === "done" || j.state === "error").length };
}
async function scLoad(){
  try{
    const since = new Date(Date.now() - 14 * 86400e3).toISOString();
    const { data: logs } = await sb.from("hp_sync_log").select("at,cast_name,store_key,store_label,casts,ok,error_text").gte("at", since).order("at", { ascending: false }).limit(500);
    let run = null, jobs = [], okLogs = [];
    try{
      const r = await sb.from("shift_audit_runs").select("created_at,finished_at,note").eq("run_date", scBiz()).maybeSingle();
      run = r && !r.error ? r.data : null;
      if(run){
        // 11/30：結果は issues だけ読む（errors・done までだと重い）
        jobs = (((await sb.from("shift_audit_jobs").select("kind,store,label,state,finished_at,issues:result->issues").eq("run_date", scBiz())).data) || []).map(j => ({ ...j, result: { issues: j.issues || (j.result && j.result.issues) || [] } }));
        okLogs = (logs || []).filter(l => l.ok === true && String(l.at) >= String(run.created_at));
      }
    }catch(e){}
    let queue = [];
    try{ const q = await sb.from("hp_sync_queue").select("cast_name,wk"); if(!q.error) queue = q.data || []; }catch(e){}
    scPaint(scCollect(logs, run, jobs, okLogs, queue));
  }catch(e){}
}
function scPaint(x){
  const col = document.querySelector("#kbNews .kbnc") || (document.getElementById("notice") || {}).parentNode;
  if(!col) return;
  let el = document.getElementById("scWarn");
  if(!x.casts.length){ if(el) el.remove(); return; }
  if(!el){ el = document.createElement("div"); el.id = "scWarn"; const h = col.querySelector(".kbnc-h"); h ? h.after(el) : col.prepend(el); }

  // 11/30 店長：名前は出さない（重い・見なくていい）。人数と「シフトアプリで確認 ▶」だけ
  el.innerHTML = `<a href="${SC_URL}" target="_blank" rel="noopener" class="sc-warn">
    <b>⚠️ シフトが入っていない子がいます（${x.casts.length}人）</b><span class="sc-go">シフトアプリで確認 ▶</span></a>`;
}
document.head.insertAdjacentHTML("beforeend", `<style>
  #scWarn{margin:0 0 6px}
  #scWarn .sc-warn{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;background:#FFF1F1;border:2px solid #E5484D;border-radius:12px;padding:7px 10px;color:#C62828;text-decoration:none;font-size:13px}



  #scWarn .sc-go{margin-left:auto;background:#E5638C;color:#fff;border-radius:10px;padding:4px 10px;font-weight:900;font-size:12.5px}
</style>`);
setTimeout(scLoad, 2500);
setInterval(scLoad, 300000);   // 5分ごと
/* 📣 シフトアプリからの知らせ（2026/11/30 店長）：シフトアプリの「公式HPに入れる」の確認の読みこみが終わった・まとめて入れるが終わった
   → 記録簿の上に出す（音つき。押すと消える）。同じパソコンで開いているときだけ届く（BroadcastChannel） */
function scTell(text){
  let el = document.getElementById("scTell");
  if(!el){ el = document.createElement("div"); el.id = "scTell"; document.body.appendChild(el); }
  el.innerHTML = `<span>${esc(String(text || ""))}</span><button type="button" onclick="this.parentNode.remove()">✕ 閉じる</button>`;
  try{ const A = window.AudioContext || window.webkitAudioContext, a = new A(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.value = .08; o.connect(g); g.connect(a.destination); o.start(); setTimeout(() => { o.frequency.value = 1175; }, 160); setTimeout(() => { o.stop(); a.close(); }, 360); }catch(e){}
}
try{ const ch = new BroadcastChannel("kb-shift-notify"); ch.onmessage = e => { if(e.data && e.data.text) scTell(e.data.text); }; }catch(e){}
document.head.insertAdjacentHTML("beforeend", `<style>
  #scTell{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:9600;display:flex;gap:10px;align-items:center;background:#EEF6FF;border:2.5px solid #2F6FB5;color:#1F4F80;border-radius:14px;padding:10px 14px;font-size:14.5px;font-weight:800;box-shadow:0 6px 20px rgba(0,0,0,.18);max-width:92vw}
  #scTell button{font-family:inherit;font-weight:800;border:1.5px solid #8FB6E0;background:#fff;color:#1F4F80;border-radius:10px;padding:5px 10px;cursor:pointer;white-space:nowrap}
</style>`);
