/* 📷 写メ日記の声かけ（2026/12/29 店長）
   ・ヘブン（サクラムーン池袋）の写メ日記が、その時間に1本も上がっていなければ鳴らす
     見る時間：11〜13時を13時ちょうどに／そのあと声かけは21時まで2時間ごと（15・17・19・21時）、22時からは1時間ごと（さいごは4時）。21時までは「その前の2時間」、22時からは「その前の1時間」が0本なら
     （月曜：声かけは21時がさいご・バーは23時まで。12/29 店長 2回め）
     ※ロボットは10分ごとにヘブンを読む。あとから日記が見つかったら、通知は自動で消える
   ・鳴らすのは「いまの時間」だけ。次の時間になったら前の時間は止まる（記録しなかったら、集計で「未実施」）
   ・声かけが必要な子＝待機中の子のうち、6時間以内に日記を上げていない子（上げていた子は声かけ不要）
     必要な子がいなければ鳴らさない（「声かけ不要」で記録）
   ・必要な子 ぜんぶに「公開／マイガール限定／動画」か「❌ 声かけできなかった（理由）」を入れて保存するまで、20分ごとに鳴る（12/29 10分→20分）
   ・通知には：1時間ごとの本数のバー／出勤してからまだ上げていない子（🟡＝いま待機中）とヘブンの日記ページ
   ・記録は kb_diary_ask（SQL 1109・1110）→ 集計の「📷 写メ日記」タブ */
const DA = { biz: "", posts: [], asks: [], ok: false, at: 0, form: {}, reason: {} };
const DA_KINDS = [["open", "📷 公開日記"], ["limit", "💗 マイガール限定"], ["movie", "🎬 動画日記"]];
// 12/29 店長（2回め）：本数は1時間ごとに見る（バー）。声かけは21時までは2時間ごと（13・15・17・19・21時）、そのあとは1時間ごと（22時〜4時）
const DA_SLOTS = [13, 15, 17, 19, 21, 22, 23, 24, 25, 26, 27, 28];   // 声かけする時刻（24＝0時 … 28＝4時）。月曜は21時がさいご
const daStartOf = e => e === 13 ? 11 : e <= 21 ? e - 2 : e - 1;   // 12/29 店長（3回め）：21時までは2時間分（13〜15時を15時に）・22時からは1時間分
// 営業時間にあわせる：さいごに見るのは「おわりの1時間前」
const daClose = biz => { const C = typeof AUTOTEA_CLOSE !== "undefined" ? AUTOTEA_CLOSE : { mon: 22, other: 29 }; return daBase(biz).getDay() === 1 ? C.mon : C.other; };
const daSlots = biz => DA_SLOTS.filter(e => e <= daClose(biz) - 1);
const daHm = h => (h % 24) + ":00";
const daLabel = e => daHm(daStartOf(e)) + "〜" + daHm(e);
function daBase(biz){ const [y, m, d] = String(biz).split("-").map(Number); return new Date(y, m - 1, d); }
const daAt = (biz, h) => new Date(daBase(biz).getTime() + h * 3600e3);
const daKey = s => String(s || "").normalize("NFKC").replace(/[\s　]/g, "");
const DA_DONE = ["ask", "fail", "none"];
// 👀 見本（12/29 店長：本番でどう出るか見たい）：kiroku.html?dapreview=20 → その日の20時半のつもりで出す（保存・読み上げはしない）。&dadate=2026-12-28 で日にちも
const DA_PV = (() => { try{ return Number(new URLSearchParams(location.search).get("dapreview")) || 0; }catch(e){ return 0; } })();
const DA_PVD = (() => { try{ return new URLSearchParams(location.search).get("dadate") || ""; }catch(e){ return ""; } })();
const daToday = () => (DA_PV && DA_PVD) || KB.bizDateOf();
const daNow = () => DA_PV ? new Date(daAt(daToday(), DA_PV).getTime() + 30 * 60000) : new Date();
async function daLoad(){
  if(typeof KB === "undefined" || !KB.CAN_EDIT) return;
  const biz = daToday();
  try{
    const out = [], since = daBase(biz).toISOString();   // その日の0時から（朝の分は「6時間以内」に使う）
    for(let from = 0;; from += 1000){
      const r = await sb.from("kb_heaven_diary").select("pd,girl_id,name,kind,posted_at").eq("store_key", "sakuramoon").gte("posted_at", since).order("pd").range(from, from + 999);
      if(r.error) throw r.error;
      out.push(...(r.data || [])); if((r.data || []).length < 1000) break;
    }
    // 🎀 1週間以内にマイガール限定を上げた子（12/29 店長：上げていない子に 🎀 をつける）
    const lim = new Set(); { const since7 = new Date(daNow().getTime() - 7 * 864e5).toISOString();
      for(let from = 0;; from += 1000){ const r = await sb.from("kb_heaven_diary").select("pd,name,girl_id").eq("store_key", "sakuramoon").eq("kind", "limit").gte("posted_at", since7).order("pd").range(from, from + 999); if(r.error) throw r.error; (r.data || []).forEach(p => { lim.add(daKey(p.name)); if(p.girl_id) lim.add("#" + p.girl_id); }); if((r.data || []).length < 1000) break; } }
    DA.lim7 = lim;
    // 🔗 ヘブンの女の子の番号：台帳に入っていない子は、この60日の日記から名前で（1日1回だけ読む）
    if(DA.gidDay !== biz){ const g = {}, s60 = new Date(daNow().getTime() - 60 * 864e5).toISOString();
      for(let from = 0;; from += 1000){ const r = await sb.from("kb_heaven_diary").select("pd,name,girl_id").eq("store_key", "sakuramoon").gte("posted_at", s60).order("pd").range(from, from + 999); if(r.error) break; (r.data || []).forEach(p => { if(p.girl_id) g[daKey(p.name)] = String(p.girl_id); }); if((r.data || []).length < 1000) break; }
      DA.gids = g; DA.gidDay = biz; }
    const a = await sb.from("kb_diary_ask").select("*").eq("biz_date", biz).order("id").range(0, 999);
    if(a.error) throw a.error;
    Object.assign(DA, { biz, posts: out, asks: a.data || [], ok: true, at: Date.now() });
  }catch(e){ DA.ok = false; }   // SQL 1109 の前など：鳴らさない
}
const daIn = (s, t) => DA.posts.filter(p => { const x = Date.parse(p.posted_at); return x >= s && x < t; });
const daCount = e => daIn(daAt(DA.biz, daStartOf(e)).getTime(), daAt(DA.biz, e).getTime()).length;
const daNext = e => { const ss = daSlots(DA.biz), i = ss.indexOf(e); return i >= 0 && i < ss.length - 1 ? ss[i + 1] : e + 1; };   // つぎの声かけの時刻まで「いまの時間」
const daDone = e => DA.asks.some(a => a.slot === e && DA_DONE.includes(a.result));
// いまの時間（見る時刻をすぎて、次の見る時刻の前）
function daCur(now){
  if(!DA.ok || DA.biz !== daToday()) return 0;
  now = now || daNow();
  const t = now.getTime();
  return daSlots(DA.biz).find(e => daAt(DA.biz, e).getTime() <= t && t < daAt(DA.biz, daNext(e)).getTime()) || 0;
}
// キャストのヘブンでの名前（日記と照らす）・女の子の番号
const daHvNames = c => [c.stores && c.stores.sakuramoon && c.stores.sakuramoon.name, c.official_name, c.temp_name].filter(Boolean);
// 12/29 店長：名前が少しちがっても数える（ヘブンの女の子の番号でも照らす）。種類（公開・限定・動画）はどれでも1本
function daPostsOf(c, s, t){ const ks = daHvNames(c).map(daKey), g = daGid(c); return daIn(s, t).filter(p => (g && String(p.girl_id || "") === g) || ks.includes(daKey(p.name))); }
function daGid(c){
  const w = c.onboarding && c.onboarding.wid; if(w && w.hv_sakuramoon) return String(w.hv_sakuramoon);
  const ks = daHvNames(c).map(daKey), p = DA.posts.find(x => x.girl_id && ks.includes(daKey(x.name)));
  if(p) return String(p.girl_id);
  const g = DA.gids && ks.map(k => DA.gids[k]).find(Boolean); return g || "";
}
const daNoLim = c => DA.lim7 && !daHvNames(c).some(n => DA.lim7.has(daKey(n))) && !(daGid(c) && DA.lim7.has("#" + daGid(c)));   // 🎀 1週間マイガール限定なし
const daUrl = gid => `https://www.cityheaven.net/tokyo/A1305/A130506/sakura_moon/girlid-${encodeURIComponent(gid)}/diary/`;
// ⏹ 1/1 店長：仕事終了（振り分け待ち）で、1時間以内に次の仕事がない子も「待機中」として数える
function daWaitOf(x, st){
  if(st === "wait") return true;
  if(st !== "ended") return false;
  let h = 0; try{ h = DA_PV ? DA_PV + .5 : nowHour(); }catch(e){ return false; }
  return !(x.bks || []).some(b => b.r && !["cancel", "tobi", "flowed", "done"].includes(b.r.status) && b.e > h && b.s < h + 1);
}
// 出勤中の子（サクラにいる子）：待機中か・6時間以内に上げたか・出勤してから上げたか
function daCasts(now){
  if(typeof day === "undefined" || day !== daToday() || typeof tlRows !== "function") return null;
  now = now || daNow();
  const t = now.getTime(), out = [];
  tlRows().forEach(x => {
    if(!x.c || !(x.c.stores && x.c.stores.sakuramoon) || !x.shift) return;
    let on = false; try{ on = DA_PV ? (x.shift.start <= DA_PV + .5 && DA_PV + .5 < x.shift.end) : onNowOf(x); }catch(e){}
    if(!on) return;
    let st = ""; try{ st = DA_PV ? ((x.bks || []).some(b => b.s <= DA_PV + .5 && DA_PV + .5 < b.e) ? "work" : "wait") : boardState(x); }catch(e){}
    const inAt = daAt(DA.biz, x.shift.start).getTime();
    out.push({ id: x.c.id, name: castLabel(x), hv: daHvNames(x.c)[0] || castLabel(x), gid: daGid(x.c), lim: daNoLim(x.c), wait: daWaitOf(x, st), end: st === "ended", st,
      in6: daPostsOf(x.c, t - 6 * 3600e3, t + 60000).length > 0, sinceIn: daPostsOf(x.c, inAt, t + 60000).length });
  });
  return out;
}
// 今日（営業日）出勤した子（出勤時刻をすぎた・欠勤でない）：出勤してから上げた本数・いま待機中か
function daToday1(now){
  if(typeof day === "undefined" || day !== daToday() || typeof tlRows !== "function") return null;
  now = now || daNow();
  const t = now.getTime(), h = (t - daBase(DA.biz).getTime()) / 3600e3, out = [];
  tlRows().forEach(x => {
    if(!x.c || !(x.c.stores && x.c.stores.sakuramoon) || !x.shift || x.shift.start > h) return;
    if(x.cd && x.cd.status === "欠勤") return;
    let st = ""; try{ st = DA_PV ? ((x.shift.start <= DA_PV + .5 && DA_PV + .5 < x.shift.end) ? ((x.bks || []).some(b => b.s <= DA_PV + .5 && DA_PV + .5 < b.e) ? "work" : "wait") : "") : (onNowOf(x) ? boardState(x) : ""); }catch(e){}
    out.push({ id: x.c.id, name: castLabel(x), gid: daGid(x.c), lim: daNoLim(x.c), wait: daWaitOf(x, st), sinceIn: daPostsOf(x.c, daAt(DA.biz, x.shift.start).getTime(), t + 60000).length, pre: daPostsOf(x.c, daAt(DA.biz, 6).getTime(), daAt(DA.biz, x.shift.start).getTime()).length });
  });
  return out;
}
// 声かけが必要な子＝待機中で、6時間以内に上げていない子
const daNeed = cs => (cs || []).filter(o => o.wait && !o.in6);
// いま鳴らす時間（0本・まだ記録していない・必要な子がいる）
function daDue(now){
  const e = daCur(now); if(DA_PV) return e ? [e] : [];   // 見本：本数があっても赤で見せる
  if(!e || daDone(e) || daCount(e) > 0) return [];
  const cs = daCasts(now);
  if(cs && !daNeed(cs).length){ daSkip(e, cs); return []; }
  return [e];
}
// 声かけ不要（必要な子がいない）→ 1回だけ記録（集計で「未実施」にしないため）
let DA_SKIPPING = {};
async function daSkip(e, cs){
  if(DA_PV || DA.asks.some(a => a.slot === e) || DA_SKIPPING[e]) return;
  DA_SKIPPING[e] = 1;
  const w = cs.filter(o => o.wait);
  const row = { biz_date: DA.biz, slot: e, result: "skip", memo: w.length ? "待機中の子は6時間以内に上げていた：" + w.map(o => o.name + (o.end ? "（振り分け待ち）" : "")).join("・") : "待機中の子がいない", staff: KB.operatorName() || "" };
  try{ q(await sb.from("kb_diary_ask").insert(row)); DA.asks.push(row); }catch(x){ delete DA_SKIPPING[e]; }
}
// 1時間ごとの本数のバー（12/29 店長：12時〜営業のおわりまで。ふだんは翌5時まで・月曜は22時まで）
const daBarEnd = biz => daBase(biz).getDay() === 1 ? 23 : daClose(biz);   // 月曜は23時まで見る（声かけは21時がさいご）
const daHours = biz => { const out = []; for(let h = 12; h < daBarEnd(biz); h++) out.push(h); return out; };
function daBarHtml(){
  if(!DA.ok) return "";
  const now = daNow().getTime(), hs = daHours(DA.biz);
  const ns = hs.map(h => ({ h, n: daIn(daAt(DA.biz, h).getTime(), daAt(DA.biz, h + 1).getTime()).length, fut: daAt(DA.biz, h).getTime() > now, now: daAt(DA.biz, h).getTime() <= now && now < daAt(DA.biz, h + 1).getTime() }));
  const mx = Math.max(1, ...ns.map(x => x.n));
  return `<div class="daBar" title="1時間ごとの写メ日記の本数（ヘブン サクラムーン）">${ns.map(x => `<div class="daB${x.fut ? " fut" : x.n ? "" : " z"}${x.now ? " now" : ""}" title="${x.h % 24}:00〜${(x.h + 1) % 24}:00：${x.fut ? "まだ" : x.n + "本"}"><i style="height:${x.fut ? 0 : Math.round(3 + 24 * x.n / mx)}px"></i><b>${x.fut ? "" : x.n}</b><small>${x.h % 24}</small></div>`).join("")}</div>`;
}
// 今日出勤してから1本も上げていない子（🟡＝いま待機中）
function daNotYetHtml(cs){
  const l = (cs || []).filter(o => !o.sinceIn).sort((a, b) => b.wait - a.wait);
  if(!l.length) return `<div class="daNy"><b>出勤してから0本の子：</b><span class="daNyNone">いません ✓</span></div>`;
  // 12/29 店長：🎀 はここには出さない（「1週間マイガール限定なし」の一覧だけ）。出勤の前に上げていた子は（出勤前に○本）と出す
  return `<div class="daNy"><b>出勤してから0本の子（${l.length}人）：</b>${l.map(o => `<span class="daNyC${o.wait ? " w" : ""}" title="${o.wait ? "いま待機中" : ""}">${o.wait ? "🟡" : ""}${esc(o.name)}${o.pre ? `<small class="daPre">（出勤前に${o.pre}本）</small>` : ""}${o.gid ? `<a href="${esc(daUrl(o.gid))}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="ヘブンのこの子の写メ日記">🔗</a>` : ""}</span>`).join("")}<small>🟡＝いま待機中</small></div>`;
}
// 🔔 の一覧の上にいつも出す（写メ日記の枠の外）：1時間ごとの本数・出勤してから0本の子
function daSumHtml(){
  if(!DA.ok || DA.biz !== daToday()) return "";
  return `<div id="daSum"><div class="daSumH">📷 写メ日記（ヘブン サクラムーン）${DA_PV ? `<span class="daPv">👀 見本 ${DA_PV}時半</span>` : ""}</div>${daBarHtml()}${daToday1() ? daNotYetHtml(daToday1()) + daLimHtml(daToday1()) : `<div class="daNy"><small>記録簿を「今日」にすると、出勤してから0本の子が出ます</small></div>`}</div>`;
}
// 🔔 の一覧に出す
//   12/29 店長：写メ日記の通知は いつも1枠だけ（声かけが必要なときは赤。それ以外は白で、いまの本数・バー・まだ上げていない子）
function daRowsHtml(){
  if(!DA.ok || DA.biz !== daToday()) return "";
  const now = daNow().getTime(), ss = daSlots(DA.biz);
  if(!ss.length || now < daAt(DA.biz, daStartOf(ss[0])).getTime() || now >= daAt(DA.biz, ss[ss.length - 1] + 1).getTime()) return "";   // 営業時間の外は出さない
  const e = daDue()[0], cs = daCasts(), need = daNeed(cs), cur = daCur();
  const tx = e ? `${daLabel(e)} に写メ日記が1本も上がっていません。${need.length ? `待機中の ${need.map(o => esc(o.name)).join("・")} に声かけを` : "待機中の子に声かけを"}`
    : cur ? (daCount(cur) ? `${daLabel(cur)}：${daCount(cur)}本 上がっています ✓` : daDone(cur) ? `${daLabel(cur)}：声かけを記録ずみ ✓` : `${daLabel(cur)}：声かけが必要な子はいません ✓`)
    : `いまの本数（${daLabel(ss[0])} は ${daHm(ss[0])} に見ます）`;
  return `<div class="ncRow ${e ? "lv3" : "lv1"} daRowNc"><span class="ncIc" style="--ncC:#B2456B">📷</span>
    <div class="ncBody"><div class="ncT${e ? " go" : ""}" ${e ? `onclick="daOpen(${e})"` : ""}>写メ日記${e ? `<span class="ncTag lv3">大事</span>` : ""}</div>${DA_PV ? `<div class="daPv">👀 見本（${DA.biz} ${DA_PV}時半のつもり・保存はしません）${e && daCount(e) ? `：本当はこの時間 ${daCount(e)}本 上がっているので鳴りません` : ""}</div>` : ""}<div class="ncTx${e ? " go" : ""}" ${e ? `onclick="daOpen(${e})"` : ""}>${tx}</div>
      ${e ? `<small>声かけを記録するまで20分ごとに鳴ります（次の声かけの時間になったら止まります）</small>` : ""}</div>
    ${e ? `<div class="ncBtns"><button type="button" class="ok" onclick="daOpen(${e})">📷 声かけを記録</button></div>` : ""}</div>`;
}
NC_CAT.diary = { l: "写メ日記", i: "📷", bg: "#B2456B" };
{ const __co = ncCatOf; ncCatOf = function(n){ return n && n.kind === "diary" ? "diary" : __co.apply(this, arguments); }; }
{ const __cn = ncCounts; ncCounts = function(){ const c = __cn.apply(this, arguments); const n = daDue().length; c.da = n; c.n += n; if(n) c.red = true; return c; }; }
{ const __mk = ncMark; ncMark = function(id){ if(String(id || "").startsWith("da:")){ daOpen(Number(String(id).slice(3))); return; } return __mk.apply(this, arguments); }; }
{ const __np = ncPaint; ncPaint = function(){
  const r = __np.apply(this, arguments);
  const l = $("ncPanel") && $("ncPanel").querySelector(".ncL");
  if(l && !$("daSum")){ const sh = daSumHtml(); if(sh) l.insertAdjacentHTML("beforebegin", sh); }
  if(l && ncTab === "" && ncCat === "all"){ const html = daRowsHtml(); if(html){ l.querySelectorAll(".ncRow").forEach(x => { if(!x.querySelector(".ncBtns") && /ありません/.test(x.textContent)) x.remove(); }); l.insertAdjacentHTML("afterbegin", html); } }
  return r;
}; }
// 鳴らす：いまの時間だけ。はじめて＋保存するまで20分ごと（この端末で）
function daTick(){
  if(DA_PV){ if(!daTick.pv){ daTick.pv = 1; ncOpen = true; } ncPaint(); return; }   // 見本：鳴らさない・一覧を開く
  const due = daDue(); ncPaint();
  if(!due.length) return;
  const e = due[0];
  let last = {}; try{ last = JSON.parse(localStorage.getItem("kbDaRing2") || "{}"); }catch(x){}
  const k = DA.biz + "#" + e;
  if(last.k === k && Date.now() - last.t < 20 * 60000) return;
  try{ localStorage.setItem("kbDaRing2", JSON.stringify({ k, t: Date.now() })); }catch(x){}
  { const tb = $("ncToast"); if(tb) [...tb.children].forEach(c => { if(/写メ日記が0本/.test(c.textContent)) c.remove(); }); }   // ポップアップも1つだけ
  ncToast({ kind: "diary", id: "da:" + e, text: `📷 ${daLabel(e)} 写メ日記が0本。待機中の子に声かけを`, jump: `daOpen(${e})` });
  if(!ncVoiceOff()){ try{ if(typeof beep === "function") beep(); }catch(x){} try{ setTimeout(() => speak("写メ日記が上がっていません。待機中の子に声かけしてください"), 600); }catch(x){} }
}
/* ---------- 声かけを記録する画面 ---------- */
function daOpen(e){
  if(!e) return;
  let bg = $("daBg");
  if(!bg){ bg = document.createElement("div"); bg.id = "daBg"; bg.className = "modal-bg"; bg.onclick = ev => { if(ev.target === bg) bg.classList.remove("show"); }; document.body.appendChild(bg); }
  const memo = $("daMemo") ? $("daMemo").value : "";
  const cs = daCasts();
  const F = DA.form[e] || (DA.form[e] = {}), R = DA.reason[e] || (DA.reason[e] = {});
  const need = daNeed(cs);   // 12/29 店長：候補は「いま声をかけるべき子」だけ（待機中・6時間以内に上げていない）
  const row = (o, must) => { const ks = F[o.id] || [], fail = R[o.id] != null, set = ks.length || (fail && String(R[o.id]).trim());
    return `<div class="daRow${set ? " on" : must ? " must" : ""}"><b>${esc(o.name)}</b>${o.lim ? `<span class="daLim">🎀 1週間マイガール限定なし</span>` : ""}${o.gid ? `<a href="${esc(daUrl(o.gid))}" target="_blank" rel="noopener" title="ヘブンのこの子の写メ日記">🔗 日記</a>` : ""}${o.st && !o.wait ? `<small>${o.st === "work" ? "仕事中" : "出勤前・予約スタート"}</small>` : ""}${!o.sinceIn ? `<small>出勤してからまだ0本</small>` : ""}
    <div class="daK">${DA_KINDS.map(([k, l]) => `<button type="button" class="${ks.includes(k) ? "on" : ""}" onclick="daKind(${e},'${esc(o.id)}','${k}')">${l}</button>`).join("")}<button type="button" class="ng${fail ? " on" : ""}" onclick="daFail(${e},'${esc(o.id)}')">❌ 声かけできなかった</button></div>
    ${fail ? `<input class="daWhy" data-cid="${esc(o.id)}" maxlength="120" placeholder="できなかった理由（必ず）例：寝ていた・電話に出ない・移動中" value="${esc(R[o.id] || "")}" oninput="DA.reason[${e}]['${esc(o.id)}']=this.value">` : ""}</div>`; };
  bg.innerHTML = `<div class="modal daM"><button class="x" onclick="$('daBg').classList.remove('show')">×</button>
    <h2>📷 写メ日記の声かけ（${daLabel(e)}）</h2>
    <div class="daHint">この時間、ヘブン（サクラムーン）の写メ日記は <b>0本</b> でした。<b>声かけが必要な子 ぜんぶ</b>に、お願いしたもの（いくつでも）か「❌ 声かけできなかった＋理由」を入れてください</div>
    ${daBarHtml()}
    ${cs ? (need.length ? `<div class="daL">🟡 声かけが必要な子（待機中・6時間以内に上げていない）</div>${need.map(o => row(o, true)).join("")}` : `<div class="daHint">いま声かけが必要な子はいません</div>`)
      : `<div class="daHint">記録簿を「今日」にすると、待機中の子が出ます</div>`}
    <input id="daMemo" maxlength="200" placeholder="メモ（あれば）">
    <div class="daBt"><button type="button" class="btn" onclick="daSave(${e})">✓ 保存</button>
      ${cs && !need.length ? `<button type="button" class="btn btn-ghost" onclick="daNone(${e})">待機中の子がいない（確認した）</button>` : ""}</div></div>`;
  bg.classList.add("show");
  if($("daMemo")) $("daMemo").value = memo;
}
function daKind(e, cid, k){ const F = DA.form[e] || (DA.form[e] = {}); const l = F[cid] || (F[cid] = []); const i = l.indexOf(k); if(i >= 0) l.splice(i, 1); else l.push(k); if(l.length && DA.reason[e]) delete DA.reason[e][cid]; daOpen(e); }
function daFail(e, cid){ const R = DA.reason[e] || (DA.reason[e] = {}); if(R[cid] != null) delete R[cid]; else { R[cid] = ""; if(DA.form[e]) delete DA.form[e][cid]; } daOpen(e); const w = document.querySelector(`.daWhy[data-cid="${CSS.escape(cid)}"]`); if(w) w.focus(); }
async function daSave(e){
  if(DA_PV){ alert("👀 見本なので保存しません"); return; }
  const F = DA.form[e] || {}, R = DA.reason[e] || {}, cs = daCasts() || [], need = daNeed(cs);
  const left = need.filter(o => !(F[o.id] || []).length && !(R[o.id] != null && String(R[o.id]).trim()));
  if(left.length){ alert("まだ入っていない子がいます：" + left.map(o => o.name).join("・") + "\n声をかけた子は「公開日記／マイガール限定／動画日記」を、声をかけられなかった子は「❌ 声かけできなかった」と理由を入れてください"); return; }
  const noWhy = Object.entries(R).filter(([, v]) => !String(v).trim());
  if(noWhy.length){ alert("「❌ 声かけできなかった」の理由を入れてください"); return; }
  const me = KB.operatorName() || "", memo = ($("daMemo") ? $("daMemo").value : "").trim(), nm = cid => { const o = cs.find(x => x.id === cid); return o ? (o.hv || o.name) : ""; };
  const rows = Object.entries(F).filter(([, l]) => l.length).map(([cid, l]) => ({ biz_date: DA.biz, slot: e, cast_id: cid, cast_name: nm(cid), kinds: l.slice(), result: "ask", memo, staff: me }))
    .concat(Object.entries(R).map(([cid, why]) => ({ biz_date: DA.biz, slot: e, cast_id: cid, cast_name: nm(cid), kinds: [], result: "fail", memo: String(why).trim() + (memo ? "／" + memo : ""), staff: me })));
  if(!rows.length){ alert("声をかけた子か、声かけできなかった子を入れてください"); return; }
  try{ q(await sb.from("kb_diary_ask").insert(rows)); DA.asks.push(...rows); delete DA.form[e]; delete DA.reason[e]; toast(`📷 声かけを記録しました（${rows.length}人）`); $("daBg").classList.remove("show"); }
  catch(x){ toast("保存できませんでした：" + (x.message || x)); }
  ncPaint();
}
async function daNone(e){
  if(DA_PV){ alert("👀 見本なので保存しません"); return; }
  if(!confirm("いま待機中の子はいない、で記録しますか？")) return;
  const row = { biz_date: DA.biz, slot: e, result: "none", memo: ($("daMemo") ? $("daMemo").value : "").trim(), staff: KB.operatorName() || "" };
  try{ q(await sb.from("kb_diary_ask").insert(row)); DA.asks.push(row); toast("記録しました"); $("daBg").classList.remove("show"); }
  catch(x){ toast("保存できませんでした：" + (x.message || x)); }
  ncPaint();
}
setTimeout(() => { daLoad().then(daTick); }, 4000);
setInterval(() => { daLoad().then(daTick); }, 2 * 60000);
document.head.insertAdjacentHTML("beforeend", `<style>
  #daBg{z-index:1300 !important} #daBg .daM{max-width:580px}   /* 通知の一覧より前に */
  body:has(#daBg.show) #ncToast, body:has(#rmBg.show) #ncToast{display:none}
  .daHint{font-size:13px;color:#8C7B80;margin:2px 0 10px}
  .daL{font-weight:900;margin:6px 0 4px}
  .daOk{font-size:13px;color:#2e8b57;font-weight:800;margin:4px 0 8px}
  .daRow{border:1.5px solid #F0E0E6;border-radius:12px;padding:8px 10px;margin:0 0 6px;background:#fff}
  .daRow.must{border-color:#E5484D} .daRow.on{border-color:#2e8b57;background:#F1FBF4}
  .daRow small{margin-left:6px;color:#8C7B80} .daRow a{margin-left:8px;font-size:12.5px;font-weight:800;color:#B2456B}
  .daK{display:flex;gap:5px;flex-wrap:wrap;margin-top:6px}
  .daK button{font-family:inherit;font-weight:800;font-size:13px;border:1.5px solid #E7D5DC;background:#fff;border-radius:99px;padding:5px 10px;cursor:pointer}
  .daK button.on{background:#2e8b57;border-color:#2e8b57;color:#fff} .daK button.ng.on{background:#B42318;border-color:#B42318}
  .daWhy{width:100%;box-sizing:border-box;margin-top:6px;font-family:inherit;font-size:14px;padding:7px 10px;border:1.5px solid #E5484D;border-radius:10px}
  .daOther{margin:6px 0} .daOther summary{cursor:pointer;font-weight:800;color:#8C7B80}
  #daMemo{width:100%;box-sizing:border-box;font-family:inherit;font-size:14px;padding:8px 10px;border:1.5px solid #E7D5DC;border-radius:10px;margin:6px 0}
  .daBt{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
  .daBar{display:flex;gap:3px;align-items:flex-end;margin:6px 0 4px;overflow-x:auto}
  .daB{display:flex;flex-direction:column;align-items:center;min-width:22px;font-size:10.5px;line-height:1.15}
  .daB i{display:block;width:14px;background:#E5638C;border-radius:3px 3px 0 0}
  .daB.z i{background:#E5484D;opacity:.35} .daB.z b{color:#C62828}
  .daB.now{outline:2px solid #B2456B;border-radius:4px}
  .daB small{color:#8C7B80}
  .daNy{font-size:12.5px;margin:4px 0;display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center}
  .daNyC{background:#F6F0F3;border-radius:99px;padding:1px 8px} .daNyC.w{background:#FFF3C4;font-weight:800}
  .daNyC a{margin-left:3px;text-decoration:none}
  .daPv{font-size:12px;font-weight:900;color:#6B4FBB;background:#F1ECFF;border-radius:8px;padding:2px 8px;margin:2px 0}
  .ncTx.go,.ncT.go{cursor:pointer}
  html.kb-dark .daRow{background:#2C2C33;border-color:#444} html.kb-dark .daRow.on{background:#1F3A2A} html.kb-dark .daNyC{background:#333} html.kb-dark .daNyC.w{background:#5a4a10}
</style>`);
document.head.insertAdjacentHTML("beforeend", `<style>
  #daSum{border:1.5px solid #F3D6E0;border-radius:12px;padding:6px 10px;margin:0 0 8px;background:#FFF8FB;flex:0 0 auto}
  .daSumH{font-weight:900;font-size:13px;display:flex;align-items:center;gap:6px}
  #daSum .daBar{overflow:visible;gap:2px} #daSum .daB{flex:1 1 0;min-width:0}
  .daB.fut i{display:none} .daB.fut small{opacity:.5}
  .daNyNone{color:#2e8b57;font-weight:800} .daNy small{color:#8C7B80;margin-left:4px}
  html.kb-dark #daSum{background:#2C2C33;border-color:#555}
</style>`);
// 🎀 今日出勤した子のうち、1週間マイガール限定を上げていない子
function daLimHtml(cs){
  const l = (cs || []).filter(o => o.lim);
  if(!l.length || !DA.lim7) return "";
  return `<div class="daNy"><b>🎀 1週間マイガール限定なし（${l.length}人）：</b>${l.map(o => `<span class="daNyC lim${o.wait ? " w" : ""}">${o.wait ? "🟡" : ""}${esc(o.name)}🎀${o.gid ? `<a href="${esc(daUrl(o.gid))}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="ヘブンのこの子の写メ日記">🔗</a>` : ""}</span>`).join("")}</div>`;
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .daLim{margin-left:6px;font-size:12px;font-weight:900;color:#C2185B;background:#FFE4F0;border-radius:99px;padding:1px 8px}
  .daNyC.lim{border:1px solid #F7B6D2}
</style>`);
