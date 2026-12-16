/* 📉 LOSCO（社長の「取りこぼし・流れた」の記録アプリ）に、記録簿から入れる（2026/12/16）
   ・受付を「流れた（予約不成立）」で保存したら、LOSCO の画面が自動で開く（店舗・キャスト・指名・新規/常連・媒体・担当は入った状態）
   ・予約がない取りこぼし（電話に出られなかった・質問だけ など）は、上の「📉 取りこぼし（LOSCO）」から
   ・送るのはロボット（hp-shift-sync の losco_save）。合言葉は Supabase の Secrets（LOSCO_API_KEY）だけに置く
   ・同じ kb_id でもう一度送ると、LOSCO 側は上書き。送った記録は kb_losco_sent（SQL 1053） */
const LC = {
  staff: ["きゃな", "すやま", "らんこ", "かみちゃん", "わかばやし", "その他"],
  store: ["サクラムーン池袋", "ラナ鶯谷", "ラナ錦糸町", "ピーチ五反田", "逆アナル倶楽部", "極門", "キューティー", "18", "ドレス渋谷"],
  channel: ["電話", "ネット予約", "公式メール予約", "未対応"],
  noRespChannel: ["電話", "ネット予約", "公式メール予約"],
  callback: ["折り返したが出なかった", "折り返していない", "番号非通知で折り返せない"],
  inquiryType: ["予約の問い合わせ", "質問のみ"],
  questionType: ["営業時間・システム", "料金について", "場所・アクセス", "利用方法・予約方法", "キャストについて", "求人の問い合わせ", "いたずら・無言", "その他"],
  nomination: ["指名あり", "フリー(指名なし)"],
  level1Nomi: ["希望キャストとマッチングできなかった", "お店の都合でマッチングできなかった"],
  level1Free: ["お客の都合でマッチングできなかった", "お店の都合でマッチングできなかった"],
  level2: {
    "希望キャストとマッチングできなかった": ["当日予約満了のため", "事前予約満了のため", "サービス中の為待てず", "移動時間待てず", "料金問題(交通費・オプション代など高く)", "その他"],
    "お客の都合でマッチングできなかった": ["当日予約満了のため", "事前予約満了のため", "好みのキャストがいなかった", "予算が合わなかった", "待ち時間待てず", "その他"],
    "お店の都合でマッチングできなかった": ["送迎できなかった為", "キャストが断ってきた", "キャストNG客", "お店NG客", "休み", "当欠", "その他"],
  },
  level3Room: ["ルームが原因でNG", "ルームは無関係"],
  altOffered: ["別キャストを提案した", "別日時を提案した", "提案しなかった", "該当なし(対応不可)"],
  visitType: ["新規", "常連", "不明"],
  media: ["公式", "ヘブン", "口コミ", "まんぞく", "不明", "その他"],
};
const LC_ALT_ONLY = ["提案しなかった", "該当なし(対応不可)"];   // ほかと一緒にはえらべない
const LC_STAFF = { "きゃ": "きゃな", "すや": "すやま", "らん": "らんこ", "かみ": "かみちゃん", "わか": "わかばやし" };
const LC_STORE = { sakuramoon: "サクラムーン池袋", lana_uguisu: "ラナ鶯谷", lana_kinshi: "ラナ錦糸町", peachmoon: "ピーチ五反田", gyakuanal: "逆アナル倶楽部", gokumon: "極門", cutie: "キューティー", eighteen: "18", dressgarden: "ドレス渋谷" };
let LCV = {};   // 入れている途中の答え
let LC_OPTS_LOADED = false;
async function lcLoadOpts(){   // LOSCO の選べる項目（とれたら、それに合わせる。とれなくても上の一覧で動く）
  if(LC_OPTS_LOADED) return; LC_OPTS_LOADED = true;
  try{
    const { data } = await sb.functions.invoke("hp-shift-sync", { body: { action: "losco_options" } });
    const o = data && (data.options || data.data || data);
    if(o && typeof o === "object") Object.keys(LC).forEach(k => { if(Array.isArray(o[k]) && o[k].length && o[k].every(x => typeof x === "string")) LC[k] = o[k]; });
  }catch(e){}
}
function lcMedia(codes){
  const c = (codes || []).join(",");
  if(/official/.test(c)) return "公式"; if(/heaven/.test(c)) return "ヘブン"; if(/kuchikomi/.test(c)) return "口コミ"; if(/manzoku/.test(c)) return "まんぞく";
  return c ? "その他" : "";
}
function lcChannel(codes){ const c = (codes || []).join(","); if(/official_mail/.test(c)) return "公式メール予約"; if(/_net|hime/.test(c)) return "ネット予約"; return "電話"; }
function lcJstLocal(d){ const t = new Date(d.getTime() + 9 * 3600e3); return t.toISOString().slice(0, 16); }
// 受付の中身（保存の前に）から、LOSCO の答えを作る
function lcFromForm(){
  const v = {};
  try{
    const ed = typeof editing !== "undefined" && editing ? editing : null;
    v.kb_id = ed ? "kb-r" + ed.id : "kb-n" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
    v.res_id = ed ? ed.id : null;
    const st = $("f_store") && $("f_store").value; if(LC_STORE[st]) v.store = LC_STORE[st];
    const med = (typeof mediaSel !== "undefined" ? mediaSel : []) || [];
    v.channel = lcChannel(med); const m = lcMedia(med); if(m){ v.media = m; if(m === "その他"){ const mm = M.media.filter(x => med.includes(x.code)).map(x => x.label).join("・"); v.mediaOther = mm; } }
    const free = $("f_free") && $("f_free").value; v.nomination = free ? "フリー(指名なし)" : "指名あり";
    const cid = $("f_cast") && $("f_cast").value; if(cid && !free){ const c = M.casts.find(x => x.id === cid); if(c) v.castNames = [c.official_name || c.temp_name]; }
    const vk = typeof visit !== "undefined" ? visit : ""; v.visitType = vk === "new" ? "新規" : vk ? "常連" : "";
    v.inquiryType = "予約の問い合わせ";
  }catch(e){}
  return v;
}
function lcBase(){ const s = LC_STAFF[(KB.operatorName && KB.operatorName()) || ""]; return { ts: lcJstLocal(new Date()), staff: s || "" }; }
function openLosco(pre){
  lcLoadOpts().then(() => { if($("lcBg") && $("lcBg").classList.contains("show")) lcPaint(); });
  LCV = Object.assign(lcBase(), pre || {});
  if(!LCV.kb_id) LCV.kb_id = "kb-n" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
  let bg = $("lcBg");
  if(!bg){ bg = document.createElement("div"); bg.id = "lcBg"; bg.className = "modal-bg"; document.body.appendChild(bg); KB.closeOnBackdrop(bg, () => bg.classList.remove("show")); }
  bg.classList.add("show"); lcPaint();
}
function lcSet(k, v, multi){
  if(multi){ const a = (LCV[k] || []).slice(), i = a.indexOf(v);
    if(i >= 0) a.splice(i, 1); else if(LC_ALT_ONLY.includes(v)) a.splice(0, a.length, v); else { for(let j = a.length - 1; j >= 0; j--) if(LC_ALT_ONLY.includes(a[j])) a.splice(j, 1); a.push(v); }
    LCV[k] = a; }
  else LCV[k] = LCV[k] === v ? "" : v;
  if(k === "nomination"){ LCV.level1 = ""; LCV.level2 = ""; LCV.level3Room = ""; }
  if(k === "level1"){ LCV.level2 = ""; LCV.level3Room = ""; }
  lcPaint();
}
function lcKeep(){ $("lcBg").querySelectorAll("[data-lc]").forEach(el => { const k = el.dataset.lc; if(k === "castNames") return; LCV[k] = el.value; });
  LCV.castNames = [...$("lcBg").querySelectorAll("[data-lc='castNames']")].map(x => x.value.trim()).filter(Boolean); }
function lcAgo(min){ lcKeep(); LCV.ts = lcJstLocal(new Date(Date.now() - min * 60000)); lcPaint(); }
function lcPaint(){
  const bg = $("lcBg"); if(!bg) return;
  const ch = (k, multi) => `<div class="lcChips">${LC[k].map(o => { const on = multi ? (LCV[k] || []).includes(o) : LCV[k] === o; return `<button type="button" class="chip ${on ? "on" : ""}" onclick="lcKeep();lcSet('${k}',${JSON.stringify(o).replace(/"/g, "&quot;")},${multi ? "true" : "false"})">${esc(o)}</button>`; }).join("")}</div>`;
  const chL = (k, list) => `<div class="lcChips">${list.map(o => `<button type="button" class="chip ${LCV[k] === o ? "on" : ""}" onclick="lcKeep();lcSet('${k}',${JSON.stringify(o).replace(/"/g, "&quot;")})">${esc(o)}</button>`).join("")}</div>`;
  const q = (n, t, body, opt) => `<div class="lcQ"><div class="lcH"><b>${n}</b> ${t}${opt ? ` <small>${opt}</small>` : ""}</div>${body}</div>`;
  const txt = (k, ph) => `<input data-lc="${k}" value="${esc(LCV[k] || "")}" placeholder="${esc(ph || "")}" maxlength="300">`;
  let h = q("1", "受付の時間", `<div class="lcRow"><input type="datetime-local" data-lc="ts" value="${esc(LCV.ts || "")}"><button type="button" class="chip" onclick="lcAgo(30)">30分前</button><button type="button" class="chip" onclick="lcAgo(60)">1時間前</button><button type="button" class="chip" onclick="lcAgo(120)">2時間前</button></div>`);
  h += q("2", "対応スタッフ", ch("staff") + (LCV.staff === "その他" ? txt("staffOther", "名前") : ""));
  h += q("3", "問合せ店舗", ch("store"));
  h += q("4", "問合せ方法", ch("channel"));
  const unanswered = LCV.channel === "未対応";
  if(unanswered){
    h += q("4-1", "どれを取りこぼした？", ch("noRespChannel"));
    if(LCV.noRespChannel === "電話") h += q("4-2", "折り返し", ch("callback"), "折り返してつながったときは、ふつうに記録してください");
    h += q("5", "メモ", txt("note", "わかればでOK"), "なくてもOK");
  } else {
    h += q("5", "内容", ch("inquiryType"));
    if(LCV.inquiryType === "質問のみ"){
      h += q("6", "質問の内容", ch("questionType"));
      h += q("7", "メモ", txt("note", ""), "なくてもOK");
    } else {
      h += q("6", "指名の有無", ch("nomination"));
      if(LCV.nomination === "指名あり"){
        const cn = (LCV.castNames || []).concat(["", "", ""]).slice(0, 3);
        h += q("6-1", "希望キャスト", `<div class="lcRow">${cn.map(n => `<input data-lc="castNames" value="${esc(n)}" placeholder="キャスト名" style="max-width:150px">`).join("")}</div>`, "3人まで・なくてもOK");
      }
      if(LCV.nomination){
        h += q("6-2", "おもな理由", chL("level1", LCV.nomination === "指名あり" ? LC.level1Nomi : LC.level1Free));
        if(LCV.level1){ h += q("6-3", "くわしい理由", chL("level2", LC.level2[LCV.level1] || []) + (LCV.level2 === "その他" ? txt("level2Other", "くわしく") : ""));
          if(/お店の都合/.test(LCV.level1)) h += q("6-4", "ルームが原因？", ch("level3Room")); }
      }
      h += q("7", "代わりにした提案", ch("altOffered", true), "いくつでも（「提案しなかった」「該当なし」は1つだけ）");
      h += q("8", "わかればでOK", `<div class="lcSub">新規・常連</div>${ch("visitType")}<div class="lcSub">どこを見て来た</div>${ch("media")}${LCV.media === "その他" ? txt("mediaOther", "どこ") : ""}<div class="lcSub">メモ</div>${txt("note", "")}`);
    }
  }
  bg.innerHTML = `<div class="modal" style="max-width:720px"><button class="x" onclick="$('lcBg').classList.remove('show')">×</button>
    <h2>📉 取りこぼし・流れた → LOSCO</h2>
    <div class="hint" style="margin-bottom:6px">社長の LOSCO に入ります。${LCV.res_id ? "この予約から入れています（もう一度送ると上書き）。" : ""}</div>
    ${h}
    <div id="lcErr" class="lcErr"></div>
    <div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="btn btn-primary" id="lcSend" onclick="lcSend()">📉 LOSCO に記録する</button><button type="button" class="btn btn-ghost" onclick="$('lcBg').classList.remove('show')">あとで</button></div></div>`;
}
// 送る形（LOSCO の項目の名前）に
function lcRec(){
  const v = LCV, r = { kb_id: v.kb_id, ts: v.ts ? v.ts + ":00+09:00" : "", staff: v.staff, store: v.store, channel: v.channel };
  if(v.staff === "その他") r.staffOther = v.staffOther || "";
  if(v.channel === "未対応"){ r.noRespChannel = v.noRespChannel; if(v.noRespChannel === "電話") r.callback = v.callback; }
  else {
    r.inquiryType = v.inquiryType;
    if(v.inquiryType === "質問のみ") r.questionType = v.questionType;
    else {
      r.nomination = v.nomination;
      if(v.nomination === "指名あり" && (v.castNames || []).length) r.castNames = v.castNames.slice(0, 3);
      r.level1 = v.level1; r.level2 = v.level2; if(v.level2 === "その他") r.level2Other = v.level2Other || "";
      if(/お店の都合/.test(v.level1 || "") && v.level3Room) r.level3Room = v.level3Room;
      if((v.altOffered || []).length) r.altOffered = v.altOffered.length === 1 ? v.altOffered[0] : v.altOffered;
      if(v.visitType) r.visitType = v.visitType;
      if(v.media){ r.media = v.media; if(v.media === "その他") r.mediaOther = v.mediaOther || ""; }
    }
  }
  if(v.note) r.note = v.note;
  Object.keys(r).forEach(k => { if(r[k] === "" || r[k] == null) delete r[k]; });
  return r;
}
function lcMissing(r){
  const m = [];
  if(!r.ts) m.push("受付の時間"); if(!r.staff) m.push("対応スタッフ"); if(!r.store) m.push("問合せ店舗"); if(!r.channel) m.push("問合せ方法");
  if(r.channel === "未対応"){ if(!r.noRespChannel) m.push("どれを取りこぼした"); else if(r.noRespChannel === "電話" && !r.callback) m.push("折り返し"); }
  else if(r.channel){
    if(!r.inquiryType) m.push("内容");
    else if(r.inquiryType === "質問のみ"){ if(!r.questionType) m.push("質問の内容"); }
    else { if(!r.nomination) m.push("指名の有無"); else { if(!r.level1) m.push("おもな理由"); else if(!r.level2) m.push("くわしい理由"); } if(!r.altOffered) m.push("代わりにした提案"); }
  }
  return m;
}
async function lcSend(){
  lcKeep();
  const r = lcRec(), miss = lcMissing(r), err = $("lcErr");
  if(miss.length){ err.textContent = "⚠️ まだ：" + miss.join("・"); return; }
  const b = $("lcSend"); b.disabled = true; b.textContent = "送っています…"; err.textContent = "";
  try{
    const { data, error } = await sb.functions.invoke("hp-shift-sync", { body: { action: "losco_save", rec: r } });
    if(error) throw error;
    if(!data || data.ok === false){ err.textContent = "⚠️ LOSCO：" + ((data && (data.error + (data.field ? "（" + data.field + "）" : ""))) || "送れませんでした"); if(data && /option/i.test(String(data.error))) LC_OPTS_LOADED = false; b.disabled = false; b.textContent = "📉 LOSCO に記録する"; return; }
    try{ await sb.from("kb_losco_sent").upsert({ kb_id: r.kb_id, res_id: LCV.res_id || null, rec: r, result: data, sent_at: new Date().toISOString(), sent_by: (KB.operatorName && KB.operatorName()) || "" }); }catch(e){}
    $("lcBg").classList.remove("show"); toast("📉 LOSCO に記録しました" + (data.updated ? "（上書き）" : ""));
  }catch(e){ err.textContent = "⚠️ 送れませんでした：" + (e.message || e); b.disabled = false; b.textContent = "📉 LOSCO に記録する"; }
}
// 受付を「流れた」で保存したら開く
{ const __srLC = saveRes;
  saveRes = async function(){
    const flowed = $("f_status") && $("f_status").value === "flowed";
    const pre = flowed ? lcFromForm() : null;
    const r = await __srLC.apply(this, arguments);
    try{ if(flowed && !($("formBg") && $("formBg").classList.contains("show"))) openLosco(pre); }catch(e){}
    return r;
  };
}
// 上のボタン（📝 テンプレ の並び＝#hdrBtns）に「📉 取りこぼし（LOSCO）」。帯は作りなおされることがあるので、なければ足す
function lcBtnPlace(){ try{ const g = $("hdrBtns"); if(g && !g.querySelector(".lcBtn")){ const b = document.createElement("button"); b.type = "button"; b.className = "hbtn lcBtn"; b.textContent = "📉 取りこぼし（LOSCO）"; b.onclick = () => openLosco(); g.appendChild(b); } }catch(e){} }
setInterval(lcBtnPlace, 2000); setTimeout(lcBtnPlace, 300);
document.head.insertAdjacentHTML("beforeend", `<style>
  .lcQ{border-top:1px dashed var(--line,#e5d9e6);padding:8px 0}.lcH{font-weight:800;font-size:14px;margin-bottom:4px}.lcH b{display:inline-block;min-width:26px;color:#c0306b}.lcH small{font-weight:600;color:var(--sub)}
  .lcChips{display:flex;flex-wrap:wrap;gap:5px}.lcRow{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.lcSub{font-size:12px;color:var(--sub);margin:6px 0 2px}
  .lcQ input{padding:6px 8px;border:1.5px solid #ddd;border-radius:8px;margin-top:4px}.lcErr{color:#c0303b;font-weight:800;margin-top:6px}
</style>`);
