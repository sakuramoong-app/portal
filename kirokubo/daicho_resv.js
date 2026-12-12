/* 📅 キャストごとの予約一覧（2026/12/12 意見箱：キャスト事の予約一覧）
   ・台帳の「📋 記録簿関連」の中に「📅 予約一覧」。開いたときだけ読む
   ・これからの予約（今日から・古い順）と、過去の予約（新しい順・まず3か月。「もっと前を見る」で3か月ずつ）
   ・キャンセル・トビも出す（グレー）。件数はキャンセル・トビをのぞく
   ・1000件の上限があるので .range で1000件ずつ全部読む */
const RV_ST = { pre_call: "前日確電", hour_call: "1H前確電", checking: "確認中", done: "終了", cancel: "キャンセル", tobi: "トビ" };
const RV_KIND = { new: "新規", repeat: "店リピ", honshi: "本指名" };
const RV_DOW = ["日", "月", "火", "水", "木", "金", "土"];
let rvCastId = null, rvMonths = 3, rvCust = {};
// 営業日（朝6時で切りかえ）
function rvToday(){ return new Date(Date.now() + 9 * 36e5 - 6 * 36e5).toISOString().slice(0, 10); }
function rvAddM(ymd, m){ const d = new Date(ymd + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + m); return d.toISOString().slice(0, 10); }
function rvHM(t){ if(!t) return ""; const d = new Date(new Date(t).getTime() + 9 * 36e5); return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`; }
function rvDay(ymd){ const d = new Date(ymd + "T00:00:00Z"); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}（${RV_DOW[d.getUTCDay()]}）`; }
function rvStore(k){ if(typeof storeLabel === "function") return storeLabel(k); const s = (typeof stores !== "undefined" && Array.isArray(stores) ? stores : []).find(x => x.key === k); return s ? (s.label || k) : k; }
const rvOffSt = s => s === "cancel" || s === "tobi" || s === "flowed";
const rvStName = s => (typeof STATUS !== "undefined" && STATUS[s]) || RV_ST[s] || s || "";   // 記録簿では記録簿の状態の名前
const rvYen = n => typeof showMoney !== "undefined" && !showMoney ? "••••" : Number(n || 0).toLocaleString();   // 記録簿で金額をかくしているときはかくす
function rvRow(r){
  const off = rvOffSt(r.status);
  const course = [r.course, r.extension_count ? `延長${r.extension_count * 30}分` : ""].filter(Boolean).join("＋");
  const c = rvCust[r.customer_id], cust = c ? `<a href="customers.html?id=${r.customer_id}" target="_blank" rel="noopener">${esc(c.name || "名前なし")}</a>` : "";
  return `<tr class="${off ? "rvOff" : ""}"><td>${esc(rvDay(r.biz_date))}</td><td>${esc(rvHM(r.start_at))}${r.end_at ? "〜" + esc(rvHM(r.end_at)) : ""}</td>`
    + `<td>${esc(rvStore(r.store_key))}${r.dummy_name ? `<small>（${esc(r.dummy_name)}）</small>` : ""}</td><td>${cust}<small>${esc(RV_KIND[r.visit_kind] || "")}</small></td>`
    + `<td>${esc(course)}</td><td>${esc([r.area, r.address].filter(Boolean).join(" "))}</td><td>${esc(rvStName(r.status))}</td><td style="text-align:right">${rvYen(r.total)}</td></tr>`;
}
function rvTable(rows){
  if(!rows.length) return `<div class="hint">ありません</div>`;
  return `<div style="overflow-x:auto"><table class="rvTbl"><tr><th>日</th><th>時間</th><th>お店</th><th>お客さん</th><th>コース</th><th>場所</th><th>状態</th><th>総額</th></tr>${rows.map(rvRow).join("")}</table></div>`;
}
const rvCount = rows => rows.filter(r => !rvOffSt(r.status)).length;
function rvHtml(rows, today, from){
  const fut = rows.filter(r => r.biz_date >= today).sort((a, b) => (a.biz_date + (a.start_at || "")).localeCompare(b.biz_date + (b.start_at || "")));
  const past = rows.filter(r => r.biz_date < today).sort((a, b) => (b.biz_date + (b.start_at || "")).localeCompare(a.biz_date + (a.start_at || "")));
  return `<div class="rvH">🔜 今日・これからの予約 <small>${rvCount(fut)}件</small></div>${rvTable(fut)}`
    + `<div class="rvH">🕘 過去の予約 <small>${esc(rvDay(from))}から ${rvCount(past)}件（キャンセル・トビ・流れたはのぞく）</small></div>${rvTable(past)}`
    + `<button type="button" class="btn btn-ghost btn-sm" style="margin-top:6px" onclick="rvMore()">⏪ もっと前を見る（3か月）</button>`;
}
async function rvReadAll(mk){
  const out = [];
  for(let i = 0; i < 50; i++){ const d = q(await mk().range(i * 1000, i * 1000 + 999)) || []; out.push(...d); if(d.length < 1000) break; }
  return out;
}
async function rvLoad(){
  const box = $("e_resv"); if(!box) return;
  if(!rvCastId){ box.innerHTML = `<div class="hint">キャストを保存すると出ます</div>`; return; }
  const id = rvCastId, today = rvToday(), from = rvAddM(today, -rvMonths);
  box.innerHTML = `<div class="hint">⏳ 読んでいます…</div>`;
  try{
    const rows = (await rvReadAll(() => sb.from("kb_reservations").select("id,biz_date,store_key,dummy_name,customer_id,visit_kind,start_at,end_at,area,address,course,extension_count,total,status")
      .eq("cast_id", id).eq("deleted", false).gte("biz_date", from).order("biz_date").order("id"))).filter(r => r.biz_date !== "2000-01-01");   // 練習の日はのぞく
    const ids = [...new Set(rows.map(r => r.customer_id).filter(x => x && !rvCust[x]))];
    for(let i = 0; i < ids.length; i += 200){
      const cs = q(await sb.from("kb_customers").select("id,name").in("id", ids.slice(i, i + 200))) || [];
      cs.forEach(c => { rvCust[c.id] = c; });
    }
    if(id !== rvCastId) return;   // 読んでいるあいだに別の子を開いた
    box.innerHTML = rvHtml(rows, today, from);
  }catch(e){ box.innerHTML = `<div class="hint">読めませんでした：${esc(e.message || e)}</div>`; }
}
function rvMore(){ rvMonths += 3; rvLoad(); }
// キャストを開いたとき：閉じた状態にもどす（開いたら読む）
if(typeof renderPops === "function"){ const __p = renderPops; renderPops = async function(id){
  rvCastId = id || null; rvMonths = 3;
  const box = $("e_resv"); if(box) box.innerHTML = "";
  const pn = document.querySelector('details[data-p="resv"]');
  if(pn && pn.open) rvLoad();
  return __p.apply(this, arguments);
}; }
document.addEventListener("toggle", e => { const t = e.target; if(t && t.matches && t.matches('details[data-p="resv"]') && t.open) rvLoad(); }, true);
// 📒 12/12：記録簿でも見る（キャストの小窓の「📅 予約一覧」→ その下に出す）
function rvOpenIn(castId, btn){
  rvCastId = castId || null; rvMonths = 3;
  let box = $("e_resv");
  if(!box){ (btn && btn.parentNode ? btn.parentNode : document.body).insertAdjacentHTML("afterend", `<div id="e_resv" style="margin-top:10px"></div>`); box = $("e_resv"); }
  if(btn) btn.style.display = "none";
  rvLoad();
}
if(!document.getElementById("rvCss")) document.head.insertAdjacentHTML("beforeend", `<style id="rvCss">
  .rvH{font-weight:800;font-size:13px;margin:10px 0 4px}.rvH small{font-weight:400;color:#9C8B8F;margin-left:6px}
  .rvTbl{border-collapse:collapse;font-size:12.5px;width:100%}.rvTbl th,.rvTbl td{border-bottom:1px solid #eee;padding:4px 6px;text-align:left;white-space:nowrap}
  .rvTbl th{color:#9C8B8F;font-weight:700}.rvTbl small{color:#9C8B8F;margin-left:4px}.rvTbl tr.rvOff td{color:#aaa;text-decoration:line-through}</style>`);
