/* ⚠️ 公式HPピックアップ・月初更新が うまくいかなかったときだけ、記録簿の「📢 お知らせ」に赤く出す（2026/12/28 店長）
   ・ロボットは入れたあと 公式HPの管理画面を読みなおして確かめている → その記録を見るだけ（ロボットは変えない）
   ・🌟 ピックアップ（hp_pickup_runs）：お店ごとに、その日のいちばん新しい「9時の自動」か「今すぐ入れる」
       エラー／10時をすぎても動いていない／予定より少ない／画像なし／非公開にできなかった・更新できなかった
       → そのあと「今すぐ入れる」でうまくいけば消える
     30分ごとの入れかえ（欠勤）のエラーも
   ・📰 月初インフォ・🎌 ヘッダー・🖼 スライダー：エラーになった／時間をすぎて30分たっても入っていない
   ・「✓ 確認した」で消せる（みんなの記録簿から。kb_settings ops_warn_ok）
   ・ためし中（ピックアップの live が OFF）のときは、ピックアップは見ない */
const OW_STORE = { sakuramoon: "サクラムーン池袋", lana_uguisu: "ラナ鶯谷", lana_kinshi: "ラナ錦糸町", dressgarden: "ドレスガーデン", peachmoon: "ピーチムーン",
  cutie: "キューティー", eighteen: "エイティーン", gokumon: "極門", gyakuanal: "逆アナル倶楽部", recruit: "採用サイト" };
const OW_GRP = { sakurag: "サクラG", gyakuanal: "逆アナル倶楽部", recruitinfo: "採用サイト", cutie: "キューティー", eighteen: "エイティーン", gokumon: "極門", kyujin: "求人ブログ", cutieblog: "キューティーBLOG" };
const owSt = k => OW_STORE[k] || k;
const owCut = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n) + "…" : s; };
// いつの分を見るか：日本時間 10時より前は きのうの分（9時のロボット＝世界時 0時）
function owWin(now){
  const j = new Date(now + 9 * 3600e3);
  let d = Date.UTC(j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate());
  const late = j.getUTCHours() >= 10;
  if(!late) d -= 864e5;
  const day = new Date(d).toISOString().slice(0, 10);
  return { from: new Date(d).toISOString(), day, md: Number(day.slice(5, 7)) + "/" + Number(day.slice(8, 10)) };
}
// 結果 → [{ key, kind: pk|news|header|slider, text, href }]
function owCollect(o){
  const now = o.now || Date.now(), W = owWin(now), out = [], ok = new Set(o.okKeys || []);
  const add = (key, text, href) => { if(!ok.has(key)) out.push({ key, text, href }); };
  // 🌟 ピックアップ
  const conf = o.conf || {};
  if(conf.live){
    const runs = (o.runs || []).filter(r => String(r.at) >= W.from).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    Object.entries(conf.stores || {}).filter(([, n]) => Number(n) > 0).forEach(([st, n]) => {
      const key = "pk:" + st + ":" + W.day;
      const r = runs.find(x => x.store_key === st && (x.kind === "daily" || x.kind === "manual"));
      if(!r){ add(key, `🌟 ピックアップ ${owSt(st)}（${W.md}）：まだ入っていません（9時のロボットが動いていません）`, "pickup.html"); return; }
      const d = r.detail || {};
      if(!r.ok || d.error){ add(key, `🌟 ピックアップ ${owSt(st)}（${W.md}）：エラー「${owCut(d.error, 50)}」`, "pickup.html"); return; }
      if(d.skip) return;   // 休業日・OFF
      const why = [];
      const got = (d.already || []).length + (d.added || []).length, want = Number(d.perDay) || Number(n) || 0;
      if(d.live !== false && want && got < want) why.push(`${got}/${want}人しか入っていません` + ((d.noTpl || []).length ? `（テンプレがない子：${(d.noTpl || []).map(x => x.name || x).slice(0, 3).join("、")}）` : ""));
      const noImg = (d.added || []).filter(a => a.img === "なし").map(a => a.name);
      if(noImg.length) why.push(`画像がない：${noImg.join("、")}`);
      (d.notes || []).forEach(t => why.push(t));
      if(why.length) add(key, `🌟 ピックアップ ${owSt(st)}（${W.md}）：${why.join("／")}`, "pickup.html");
    });
    const ck = runs.find(x => x.kind === "check");
    if(ck && (!ck.ok || (ck.detail || {}).error)) add("pkc:" + ck.id, `🌟 ピックアップ 欠勤の入れかえ：エラー「${owCut((ck.detail || {}).error || ((ck.detail || {}).stores || []).map(s => s.error).filter(Boolean)[0], 50)}」`, "pickup.html");
  }
  // 📰 🎌 🖼 予約したもの
  const late = (j, min) => j.status === "scheduled" && j.run_at && Date.parse(j.run_at) < now - min * 60e3;
  const errOf = res => { res = res || {}; const e = [res.error, ...Object.entries(res).map(([k, v]) => v && typeof v === "object" && v.ok === false && v.error ? `${owSt(k)}：${v.error}` : "")].filter(Boolean)[0]; return owCut(e, 50); };
  const badSt = res => Object.entries(res || {}).filter(([, v]) => v && typeof v === "object" && v.ok === false).map(([k]) => owSt(k));
  (o.news || []).forEach(p => {
    const t = `📰 月初インフォ ${OW_GRP[p.grp] || p.grp}「${owCut(p.title, 20)}」`;
    if(p.status === "error"){ const b = badSt(p.result); add("news:" + p.id, `${t}：入らなかったお店があります${b.length ? "（" + b.join("・") + "）" : ""}${errOf(p.result) ? "「" + errOf(p.result) + "」" : ""}`, "news.html"); }
    else if(late(p, 30)) add("news:" + p.id, `${t}：予約の時間をすぎても入っていません`, "news.html");
    // 12/31 店長：お店ごとに「お客さんのページに載ったか」と「エラーのあと、どうなったか」
    Object.entries(p.result || {}).forEach(([st, r]) => {
      if(!r || typeof r !== "object") return;
      const pub = r.pub || {}, at = `【${owSt(st)}】${t}`;
      owPub(add, `newsp:${p.id}:${st}`, at, pub);
      if(r.ok && r.firstErr) add(`newsretry:${p.id}:${st}`, `✅ ${at}：1回目はエラー「${owCut(r.firstErr, 30)}」→ やりなおして入りました`, "news.html");
      if(r.ok && r.error) add(`newsnote:${p.id}:${st}`, `${at}：${owCut(r.error, 60)}`, "news.html");
    });
  });
  (o.headers || []).forEach(h => {
    const t = `🎌 ヘッダー画像「${owCut(h.label, 20)}」`;
    if(h.status === "error") add("header:" + h.id, `${t}：入りませんでした${errOf(h.result) ? "「" + errOf(h.result) + "」" : ""}`, "news.html");
    else if(late(h, 30)) add("header:" + h.id, `${t}：予約の時間をすぎても入っていません`, "news.html");
    if(h.status === "done"){ owPub(add, "headerp:" + h.id, t, (h.result || {}).pub); if(Number((h.result || {}).tries) > 1) add("headerretry:" + h.id, `✅ ${t}：1回目はうまくいかず → やりなおして入りました`, "news.html"); }
  });
  (o.sliders || []).forEach(s => {
    const t = `🖼 スライダー「${owCut(s.label, 20)}」`, pr = (s.result || {}).pairs || {};
    const bad = Object.entries(pr).filter(([, v]) => v && !v.ok).map(([k]) => { const [st, d] = k.split(":"); return owSt(st) + (d === "smt" ? "スマホ" : "PC"); });
    if(s.status === "error") add("slider:" + s.id, `${t}：入らなかったところがあります${bad.length ? "（" + bad.join("・") + "）" : ""}`, "news.html");
    else if(late(s, 30)) add("slider:" + s.id, `${t}：予約の時間をすぎても入っていません`, "news.html");
    Object.entries(pr).forEach(([k, v]) => { if(!v || !v.ok) return; const [st, d] = k.split(":"), at = `【${owSt(st)}・${d === "smt" ? "スマホ" : "PC"}】${t}`;
      owPub(add, `sliderp:${s.id}:${k}`, at, v.pub);
      if(v.firstErr) add(`sliderretry:${s.id}:${k}`, `✅ ${at}：1回目はエラー「${owCut(v.firstErr, 30)}」→ やりなおして入りました`, "news.html"); });
  });
  return out;
}
let OW_LAST = [];
async function owLoad(){
  try{
    const since7 = new Date(Date.now() - 7 * 864e5).toISOString(), since2 = new Date(Date.now() - 2 * 864e5).toISOString();
    const rd = async q => { try{ const r = await q; return r && !r.error ? r.data : null; }catch(e){ return null; } };
    const [cf, runs, news, headers, sliders, okr] = await Promise.all([
      rd(sb.from("hp_pickup_conf").select("data").eq("id", 1).maybeSingle()),
      rd(sb.from("hp_pickup_runs").select("id,at,store_key,kind,ok,detail").gte("at", since2).in("kind", ["daily", "manual", "check"]).order("at", { ascending: false }).range(0, 299)),
      rd(sb.from("hp_news_posts").select("id,grp,title,run_at,status,result,updated_at").or(`status.eq.scheduled,updated_at.gte.${since7}`).range(0, 199)),   // 12/31：入ったもの（done）も見る（お客さんのページに載ったか）
      rd(sb.from("hp_header_jobs").select("id,label,run_at,status,result,updated_at").or(`status.eq.scheduled,updated_at.gte.${since7}`).range(0, 99)),
      rd(sb.from("hp_slider_jobs").select("id,label,run_at,status,result,updated_at").or(`status.eq.scheduled,updated_at.gte.${since7}`).range(0, 99)),
      rd(sb.from("kb_settings").select("value").eq("key", "ops_warn_ok").maybeSingle())
    ]);
    OW_LAST = owCollect({ conf: (cf && cf.data) || {}, runs: runs || [], news: news || [], headers: headers || [], sliders: sliders || [], okKeys: ((okr && okr.value) || {}).keys || [] });
    owPaint(OW_LAST);
  }catch(e){}
}
function owPaint(list){
  const col = document.querySelector("#kbNews .kbnc") || (document.getElementById("notice") || {}).parentNode;
  if(!col) return;
  let el = document.getElementById("owWarn");
  if(!list.length){ if(el) el.remove(); return; }
  if(!el){ el = document.createElement("div"); el.id = "owWarn"; const h = col.querySelector(".kbnc-h"); h ? h.after(el) : col.prepend(el); }
  el.innerHTML = `<div class="ow-box"><b>⚠️ 公式HPに入っていないものがあります（${list.length}）</b>` +
    list.map((x, i) => `<div class="ow-row"><span>${esc(x.text)}</span><a href="${x.href}" target="_blank" rel="noopener" class="ow-go">開く ▶</a><button type="button" class="ow-ok" data-i="${i}" title="直した・わかったら押す（みんなの記録簿から消えます）">✓ 確認した</button></div>`).join("") + `</div>`;
  el.querySelectorAll(".ow-ok").forEach(b => b.onclick = () => owOk(list[Number(b.dataset.i)]));
}
async function owOk(x){
  if(!x || !confirm("「" + x.text + "」\n\n直した・確認したので、お知らせから消しますか？\n（みんなの記録簿から消えます）")) return;
  try{
    const r = await sb.from("kb_settings").select("value").eq("key", "ops_warn_ok").maybeSingle();
    const keys = (((r && r.data && r.data.value) || {}).keys || []).filter(k => k !== x.key).concat([x.key]).slice(-300);
    const w = await sb.from("kb_settings").upsert({ key: "ops_warn_ok", value: { keys }, note: "⚠️ 公式HPピックアップ・月初更新のお知らせ：✓ 確認したもの" });
    if(w && w.error) throw w.error;
  }catch(e){ alert("消せませんでした：" + (e.message || e)); return; }
  owLoad();
}
document.head.insertAdjacentHTML("beforeend", `<style>
  #owWarn{margin:0 0 6px}
  #owWarn .ow-box{background:#FFF1F1;border:2px solid #E5484D;border-radius:12px;padding:7px 10px;color:#C62828;font-size:13px}
  #owWarn .ow-row{display:flex;gap:6px;align-items:center;margin-top:5px;padding-top:5px;border-top:1px dashed #F2B8BA}
  #owWarn .ow-row span{flex:1;min-width:0}
  #owWarn .ow-go{background:#E5638C;color:#fff;border-radius:10px;padding:3px 9px;font-weight:900;font-size:12px;text-decoration:none;white-space:nowrap}
  #owWarn .ow-ok{font-family:inherit;font-size:12px;border:1.5px solid #E5A0A3;background:#fff;color:#C62828;border-radius:10px;padding:3px 8px;cursor:pointer;white-space:nowrap}
</style>`);
setTimeout(owLoad, 3000);
setInterval(owLoad, 300000);   // 5分ごと
// 12/31 店長：お客さんのページに載ったか（pub）・やりなおしの結果を🔔に（インフォ・BLOG・ヘッダー・スライダー共通）
function owPub(add, key, at, pub){
  pub = pub || {};
  if(pub.final && !pub.ok) add(`${key}:pub`, `${at}：お客さんのページに載っていません「${owCut(pub.note, 60)}」`, "news.html");
  else if(pub.final && pub.ok && Number(pub.fix) > 0) add(`${key}:fix`, `✅ ${at}：${owCut(pub.note, 60)}`, "news.html");
  else if(!pub.final && Number(pub.fix) > 0) add(`${key}:fixing:${pub.n}`, `${at}：${owCut(pub.note, 60)}（ロボットがもう一度見ます）`, "news.html");
}
