/* 🧩 12/24 店長：確認フォームの答え（照合の画面）
   ① 左＝今（提出前）／右＝送られた内容。変わったところだけピンクの線（index.html の paintFin）
   ② 「📸 完成イメージを画像にする」：完成した形を1枚の画像に（今回変わるところだけピンク）（キャストに「これでいい？」と確認する用）
   ③ 同じキャストから未照合の答えが2つ以上：開いたときに、いちばん新しい答えに1つにまとめる（SQL 1095）
       ・項目ごとに「いちばん新しく変えた答え」を使う（新しい答えで変えていない項目は、古い答えで変えた内容をのこす）
       ・古い答えはゴミ箱へ（30日で消える）。「📨 届いた答え」の「🗑 ゴミ箱」から戻せる */

// ---------- 小さな道具 ----------
const finTxt = v => { const s = String(v == null ? "" : v); if(!/<[a-z][^>]*>/i.test(s)) return s;
  const t = document.createElement("div"); t.innerHTML = s.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h\d)>/gi, "\n"); return (t.textContent || "").replace(/\n{3,}/g, "\n\n").trim(); };
function finSameText(a, b){ const n = v => finTxt(v).normalize("NFKC").replace(/\s+/g, ""); return n(a) === n(b); }
function finCmpHead(){ return `<div class="cmpHead"><span></span><span>今（提出前）</span><span>送られた内容（直せる）</span></div>`; }
function finCurBox(v){
  const s = String(v || "").trim();
  if(!s) return `<div class="cmpLbl">今（提出前）</div><div class="hint">（空欄）</div>`;
  return `<div class="cmpLbl">今（提出前）</div><div class="cmpCur">${esc(finTxt(s))}</div>`;
}
function finMergedFrom(){ return (((fin && fin.a && fin.a.review_state) || {}).merged || {}).from || {}; }
function finFromBadge(path){ const t = finMergedFrom()[path]; if(!t) return ""; const d = new Date(t);
  return `<span class="cmpFrom" title="この項目は、前に送られた答えで変えた内容です">前の答え ${isNaN(d) ? "" : (d.getMonth() + 1) + "/" + d.getDate()}</span>`; }
function finMergedNote(){
  const m = ((fin && fin.a && fin.a.review_state) || {}).merged; if(!m) return "";
  return `<div class="cmpMerged">🧩 この人の答えが ${(m.trashed || []).length + 1}つ届いていたので、1つにまとめました（項目ごとに、いちばん新しく変えた内容）。
    「前の答え」の印は、古い方の答えで変えたところです。古い答えはゴミ箱にあります（📨 届いた答え →「🗑 ゴミ箱」から戻せます）</div>`;
}

// ---------- 変わったところ（変わった後の内容） ----------
function finChanges(){
  if(!fin) return [];
  const { d, prof, stores, main, ed } = fin, data = prof.data || {}, s0 = main[0] || "サクラムーン", out = [];
  Object.keys(ANS_PROFILE_LABELS).forEach(k => { const cur = String(profGet(data, s0, k) || ""), v = String(ed.profile[k] || "");
    if(!hpSameVal(cur, v)) out.push({ sec: "📝 プロフィール", label: ANS_PROFILE_LABELS[k], after: v || "（空欄）" }); });
  [["comment", "💬 本人から一言"], ["mgrComment", "💬 店長から一言"]].forEach(([f, l]) => {
    const seen = [];
    stores.forEach(sk => { const v = String((ed.intro[sk] || {})[f] || ""); if(finSameText(profGet(data, sk, f), v)) return;
      const hit = seen.find(x => finSameText(x.v, v)); if(hit){ hit.sks.push(sk); return; } seen.push({ v, sks: [sk] }); });
    seen.forEach(x => out.push({ sec: l, label: x.sks.length === stores.length ? "" : x.sks.map(finTabName).join("・"), after: finTxt(x.v) || "（空欄）", long: true }));
  });
  Object.keys(ed.options).forEach(k => { const o = ed.options[k], hpv = (d.hpOptions || {})[k] || ((k.indexOf("3P／お客様") === 0) ? (d.hpOptions || {})["3P（有料）"] : "") || "";
    if(o.v && hpv !== o.v) out.push({ sec: "✅ オプション", label: k, after: o.v + (o.memo ? "（" + o.memo + "）" : "") }); });
  return out;
}

// ---------- 📸 完成イメージの画像（12/24 店長：全部のせる。今回変わるところだけピンク） ----------
function finWrap(ctx, s, w){ const L = []; String(s).split("\n").forEach(p => { let line = ""; for(const ch of [...p]){ if(ctx.measureText(line + ch).width > w && line){ L.push(line); line = ch; } else line += ch; } L.push(line); }); return L; }
// 画像に入れる中身：プロフィール・本人から一言・店長から一言・オプション（そのお店の完成形）。chg＝今回変わる
function finFullItems(sk){
  const { d, prof, main, ed } = fin, data = prof.data || {}, s0 = main[0] || "サクラムーン", out = [];
  Object.keys(ANS_PROFILE_LABELS).forEach(k => { const cur = String(profGet(data, s0, k) || ""), v = String(ed.profile[k] || "").trim();
    if(v || cur) out.push({ sec: "📝 プロフィール", label: ANS_PROFILE_LABELS[k], v: v || "（空欄）", chg: !hpSameVal(cur, v) }); });
  [["comment", "💬 本人から一言"], ["mgrComment", "💬 店長から一言"]].forEach(([f, l]) => { const v = String((ed.intro[sk] || {})[f] || "");
    out.push({ sec: l, label: "", v: finTxt(v) || "（空欄）", chg: !finSameText(profGet(data, sk, f), v), long: true }); });
  Object.keys(ed.options).forEach(k => { const o = ed.options[k], hpv = (d.hpOptions || {})[k] || ((k.indexOf("3P／お客様") === 0) ? (d.hpOptions || {})["3P（有料）"] : "") || "";
    if(o.v) out.push({ sec: "✅ オプション", label: k, v: o.v + (o.memo ? "（" + o.memo + "）" : ""), chg: hpv !== o.v }); });
  return out;
}
function finImgStore(){ const { stores, main } = fin; const t = (document.getElementById("finPvBg") && stores.includes(finPvTab)) ? finPvTab : fin.tab;
  return t && !PROF_DUMMY.includes(t) ? t : (main[0] || stores[0] || "サクラムーン"); }
function finAfterCanvas(){
  const sk = finImgStore(), all = finFullItems(sk), W = 720, P = 28, IW = W - P * 2, F = '"Hiragino Sans","Yu Gothic","Meiryo",sans-serif';
  const cv = document.createElement("canvas"), ctx = cv.getContext("2d");
  const font = (s, b) => { ctx.font = (b ? "bold " : "") + s + "px " + F; };
  // 左の名前の幅（長い名前でも重ならない）
  font(14, true); const LW = Math.min(260, Math.max(110, ...all.filter(x => !x.long).map(x => ctx.measureText(x.label).width + 22)));
  const items = []; let lastSec = "";
  all.forEach(x => { if(x.sec !== lastSec){ items.push({ t: "sec", s: x.sec }); lastSec = x.sec; }
    font(16, !x.long); items.push({ t: "row", x, lines: finWrap(ctx, x.v, IW - 28 - (x.long ? 0 : LW) - (x.chg ? 44 : 0)) }); });
  const rowH = it => it.x.long ? 4 + it.lines.length * 25 + 20 : Math.max(1, it.lines.length) * 25 + 16;
  let H = P + 74; items.forEach(it => { H += it.t === "sec" ? 40 : rowH(it); }); H += 70;
  cv.width = W * 2; cv.height = H * 2; ctx.scale(2, 2);
  ctx.fillStyle = "#FFF7FA"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#E5638C"; ctx.fillRect(0, 0, W, 8);
  font(22, true); ctx.fillStyle = "#5C4B4F"; ctx.fillText(nameOf(fin.c) + "さん　完成イメージ", P, P + 26);
  const now = new Date(), n = all.filter(x => x.chg).length; font(13.5, false); ctx.fillStyle = "#9C8B8F";
  ctx.fillText(`${now.getMonth() + 1}/${now.getDate()}　${finTabName(sk)}　`, P, P + 52);
  const w0 = ctx.measureText(`${now.getMonth() + 1}/${now.getDate()}　${finTabName(sk)}　`).width;
  ctx.fillStyle = "#FFD6E5"; ctx.fillRect(P + w0, P + 40, 16, 16); ctx.fillStyle = "#E5638C"; ctx.fillRect(P + w0, P + 40, 4, 16);
  ctx.fillStyle = "#C2185B"; font(13.5, true); ctx.fillText(` ＝ 今回変わるところ（${n}か所）`, P + w0 + 18, P + 52);
  let y = P + 74;
  items.forEach(it => {
    if(it.t === "sec"){ font(16.5, true); ctx.fillStyle = "#C2185B"; ctx.fillText(it.s, P, y + 26); y += 40; return; }
    const x = it.x, h = rowH(it);
    ctx.fillStyle = x.chg ? "#FFE3EE" : "#fff"; ctx.strokeStyle = x.chg ? "#F29BBB" : "#F1E3E7"; ctx.lineWidth = 1.5;
    if(ctx.roundRect){ ctx.beginPath(); ctx.roundRect(P, y, IW, h - 6, 10); ctx.fill(); ctx.stroke(); } else { ctx.fillRect(P, y, IW, h - 6); ctx.strokeRect(P, y, IW, h - 6); }
    if(x.chg){ ctx.fillStyle = "#E5638C"; ctx.fillRect(P, y, 6, h - 6);
      font(11.5, true); const tw = 38; ctx.fillStyle = "#E5638C"; if(ctx.roundRect){ ctx.beginPath(); ctx.roundRect(P + IW - tw - 8, y + 8, tw, 18, 9); ctx.fill(); } else ctx.fillRect(P + IW - tw - 8, y + 8, tw, 18);
      ctx.fillStyle = "#fff"; ctx.fillText("変更", P + IW - tw + 1, y + 21); }
    if(x.long){ font(16, false); ctx.fillStyle = "#5C4B4F"; it.lines.forEach((l, i) => ctx.fillText(l, P + 16, y + 4 + 20 + i * 25)); }
    else {
      font(14, true); ctx.fillStyle = "#9C8B8F"; ctx.fillText(x.label, P + 16, y + 23);
      font(16, true); ctx.fillStyle = x.chg ? "#B0104F" : "#5C4B4F"; it.lines.forEach((l, i) => ctx.fillText(l, P + 16 + LW, y + 23 + i * 25));
    }
    y += h;
  });
  font(14, false); ctx.fillStyle = "#8a6d7a"; ctx.fillText("この内容でよければ「OK」、直したいところがあれば教えてください。", P, H - 34);
  return { cv, n, sk };
}
function finAfterImg(){
  if(!fin) return;
  const { cv, n, sk } = finAfterCanvas(), url = cv.toDataURL("image/png");
  let bg = document.getElementById("finImgBg"); if(bg) bg.remove();
  bg = document.createElement("div"); bg.id = "finImgBg";
  bg.style.cssText = "position:fixed;inset:0;z-index:330;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:14px";
  bg.innerHTML = `<div style="background:#fff;border-radius:18px;padding:14px;max-width:560px;width:100%;max-height:92vh;overflow:auto">
    <div style="display:flex;align-items:center;gap:8px"><b>📸 完成イメージの画像（${esc(finTabName(sk))}・変わるところ ${n}か所）</b><span style="flex:1"></span><button class="btn btn-ghost btn-sm" onclick="document.getElementById('finImgBg').remove()">✕</button></div>
    <div class="hint" style="margin:4px 0 8px">キャストに「これでいい？」と送る確認用です（まだ台帳・公式HPには何も入れていません）。ピンク＝今回変わるところ。紹介文は、いま開いているお店のタブのものです。</div>
    <img id="finImg" src="${url}" alt="" style="width:100%;border:1.5px solid #F1E3E7;border-radius:12px">
    <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
      <button class="btn btn-primary" onclick="finImgCopy()">📋 画像をコピー</button>
      <a class="btn btn-ghost" href="${url}" download="${esc(nameOf(fin.c))}_完成イメージ.png">💾 画像を保存</a></div></div>`;
  document.body.appendChild(bg);
  bg.addEventListener("click", e => { if(e.target === bg) bg.remove(); });
}
async function finImgCopy(){
  try{ const { cv } = finAfterCanvas(); const b = await new Promise(r => cv.toBlob(r, "image/png"));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": b })]); toast("📋 画像をコピーしました（LINEに貼りつけられます）"); }
  catch(e){ toast("コピーできませんでした。「💾 画像を保存」を使ってください"); }
}
// 完成イメージ（👀）にも同じボタン
{ const __pv = paintFinPreview; paintFinPreview = function(){
  const r = __pv.apply(this, arguments);
  const box = document.querySelector("#finPvBg .fpv > div:last-child");
  if(box && !box.querySelector(".finImgBtn")) box.insertAdjacentHTML("beforeend", `<button class="btn btn-ghost finImgBtn" onclick="finAfterImg()">📸 完成イメージを画像にする</button>`);
  return r;
}; }

// ---------- 🧩 2つ以上の答えを1つにまとめる ----------
const AM_SIMPLE = ["mustAnnounce", "interval", "longMax", "longOver", "hotel", "notes", "area", "ng", "personalOptions"];
const amFilled = v => v != null && !(typeof v === "string" && !v.trim()) && !(Array.isArray(v) && !v.length);
function amMerge(list, pdata, s0){   // list：新しい順。項目ごとに「いちばん新しく変えた答え」
  const ds = list.map(x => x.data || {}), out = JSON.parse(JSON.stringify(ds[0])), from = {};
  const take = (path, test, put) => { for(let i = 0; i < ds.length; i++) if(test(ds[i])){ if(i > 0){ put(ds[i]); from[path] = list[i].submitted_at; } return; } };
  Object.keys(ANS_PROFILE_LABELS).forEach(k => {
    const base = String(profGet(pdata, s0, k) || "");
    take("profile." + k, d => { const p = (typeof pfAnsPs === "function" ? pfAnsPs(d) : d).profile || {}, v = String(p[k] ?? "").trim(); return !!v && !hpSameVal(v, base); },
      d => { out.profile = out.profile || {}; out.profile[k] = d.profile[k]; if(k === "psize" && "psizeNote" in (d.profile || {})) out.profile.psizeNote = d.profile.psizeNote; });
  });
  const optKeys = [...new Set(ds.flatMap(d => Object.keys(d.options || {})))];
  optKeys.forEach(k => take("options." + k, d => { const v = (d.options || {})[k], hp = (d.hpOptions || {})[k] || ((k.indexOf("3P／お客様") === 0) ? (d.hpOptions || {})["3P（有料）"] : "") || ""; return !!v && v !== hp; },
    d => { (out.options = out.options || {})[k] = d.options[k]; if(d.optMemo && d.optMemo[k] != null) (out.optMemo = out.optMemo || {})[k] = d.optMemo[k]; }));
  ["self", "mgr"].forEach(k => take("introChange." + k, d => ((d.introChange || {})[k] || {}).want === "change",
    d => { out.introChange = out.introChange || {}; out.introChange[k] = JSON.parse(JSON.stringify(d.introChange[k])); }));
  take("hitokoto", d => amFilled(((d.hitokoto || {}).text)), d => { out.hitokoto = JSON.parse(JSON.stringify(d.hitokoto)); });
  AM_SIMPLE.forEach(k => take(k, d => amFilled(d[k]), d => { out[k] = JSON.parse(JSON.stringify(d[k])); }));
  take("personality", d => amFilled(d.personalityType), d => { out.personalityType = d.personalityType; out.personalityAnswers = JSON.parse(JSON.stringify(d.personalityAnswers || null)); });
  return { data: out, from };
}
async function amMaybeMerge(){
  const { a, c } = ansCur || {};
  if(!a || a.reviewed_at || !c || !c.prof_id) return;
  let list;
  try{ list = q(await sb.from("prof_confirm_answers").select("*").eq("cast_id", a.cast_id).is("reviewed_at", null).order("submitted_at", { ascending: false })) || []; }
  catch(e){ return; }
  if(list.length < 2) return;
  const keep = list[0], old = list.slice(1);
  if(old.some(x => ((x.review_state || {}).edits)) && !confirm(`${nameOf(c)}さんの答えが ${list.length}つ届いています。いちばん新しい答えに1つにまとめます。\n\n古い方の答えに、とちゅうまで直した内容があります。まとめると、その直しは使いません（古い答えはゴミ箱にのこります）。\nまとめてよろしいですか？`)) return;
  let prof;
  try{ prof = q(await sb.from("prof_casts").select("id,data").eq("id", c.prof_id).single()); }catch(e){ return; }
  const stores = Object.keys(c.stores || {}).map(k => PROF_STORE_OF[k]).filter(Boolean).sort((x, y) => FIN_STORE_ORDER.indexOf(x) - FIN_STORE_ORDER.indexOf(y));
  const s0 = stores.filter(s => !PROF_DUMMY.includes(s))[0] || "サクラムーン";
  const m = amMerge(list, prof.data || {}, s0);
  const st = Object.assign({}, keep.review_state || {}, { merged: { from: m.from, trashed: old.map(x => x.id), at: new Date().toISOString(), by: operatorName() } });
  if(Object.keys(m.from).length) delete st.edits;   // 古い答えの内容が入ったので、はじめから作りなおす（新しい答え＋古い答えで変えたところ）
  try{
    const r = q(await sb.rpc("prof_ans_merge", { p_keep: keep.id, p_old: old.map(x => x.id), p_data: m.data, p_state: st, p_by: operatorName() }));
    if(!r || r.error) throw new Error((r && r.error) || "まとめられませんでした");
  }catch(e){ toast("答えを1つにまとめられませんでした（SQL 1095 は実行ずみ？）：" + (e.message || e)); return; }
  keep.data = m.data; keep.review_state = st;
  ansCur.a = keep; ansCur.d = (typeof pfAnsPs === "function" ? pfAnsPs(keep.data) : keep.data) || {};
  toast(`🧩 ${list.length}つの答えを1つにまとめました（古い答えはゴミ箱へ）`);
  try{ refreshAnsCount(); }catch(e){}
}
{ const __fo = finOpen; finOpen = async function(){ await amMaybeMerge(); return __fo.apply(this, arguments); }; }

// ---------- 🗑 ゴミ箱（📨 届いた答え の下） ----------
{ const __tl = toggleAnsList; toggleAnsList = async function(){
  const r = await __tl.apply(this, arguments);
  const box = $("ansListBox");
  if(box && box.style.display !== "none" && !box.querySelector(".amTrashBtn")){
    box.insertAdjacentHTML("beforeend", `<div style="margin-top:6px"><a href="javascript:void(0)" class="hint amTrashBtn" onclick="amTrashOpen()">🗑 ゴミ箱（まとめた古い答え・30日で消えます）</a></div>`);
  }
  return r;
}; }
async function amTrashOpen(){
  let rows = [];
  try{ rows = q(await sb.from("prof_confirm_answers_trash").select("id,orig_id,cast_id,kind,merged_into,trashed_at,trashed_by,row_data").eq("kind", "old").order("trashed_at", { ascending: false }).limit(200)) || []; }
  catch(e){ toast("ゴミ箱を読めませんでした（SQL 1095 は実行ずみ？）：" + (e.message || e)); return; }
  const g = new Map(); rows.forEach(r => { const v = g.get(r.merged_into) || []; v.push(r); g.set(r.merged_into, v); });
  let bg = document.getElementById("amTrashBg"); if(bg) bg.remove();
  bg = document.createElement("div"); bg.id = "amTrashBg";
  bg.style.cssText = "position:fixed;inset:0;z-index:320;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:14px";
  const left = t => Math.max(0, 30 - Math.floor((Date.now() - new Date(t)) / 864e5));
  bg.innerHTML = `<div style="background:#fff;border-radius:18px;padding:14px;max-width:560px;width:100%;max-height:88vh;overflow:auto">
    <div style="display:flex;align-items:center;gap:8px"><b>🗑 ゴミ箱（まとめた古い答え）</b><span style="flex:1"></span><button class="btn btn-ghost btn-sm" onclick="document.getElementById('amTrashBg').remove()">✕</button></div>
    <div class="hint" style="margin:4px 0 8px">「↩ 戻す」で、古い答えを未照合の答えに戻して、のこした答えもまとめる前の中身に戻します。30日たつと自動で消えます。</div>
    ${[...g.entries()].map(([keep, l]) => { const c = casts.find(x => x.id === l[0].cast_id) || {};
      return `<div style="border:1.5px solid #F1E3E7;border-radius:12px;padding:8px 10px;margin-top:6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <b>${esc(nameOf(c))}</b><span class="hint">古い答え ${l.length}つ（${l.map(x => fmtDT(x.row_data && x.row_data.submitted_at)).join("・")}）／${fmtDT(l[0].trashed_at)} ${esc(l[0].trashed_by || "")}・あと${left(l[0].trashed_at)}日</span>
        <span style="flex:1"></span><button class="btn btn-ghost btn-sm" onclick="amRestore(${keep})">↩ 戻す</button></div>`; }).join("") || '<div class="hint">ゴミ箱は空です</div>'}</div>`;
  document.body.appendChild(bg);
  bg.addEventListener("click", e => { if(e.target === bg) bg.remove(); });
}
async function amRestore(keep){
  if(!confirm("古い答えを戻しますか？\n（のこした答えも、まとめる前の中身に戻ります）")) return;
  try{ const r = q(await sb.rpc("prof_ans_restore", { p_keep: keep })); if(!r || r.error) throw new Error((r && r.error) || "戻せませんでした");
    toast(`↩ 戻しました（${r.restored}つ）`); }
  catch(e){ toast("戻せませんでした：" + (e.message || e)); return; }
  const bg = document.getElementById("amTrashBg"); if(bg) bg.remove();
  try{ refreshAnsCount(); }catch(e){}
  const box = $("ansListBox"); if(box && box.style.display !== "none"){ box.style.display = "none"; toggleAnsList(); }
}

document.head.insertAdjacentHTML("beforeend", `<style>
  .cmpHead{display:grid;grid-template-columns:120px 1fr 1.3fr;gap:8px;font-size:11.5px;font-weight:800;color:#9C8B8F;padding:0 8px 2px}
  .cmpRow{display:grid;grid-template-columns:120px 1fr 1.3fr;gap:8px;align-items:start;padding:6px 8px;border-left:4px solid transparent;border-bottom:1px dashed #F1E3E7}
  .cmpRow.chg,.cmpIntro.chg{border-left-color:#E5638C;background:#FFF3F7}
  .cmpQ{font-weight:800;font-size:13px;color:#6b3550;padding-top:6px}
  .cmpL{font-size:13.5px;color:#7a6a6e;padding-top:6px;white-space:pre-wrap;word-break:break-word}
  .cmpIntro{display:grid;grid-template-columns:1fr 1.3fr;gap:10px;padding:6px 8px;border-left:4px solid transparent;margin-bottom:6px;border-radius:6px}
  .cmpIntro .cmpL{padding-top:4px}
  .cmpIntro + .cmpIntro{border-top:1px dashed #F1E3E7}
  .cmpLbl{font-size:11.5px;font-weight:800;color:#9C8B8F;margin-bottom:2px}
  .cmpCur{white-space:pre-wrap;word-break:break-word;background:#F8F5F6;border-radius:10px;padding:6px 8px;max-height:260px;overflow:auto;font-size:13px;line-height:1.6}
  .cmpSame{margin-top:6px} .cmpSame > summary{cursor:pointer;font-size:12.5px;font-weight:800;color:#9C8B8F}
  .cmpFrom{display:inline-block;margin-left:6px;font-size:10.5px;font-weight:800;color:#fff;background:#B07AA1;border-radius:99px;padding:0 7px;vertical-align:middle}
  .cmpMerged{background:#F6F2FF;border:1.5px solid #D9CCF3;border-radius:12px;padding:6px 10px;margin:6px 0;font-size:12.5px;line-height:1.7}
  .ansTbl tr.chg td:first-child{box-shadow:inset 4px 0 0 #E5638C}
  @media (max-width:700px){ .cmpHead{display:none} .cmpRow{grid-template-columns:1fr} .cmpIntro{grid-template-columns:1fr} .cmpL::before{content:"今：";font-weight:800;color:#9C8B8F} .cmpIntro .cmpL::before{content:""} }
</style>`);
