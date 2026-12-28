/* 📷 写メ日記の声かけ（2026/12/29 店長）
   ・ヘブン（サクラムーン池袋）の写メ日記が、その時間に1本も上がっていなければ鳴らす
     見る時間：11〜13時を13時に／そのあとは1時間ごと（13〜14時を14時に…）／さいごは3〜4時を4時に
     （ロボットは10分ごとにヘブンを読むので、見るのは ちょうどの12分あと。例：13:12）
   ・🔔 に赤で「待機中の子に声かけを」。「📷 声かけを記録」で、キャストごとに「公開／マイガール限定／動画」のどれをお願いしたかを選んで保存
   ・保存するまで10分ごとに鳴る（必ず声をかける）。だれ（内勤）が・いつ・だれに・何をお願いしたかは kb_diary_ask（SQL 1109）に残る → 集計
   ・待機中＝「今どこに誰が」の待機中の子（サクラに在籍している子） */
const DA = { biz: "", posts: [], asks: [], ok: false, at: 0, form: {} };
const DA_KINDS = [["open", "📷 公開日記"], ["limit", "💗 マイガール限定"], ["movie", "🎬 動画日記"]];
const DA_SLOTS = [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28];   // 終わりの時刻（24＝0時 … 28＝4時）
const daStartOf = e => e === 13 ? 11 : e - 1;
// 営業時間にあわせる（12/29 店長）：さいごに見るのは「おわりの1時間前」。月曜は22時まで → 20〜21時を21時に。ふだんは翌5時まで → 3〜4時を4時に
const daClose = biz => { const C = typeof AUTOTEA_CLOSE !== "undefined" ? AUTOTEA_CLOSE : { mon: 22, other: 29 }; return daBase(biz).getDay() === 1 ? C.mon : C.other; };
const daSlots = biz => DA_SLOTS.filter(e => e <= daClose(biz) - 1);
const daHm = h => (h % 24) + ":00";
const daLabel = e => daHm(daStartOf(e)) + "〜" + daHm(e);
function daBase(biz){ const [y, m, d] = String(biz).split("-").map(Number); return new Date(y, m - 1, d); }
const daAt = (biz, h) => new Date(daBase(biz).getTime() + h * 3600e3);
async function daLoad(){
  if(typeof KB === "undefined" || !KB.CAN_EDIT) return;
  const biz = KB.bizDateOf();
  try{
    const out = [];
    for(let from = 0;; from += 1000){
      const r = await sb.from("kb_heaven_diary").select("pd,name,kind,posted_at").eq("store_key", "sakuramoon").eq("biz_date", biz).order("pd").range(from, from + 999);
      if(r.error) throw r.error;
      out.push(...(r.data || [])); if((r.data || []).length < 1000) break;
    }
    const a = await sb.from("kb_diary_ask").select("*").eq("biz_date", biz).order("id").range(0, 999);
    if(a.error) throw a.error;
    Object.assign(DA, { biz, posts: out, asks: a.data || [], ok: true, at: Date.now() });
  }catch(e){ DA.ok = false; }   // SQL 1109 の前など：鳴らさない
}
const daCount = e => { const s = daAt(DA.biz, daStartOf(e)).getTime(), t = daAt(DA.biz, e).getTime(); return DA.posts.filter(p => { const x = Date.parse(p.posted_at); return x >= s && x < t; }).length; };
const daDone = e => DA.asks.some(a => a.slot === e);
// いま声かけが必要な時間（0本・まだ記録していない）
function daDue(now){
  if(!DA.ok || DA.biz !== KB.bizDateOf()) return [];
  now = now || new Date();
  return daSlots(DA.biz).filter(e => daAt(DA.biz, e).getTime() + 12 * 60000 <= now.getTime() && !daDone(e) && daCount(e) === 0);
}
// 待機中の子（サクラにいる子）・ほかの出勤中の子
function daCasts(){
  if(typeof day === "undefined" || day !== KB.bizDateOf() || typeof tlRows !== "function") return null;
  const wait = [], other = [];
  tlRows().forEach(x => {
    if(!x.c || !(x.c.stores && x.c.stores.sakuramoon)) return;
    let st = ""; try{ st = boardState(x); }catch(e){}
    const o = { id: x.c.id, name: typeof castLabel === "function" ? castLabel(x) : (x.c.name || x.c.official_name || ""), hv: (x.c.stores.sakuramoon.name || x.c.official_name || x.c.temp_name || "") };   // hv＝ヘブン（サクラ）での名前（集計で日記と照らす）
    if(st === "wait") wait.push(o); else if(st === "work" || st === "before" || st === "start") other.push(Object.assign(o, { st }));
  });
  return { wait, other };
}
// 🔔 の一覧に出す
function daRowsHtml(){
  return daDue().map(e => `<div class="ncRow lv3"><span class="ncIc" style="--ncC:#B2456B">📷</span>
    <div class="ncBody go" onclick="daOpen(${e})"><div class="ncT">写メ日記<span class="ncTag lv3">大事</span></div><div class="ncTx">${daLabel(e)} に写メ日記が1本も上がっていません。待機中の子に声かけを</div><small>声かけを記録するまで10分ごとに鳴ります</small></div>
    <div class="ncBtns"><button type="button" class="ok" onclick="daOpen(${e})">📷 声かけを記録</button></div></div>`).join("");
}
NC_CAT.diary = { l: "写メ日記", i: "📷", bg: "#B2456B" };
{ const __co = ncCatOf; ncCatOf = function(n){ return n && n.kind === "diary" ? "diary" : __co.apply(this, arguments); }; }
{ const __cn = ncCounts; ncCounts = function(){ const c = __cn.apply(this, arguments); const n = daDue().length; c.da = n; c.n += n; if(n) c.red = true; return c; }; }
{ const __mk = ncMark; ncMark = function(id){ if(String(id || "").startsWith("da:")){ daOpen(Number(String(id).slice(3))); return; } return __mk.apply(this, arguments); }; }
{ const __np = ncPaint; ncPaint = function(){
  const r = __np.apply(this, arguments);
  const l = $("ncPanel") && $("ncPanel").querySelector(".ncL");
  if(l && ncTab === "" && ncCat === "all"){ const html = daRowsHtml(); if(html){ l.querySelectorAll(".ncRow").forEach(x => { if(!x.querySelector(".ncBtns") && /ありません/.test(x.textContent)) x.remove(); }); l.insertAdjacentHTML("afterbegin", html); } }
  return r;
}; }
// 鳴らす：はじめて＋保存するまで10分ごと（この端末で）
function daTick(){
  const due = daDue(); ncPaint();
  if(!due.length) return;
  let last = 0; try{ last = Number(localStorage.getItem("kbDaRing") || 0); }catch(e){}
  if(Date.now() - last < 10 * 60000) return;
  try{ localStorage.setItem("kbDaRing", String(Date.now())); }catch(e){}
  const e = due[due.length - 1];
  ncToast({ kind: "diary", id: "da:" + e, text: `📷 ${daLabel(e)} 写メ日記が0本。待機中の子に声かけを`, jump: `daOpen(${e})` });
  if(!ncVoiceOff()){ try{ if(typeof beep === "function") beep(); }catch(x){} try{ setTimeout(() => speak("写メ日記が上がっていません。待機中の子に声かけしてください"), 600); }catch(x){} }
}
/* ---------- 声かけを記録する画面 ---------- */
function daOpen(e){
  if(!e) return;
  let bg = $("daBg");
  if(!bg){ bg = document.createElement("div"); bg.id = "daBg"; bg.className = "modal-bg"; bg.onclick = ev => { if(ev.target === bg) bg.classList.remove("show"); }; document.body.appendChild(bg); }
  const cs = daCasts();
  if(!DA.form[e]) DA.form[e] = {};
  const F = DA.form[e];
  const row = o => `<div class="daRow${(F[o.id] || []).length ? " on" : ""}"><b>${esc(o.name)}</b>${o.st ? `<small>${o.st === "work" ? "仕事中" : "出勤前・予約スタート"}</small>` : ""}
    <div class="daK">${DA_KINDS.map(([k, l]) => `<button type="button" class="${(F[o.id] || []).includes(k) ? "on" : ""}" onclick="daKind(${e},'${esc(o.id)}','${k}')">${l}</button>`).join("")}</div></div>`;
  bg.innerHTML = `<div class="modal daM"><button class="x" onclick="$('daBg').classList.remove('show')">×</button>
    <h2>📷 写メ日記の声かけ（${daLabel(e)}）</h2>
    <div class="daHint">この時間、ヘブン（サクラムーン）の写メ日記は <b>0本</b> でした。声をかけた子ごとに、<b>お願いしたもの</b>を押してください（いくつでも）</div>
    ${cs ? (cs.wait.length ? `<div class="daL">🟡 待機中の子</div>${cs.wait.map(row).join("")}` : `<div class="daHint">いま待機中の子はいません</div>`)
      + (cs.other.length ? `<details class="daOther"${cs.wait.length ? "" : " open"}><summary>ほかの出勤中の子（${cs.other.length}人）</summary>${cs.other.map(row).join("")}</details>` : "")
      : `<div class="daHint">記録簿を「今日」にすると、待機中の子が出ます</div>`}
    <input id="daMemo" maxlength="200" placeholder="メモ（あれば：例「〇〇さんは移動中なのであとで」）">
    <div class="daBt"><button type="button" class="btn" onclick="daSave(${e})">✓ 声かけした（保存）</button>
      ${cs && !cs.wait.length ? `<button type="button" class="btn btn-ghost" onclick="daNone(${e})">待機中の子がいない（確認した）</button>` : ""}</div></div>`;
  bg.classList.add("show");
}
function daKind(e, cid, k){ const F = DA.form[e] || (DA.form[e] = {}); const l = F[cid] || (F[cid] = []); const i = l.indexOf(k); if(i >= 0) l.splice(i, 1); else l.push(k); const m = $("daMemo") ? $("daMemo").value : ""; daOpen(e); if($("daMemo")) $("daMemo").value = m; }
async function daSave(e){
  const F = DA.form[e] || {}, cs = daCasts(), all = cs ? cs.wait.concat(cs.other) : [];
  const picks = Object.entries(F).filter(([, l]) => l.length);
  if(!picks.length){ alert("声をかけた子の「公開日記／マイガール限定／動画日記」を押してください。\n待機中の子がいないときは「待機中の子がいない」を押してください"); return; }
  const me = KB.operatorName() || "", memo = ($("daMemo") ? $("daMemo").value : "").trim();
  const rows = picks.map(([cid, l]) => ({ biz_date: DA.biz, slot: e, cast_id: cid, cast_name: (((o => o ? (o.hv || o.name) : "")(all.find(o => o.id === cid))) || ""), kinds: l.slice(), result: "ask", memo, staff: me }));
  try{ q(await sb.from("kb_diary_ask").insert(rows)); DA.asks.push(...rows); delete DA.form[e]; toast(`📷 声かけを記録しました（${rows.length}人）`); $("daBg").classList.remove("show"); }
  catch(x){ toast("保存できませんでした：" + (x.message || x)); }
  ncPaint();
}
async function daNone(e){
  if(!confirm("いま待機中の子はいない、で記録しますか？")) return;
  const row = { biz_date: DA.biz, slot: e, result: "none", memo: ($("daMemo") ? $("daMemo").value : "").trim(), staff: KB.operatorName() || "" };
  try{ q(await sb.from("kb_diary_ask").insert(row)); DA.asks.push(row); toast("記録しました"); $("daBg").classList.remove("show"); }
  catch(x){ toast("保存できませんでした：" + (x.message || x)); }
  ncPaint();
}
setTimeout(() => { daLoad().then(daTick); }, 4000);
setInterval(() => { daLoad().then(daTick); }, 2 * 60000);
document.head.insertAdjacentHTML("beforeend", `<style>
  #daBg .daM{max-width:560px}
  body:has(#daBg.show) #ncToast, body:has(#rmBg.show) #ncToast{display:none}
  .daHint{font-size:13px;color:#8C7B80;margin:2px 0 10px}
  .daL{font-weight:900;margin:6px 0 4px}
  .daRow{border:1.5px solid #F0E0E6;border-radius:12px;padding:8px 10px;margin:0 0 6px;background:#fff}
  .daRow.on{border-color:#2e8b57;background:#F1FBF4}
  .daRow small{margin-left:6px;color:#8C7B80}
  .daK{display:flex;gap:5px;flex-wrap:wrap;margin-top:6px}
  .daK button{font-family:inherit;font-weight:800;font-size:13px;border:1.5px solid #E7D5DC;background:#fff;border-radius:99px;padding:5px 10px;cursor:pointer}
  .daK button.on{background:#2e8b57;border-color:#2e8b57;color:#fff}
  .daOther{margin:6px 0} .daOther summary{cursor:pointer;font-weight:800;color:#8C7B80}
  #daMemo{width:100%;box-sizing:border-box;font-family:inherit;font-size:14px;padding:8px 10px;border:1.5px solid #E7D5DC;border-radius:10px;margin:6px 0}
  .daBt{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
  html.kb-dark .daRow{background:#2C2C33;border-color:#444} html.kb-dark .daRow.on{background:#1F3A2A}
</style>`);
