/* 💬 12/9 店長：確認フォームの「女の子からの一言（新しい形）」を、内勤がチェックしてから公式HPに入れる
   ・答えの画面の「🌐 確認して公式HPに入れる」→ 文を直す → お店ごとに見え方を見る → 「✅ 確定して公式HPに入れる」
   ・入れるのは 🟩緑の欄（本人から一言のHTML）。お店の飾り（サクラムーン＝花びらカード／ほかのお店＝🎀 飾りテンプレ）の本文に入る
       ① 緑の欄が 🎨 テンプレ（材料つき）なら、花びらカードの本文だけ入れかえる（写メ日記・バナーはそのまま）
       ② 前にここで入れた一言（<!--hk-->〜<!--/hk-->）があれば、そこだけ入れかえる
       ③ どちらもなければ、緑の欄のいちばん上に入れる（今の緑の欄は「下に残す／消す」を選ぶ）
   ・⬜白い欄は空にする（同じ文が2回出ないように・白い欄の絵文字は□に化ける）
   ・媒体にはまだ入れない（店長：公式HPだけ） */
const HK_RE = /<!--hk-->[\s\S]*?<!--\/hk-->/;
let hk = null;   // { a, c, title, body, rows: [{ sk, mk, no, on, hp, mode, keep, err }] }
function hkCanOpen(){ return CAN_EDIT && ansCur && ansCur.c; }
// 今の緑の欄から、カードのタイトルをとる
function hkTitleOf(c1a){
  const m = tplUnpack(c1a), card = m && (m.blocks || []).find(b => b.type === "card");
  if(card && card.title) return card.title;
  try{ const r = tplReadBack(c1a); if(r && r.title) return r.title; }catch(e){}
  return "";
}
// 飾りに入れた一言のHTML（お店ごと）
function hkBlockHtml(mk, title, body){
  const st = tplStoreOf(mk), tp = (introTpls || {})[mk];
  if(!st.generic) return tplCard({ title, body });
  if(tp && tp.html) return introTplRender(tp, title, body);
  return (String(title || "").trim() ? `<b>${tplEsc(title)}</b><br /><br />\n` : "") + tplBody(body, "", "#ff6699");
}
// 12/11 あすか：飾りが公式HPの枠からはみ出して、ページが崩れた → 枠の幅の中に閉じこめる（大きい写真も枠の幅まで縮める）
//   12/11 まほ：閉じタグの数が合わない飾り（</div> が多い等）は、公式HPの列をこわす → 入れる前にタグをそろえる
function hkBalance(h){ const t = document.createElement("template"); t.innerHTML = String(h || ""); return t.innerHTML; }
//   12/11（4回目・本当の原因）：緑の欄が <!--コメント--> で始まると、公式HPは「本人から一言」の <div> ごと消す（全店）
//     → 目印（<!--hk-->〜<!--/hk-->）は枠の <div> の内側に入れる。緑の欄はいつも中身のある <div> で始まる
function hkSafeBox(h){
  return `<div data-hk="1" style="max-width:100%;overflow:hidden;box-sizing:border-box;">\n<!--hk-->\n<style>.galminicom img{max-width:100%;height:auto;}</style>\n${hkBalance(h)}\n<!--/hk-->\n</div>`;
}
const HK_BOX_RE = /<div data-hk="1"[^>]*>\s*<!--hk-->[\s\S]*?<!--\/hk-->\s*<\/div>/;
// 12/11 まほ：緑の欄に前からある花びらカード（材料なし）は、残すと2枚になる → その場所で入れかえる
function hkSwapOldCard(c1a, blk){
  const t = document.createElement("template"); t.innerHTML = String(c1a || "");
  const card = [...t.content.querySelectorAll("div")].find(d => /linear-gradient\(30deg/i.test(d.getAttribute("style") || "") && d.querySelector('span[style*="font-size:20px"]'));
  if(!card) return null;
  let top = card; while(top.parentNode && top.parentNode !== t.content && top.parentNode.childElementCount === 1) top = top.parentNode;
  const isClear = n => n && n.nodeType === 1 && ((n.tagName === "BR" && /all/i.test(n.getAttribute("clear") || "")) || (n.tagName === "DIV" && !n.textContent.trim() && /clear:\s*both/i.test(n.getAttribute("style") || "")));
  const skip = n => n && (n.nodeType === 8 || (n.nodeType === 3 && !n.textContent.trim()));
  const drop = dir => { let n = top[dir]; while(n && (skip(n) || isClear(n))){ const nx = n[dir]; if(isClear(n) || (n.nodeType === 8 && /プロフ自由欄/.test(n.textContent))) n.remove(); n = nx; } };
  drop("previousSibling"); drop("nextSibling");
  const mk = document.createComment("hkswap"); top.replaceWith(mk);
  return t.innerHTML.replace("<!--hkswap-->", () => blk);
}
// 新しい緑の欄（どの形で入れるか＋HTML）
/* 12/11 まほ：サクラムーン以外の公式HPは、白い欄が空だと「本人から一言」の <div class="galminihitokotocom2"> を出さないのに
   閉じる </div> だけは出す → </div> が1つ多くなり、店長から一言・オプション表が右の列に飛んでページがくずれた
   → サクラムーン以外は、緑の欄のいちばん前にその <div> を足す（何回入れても1つだけ） */
/* ↑ ちがった（12/11 2回目）：公式HPは <div class="galminihitokotocom2"> をいつも出す。前に消えていたのは、
   緑の欄が <!--hk-->（コメント）で始まっていたから（公式HPがコメントを消すとき、前の <div> まで消える）
   → <div> は足さない（前に足したものはとる）・緑の欄はコメントで始めない（いちばん前に、見えない <span> を置く） */
const HK_OPEN = '<div class="galminihitokotocom2">';
const HK_LEAD = '<span class="hk"></span>';
const HK_LEAD_RE = /^\s*(<div class="galminihitokotocom2">\s*|<span class="hk"><\/span>\s*)+/i;
/* ↑ これもちがった（12/11 3回目）：ドレスガーデン45人・ラナ60人のページで決まりがわかった
   白い欄が空で緑の欄だけある → 公式HPは <div class="galminihitokotocom2"> を出さない（閉じる </div> は出す）→ くずれる
   白い欄に文がある・両方空 → ちゃんと出る。→ サクラムーン以外は、白い欄を空にせず見えない文字（ゼロ幅スペース）1つにする
   前に足した <div>／<span class="hk"> はとる */
// ↑ これもちがった（4回目）：見えない文字は公式HPに出ず、サクラムーンも同じく崩れた。共通点は「緑の欄が <!--hk--> で始まる」→ hkSafeBox で目印を枠の内側へ。白い欄は空のまま
function hkWhiteOf(mk){ return ""; }
function hkNewGreen(row, title, body){
  return hkNewGreen0(Object.assign({}, row, { hp: Object.assign({}, row.hp || {}, { comm1a: String((row.hp && row.hp.comm1a) || "").replace(HK_LEAD_RE, "") }) }), title, body);
}
function hkNewGreen0(row, title, body){
  const c1a = String((row.hp && row.hp.comm1a) || ""), mk = row.mk, st = tplStoreOf(mk);
  const packed = tplUnpack(c1a), m = packed ? tplUpgrade(packed) : null, card = m && m.blocks.find(b => b.type === "card");
  if(card && !st.generic){ card.title = title; card.body = body; return { how: "card", html: tplSelfHtml(m, st) }; }
  const blk = hkSafeBox(hkBlockHtml(mk, title, body));
  if(HK_BOX_RE.test(c1a)) return { how: "mark", html: c1a.replace(HK_BOX_RE, () => blk) };
  if(HK_RE.test(c1a)) return { how: "mark", html: c1a.replace(HK_RE, () => blk) };   // 4回目より前の形（コメントが外側）
  const sw = hkSwapOldCard(c1a, blk);
  if(sw != null) return { how: "swap", html: sw };
  return { how: "top", html: blk + (row.keep && c1a.trim() ? "\n" + c1a : "") };
}
const HK_HOW = { card: "花びらカードの本文を入れかえます（写メ日記・バナーなどはそのまま）", mark: "前に入れた一言を入れかえます", swap: "前からある花びらカードを、新しい一言のカードに入れかえます（2枚にならない）",top: "緑の欄のいちばん上に入れます" };
async function hkOpen(){
  if(!hkCanOpen()) return;
  const { a, d, c } = ansCur, saved = (a.review_state || {}).hk || {};
  const stores = Object.keys(c.stores || {}).map(k => PROF_STORE_OF[k]).filter(Boolean).sort((x, y) => FIN_STORE_ORDER.indexOf(x) - FIN_STORE_ORDER.indexOf(y));   // 12/11 在籍店舗の順
  hk = { a, c, title: saved.title || "", body: saved.body != null ? saved.body : String((d.hitokoto || {}).text || ""), tab: "", rows: [], loading: true };
  hk.rows = stores.map(sk => { const { mk, no } = hpNoOf(c, sk); return { sk, mk, no, on: !!(mk && no) && !PROF_DUMMY.includes(sk), hp: null, keep: true, err: "" }; });
  hk.tab = (hk.rows.find(r => r.on) || hk.rows[0] || {}).sk || "";
  hkPaint();
  await introTplLoad(true);
  for(const r of hk.rows){
    if(!r.mk || !r.no){ r.err = "公式HPの在籍番号がない（入れられません）"; continue; }
    try{ const x = await hpFn({ action: "cast_fields", store: r.mk, no: r.no }); if(x && x.ok && x.fields) r.hp = x.fields; else r.err = "公式HPが読めませんでした" + (x && x.error ? "（" + x.error + "）" : ""); }
    catch(e){ r.err = "公式HPが読めませんでした"; }
    if(r.hp){
      const c1a = String(r.hp.comm1a || "");
      // 今の緑の欄が「文だけ」（写メ日記・動画・画像などがない）なら、消すのがはじめの形（古い一言が2回出ないように）
      // 12/11 あすか（逆AF倶楽部）：リンク（電話・予約ページ <a href>）だけの緑の欄も「残す」に（消す形だとロボットが止めていた）
      r.keep = /<(iframe|script|img|video)\b|<a\s[^>]*href|%[A-Z0-9_-]+%|girlId=/i.test(c1a);
      if(!hk.title) hk.title = hkTitleOf(c1a);
    }
    if(!r.hp) r.on = false;
  }
  hk.loading = false;
  hkPaint();
}
function hkClose(){ const bg = $("hkBg"); if(bg) bg.remove(); hk = null; }
function hkPaint(){
  if(!hk) return;
  let bg = $("hkBg");
  if(!bg){ bg = document.createElement("div"); bg.id = "hkBg"; bg.style.cssText = "position:fixed;inset:0;z-index:318;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:14px"; document.body.appendChild(bg); }
  const row = hk.rows.find(r => r.sk === hk.tab), n = hk.rows.filter(r => r.on).length;
  const tabs = hk.rows.map(r => `<button type="button" class="fintab ${r.sk === hk.tab ? "on" : ""}" onclick="hk.tab='${esc(r.sk)}';hkPaint()">${r.on ? "☑" : "☐"} ${esc(STORE_LABEL_OF(r.sk))}</button>`).join("");
  let pane = "";
  if(hk.loading) pane = `<div class="hint" style="padding:10px">⏳ 公式HPの、いまの本人から一言を読んでいます…</div>`;
  else if(row){
    const nw = row.hp ? hkNewGreen(row, hk.title, hk.body) : null, white = row.hp && String(row.hp.comm1 || "").trim();
    pane = `<label style="font-weight:800;display:flex;gap:6px;align-items:center"><input type="checkbox" ${row.on ? "checked" : ""} ${row.hp ? "" : "disabled"} onchange="hkRow('${esc(row.sk)}','on',this.checked)"> ${esc(STORE_LABEL_OF(row.sk))} の公式HPに入れる</label>
      ${hpLinkOf(hk.c, row.sk)}
      ${row.err ? `<div class="hint" style="color:#C0392B">⚠️ ${esc(row.err)}</div>` : ""}
      ${PROF_DUMMY.includes(row.sk) ? `<div class="hint" style="color:#8A6100">※ このお店は名前・年齢を変えた別の設定です。入れるときは、文の中身がこのお店に合っているか確かめてください</div>` : ""}
      ${nw ? `<div class="hint" style="margin-top:4px">📍 ${HK_HOW[nw.how]}</div>
        ${nw.how === "top" && String(row.hp.comm1a || "").trim() ? `<div class="hint">今の緑の欄：<label><input type="radio" name="hkKeep" ${row.keep ? "checked" : ""} onchange="hkRow('${esc(row.sk)}','keep',true)"> 下に残す</label>　<label><input type="radio" name="hkKeep" ${row.keep ? "" : "checked"} onchange="hkRow('${esc(row.sk)}','keep',false)"> 消す（古い一言が2回出るとき）</label></div>` : ""}
        ${white ? `<div class="hint">⬜ 白い欄の文（${esc(String(row.hp.comm1).trim().slice(0, 30))}…）は空にします</div>` : ""}
        <div class="hint" style="margin-top:6px">👀 公式HPでの見え方（本人から一言）</div>
        <div id="hkPv" style="border:1.5px solid var(--line);border-radius:12px;min-height:200px;max-height:52vh;overflow:auto;padding:6px;background:#fff"></div>` : ""}`;
  }
  bg.innerHTML = `<div style="background:#fff;border-radius:16px;padding:16px;max-width:1000px;width:100%;max-height:92vh;overflow:auto;font-size:14px">
    <b style="font-size:17px">💬 女の子からの一言を、確認して公式HPに入れる</b><span class="hint">（${esc(hk.c.official_name || hk.c.shift_name || "")}）</span>
    <div class="hint" style="margin:4px 0 8px">① 文を確かめて直す（入れてはいけないことが書いてあれば消す）→ ② お店ごとに見え方を見る → ③「✅ 確定して公式HPに入れる」。🟩緑の欄（本人から一言）の飾りの中に入ります。</div>
    <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:12px" class="tplGrid">
      <div><label class="hint">タイトル（飾りのいちばん上）</label><input id="hk_title" value="${esc(hk.title)}" oninput="hk.title=this.value;hkPv()" style="width:100%">
        <label class="hint" style="display:block;margin-top:6px">一言（キャストの答え。ここで直せます）</label>
        <textarea id="hk_body" oninput="hk.body=this.value;hkPv()" style="width:100%;min-height:340px">${esc(hk.body)}</textarea></div>
      <div><div class="fintabs">${tabs}</div><div class="fintabbody">${pane}</div></div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap;align-items:center">
      <span class="hint" style="margin-right:auto">入れるお店：${n}店</span>
      <button class="btn btn-ghost" onclick="hkClose()">閉じる（入れない）</button>
      <button class="btn btn-primary" id="hkGo" ${n && !hk.loading && hk.body.trim() ? "" : "disabled"} onclick="hkGo()">✅ 確定して公式HPに入れる</button></div></div>`;
  hkPv();
}
function hkRow(sk, k, v){ const r = hk && hk.rows.find(x => x.sk === sk); if(!r) return; r[k] = v; hkPaint(); }
let hkPvT = null;
function hkPv(){
  clearTimeout(hkPvT);
  hkPvT = setTimeout(() => {
    if(!hk) return;
    const row = hk.rows.find(r => r.sk === hk.tab), host = $("hkPv"), go = $("hkGo");
    if(go) go.disabled = !(hk.rows.some(r => r.on) && !hk.loading && hk.body.trim());
    if(!row || !row.hp || !host) return;
    try{ tplShadow(host, hkNewGreen(row, hk.title, hk.body).html, tplStoreOf(row.mk)); }catch(e){ host.textContent = "見え方を出せませんでした：" + (e.message || e); }
  }, 150);
}
async function hkGo(){
  if(!hk) return;
  const list = hk.rows.filter(r => r.on && r.hp);
  if(!list.length || !hk.body.trim()) return;
  if(!confirm(`この一言を、${list.map(r => STORE_LABEL_OF(r.sk)).join("・")} の公式HPに入れます。\n（お店ごとの見え方は確かめましたか？）`)) return;
  const H = hk, out = [];
  const paint = () => finProgress("💬 一言を公式HPに入れています", out.map(r => `・<b>${esc(STORE_LABEL_OF(r.sk))}</b>：${esc(r.msg)}`).join("<br>"), false);
  for(const r of list){
    const o = { sk: r.sk, state: "run", msg: "確かめています…" }; out.push(o); paint();
    const set = { c1Html: hkNewGreen(r, H.title, H.body).html, c1Text: hkWhiteOf(r.mk) };
    try{
      const r1 = await hpFn({ action: "cast_save", store: r.mk, no: r.no, set, dry: true });
      if(!r1 || !r1.ok){ o.state = "ng"; o.msg = "❌ " + ((r1 && r1.error) || "確かめられませんでした"); paint(); continue; }
      if(!(r1.changes || []).length){ o.state = "ok"; o.msg = "✅ 公式HPはもう同じです"; paint(); continue; }
      o.msg = "入れています…（1分ほど）"; paint();
      const r2 = await hpFn({ action: "cast_save", store: r.mk, no: r.no, set, dry: false, publish: true });
      if(r2 && r2.ok){ o.state = "ok"; o.msg = "✅ 入れました" + (r2.published && r2.published.ok ? "・更新ずみ" : ""); o.html = set.c1Html; }
      else{ o.state = "ng"; o.msg = "⚠️ " + ((r2 && r2.error) || ("確かめたら違うところがあります：" + ((r2 && r2.failed) || []).join("・"))); }
    }catch(e){ o.state = "ng"; o.msg = "❌ " + (e.message || e); }
    paint();
  }
  // キャストプロフの「本人から一言」も同じに（台帳・媒体が古い文を使わないように）
  const okRows = out.filter(o => o.state === "ok" && o.html);
  if(okRows.length && H.c.prof_id){
    try{
      const prof = q(await sb.from("prof_casts").select("id,name,data").eq("id", H.c.prof_id).single());
      const data = JSON.parse(JSON.stringify(prof.data || {})); data.storeProfiles = data.storeProfiles || {};
      okRows.forEach(o => { (data.storeProfiles[o.sk] = data.storeProfiles[o.sk] || { active: true }).comment = o.html; });
      await finProfSave(prof, data, null);
    }catch(e){ toast("キャストプロフには入れられませんでした（公式HPには入っています）：" + (e.message || e)); }
  }
  // 答えに「入れた」記録（だれが・いつ・どのお店）
  const rs = Object.assign({}, H.a.review_state || {}, { hk: { title: H.title, body: H.body, by: operatorName(), at: new Date().toISOString(), stores: out.map(o => ({ sk: o.sk, state: o.state, msg: o.msg })) } });
  try{ q(await sb.from("prof_confirm_answers").update({ review_state: rs }).eq("id", H.a.id)); H.a.review_state = rs; }catch(e){ toast("入れた記録を残せませんでした：" + (e.message || e)); }
  const ng = out.filter(o => o.state === "ng").length;
  finProgress(ng ? "⚠️ 入らなかったお店があります" : "✅ 一言を公式HPに入れました", out.map(r => `・<b>${esc(STORE_LABEL_OF(r.sk))}</b>：${esc(r.msg)}`).join("<br>") + "<br><br>公式HPの見た目を、念のため確かめてください", true);
  hkClose();
  try{ paintAnswer(); }catch(e){}
}
// 答えの画面：一言の下に「🌐 確認して公式HPに入れる」と、入れた記録
{ const __h = hkAnsHtml; hkAnsHtml = function(d){
  const h = __h.apply(this, arguments);
  if(!h || !hkCanOpen()) return h;
  const x = ((ansCur.a || {}).review_state || {}).hk, dt = x && x.at ? new Date(x.at) : null;
  const done = x ? `<div class="hint" style="color:#2f9e6e">✅ 公式HPに入れました（${dt ? `${dt.getMonth() + 1}/${dt.getDate()} ${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}` : ""} ${esc(x.by || "")}：${(x.stores || []).map(s => esc(STORE_LABEL_OF(s.sk)) + (s.state === "ok" ? "✅" : "⚠️")).join("・")}）</div>` : "";
  return h + `<div style="margin:4px 0 8px"><button type="button" class="btn btn-primary btn-sm" onclick="hkOpen()">🌐 ${x ? "もう一度" : ""}確認して公式HPに入れる</button></div>` + done;
}; }
