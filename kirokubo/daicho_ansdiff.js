/* 🧩 12/24 店長：確認フォームの答え（照合の画面）
   ① 左＝今（提出前）／右＝送られた内容。変わったところだけピンクの線（index.html の paintFin）
   ② 「📸 完成イメージを画像にする」：完成した形を1枚の画像に（今回変わるところだけピンク）（キャストに「これでいい？」と確認する用）
   ⑤ 今の公式HPと比べる・画像はお店ごと・答えなしでも「✏️ 台帳から直す」（12/24）
   ③ 同じキャストから未照合の答えが2つ以上：開いたときに、いちばん新しい答えに1つにまとめる（SQL 1095）
       ・項目ごとに「いちばん新しく変えた答え」を使う（新しい答えで変えていない項目は、古い答えで変えた内容をのこす）
       ・古い答えはゴミ箱へ（30日で消える）。「📨 届いた答え」の「🗑 ゴミ箱」から戻せる
   ④ 新しいキャストの入力フォーム（📥 新しく届いたプロフ）も、照合の答えに合体できる（名前が似ているものを候補に出すだけ・合体は内勤が押す）*/

// ---------- 小さな道具 ----------
const finTxt = v => { const s = String(v == null ? "" : v); if(!/<[a-z][^>]*>/i.test(s)) return s;
  const t = document.createElement("div"); t.innerHTML = s.replace(/<br\s*\/?>[ \t]*\r?\n?/gi, "\n").replace(/<\/(p|div|li|h\d)>/gi, "\n"); return (t.textContent || "").replace(/\n{3,}/g, "\n\n").trim(); };
function finSameText(a, b){ const n = v => finTxt(v).normalize("NFKC").replace(/\s+/g, ""); return n(a) === n(b); }
function finCmpHead(){ return `<div class="cmpHead"><span></span><span>${finCurLbl()}</span><span>${fin && fin.a && fin.a.manual ? "直したあと（ここで直す）" : "送られた内容（直せる）"}</span></div>`; }
function finCurBox(v){
  const s = String(v || "").trim();
  if(!s) return `<div class="cmpLbl">${finCurLbl()}</div><div class="hint">（空欄）</div>`;
  return `<div class="cmpLbl">${finCurLbl()}</div><div class="cmpCur">${esc(finTxt(s))}</div>`;
}
function finMergedFrom(){ return (((fin && fin.a && fin.a.review_state) || {}).merged || {}).from || {}; }
function finFromBadge(path){ const mg = (((fin && fin.a && fin.a.review_state) || {}).merged || {}), t = (mg.from || {})[path]; if(!t) return ""; const d = new Date(t), ds = isNaN(d) ? "" : (d.getMonth() + 1) + "/" + d.getDate();
  return (mg.src || {})[path] === "form" ? `<span class="cmpFrom" style="background:#D08A2E" title="この項目は、新しいキャストの入力フォームで出した内容です">入力フォーム ${ds}</span>`
    : `<span class="cmpFrom" title="この項目は、前に送られた答えで変えた内容です">前の答え ${ds}</span>`; }
function finMergedNote(){
  const m = ((fin && fin.a && fin.a.review_state) || {}).merged; if(!m) return finFormNote();
  const n = (m.trashed || []).length, f = m.form;
  return (n ? `<div class="cmpMerged">🧩 この人の答えが ${n + 1}つ届いていたので、1つにまとめました（項目ごとに、いちばん新しく変えた内容）。
    「前の答え」の印は、古い方の答えで変えたところです。古い答えはゴミ箱にあります（📨 届いた答え →「🗑 ゴミ箱」から戻せます）</div>` : "")
    + (f ? `<div class="cmpMerged" style="background:#FFF6E5;border-color:#F3D19C">📥 新しいキャストの入力フォーム「${esc(f.name)}」（${esc(String(f.at).slice(0, 10))}）を合体しました。「入力フォーム」の印は、そちらで出した内容です。
      ${(f.extra || []).length ? `<div style="margin-top:4px">入力フォームだけにあった項目（公式HPには入りません・必要なら台帳に）：${f.extra.map(x => `<br>・<b>${esc(x.label)}</b>：${esc(x.v)}`).join("")}</div>` : ""}
      ${CAN_EDIT ? `<div style="margin-top:4px"><button class="btn btn-ghost btn-sm" onclick="amUndoForm()">↩ 入力フォームの合体を取り消す</button></div>` : ""}</div>` : "")
    + finFormNote();
}

// ---------- 変わったところ（変わった後の内容） ----------
function finChanges(){
  if(!fin) return [];
  const { d, prof, stores, main, ed } = fin, data = prof.data || {}, s0 = main[0] || "サクラムーン", out = [];
  Object.keys(ANS_PROFILE_LABELS).forEach(k => { const cur = finHpCur(s0, k), v = String(ed.profile[k] || "");
    if(!hpSameVal(cur, v)) out.push({ sec: "📝 プロフィール", label: ANS_PROFILE_LABELS[k], after: v || "（空欄）" }); });
  [["comment", "💬 本人から一言"], ["mgrComment", "💬 店長から一言"]].forEach(([f, l]) => {
    const seen = [];
    stores.forEach(sk => { const v = String((ed.intro[sk] || {})[f] || ""); if(finSameText(finHpCur(sk, f), v)) return;
      const hit = seen.find(x => finSameText(x.v, v)); if(hit){ hit.sks.push(sk); return; } seen.push({ v, sks: [sk] }); });
    seen.forEach(x => out.push({ sec: l, label: x.sks.length === stores.length ? "" : x.sks.map(finTabName).join("・"), after: finTxt(x.v) || "（空欄）", long: true }));
  });
  Object.keys(ed.options).forEach(k => { const o = ed.options[k], hpv = finHpOptCur(k);
    if(o.v && hpv !== o.v) out.push({ sec: "✅ オプション", label: k, after: o.v + (o.memo ? "（" + o.memo + "）" : "") }); });
  return out;
}

// ---------- 📸 完成イメージの画像（12/24 店長：全部のせる。今回変わるところだけピンク） ----------
function finWrap(ctx, s, w){ const L = []; String(s).split("\n").forEach(p => { let line = ""; for(const ch of [...p]){ if(ctx.measureText(line + ch).width > w && line){ L.push(line); line = ch; } else line += ch; } L.push(line); }); return L; }
// 画像に入れる中身：プロフィール・本人から一言・店長から一言・オプション（そのお店の完成形）。chg＝今回変わる
// 12/24 店長：新しい自己アピール文（女の子からの一言・本人の「変えたい」文）が、まだ「本人から一言」の欄に入っていないもの
const finNormTxt = v => finTxt(v).normalize("NFKC").replace(/\s+/g, "");
function finPendSelf(){
  if(!fin) return [];
  const { d, stores, ed } = fin, out = [], s = (d.introChange || {}).self || {};
  const cand = [String(((d.hitokoto || {}).text) || "").trim(), s.want === "change" ? String(s.text || "").trim() : ""].filter(Boolean);
  const inside = t => { const n = finNormTxt(t); return !n || stores.some(sk => finNormTxt((ed.intro[sk] || {}).comment).includes(n)); };
  cand.forEach(t => { if(!inside(t) && !out.some(x => finSameText(x, t))) out.push(t); });
  return out;
}
const FIN_SELF_NOTE = "※新しい自己アピールが入力されている場合は本人から一言が新しい自己アピールのマイプロフィールに入るか、不要であれば新しい自己アピールがそのまま優先されます";
function finPendHtml(){
  const p = finPendSelf(); if(!p.length) return "";
  window.FIN_PEND = p;
  return `<div class="hint" style="margin:4px 0 6px;color:#C2185B">${esc(FIN_SELF_NOTE)}</div>` + p.map((t, i) => `<div class="cmpMerged" style="background:#FFE3EE;border-color:#F29BBB">💬 新しい自己アピール（本人から一言の欄には、まだ入っていません）
    <div style="white-space:pre-wrap;margin:4px 0;color:#5C4B4F">${esc(t)}</div>
    ${CAN_EDIT ? `<button class="btn btn-sm" onclick="finPutSelf(${i})">↑ この文を「本人から一言」にも入れる（ダミー店以外ぜんぶ）</button>` : ""}</div>`).join("");
}
function finPutSelf(i){
  const t = (window.FIN_PEND || [])[i]; if(!t || !fin) return;
  const { stores, ed } = fin; let n = 0;
  stores.forEach(sk => { if(PROF_DUMMY.includes(sk)) return; ed.intro[sk] = ed.intro[sk] || { comment: "", mgrComment: "" }; ed.intro[sk].comment = t; n++; });
  paintFin(); toast(`↓ ${n}店の「本人から一言」に入れました（保存を忘れずに）`);
}
function finFullItems(sk){
  const { d, prof, main, ed } = fin, data = prof.data || {}, s0 = main[0] || "サクラムーン", out = [];
  Object.keys(ANS_PROFILE_LABELS).forEach(k => { const cur = finHpCur(s0, k), v = String(ed.profile[k] || "").trim();
    if(v || cur) out.push({ sec: "📝 プロフィール", label: ANS_PROFILE_LABELS[k], v: v || "（空欄）", chg: !hpSameVal(cur, v) }); });
  [["comment", "💬 本人から一言"], ["mgrComment", "💬 店長から一言"]].forEach(([f, l]) => { const v = String((ed.intro[sk] || {})[f] || "");
    out.push({ sec: l, label: "", v: finTxt(v) || "（空欄）", chg: !finSameText(finHpCur(sk, f), v), long: true });
    // 12/24 店長：新しい自己アピールは「本人から一言」の真下。本人から一言には注釈
    if(f === "comment"){ const pend = finPendSelf(); if(pend.length){ out[out.length - 1].note = FIN_SELF_NOTE;
      pend.forEach(t => out.push({ sec: "💬 新しい自己アピール", label: "", v: t, chg: true, long: true })); } } });
  Object.keys(ed.options).forEach(k => { const o = ed.options[k], hpv = finHpOptCur(k);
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
    font(16, !x.long); const lines = finWrap(ctx, x.v, IW - 28 - (x.long ? 0 : LW) - (x.chg ? 44 : 0));
    font(13, false); items.push({ t: "row", x, lines, notes: x.note ? finWrap(ctx, x.note, IW - 32) : [] }); });
  const rowH = it => (it.x.long ? 4 + it.lines.length * 25 + 20 : Math.max(1, it.lines.length) * 25 + 16) + (it.notes.length ? it.notes.length * 19 + 6 : 0);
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
    if(x.long){ font(16, false); ctx.fillStyle = "#5C4B4F"; it.lines.forEach((l, i) => ctx.fillText(l, P + 16, y + 4 + 20 + i * 25));
      if(it.notes.length){ font(13, false); ctx.fillStyle = "#C2185B"; const y0 = y + 4 + it.lines.length * 25 + 14; it.notes.forEach((l, i) => ctx.fillText(l, P + 16, y0 + i * 19)); } }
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

// ---------- 🧩 2つ以上の答えを1つにまとめる（＋ 12/24：新しいキャストの入力フォームの答えも合体） ----------
const AM_SIMPLE = ["mustAnnounce", "interval", "longMax", "longOver", "hotel", "notes", "area", "ng", "personalOptions"];
const amFilled = v => v != null && !(typeof v === "string" && !v.trim()) && !(Array.isArray(v) && !v.length);
// list：新しい順。もとにするのは、いちばん新しい「確認フォームの答え」（入力フォームは virtual）。項目ごとに「いちばん新しく変えた答え」
function amMerge(list, pdata, s0){
  const ds = list.map(x => x.data || {}), B = Math.max(0, list.findIndex(x => !x.virtual)), out = JSON.parse(JSON.stringify(ds[B])), from = {}, src = {};
  const take = (path, test, put) => { for(let i = 0; i < ds.length; i++) if(test(ds[i])){ if(i !== B){ put(ds[i]); from[path] = list[i].submitted_at; if(list[i].virtual) src[path] = "form"; } return; } };
  Object.keys(ANS_PROFILE_LABELS).forEach(k => {
    const base = String(profGet(pdata, s0, k) || "");
    take("profile." + k, d => { const p = (typeof pfAnsPs === "function" ? pfAnsPs(d) : d).profile || {}, v = String(p[k] ?? "").trim(); return !!v && !hpSameVal(v, base); },
      d => { out.profile = out.profile || {}; out.profile[k] = d.profile[k]; if(k === "psize"){ if("psizeNote" in (d.profile || {})) out.profile.psizeNote = d.profile.psizeNote; else delete out.profile.psizeNote; } });
  });
  const hpOf = (d, k) => (d.hpOptions || {})[k] || ((k.indexOf("3P／お客様") === 0) ? (d.hpOptions || {})["3P（有料）"] : "") || "";
  const optKeys = [...new Set(ds.flatMap(d => Object.keys(d.options || {})))];
  optKeys.forEach(k => take("options." + k, d => { const v = (d.options || {})[k]; return !!v && v !== hpOf(ds[B], k); },
    d => { (out.options = out.options || {})[k] = d.options[k]; if(d.optMemo && d.optMemo[k] != null) (out.optMemo = out.optMemo || {})[k] = d.optMemo[k]; }));
  ["self", "mgr"].forEach(k => take("introChange." + k, d => ((d.introChange || {})[k] || {}).want === "change",
    d => { out.introChange = out.introChange || {}; out.introChange[k] = JSON.parse(JSON.stringify(d.introChange[k])); }));
  take("hitokoto", d => amFilled(((d.hitokoto || {}).text)), d => { out.hitokoto = JSON.parse(JSON.stringify(d.hitokoto)); });
  AM_SIMPLE.forEach(k => take(k, d => amFilled(d[k]), d => { out[k] = JSON.parse(JSON.stringify(d[k])); }));
  take("personality", d => amFilled(d.personalityType), d => { out.personalityType = d.personalityType; out.personalityAnswers = JSON.parse(JSON.stringify(d.personalityAnswers || null)); });
  return { data: out, from, src };
}
function amStores(c){ const stores = Object.keys(c.stores || {}).map(k => PROF_STORE_OF[k]).filter(Boolean).sort((x, y) => FIN_STORE_ORDER.indexOf(x) - FIN_STORE_ORDER.indexOf(y));
  return stores.filter(s => !PROF_DUMMY.includes(s))[0] || "サクラムーン"; }
// 同じキャストの未照合の答えを1つにまとめる（SQL 1095）。のこした答えをかえす
async function amMergeAnswers(c, ask){
  let list;
  try{ list = q(await sb.from("prof_confirm_answers").select("*").eq("cast_id", c.id).is("reviewed_at", null).order("submitted_at", { ascending: false })) || []; }
  catch(e){ return null; }
  if(list.length < 2) return list[0] || null;
  const keep = list[0], old = list.slice(1);
  if(ask && old.some(x => ((x.review_state || {}).edits)) && !confirm(`${nameOf(c)}さんの答えが ${list.length}つ届いています。いちばん新しい答えに1つにまとめます。\n\n古い方の答えに、とちゅうまで直した内容があります。まとめると、その直しは使いません（古い答えはゴミ箱にのこります）。\nまとめてよろしいですか？`)) return null;
  let prof;
  try{ prof = q(await sb.from("prof_casts").select("id,data").eq("id", c.prof_id).single()); }catch(e){ return null; }
  const m = amMerge(list, prof.data || {}, amStores(c));
  const st = Object.assign({}, keep.review_state || {}, { merged: Object.assign({}, (keep.review_state || {}).merged || {}, { from: m.from, src: m.src, trashed: old.map(x => x.id), at: new Date().toISOString(), by: operatorName() }) });
  if(Object.keys(m.from).length) delete st.edits;   // 古い答えの内容が入ったので、はじめから作りなおす（新しい答え＋古い答えで変えたところ）
  try{
    const r = q(await sb.rpc("prof_ans_merge", { p_keep: keep.id, p_old: old.map(x => x.id), p_data: m.data, p_state: st, p_by: operatorName() }));
    if(!r || r.error) throw new Error((r && r.error) || "まとめられませんでした");
  }catch(e){ toast("答えを1つにまとめられませんでした（SQL 1095 は実行ずみ？）：" + (e.message || e)); return null; }
  keep.data = m.data; keep.review_state = st;
  toast(`🧩 ${list.length}つの答えを1つにまとめました（古い答えはゴミ箱へ）`);
  try{ refreshAnsCount(); }catch(e){}
  return keep;
}
async function amMaybeMerge(){
  const { a, c } = ansCur || {};
  if(!a || a.reviewed_at || !c || !c.prof_id) return;
  const keep = await amMergeAnswers(c, true);
  if(keep){   // いちばん新しい未照合の答え（まとめたあとの中身）
    ansCur.a = keep; ansCur.d = (typeof pfAnsPs === "function" ? pfAnsPs(keep.data) : keep.data) || {};
  }
}
{ const __fo = finOpen; finOpen = async function(){ await amMaybeMerge(); await amFindForms(); return __fo.apply(this, arguments); }; }

// ---------- 📥 新しいキャストの入力フォーム（キャストプロフに別にできたもの）を、照合の答えに合体 ----------
//   名前が似ているものを「候補」として出すだけ（同じ人かは内勤が決める）。合体すると、入力フォームのプロフは「消した」にする（あとで戻せる）
const AM_FORM_PROFILE = ["age", "size", "psize", "state", "hair", "personality", "hobby", "erogenous", "charm"];
const amKey = s => String(s || "").normalize("NFKC").replace(/\s/g, "");
function amFormToAnswer(pd){
  const d = { profile: {} };
  AM_FORM_PROFILE.forEach(k => { if(amFilled(pd[k])) d.profile[k] = String(pd[k]); });
  if(pd.options) d.options = JSON.parse(JSON.stringify(pd.options));
  if(pd.optMemo) d.optMemo = JSON.parse(JSON.stringify(pd.optMemo));
  if(amFilled(pd.comment)) d.introChange = { self: { want: "change", text: String(pd.comment) } };
  if(amFilled(pd.personalityType)){ d.personalityType = pd.personalityType; d.personalityAnswers = pd.personalityAnswers || null; }
  return d;
}
async function amFindForms(){
  const { c } = ansCur || {}; if(!c) return;
  ansCur.forms = [];
  try{
    const ps = await newProfs(), names = [c.official_name, c.temp_name, c.shift_name].filter(Boolean).map(amKey);
    ansCur.forms = ps.filter(p => { const k = amKey(p.name); return k && names.some(n => n && (k === n || k.endsWith(n) || n.endsWith(k))); });
  }catch(e){}
}
function finFormNote(){
  const l = (ansCur && ansCur.forms) || []; if(!l.length || !CAN_EDIT) return "";
  return `<div class="cmpMerged" style="background:#FFF6E5;border-color:#F3D19C">📥 <b>新しいキャストの入力フォーム</b>も届いています（名前が似ているもの）：
    ${l.map(p => `<span style="white-space:nowrap"><b>${esc(p.name)}</b> <small>${esc(String(p.at).slice(0, 10))}</small>
      <a class="btn btn-ghost btn-sm" href="${PROF_STAFF_URL}${encodeURIComponent(p.id)}" target="_blank" rel="noopener">📂 中を見る</a>
      <button class="btn btn-primary btn-sm" onclick="amMergeForm('${esc(p.id)}')">🧩 この答えに合体する</button></span>`).join("　")}
    <div class="hint">同じ人のときだけ合体してください。項目ごとに、新しく出した方の内容を使います（入力フォームの「本人から一言」は紹介文に入ります）。</div></div>`;
}
async function amMergeForm(pid, castId){
  const c = castId ? casts.find(x => x.id === castId) : (ansCur && ansCur.c); if(!c || !c.prof_id) return;
  let dup, prof;
  try{ [dup, prof] = await Promise.all([sb.from("prof_casts").select("id,name,data").eq("id", pid).single(), sb.from("prof_casts").select("id,data").eq("id", c.prof_id).single()]); dup = q(dup); prof = q(prof); }
  catch(e){ toast("読めませんでした：" + (e.message || e)); return; }
  if(!confirm(`入力フォーム「${dup.name}」を、${nameOf(c)}さんの届いた答え（照合）に合体しますか？\n\n・項目ごとに、新しく出した方の内容を使います\n・入力フォームのプロフは「消した」にします（合体を取り消すと戻ります）`)) return;
  const keep = await amMergeAnswers(c, false);
  if(!keep){ toast("この子の未照合の答えがありません"); return; }
  const pd = dup.data || {};
  const virt = { id: "form:" + pid, virtual: true, submitted_at: pd.submittedAt || pd.updatedAt || new Date(0).toISOString(), data: amFormToAnswer(pd) };
  const list = [keep, virt].sort((x, y) => String(y.submitted_at).localeCompare(String(x.submitted_at)));
  const m = amMerge(list, prof.data || {}, amStores(c));
  const prev = (keep.review_state || {}).merged || {};
  const extra = [["tabako", "たばこ"], ["skill", "得意なこと"], ["vibes", "雰囲気"], ["internal", "内勤連絡"]].filter(([k]) => amFilled(pd[k])).map(([k, l]) => ({ label: l, v: String(pd[k]) }));
  const st = Object.assign({}, keep.review_state || {}, { merged: Object.assign({}, prev, { from: Object.assign({}, prev.from || {}, m.from), src: Object.assign({}, prev.src || {}, m.src),
    form: { id: dup.id, name: dup.name, at: virt.submitted_at, extra, orig: keep.data, by: operatorName(), on: new Date().toISOString() } }) });
  if(Object.keys(m.from).length) delete st.edits;
  try{
    q(await sb.from("prof_confirm_answers").update({ data: m.data, review_state: st }).eq("id", keep.id));
    q(await sb.from("prof_casts").update({ deleted: true }).eq("id", dup.id));
  }catch(e){ toast("合体できませんでした：" + (e.message || e)); return; }
  toast(`🧩 入力フォーム「${dup.name}」を合体しました`);
  try{ refreshNewProfCount(); }catch(e){}
  if(editingId !== c.id) openEdit(c.id);
  await showAnswer(keep.id);
}
async function amUndoForm(){
  const a = fin && fin.a, f = a && ((a.review_state || {}).merged || {}).form; if(!f) return;
  if(!confirm(`入力フォーム「${f.name}」の合体を取り消しますか？\n（答えは合体する前に戻り、入力フォームは「📥 新しく届いたプロフ」に戻ります）`)) return;
  const st = JSON.parse(JSON.stringify(a.review_state || {})); const mg = st.merged || {};
  Object.keys(mg.src || {}).forEach(p => { if(mg.src[p] === "form"){ delete mg.src[p]; delete (mg.from || {})[p]; } });
  delete mg.form; delete st.edits;
  if(!(mg.trashed || []).length && !Object.keys(mg.from || {}).length) delete st.merged;
  try{
    q(await sb.from("prof_confirm_answers").update({ data: f.orig, review_state: st }).eq("id", a.id));
    q(await sb.from("prof_casts").update({ deleted: false }).eq("id", f.id));
  }catch(e){ toast("取り消せませんでした：" + (e.message || e)); return; }
  toast("合体を取り消しました"); try{ refreshNewProfCount(); }catch(e){}
  await showAnswer(a.id);
}
// 🔗 台帳にいる子と同じ人（📥 新しく届いたプロフ）：その子に未照合の答えがあれば、答えに合体するか聞く
{ const __mp = mergeProf; mergeProf = async function(pid, castId, over){
  const c = casts.find(x => x.id === castId);
  if(c && c.prof_id){
    let has = [];
    try{ has = q(await sb.from("prof_confirm_answers").select("id").eq("cast_id", c.id).is("reviewed_at", null).limit(1)) || []; }catch(e){}
    if(has.length && confirm(`${nameOf(c)}さんには、まだ照合していない「確認フォームの答え」があります。\n\nOK ＝ 届いた答え（照合）に合体する（おすすめ・完成イメージにも入ります）\nキャンセル ＝ 今までどおり、プロフに直接入れる`)){
      const bg = document.getElementById("sameBg"); if(bg) bg.remove();
      return amMergeForm(pid, castId);
    }
  }
  return __mp.apply(this, arguments);
}; }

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

// ---------- 🌐 今の公式HPと比べる（12/24 店長：ピンク＝今の公式HPから変わるところ） ----------
//   開いたら、在籍のお店ごとに公式HPの管理画面を読む（読むだけ）。読めなかったお店は台帳（キャストプロフ）と比べる
const FIN_LIVE = {};   // キャストID → { at, st: { お店: {...} } }（10分はおぼえておく）
function finLive(sk){ const L = fin && fin.live; return L && L.st && L.st[sk] && L.st[sk].ok ? L.st[sk] : null; }
function finHpCur(sk, k){ const L = finLive(sk); if(L) return String(L[k] == null ? "" : L[k]); return String(profGet((fin && fin.prof && fin.prof.data) || {}, sk, k) || ""); }
function finHpOptCur(k){
  const { main, stores, d } = fin, s = main.concat(stores).find(x => finLive(x));
  if(s) return finLive(s).opts[k] || "";
  return (d.hpOptions || {})[k] || ((k.indexOf("3P／お客様") === 0) ? (d.hpOptions || {})["3P（有料）"] : "") || "";
}
function finCurLbl(){ if(!fin) return "今（提出前）"; const sk = fin.tab && !PROF_DUMMY.includes(fin.tab) ? fin.tab : (fin.main[0] || fin.stores[0]); return finLive(sk) ? "今の公式HP" : "今（台帳）"; }
function finLiveNote(){
  const L = fin && fin.live;
  if(!L || L.loading) return `<div class="cmpMerged" style="background:#EEF6FF;border-color:#B9D6F5">🌐 今の公式HPを読んでいます…（読めたら、今の公式HPと比べてピンクにします。それまでは台帳と比べています）</div>`;
  const ok = fin.stores.filter(sk => finLive(sk)), ng = fin.stores.filter(sk => !finLive(sk));
  const t = new Date(L.at), hm = `${t.getHours()}:${String(t.getMinutes()).padStart(2, "0")}`;
  return `<div class="cmpMerged" style="background:#EEF6FF;border-color:#B9D6F5">🌐 ピンク＝<b>今の公式HP</b>（${hm} に読んだ）から変わるところ　${ok.length ? "読めたお店：" + ok.map(finTabName).join("・") : ""}
    ${ng.length ? `<br><span style="color:#C2185B">⚠ 読めなかったお店（台帳と比べています）：${ng.map(sk => esc(finTabName(sk)) + "（" + esc((L.st[sk] || {}).err || "") + "）").join("・")}</span>` : ""}
    <a href="javascript:void(0)" class="hint" style="margin-left:6px" onclick="finLiveLoad(true)">🔄 読みなおす</a></div>`;
}
async function finLiveLoad(force){
  if(!fin || typeof hpFn !== "function") return;
  const f0 = fin, c = fin.c, cache = FIN_LIVE[c.id];
  if(!force && cache && Date.now() - cache.at < 6e5){ fin.live = cache; return; }
  fin.live = { loading: true, st: {} }; if(force) paintFin();
  const st = {};
  for(const sk of f0.stores){
    const { mk, no } = hpNoOf(c, sk);
    if(!mk || !no){ st[sk] = { ok: false, err: "在籍番号なし" }; continue; }
    try{
      const r = await hpFn({ action: "cast_profiles", store: mk, nos: [no] }), p = r && r.ok && r.profiles && r.profiles[0];
      if(!p || p.error){ st[sk] = { ok: false, err: (p && p.error) || (r && (r.error || r.message)) || "読めませんでした" }; continue; }
      const opts = {}; Object.entries(p.options || {}).forEach(([t, v]) => { const k = hpOptKeyOf(t); if(k) opts[k] = v; });
      st[sk] = Object.assign({}, p, { ok: true, opts });
    }catch(e){ st[sk] = { ok: false, err: String((e && e.message) || e) }; }
    if(fin !== f0) return;
  }
  const L = { at: Date.now(), st }; FIN_LIVE[c.id] = L;
  if(fin === f0){ fin.live = L; paintFin(); }
}
{ const __fo2 = finOpen; finOpen = async function(){ const r = await __fo2.apply(this, arguments); if(fin){ const had = FIN_LIVE[fin.c.id]; finLiveLoad(false).then(() => { if(had && fin) paintFin(); }); } return r; }; }
{ const __fc = finComplete; finComplete = async function(){ const id = fin && fin.c && fin.c.id; const r = await __fc.apply(this, arguments); if(id) delete FIN_LIVE[id]; return r; }; }

// ---------- 📸 画像：お店ごとに作れる（12/24 店長：らぱんくんはサクラムーンとラナで別の文） ----------
let finImgSk = "";
{ const __is = finImgStore; finImgStore = function(){ return fin && finImgSk && fin.stores.includes(finImgSk) ? finImgSk : __is(); }; }
{ const __ai = finAfterImg; finAfterImg = function(sk){
  finImgSk = typeof sk === "string" ? sk : "";
  __ai.apply(this, arguments);
  const cur = finImgStore(), head = document.querySelector("#finImgBg .hint");
  if(head && fin) head.insertAdjacentHTML("afterend", `<div class="fintabs">${fin.stores.map(s => `<button type="button" class="fintab ${s === cur ? "on" : ""}" onclick="finAfterImg('${esc(s)}')">${esc(finTabName(s))}</button>`).join("")}</div>`);
}; }

// ---------- ✏️ 確認フォームの答えがなくても、台帳から直す（同じ見比べ画面・完成イメージ・画像） ----------
const FIN_MANUAL_KEY = id => "kbFinManual:" + id;
async function finManual(){
  const c = casts.find(x => x.id === editingId);
  if(!c){ toast("キャストを選んでください"); return; }
  if(!c.prof_id){ toast("このキャストはキャストプロフとつながっていません"); return; }
  let saved = null; try{ saved = JSON.parse(localStorage.getItem(FIN_MANUAL_KEY(c.id)) || "null"); }catch(e){}
  if(saved && !confirm("前に、とちゅうまで直した内容があります。続きから直しますか？\n\nOK ＝ 続きから\nキャンセル ＝ 今の台帳の内容から始める")){ saved = null; localStorage.removeItem(FIN_MANUAL_KEY(c.id)); }
  let prof; try{ prof = q(await sb.from("prof_casts").select("id,data").eq("id", c.prof_id).single()); }catch(e){ toast("キャストプロフが読めませんでした"); return; }
  const data = (prof && prof.data) || {}, s0 = Object.keys(c.stores || {}).map(k => PROF_STORE_OF[k]).filter(s => s && !PROF_DUMMY.includes(s)).sort((x, y) => FIN_STORE_ORDER.indexOf(x) - FIN_STORE_ORDER.indexOf(y))[0] || "サクラムーン";
  const o = profOpts(data, s0), options = {}, optMemo = {};
  Object.keys(PF_OPT_LABEL).forEach(k => { options[k] = (o.options || {})[k] || ""; if((o.optMemo || {})[k]) optMemo[k] = o.optMemo[k]; });
  ansCur = { a: { id: null, manual: true, cast_id: c.id, submitted_at: new Date().toISOString(), reviewed_at: null, review_state: saved ? { edits: saved } : {} }, d: { profile: {}, options, optMemo }, c };
  if(!$("e_answer")) return;
  await finOpen();
  const el = $("e_answer"); if(el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}
function finManualDone(rs){ try{ localStorage.removeItem(FIN_MANUAL_KEY(fin.c.id)); }catch(e){} }
{ const __as = finAutoSave; finAutoSave = function(){
  if(!(fin && fin.a && fin.a.manual)) return __as.apply(this, arguments);
  clearTimeout(finTimer);
  finTimer = setTimeout(() => { if(!fin || !fin.a.manual) return; try{ localStorage.setItem(FIN_MANUAL_KEY(fin.c.id), JSON.stringify(fin.ed)); const el = $("finSaved"); if(el) el.textContent = "　💾 とちゅうの内容を残しました（このPC）"; }catch(e){} }, 1000);
}; }
// 台帳から直すときは、ほかの答えをまとめたり、入力フォームをさがしたりしない
{ const __mm = amMaybeMerge; amMaybeMerge = async function(){ if(ansCur && ansCur.a && ansCur.a.manual) return; return __mm.apply(this, arguments); }; }
{ const __ff = amFindForms; amFindForms = async function(){ if(ansCur && ansCur.a && ansCur.a.manual){ ansCur.forms = []; return; } return __ff.apply(this, arguments); }; }
// 📨 確認フォームの欄に「✏️ 台帳から直す」ボタン
{ const __rc = renderConfirm; renderConfirm = async function(id){
  const r = await __rc.apply(this, arguments);
  try{
    const ans = $("e_answer"), c = casts.find(x => x.id === id);
    if(id && ans && c && c.prof_id && typeof CAN_EDIT !== "undefined" && CAN_EDIT && !document.getElementById("finManualBtn"))
      ans.insertAdjacentHTML("beforebegin", `<div id="finManualBtn" style="margin-top:8px"><button class="btn btn-ghost btn-sm" onclick="finManual()" title="確認フォームの答えがなくても、今の台帳の内容から直して、今の公式HPと見比べ・完成イメージの画像・公式HPに入れる">✏️ 答えなしで台帳から直す（公式HPと見比べ・画像）</button></div>`);
  }catch(e){}
  return r;
}; }
