/* ============================================================
   ✉ メール予約の貼りつけ（2026/11/18 店長：お客さんから来た予約メールをそのまま貼る → 受付に入れる）
   メールの形（公式HP・各サイトの予約フォーム）：
     【予約された方の情報】お名前：○○ 様／★★お客様の電話番号⇒ …／★★お客様のメール⇒ …
     ご利用日時: 11月22日(日) 18時 30分／コース時間: 90分／ご利用地域ホテル: …／ご希望のキャスト: 23:名前
     オプションの行「…（無料）: 〇」「…（有料）: ×」／どちらのサイトをご覧になりましたか: …／その他: …（下の行まで）
   ・入れるだけ。保存はいつもの「登録する」で（確認してから）
   ・売上店舗はメールに書いていないので、えらんでいなければ、えらんでから「もう一度入れる」で キャスト・コース・オプションも入る
   ============================================================ */
const MAIL_AREA = { ikebukuro: "池袋", uguisudani: "鶯谷", uguisu: "鶯谷", gotanda: "五反田", kinshicho: "錦糸町", shibuya: "渋谷", shinjuku: "新宿", ueno: "上野" };
function mailParse(t){
  t = String(t || "").replace(/\r/g, "");
  const line = re => { const m = t.match(re); return m ? m[1].trim() : ""; };
  const o = {};
  o.name = line(/お名前[：:]\s*(.+?)\s*様/);
  { const sj = line(/【WEB予約】[ \t　]*([^\n]+)/); if(sj) o.store = sj; }   // 件名「【WEB予約】ニューハーフヘルスのサクラムーン池袋店」もいっしょに貼ったとき（12/3）
  o.phone = line(/電話番号\s*[⇒：:]\s*([0-9０-９\-－+ ]+)/).replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0)).replace(/[^\d]/g, "");
  o.email = line(/メール\s*[⇒：:]\s*(\S+@\S+)/);
  const dt = t.match(/ご利用日時[：:]\s*(\d{1,2})月\s*(\d{1,2})日[^\d\n]*?(\d{1,2})時\s*(\d{1,2})?\s*分?/);
  if(dt){ o.month = Number(dt[1]); o.date = Number(dt[2]); o.hh = Number(dt[3]); o.mm = Number(dt[4] || 0); }
  o.course = line(/コース時間[：:]\s*(\d+)\s*分/);
  o.place = line(/ご利用地域ホテル[：:][ \t]*([^\n]*)/);
  const c = t.match(/ご希望のキャスト[：:]\s*(?:(\d+)\s*[:：])?\s*([^\n]+)/);
  if(c){ o.castNo = c[1] || ""; o.cast = c[2].trim(); }
  o.opts = [];
  t.split("\n").forEach(l => { const m = l.match(/^(.+?（(?:無料|有料)）[^:：]*)[：:]\s*([〇○◯×✕xX])?\s*$/); if(m && m[2]) o.opts.push({ label: m[1].trim(), yes: /[〇○◯]/.test(m[2]) }); });
  o.site = line(/どちらのサイトをご覧になりましたか[：:][ \t]*([^\n]*)/);
  const ot = t.match(/その他[：:][ \t]*([\s\S]*?)(?:\n━|\n--\s*\n|$)/);
  o.other = ot ? ot[1].trim() : "";
  return o;
}
// 12/3：貼る小窓で売上店舗をえらばなかったとき、キャストのお店が1つだけならそのお店（公式HPの番号ではお店はわからない：店長）。決められないときは ""
function mailStoreFromCast(o){
  if(!o || !o.cast || typeof castByRaw !== "function") return "";
  const c = castByRaw(o.cast); if(!c) return "";
  const real = Object.entries(c.stores || {}).filter(([k, s]) => s && M.stores.some(x => x.key === k && !x.dummy));
  return real.length === 1 ? real[0][0] : "";
}
// 予約の日：今年（その月日がもう2か月以上前なら来年）
function mailDay(o){
  if(!o.month || !o.date) return "";
  const now = new Date(Date.now() + 9 * 3600000); let y = o.year || now.getUTCFullYear();
  const cand = new Date(Date.UTC(y, o.month - 1, o.date));
  if(!o.year && cand < new Date(now.getTime() - 60 * 86400000)) y++;
  // 朝6時より前（深夜1:35 など）は、前の日の営業日（受付の日付は営業日。2026/11/29）
  const d = new Date(Date.UTC(y, o.month - 1, o.date)); if(o.hh != null && o.hh < 6) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
// 予約フォームのオプション名 → このお店のオプション
function mailOptCode(label, g){
  if(/(^|[^逆])AF（/.test(label) && !/逆AF/.test(label)) return "af";
  if(/逆AF/.test(label)) return "gyakuaf";
  const core = label.replace(/（.*$/, "").replace(/^キャスト/, "").replace(/（道具込み）|まみれプレイ|プレイ/g, "").trim();
  const list = M.options.filter(x => x.store_group === g);
  const hit = list.find(x => x.label === core) || list.find(x => core && (x.label.includes(core) || core.includes(x.label)))
    || (/無限射精/.test(label) ? list.find(x => /無限/.test(x.label)) : null)
    || (/射精/.test(label) && !/無限/.test(label) ? list.find(x => /射精/.test(x.label) && !/無限/.test(x.label)) : null);
  return hit ? hit.code : "";
}
let MAIL_OTHER_OK = false;   // 📝 メールの「その他」を読んで確認した（2026/11/29）
let MAIL_LEFT = [], MAIL_LEFT_OK = false;   // 📄 メールの入れられなかったところ（読んで確認するまで必須）2026/11/29
let MAIL_LAST = null;
function mailApply(o, quiet){
  o = o || MAIL_LAST; if(!o) return;
  MAIL_LAST = o;
  const done = [], left = [];
  const fire = el => { try{ el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }catch(e){} };
  // 12/3 店長：名前は台帳（電話番号）の名前より、メールに書いてきた名前を優先。「お客さんに名前を聞いた」は ✅ にする
  const mailName = () => { if(!o.name || !$("f_name")) return; $("f_name").value = o.name; try{ nameAsked = true; nameHintPaint(curCustomer); paintReqBar(); }catch(e){} };
  if(o.name && $("f_name")){ $("f_name").value = o.name; done.push("名前"); }
  if(o.phone && $("f_phone") && !$("f_phone").value.trim()){ $("f_phone").value = o.phone; done.push("電話番号"); try{ const p = lookupCustomer(true); if(p && p.then) p.then(mailName, mailName); }catch(e){} }
  mailName();
  if(o.email && $("f_email") && !$("f_email").value.trim()){ $("f_email").value = o.email; done.push("メール"); }
  const d = mailDay(o);
  if(d && $("f_day")){ $("f_day").value = d; fire($("f_day")); done.push("日付"); }
  if(o.hh != null && $("f_start")){ $("f_start").value = String(o.hh).padStart(2, "0") + ":" + String(o.mm || 0).padStart(2, "0"); fire($("f_start")); done.push("開始時刻"); }
  // 場所：エリアの名前ならエリア、それ以外（ホテル名など）はホテル・住所の欄
  if(o.place && $("f_areaSel")){
    const p = MAIL_AREA[o.place.toLowerCase().replace(/\s/g, "")] || String(o.place).replace(/鴬/g, "鶯");
    const aopts = [...$("f_areaSel").options].filter(x => x.value);
    // 12/5：「台東区・鶯谷」のように区とエリアが書いてあるときも、エリア（鶯谷）をえらぶ。のこりがホテル名などなら、ホテル・場所の欄にも
    const opt = aopts.find(x => x.value === p || x.textContent.trim() === p)
      || aopts.filter(x => x.value.length >= 2 && p.includes(x.value)).sort((a, b) => b.value.length - a.value.length)[0];
    const rest = opt ? p.replace(opt.value, "").replace(/[^\p{L}\p{N}]/gu, "").replace(/^[^\s]*?[都区市]$/u, "").replace(/^(駅)?周辺$|^駅$/, "") : "";
    if(opt){ $("f_areaSel").value = opt.value; try{ onAreaSel(); }catch(e){} done.push("エリア");
      if(rest && $("f_address") && !$("f_address").value.trim()){ $("f_address").value = p; fire($("f_address")); done.push("ホテル・場所"); } }
    else if($("f_address") && !$("f_address").value.trim()){ $("f_address").value = p; fire($("f_address")); done.push("ホテル・場所"); }
  }
  // 媒体：メールで来た予約なので「公式メール予約」＋ 見たサイト（2026/11/18）
  if(Array.isArray(M.media)){
    const pick = code => { const m = M.media.find(x => x.code === code); if(m && !mediaSel.includes(code)) toggleMedia(code); return !!m; };
    if(o.media){ const m = M.media.find(x => x.code === o.media); if(pick(o.media)) done.push("媒体（" + (m ? m.label : o.media) + "）"); else left.push("媒体（" + o.media + "）"); }   // ヘブン・ぴゅあらば・じゃぱんのネット予約
    else if(pick("official_mail")) done.push("媒体（公式メール予約）");
    // 公式WEB予約（「公式HP」を見た）は「公式メール予約」だけ。「公式」は足さない（2026/12/16 店長）
    if(o.site){ const code = mailSiteCode(o.site); if(code === "official" && mediaSel.includes("official_mail")) done.push("媒体（公式HPを見た → 公式メール予約だけ）"); else if(code && pick(code)) done.push("媒体（" + o.site + "）"); else left.push("媒体（" + o.site + "）"); }
  }
  // 売上店舗：メールにお店の名前があれば、えらぶ（ネット予約のメール。2026/11/29）
  if((o.store || o.storeKey) && $("f_store") && !$("f_store").value){
    const k = o.storeKey && M.stores.some(s => s.key === o.storeKey) ? o.storeKey : mailStoreKey(o.store);
    if(k){ $("f_store").value = k; try{ onStore(); }catch(e){} done.push("売上店舗"); }
    else left.push("売上店舗（" + o.store + "）");
  }
  // 12/3 店長：公式のWEB予約は本文にお店の名前がない → 貼る小窓でえらぶ。えらばなかったら、キャストのお店が1つだけのときだけそのお店
  if($("f_store") && !$("f_store").value){
    const k = mailStoreFromCast(o);
    if(k){ $("f_store").value = k; try{ onStore(); }catch(e){} done.push("売上店舗（キャストから：" + storeLabel(k) + "）"); }
  }
  // 売上店舗がえらばれていれば：キャスト・コース・オプション
  const store = $("f_store") && $("f_store").value;
  if(!store){ left.push("売上店舗（えらんでから「もう一度入れる」でキャスト・コース・オプションも入ります）"); }
  else {
    const g = storeGroup(store);
    const rawCast = o.rawCast || ("ご希望のキャスト: " + (o.castNo ? o.castNo + ":" : "") + o.cast);
    if(o.cast && isDummyStore(store)){
      // 18・極門（2026/11/29）：メールの名前が「その子の専用の名前」なら本物の一覧から、ダミー名ならダミー名をえらぶ
      const nm = String(o.cast).trim(), own = typeof ownersOf === "function" ? ownersOf(store, nm) : [];
      try{ renderDummy(); }catch(e){}
      if(own.length === 1 && typeof setDmMode === "function" && $("f_named")){ setDmMode("named"); $("f_named").value = own[0].id; try{ onNamedPick(true); }catch(e){} done.push("キャスト（" + nm + "）"); }
      else if([...$("f_dummy").options].some(x => x.value === nm)){ if(typeof setDmMode === "function") setDmMode("dummy"); $("f_dummy").value = nm; fire($("f_dummy")); done.push("ダミー名（" + nm + "）"); }
      else left.push(rawCast);
    } else if(o.cast){
      const c = typeof castByRaw === "function" ? castByRaw(o.cast) : null;
      if(c){ if(![...$("f_cast").options].some(x => x.value === c.id) && $("f_castAll")){ $("f_castAll").checked = true; fillCastSel(); }
        $("f_cast").value = c.id; if($("f_cast").value === c.id){ onCast(); done.push("キャスト"); } else left.push(rawCast); }
      else left.push(rawCast);
    }
    // 12/5：極門は「入門80分」→ コース「入門80」（名前つきのコースを先にさがす）
    const cv = o.course && $("f_course") ? ([o.courseName, o.course].filter(Boolean).find(k => [...$("f_course").options].some(x => x.value === k)) || "") : "";
    if(cv){ $("f_course").value = cv; fire($("f_course")); done.push("コース"); }
    else if(o.course && $("f_course")) left.push(o.rawCourse || "コース時間: " + o.course + "分");
    else if(o.rawCourse) left.push(o.rawCourse);
    try{ mailDressApply(o, done, left); }catch(e){}   // 👗 12/16 キューティー：お客さんの女装
    const yes = o.opts.filter(x => x.yes), af = yes.some(x => mailOptCode(x.label, g) === "af"), raf = yes.some(x => mailOptCode(x.label, g) === "gyakuaf");
    if(o.opts.some(x => /AF（/.test(x.label))){ setRadio("f_afw", af ? "yes" : "no"); setRadio("f_rafw", raf ? "yes" : "no"); try{ onAfWish(); }catch(e){} done.push("AF・逆AF"); }
    // オプション：このお店のオプションにあればチェック（書きこみはメモに）／なければ無料のプレイは「希望プレイ」に／それ以外はメールの行のまま出す（2026/11/29）
    let nOpt = 0, nPlay = 0;
    yes.forEach(x => {
      const raw = x.raw || x.label.replace(/（.*$/, "");
      if(/3P|4P/.test(x.label)){ left.push(raw + "　→ 上の「👥 3P・4P」で"); return; }
      const code = mailOptCode(x.label, g);
      if(code === "af" || code === "gyakuaf") return;
      const b = code && $("o_" + code);
      if(b){ if(!b.checked){ b.checked = true; fire(b); } const mm = $("om_" + code); if(x.memo && mm && !mm.value.trim()){ mm.value = String(x.memo).slice(0, 60); fire(mm); } nOpt++; return; }
      if(!/有料/.test(x.label) && !x.text && $("f_play")){ playAdd(x.label.replace(/[（(].*$/, "").replace(/[？?]$/, "").trim()); nPlay++; return; }
      left.push(raw);
    });
    if(nOpt) done.push("オプション" + nOpt + "こ");
    if(nPlay) done.push("希望プレイ" + nPlay + "こ");
    // 💴 その他の文・入れられなかった行に、このお店の有料オプションの名前があれば、チェックする（「×・不要・なし・いらない」がある行はのぞく）2026/11/29
    { const scan = [o.other || ""].concat(left).join("\n").split(/\n|。/).map(s => s.trim()).filter(Boolean), hit = [];
      M.options.filter(op => op.store_group === g && !["af", "gyakuaf"].includes(op.code) && !/3p|4p/i.test(op.code)).forEach(op => {
        const core = String(op.label || "").replace(/^[^\p{L}\p{N}]+/u, "").replace(/[（(].*$/, "").replace(/^キャスト/, "").trim(); if(core.length < 2) return;
        const line = scan.find(s => s.includes(core) && !/[×✕]|不要|なし|無し|いらない|いりません|NG/.test(s)); if(!line) return;
        const b = $("o_" + op.code); if(!b || b.checked) return;
        b.checked = true; fire(b); hit.push(core);
        const mm = $("om_" + op.code); if(mm && !mm.value.trim()){ const memo = line.replace(/^[^:：]*[:：]\s*/, "").slice(0, 60); if(memo && memo !== core){ mm.value = memo; fire(mm); } }
      });
      if(hit.length) done.push("文からオプション（" + hit.join("・") + "）"); }
  }
  // 12/5 店長：極門の質問（AF希望ですか〜呼ばれたいですか）の答えは、希望プレイに1行ずつ（キャストに送る詳細にも1行ずつ出る）
  if(o.playQA && o.playQA.length && $("f_play")){ const el = $("f_play"), cur = el.value.trim(), add = o.playQA.filter(l => !cur.includes(l));
    if(add.length){ el.value = (cur ? cur + "\n" : "") + add.join("\n"); playFit(); try{ recalc(); }catch(e){} } done.push("希望プレイ（質問の答え " + o.playQA.length + "こ）"); }
  // その他 → 備考に
  if(o.other && typeof formPending !== "undefined" && !editing && !formPending.some(x => String(x.text).includes(o.other.slice(0, 20)))){
    formPending.push({ at: new Date().toISOString(), by: KB.operatorName() || "（担当者なし）", text: "✉ メールの「その他」：" + o.other.replace(/\n{2,}/g, "\n") });
    try{ renderFormLog(); }catch(e){} done.push("備考（その他）");
  }
  try{ recalc(); }catch(e){}
  const el = $("mailRes");
  // 📄 入れられなかったところは、読んで ✅ するまで必須（2026/11/29 店長）。中身が前と同じなら、チェックはそのまま
  if(left.join("\n") !== MAIL_LEFT.join("\n")) MAIL_LEFT_OK = false;
  MAIL_LEFT = left.slice();
  if(el) el.innerHTML = `<div class="mailok">✅ 入れたもの：${done.join("・") || "なし"}</div>${left.length ? `<div class="mailleft"><div class="mailng">⚠️ 入れられなかったところ（メールの文のまま。手で入れてください）</div><div class="mailraw">${left.map(esc).join("\n")}</div>
    <label class="mailother-ok"><input type="checkbox" id="mailLeftChk" ${MAIL_LEFT_OK ? "checked" : ""} onchange="MAIL_LEFT_OK=this.checked;try{paintReqBar()}catch(e){}"> 入れられなかったところを読んで、手で入れた・確認した</label></div>` : ""}
    ${store ? "" : `<button type="button" class="btn btn-ghost btn-sm" onclick="mailApply()">🔁 もう一度入れる（売上店舗をえらんだあと）</button>`}`
    // 📝 その他の文は、ここにも全部出す（備考に入るだけだと見のがす。2026/11/29 店長）→「備考を確認した」まで必須項目に
    + (o.other ? `<div class="mailother"><div class="mailother-h">📝 備考を確認してください（メールの「その他」など）</div><div class="mailother-t">${esc(o.other)}</div>
      <label class="mailother-ok"><input type="checkbox" id="mailOtherChk" ${MAIL_OTHER_OK ? "checked" : ""} onchange="MAIL_OTHER_OK=this.checked;try{paintReqBar()}catch(e){}"> 読んで確認した（質問・オプション・コースの希望があれば、返信やオプションに入れた）</label></div>` : "");
  try{ paintReqBar(); }catch(e){}
  if(!quiet) toast("✉ メールの内容を入れました。確認してから登録してください");
}
function mailOpen(){
  const bg = document.createElement("div"); bg.className = "modal-bg show"; bg.id = "mailBg"; bg.style.zIndex = 90;
  bg.innerHTML = `<div class="modal" style="max-width:620px"><button class="x" onclick="document.getElementById('mailBg').remove()">×</button>
    <h2>✉ メール予約を貼る</h2>
    <div class="hint">お客さんから来た予約メールを、そのまま下に貼ってください（ぜんぶでOK）。電話番号・名前・日時・コース・場所・キャスト・オプション・サイト・その他を受付に入れます</div>
    <div class="mailstore"><b>🏪 売上店舗</b><select id="mailStore"></select><span class="hint">メールにお店の名前がないとき（公式のWEB予約など）は、ここでえらぶ。えらぶとキャスト・コース・オプションまで入ります</span></div>
    <textarea id="mailText" style="width:100%;min-height:200px;margin-top:8px;font-size:13px" placeholder="ここに貼る（Ctrl＋V）"></textarea>
    <div style="display:flex;gap:6px;margin-top:8px"><button type="button" class="btn btn-primary" onclick="mailGo()">受付に入れる</button><button type="button" class="btn btn-ghost" onclick="document.getElementById('mailBg').remove()">やめる</button></div></div>`;
  document.body.appendChild(bg);
  // 12/3 店長：貼るときに売上店舗もえらべる（受付の売上店舗と同じ一覧。もうえらんであれば、それ）
  try{ const ms = $("mailStore"), fs = $("f_store"); if(ms && fs){ ms.innerHTML = fs.innerHTML; ms.value = fs.value; if(!ms.options[0] || ms.options[0].value) ms.insertAdjacentHTML("afterbegin", `<option value="">（メールから自動）</option>`); else ms.options[0].textContent = "（メールから自動）"; ms.value = fs.value || ""; } }catch(e){}
  setTimeout(() => { const t = $("mailText"); if(t) t.focus(); }, 50);
}
function mailGo(){
  const t = $("mailText").value, o = mailParse(t);
  if(o.chat){ alert("これは「新着チャット」のお知らせです（予約ではありません）。\nじゃぱんのネット予約管理画面で、お客さんのメッセージを見てください。\n\n本文：" + (o.chatText || "（なし）")); return; }
  if(!o.phone && !o.month && !o.cast){ toast("予約メールの形ではないようです（電話番号・ご利用日時・ご希望のキャストが見つかりません）"); return; }
  const pick = $("mailStore") && $("mailStore").value;
  document.getElementById("mailBg").remove();
  if(pick && $("f_store") && $("f_store").value !== pick){ $("f_store").value = pick; try{ onStore(); }catch(e){} }
  mailApply(o);
  const r = $("mailRes"); if(r) r.scrollIntoView({ block: "center", behavior: "smooth" });
}
// 受付の電話番号の上に「✉ メールを貼る」と、結果の欄
{ const __ofMail = openForm; openForm = function(id){
  const r = __ofMail.apply(this, arguments);
  MAIL_LAST = null; MAIL_OTHER_OK = false; MAIL_LEFT = []; MAIL_LEFT_OK = false;
  try{
    const ph = $("f_phone"), f = ph && ph.closest(".f");
    if(f && !$("mailBar")) f.insertAdjacentHTML("beforebegin", `<div id="mailBar" class="mailbar"><button type="button" class="btn btn-ghost btn-sm" onclick="mailOpen()">✉ メール予約を貼る</button><span class="hint">予約メールが来たときは、ここに貼ると受付に入ります</span><div id="mailRes"></div></div>`);
    if($("mailRes")) $("mailRes").innerHTML = "";
    if($("mailBar")) $("mailBar").style.display = id ? "none" : "";
  }catch(e){}
  return r;
}; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .mailbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 8px;padding:6px 8px;background:#EEF6FF;border-radius:12px}
  .mailstore{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;padding:8px 10px;background:#FFF4F8;border:1.5px solid #F3C6D6;border-radius:12px}
  .mailstore select{font-size:15px;padding:4px 8px;min-width:220px} .mailstore .hint{flex-basis:100%;font-size:12px}
  .mailbar #mailRes{width:100%;display:grid;gap:4px} .mailbar #mailRes:empty{display:none}
  .mailok{font-weight:800;color:#1E7A3C;font-size:13px} .mailng{font-weight:800;color:#c0392b;font-size:13px}
</style>`);
// 「どちらのサイトをご覧になりましたか」→ 媒体のコード
function mailSiteCode(s){
  s = String(s || "");
  const T = [[/公式/, "official"], [/ヘブン/, "heaven"], [/風俗じゃぱん|風じゃ/, "fuja"], [/口コミ/, "kuchikomi"], [/ぴゅあ/, "pure"], [/マンゾク|満足/, "manzoku"], [/駅ちか|駅チカ/, "ekichika"], [/スナイパー/, "sniper"], [/デリじゃ|デリヘルじゃぱん/, "deli"], [/NHF|ニューハーフ/i, "nhf"]];
  const hit = T.find(([re]) => re.test(s));
  if(hit && M.media.some(x => x.code === hit[1])) return hit[1];
  const m = M.media.find(x => x.label === s || (s && (x.label.includes(s) || s.includes(x.label))));
  return m ? m.code : "";
}

/* ---------- 📩 お客さまへの返信：テンプレをえらぶ（2026/11/18 店長：送った返信の例から）
   ・① 予約の確認（いつもの文：✏️ 返信の文を直す）／② 時間がうまっている → 別の時間の提案／③ 本日の空き状況／④ おすすめキャスト
     ⑤ 確定のお願い（間に合わなくなる）／⑥ 時間とカード決済の確認／⑦ またのご連絡をお待ちしています
   ・{提案} は、下の「提案・案内する内容」に書いたもの（時間・場所・キャストなど）
   ・②〜⑦ の文も「✏️ この文を直す」で内勤みんなで直せる（kb_settings 'net_reply_tpls'） ---------- */
const NR_SIGN = `-- 
サクラムーングループ
03-5944-9075
営業時間　12：00～翌5：00
※毎週月曜日　12：00～22：00`;
const NR_DEF = {
  busy: { name: "② 時間がうまっている → 別の時間の提案", text: `{名前}様

{店名}です。
{月日}ですが、ご希望のお時間は先約がございます。

{提案}でしたらご案内可能です。
ご都合いかがでしょうか。
お電話が優先のご予約となりますのでご了承ください。

{署名}` },
  today: { name: "③ 本日の空き状況", text: `{名前}様

お問い合わせありがとうございます。

本日の空き状況ですと、
{提案}となります。

ご都合いかがでしょうか。
また、お電話でのお問い合わせが優先となりますのでご了承ください。

ご連絡お待ちしております。

{署名}` },
  osusume: { name: "④ おすすめキャストのご案内", text: `{名前}様

{店名}です。
お問い合わせありがとうございます。

{提案}

がオススメとなっております。
当日のご予約はお電話にてお願い申し上げます。
ではご予約お待ちしております。

{署名}` },
  deadline: { name: "⑤ 確定のお願い（間に合わなくなる）", text: `度々のご連絡失礼いたします。

{キャスト}さんですが、移動にお時間をいただきますので
{提案}頃までにご予約確定をいただかないと
{開始}は間に合わなくなりますのでご了承ください。

なお、お電話でのご予約が優先となりますので
他のご予約が入ってしまうこともございます。

併せてご了承ください。
ご返信お待ちしております。

{署名}` },
  cardcheck: { name: "⑥ 時間とカード決済の確認", text: `お問い合わせありがとうございます。

ご希望のお時間ですが、{月日} {開始}でお間違いないでしょうか？

カード決済可能ですが、手数料込で{料金}となります。
上記お時間確認が取れましたらSMSにて決済URLをお送りいたします。

ご返信お待ちしております。

{署名}` },
  again: { name: "⑦ またのご連絡をお待ちしています", text: `かしこまりました。
{キャスト}さん人気のキャストですので、早めにご予約頂ければと思います。
是非またのご連絡お待ちしております。

{署名}` },
  // 12/1 店長のテンプレ集から
  bizok: { name: "⑧ ビジネスホテル（使えることが多いホテル）", text: `【ビジネスホテル利用について】
風俗利用の実績を統計しているサイトの情報では、
今回のホテルはご利用可能な確率が比較的高いとされています。
ただし、万が一フロントからお声がけや確認があった場合の対応は、
お客様ご自身でお願いいたします。

その際、
・追加料金を請求される
・利用不可と案内される
といった可能性がございます。

もし利用不可となった場合は、近隣のラブホテルへご移動をお願いいたします。
※移動にかかる交通費はお客様のご負担となります。

なお、その際にキャンセルされる場合は、恐れ入りますが料金の全額をご負担いただいております。` },
  bizroom: { name: "⑨ ビジネスホテル（お部屋タイプの確認）", text: `【ビジネスホテル利用について】
ご利用予定のお部屋は、二人利用可能なお部屋でしょうか。

もし一人用のお部屋の場合、
同統計サイトの情報では風俗利用が可能な確率が低いため、当店でのご利用はお受けできかねます。

その場合は恐れ入りますが、近隣のラブホテルでのご利用をお願いいたします。

お手数ですが、お部屋タイプをご確認のうえご返信いただけますと幸いです。
何卒よろしくお願いいたします。` },
  foreign: { name: "⑩ 外国人のお客様の本人確認", text: `ご本人様の確認をしたいのですが、
お客様の電話番号から店の電話番号に1コールだけでいいので着信を鳴らすことは可能ですか？（会話は不要です）` },
  cardfee: { name: "⑪ カード決済の手数料", text: `カード決済の場合手数料として、総額の15％手数料をお願いしております。

内容をご確認頂き、本メールへのご返信をお願いいたします。
お客様のご返信をもってご予約確定とさせていただきます。
ご返信頂いた後に、SMSにてお客様のスマートフォンに決済URLを送らせて頂きます。` },
  review: { name: "⑫ 口コミ割引のご案内", text: `お問い合わせありがとうございます。

口コミのご利用に関してご案内です
当店の口コミ割引には2種類ございますどちらをご希望でしょうか？

①対応媒体の中で1媒体お選びいただき、口コミ１投稿につき1,000円割引。ご予約ごとに何度でも割引可能です。
②対応している3媒体それぞれに口コミをご投稿いただくと5,000円割引。ただし、口コミ割引の初回利用に限り、なおかつ1回限りの割引となります。②を使用後①を使用ということもできません。

※口コミ割引対応媒体：ヘブン、口コミ情報局、ぴゅあらば
※初回利用時に①か②をお選びいただいております。
※①②共に他割引併用不可` }
};
// ① の返信先（12/1 店長：ヘブンのチャットと公式メールで文がちがう）
let NR_CH = "chat", NR_CH_HAND = false;   // NR_CH_HAND：内勤が返信先を手でえらんだ（えらんでいなければ媒体から自動。12/16）
// 返信先の自動：公式メール予約だけならメール・ほか（ヘブンネット予約など）はチャット（2026/12/16 店長：公式WEB予約なのにヘブンのチャットの文になっていた）
function nrChAuto(){ if(NR_CH_HAND) return; const ms = (typeof mediaSel !== "undefined" && mediaSel) || []; NR_CH = ms.includes("official_mail") && !ms.some(m => /_net$/.test(m)) ? "mail" : "chat"; }
const NR_CH_TXT = { chat: { to: "本チャット", note: "★ヘブンに登録されている電話番号が実際の番号と異なる場合は必ずお申し出ください。\n" },
                    mail: { to: "本メール", note: "★迷惑メールフィルターなどによって本メールが届かないトラブルが稀にございます。\n" } };
let NR_KIND = "kakunin";
function nrTpls(){ const v = (M.set && M.set.net_reply_tpls) || {}; const o = {}; Object.keys(NR_DEF).forEach(k => { o[k] = { name: NR_DEF[k].name, text: typeof v[k] === "string" && v[k].trim() ? v[k] : NR_DEF[k].text }; }); return o; }
function nrPre(t){
  const d = ($("f_day") && $("f_day").value) || day, st = ($("f_start") && $("f_start").value) || "";
  let md = "", hm = st;
  if(d){ const x = new Date(d + "T12:00:00Z"); let s = x; if(st){ const [h, m] = st.split(":").map(Number); if(h < 6) s = new Date(x.getTime() + 864e5); hm = String(h % 24) + "：" + String(m).padStart(2, "0"); } md = `${s.getUTCMonth() + 1}/${s.getUTCDate()}(${DOW[s.getUTCDay()]})`; }
  const tei = ($("nrSuggest") && $("nrSuggest").value.trim()) || "（ここに書く）";
  const ch = NR_CH_TXT[NR_CH] || NR_CH_TXT.chat;
  return t.replace(/\{提案\}/g, tei).replace(/\{月日\}/g, md || "（日付）").replace(/\{開始\}/g, hm || "（時間）").replace(/\{署名\}/g, NR_SIGN)
    .replace(/\{返信先の注意\}/g, ch.note).replace(/\{返信先\}/g, ch.to);
}
{ const __netTplNR = netTpl; netTpl = function(){ return nrPre(NR_KIND === "kakunin" ? __netTplNR() : (nrTpls()[NR_KIND] || {}).text || __netTplNR()); }; }
function nrBarPaint(){
  const w = $("netReplyWrap"); if(!w) return;
  let b = $("nrBar");
  if(!b){ w.insertAdjacentHTML("afterbegin", `<div id="nrBar" class="nrbar"></div>`); b = $("nrBar"); }
  const T = nrTpls(), uses = NR_KIND !== "kakunin" && /\{提案\}/.test(T[NR_KIND] ? T[NR_KIND].text : "");
  const keep = $("nrSuggest") ? $("nrSuggest").value : "";
  b.innerHTML = `<label>📩 返信の種類 <select id="nrKind" onchange="NR_KIND=this.value;nrBarPaint();netReply()"><option value="kakunin" ${NR_KIND === "kakunin" ? "selected" : ""}>① 予約の確認（いつもの文）</option>${Object.keys(T).map(k => `<option value="${k}" ${NR_KIND === k ? "selected" : ""}>${esc(T[k].name)}</option>`).join("")}</select></label>
    ${NR_KIND === "kakunin" ? `<label>返信先 <select id="nrCh" onchange="NR_CH=this.value;NR_CH_HAND=true;netReply()"><option value="chat" ${NR_CH === "chat" ? "selected" : ""}>💬 チャット（ヘブン）</option><option value="mail" ${NR_CH === "mail" ? "selected" : ""}>✉ メール（公式）</option></select></label>` : ""}
    ${NR_KIND !== "kakunin" && KB.CAN_EDIT ? `<button type="button" class="btn btn-ghost btn-sm" onclick="nrEdit()">✏️ この文を直す</button>` : ""}
    <div id="nrSugWrap" style="${uses ? "" : "display:none"};width:100%"><label style="display:block;font-size:12.5px;font-weight:800">提案・案内する内容（{提案} に入ります）</label>
      <textarea id="nrSuggest" rows="2" style="width:100%" placeholder="例：15：00～16：30で鶯谷でのご予約でしたら90分／かんなさん、朝倉りかさん" oninput="netReply()">${esc(keep)}</textarea></div>`;
}
{ const __netReplyNR = netReply; netReply = function(){ try{ nrChAuto(); if(!$("nrBar")) nrBarPaint(); else if($("nrCh") && $("nrCh").value !== NR_CH) $("nrCh").value = NR_CH; }catch(e){} return __netReplyNR.apply(this, arguments); }; }
function nrEdit(){
  const k = NR_KIND, T = nrTpls(); if(!T[k]) return;
  let bg = $("nrEdBg");
  if(!bg){ bg = document.createElement("div"); bg.id = "nrEdBg"; bg.className = "modal-bg"; document.body.appendChild(bg); }
  bg.innerHTML = `<div class="modal" style="max-width:640px"><button class="x" onclick="$('nrEdBg').classList.remove('show')">×</button>
    <h2>✏️ ${esc(T[k].name)}</h2>
    <p style="font-size:12.5px;color:var(--sub);line-height:1.7;margin:0 0 8px">{名前} {店名} {月日} {開始} {キャスト} {コース} {場所} {料金} {支払} {提案} {署名} は、その予約の内容になります（内勤みんな同じ文）。</p>
    <textarea id="nr_text" rows="16" style="width:100%;font-family:inherit;font-size:13.5px">${esc(T[k].text)}</textarea>
    <div style="display:flex;gap:6px;margin-top:8px"><button type="button" class="btn btn-primary" style="flex:1" onclick="nrSave('${k}')">保存</button>
      <button type="button" class="btn btn-ghost" onclick="if(confirm('はじめの文にもどしますか？'))$('nr_text').value=NR_DEF['${k}'].text">はじめの文にもどす</button></div></div>`;
  bg.classList.add("show");
}
async function nrSave(k){
  const v = Object.assign({}, (M.set && M.set.net_reply_tpls) || {}, { [k]: $("nr_text").value });
  try{ q(await sb.from("kb_settings").upsert({ key: "net_reply_tpls", value: v, note: "📩 お客さまへの返信のテンプレ（②〜⑦。受付で えらぶ）" }));
    M.set.net_reply_tpls = v; $("nrEdBg").classList.remove("show"); toast("保存しました"); netReply(); }
  catch(e){ toast("保存できませんでした：" + (e.message || e)); }
}
// 12/16 店長（意見箱）：開いたときに返信の種類・返信先のバーを消したままで、媒体を入れなおすまで選べなかった → 消したらすぐ描きなおす
{ const __ofNR = openForm; openForm = function(){ NR_KIND = "kakunin"; NR_CH_HAND = false; const r = __ofNR.apply(this, arguments); const redo = () => { try{ const b = $("nrBar"); if(b) b.remove(); netReply(); }catch(e){} }; redo(); if(r && typeof r.then === "function") r.then(redo, () => {}); return r; }; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .nrbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:6px;font-weight:800;font-size:13px}
  .nrbar select{font-family:inherit;font-size:13px;font-weight:700;padding:5px 8px;border-radius:10px}
</style>`);
/* ✏️ 返信の文を直す（①）は、いつも①の文をそのまま開く（2026/11/18 店長：②〜⑦をえらんでいるときに開くと、その文が①に保存されてしまっていた）
   ②〜⑦をえらんでいるときは、その文の編集（✏️ この文を直す）を開く */
{ const __openNetTplNR = openNetTpl; openNetTpl = function(){
  if(NR_KIND !== "kakunin"){ nrEdit(); return; }
  const keep = netTpl; netTpl = function(){ const v = M.set && M.set.net_reply_tpl_v2; let t = typeof v === "string" && v.trim() ? v : NET_TPL_DEF; return t; };
  try{ return __openNetTplNR.apply(this, arguments); } finally{ netTpl = keep; }
}; }
// 🤝 希望プレイに「キャストと相談」を足す（2026/11/18 店長）。もう入っていれば足さない
function playAdd(w){ const el = $("f_play"); if(!el) return; const v = el.value.trim(); if(v.includes(w)) return; el.value = v ? v + (v.includes("\n") ? "\n" : "・") + w : w; playFit(); try{ recalc(); }catch(e){} }
// 希望プレイの欄の高さを中身に合わせる（12/5：質問の答えを1行ずつ入れるので）
function playFit(){ const el = $("f_play"); if(!el || el.tagName !== "TEXTAREA") return; el.style.height = "auto"; if(el.scrollHeight) el.style.height = el.scrollHeight + "px"; else el.rows = Math.max(1, el.value.split("\n").length); }
{ const __ofPlay = openForm; openForm = function(){ const r = __ofPlay.apply(this, arguments); try{ playFit(); }catch(e){} return r; }; }
/* 📞 返信①の確認電話のお願い（2026/11/18 店長）
   ・中2日あいている予約（受付日の3日後以降。例：11/18 受付 → 11/21 の予約）… 前日の12時～21時に確認電話
   ・12時台の予約 … 当日 11:45 に確認電話／13時以降の予約 … 1時間前（時刻つき）
   ・いつも … ホテル入室前に確認電話
   文の中の {確認電話} に入る。前の文の「★…前日…」「★…1時間前…」の行は、自動でこれにおきかえる */
function nrCallLines(){
  const d = ($("f_day") && $("f_day").value) || day, st = ($("f_start") && $("f_start").value) || "", today = KB.bizDateOf();
  const gap = d && today ? Math.round((new Date(d + "T12:00:00Z") - new Date(today + "T12:00:00Z")) / 864e5) : 0;
  const a = [];
  // 12/1 店長：中1日あいたら（受付日の2日後以降）前日に確認電話。あいていなければ、1時間前（12時の予約は11:45）
  if(gap >= 2) a.push("★大変お手数ですが、ご予約日前日の１２時～２１時頃確認のお電話をお客様よりお願いいたします。");
  if(st){
    const [h, m] = st.split(":").map(Number);
    if(h === 12) a.push("★お手数ですがホテル入室前、11:45に確認のお電話をお願いいたします。");
    else { let t = (h < 6 ? h + 24 : h) * 60 + m - 60; const hh = Math.floor(t / 60) % 24; a.push(`★お手数ですが予約時間1時間前（${hh}:${String(t % 60).padStart(2, "0")}）に確認のお電話をお願いいたします。`); }
  }
  return a;
}
{ const __nrPreCall = nrPre; nrPre = function(t){
  t = String(t || "");
  if(!t.includes("{確認電話}")){
    let first = true;
    t = t.replace(/^★(?:大変お手数ですが、ご予約日前日|お手数ですが予約時間1時間前|お手数ですがホテル入室前)[^\n]*\n?/gm, () => first ? (first = false, "{確認電話}\n") : "");
  }
  return __nrPreCall(t.replace(/\{確認電話\}/g, nrCallLines().join("\n")));
}; }

/* ---------- ⭐ 探す（アキネーター）：キャストをキープして、マッチ率を出す（2026/11/18 店長）
   ・カードの「⭐ キープ」で、気になる子をキープ → 上に小さく並ぶ
   ・そのあと「お客様が聞きたいこと」をえらんでいくと（Pの状態・髪・たばこ の答え）、キープした子ごとに 合う／合わない と マッチ率
   ・📐 Pサイズ・📏 身長・🍒 胸・🎂 年齢 は、キープした子の数字をならべて見せる（合う・合わないはなし）
   ・🔄 クリア（探すの「クリア」）でキープも消える ---------- */
let FS_KEEP = [], FS_CRIT = {};
function fsKeepToggle(cid){ const i = FS_KEEP.indexOf(cid); if(i >= 0) FS_KEEP.splice(i, 1); else FS_KEEP.push(cid); fsKeepPaint(); }
function fsKeepPaint(){
  const out = $("fsOut"); if(!out) return;
  // カードに ⭐ キープ
  out.querySelectorAll(".fscard[data-cid]").forEach(el => {
    let b = el.querySelector(".fskeepbtn");
    if(!b){ const top = el.querySelector(".fsc-top") || el; top.insertAdjacentHTML("beforeend", `<button type="button" class="fskeepbtn" onclick="event.stopPropagation();fsKeepToggle('${el.dataset.cid}')"></button>`); b = el.querySelector(".fskeepbtn"); }
    const on = FS_KEEP.includes(el.dataset.cid); b.classList.toggle("on", on); b.textContent = on ? "⭐ キープ中" : "☆ キープ"; el.classList.toggle("fskept", on);
  });
  // 上の キープ の列
  let box = $("fsKeep");
  if(!FS_KEEP.length){ if(box) box.remove(); return; }
  if(!box){ const head = out.querySelector(".fshead"); (head || out).insertAdjacentHTML(head ? "afterend" : "afterbegin", `<div id="fsKeep" class="fskeep"></div>`); box = $("fsKeep"); }
  const crit = Object.entries(FS_CRIT).filter(([q, s]) => s);
  const numQ = Object.keys(FS_CRIT).filter(q => ["psize", "height", "cup", "age"].includes(q));
  const lab = (q, s) => { const q0 = FS_ASK.find(x => x[0] === q), s0 = q0 && q0[2].find(x => x[0] === s); return s0 ? s0[1] : s; };
  box.innerHTML = `<div class="fskeep-h">⭐ キープ ${FS_KEEP.length}人${crit.length ? `<small>（${crit.map(([q, s]) => esc(lab(q, s))).join("・")} でマッチ率）</small>` : `<small>（お客様が聞きたいことを えらぶと、マッチ率が出ます）</small>`}</div>
    <div class="fskeep-l">${FS_KEEP.map(cid => {
      const c = M.casts.find(x => x.id === cid); if(!c) return "";
      const res = crit.map(([q, s]) => { const inf = typeof profById !== "undefined" && profById ? fsAskInfo(c, q) : null; return { q, s, ok: !!(inf && (inf.tags || []).includes(s)), unk: !inf }; });
      const okN = res.filter(r => r.ok).length, rate = res.length ? Math.round(okN / res.length * 100) : null;
      const nums = numQ.map(q => { const inf = profById ? fsAskInfo(c, q) : null; return inf ? inf.t : ""; }).filter(Boolean);
      return `<div class="fskc ${rate === 100 ? "best" : rate != null && rate < 50 ? "low" : ""}">${typeof KBF !== "undefined" ? KBF.img(cid, 28) : ""}<b>${esc(castName(cid))}</b>
        ${rate != null ? `<span class="fsrate">${rate}%</span>` : ""}
        <span class="fsres">${res.map(r => `<i class="${r.ok ? "ok" : r.unk ? "unk" : "ng"}">${r.ok ? "○" : r.unk ? "？" : "×"}${esc(lab(r.q, r.s))}</i>`).join("")}${nums.map(t => `<i class="num">${esc(t)}</i>`).join("")}</span>
        <button type="button" class="fskx" onclick="fsKeepToggle('${cid}')" aria-label="キープをはずす">×</button></div>`; }).join("")}</div>`;
}
{ const __fsAskSubK = fsAskSub; fsAskSub = function(k){ const r = __fsAskSubK.apply(this, arguments); if(fsAskQ){ if(fsAskS) FS_CRIT[fsAskQ] = fsAskS; else delete FS_CRIT[fsAskQ]; } fsKeepPaint(); return r; }; }
{ const __fsAskPickK = fsAskPick; fsAskPick = function(k){ const r = __fsAskPickK.apply(this, arguments); if(fsAskQ && ["psize", "height", "cup", "age"].includes(fsAskQ)) FS_CRIT[fsAskQ] = FS_CRIT[fsAskQ] || ""; fsKeepPaint(); return r; }; }
{ const __fsPaintK = fsPaint; fsPaint = async function(){ const r = await __fsPaintK.apply(this, arguments); try{ fsKeepPaint(); }catch(e){} return r; }; }
{ const __fsClearK = fsClear; fsClear = function(){ FS_KEEP = []; FS_CRIT = {}; return __fsClearK.apply(this, arguments); }; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .fskeepbtn{font-family:inherit;font-size:11.5px;font-weight:800;border:1.5px solid #F2C94C;background:#fff;color:#8A6100;border-radius:99px;padding:2px 8px;cursor:pointer;margin-left:auto}
  .fskeepbtn.on{background:#F2C94C;color:#3a2a00}
  .fscard.fskept{box-shadow:0 0 0 3px #F2C94C}
  .fskeep{background:#FFFBEA;border:2px solid #F2C94C;border-radius:12px;padding:6px 8px;margin:6px 0;display:grid;gap:4px}
  .fskeep-h{font-weight:900;font-size:13px;color:#6b4e00} .fskeep-h small{font-weight:700;color:#8a7f60;margin-left:6px}
  .fskeep-l{display:flex;flex-wrap:wrap;gap:6px}
  .fskc{display:flex;align-items:center;gap:6px;background:#fff;border:1.5px solid #F2E2A8;border-radius:10px;padding:3px 6px;font-size:12.5px}
  .fskc.best{border-color:#2E9E4A;background:#EEFAF1} .fskc.low{opacity:.75}
  .fsrate{font-weight:900;color:#1E7A3C;font-size:14px} .fskc.low .fsrate{color:#c0392b}
  .fsres{display:flex;flex-wrap:wrap;gap:3px} .fsres i{font-style:normal;font-weight:800;border-radius:99px;padding:0 6px;font-size:11px}
  .fsres i.ok{background:#E5F6EC;color:#1E7A3C} .fsres i.ng{background:#FFE8EC;color:#c0392b} .fsres i.unk{background:#F1EEF0;color:#7a6a70} .fsres i.num{background:#EEEBFF;color:#2E2770}
  .fskx{border:none;background:none;font-weight:900;color:#9C8B8F;cursor:pointer;padding:0 4px}
</style>`);

/* ============================================================
   ✉ ネット予約のメールも貼れる（2026/11/29 店長）：シティヘブン（ネット予約）・ぴゅあらば（WEB予約）・じゃぱんネット予約（風じゃ・デリじゃ）
   ・メールの形を見分けて、名前・電話・メール・日時・キャスト・コース・オプション・お店・場所・要望を読む
   ・媒体はネット予約（ヘブンネット予約・ぴゅあネット予約・風じゃネット予約）、売上店舗はメールのお店の名前からえらぶ
   ・公式HPの予約フォームのメールは、今までどおり（店ごとに少しちがう書き方も、なるべく読む）
   ・じゃぱんの「新着チャット」は予約ではないので、受付には入れない
   ============================================================ */
const mailZen = s => String(s || "").replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0));
const mailDigits = s => mailZen(s).replace(/[^\d]/g, "");
// 「▼見出し」「■見出し：」の次の行（または同じ行）の中身。次の見出しまで
//   ヘブン（▼の見出し）は ▼ まで全部。ぴゅあらばは「お名前：」のような次の見出し（数字のない短い言葉＋：）でも止まる
function mailBlock(t, head){
  const heaven = /\n▼/.test(t);
  const re = new RegExp("(?:^|\\n)[▼■◆]?[ \\t\\u3000]*" + head + "[ \\t\\u3000]*[：:]?[ \\t\\u3000]*([^\\n]*)((?:\\n(?![▼■◆━-]" + (heaven ? "" : "|[^\\n\\d：:]{1,12}[：:]") + ").*)*)");
  const m = t.match(re); if(!m) return "";
  return (m[1] + "\n" + m[2]).trim();
}
// お店の名前 → 売上店舗（「ニューハーフ・…デリヘルのラナ鴬谷店」→ ラナ鶯谷）
function mailStoreNorm(s){ return mailZen(String(s || "")).normalize("NFKC").replace(/鴬/g, "鶯").replace(/^.*(デリヘル|ヘルス)(の)?\s*/, "").replace(/\s|様|店$/g, "").replace(/店$/, ""); }
function mailStoreKey(s){
  const n = mailStoreNorm(s); if(!n || !Array.isArray(M.stores)) return "";
  const cands = M.stores.filter(x => !x.dummy).map(x => ({ k: x.key, names: [x.label].concat(x.aliases || []).map(mailStoreNorm).filter(Boolean) }));
  const hit = cands.find(c => c.names.some(a => a === n)) || cands.find(c => c.names.some(a => n.includes(a) || a.includes(n)));
  return hit ? hit.k : "";
}
// 「2026年11月29日（日）12:00」「2026/11/13 ( 金 ) 20:30」「11月11日（水） 01:35」
function mailWhen(s){
  s = mailZen(s);
  const m = s.match(/(?:(\d{4})\s*[年\/]\s*)?(\d{1,2})\s*[月\/]\s*(\d{1,2})\s*日?[^\d]*?(\d{1,2})\s*[:：時]\s*(\d{1,2})?/);
  return m ? { year: m[1] ? Number(m[1]) : 0, month: Number(m[2]), date: Number(m[3]), hh: Number(m[4]), mm: Number(m[5] || 0) } : null;
}
// オプションの行（「AF希望, 逆AF希望, キャストに軽く…」）→ { label, yes }。AF・逆AF は、書いていなければ「希望なし」
function mailOptList(s){
  const parts = String(s || "").split(/\s*[,、，]\s*(?![^（(]*[）)])/).map(x => x.trim()).filter(x => x && !/^(なし|無し|特になし)$/.test(x));
  const bare = x => x.replace(/[（(][^）)]*[）)]/g, "");   // 12/5：かっこの中の説明（「お尻を開発してほしい(逆AF初心者…)」）は見ない
  const out = [], raf = parts.some(x => /逆\s*AF/i.test(bare(x))), af = parts.some(x => /(^|[^逆])AF/i.test(bare(x).replace(/逆\s*AF/ig, "")));
  out.push({ label: "AF（希望）", yes: af }, { label: "逆AF（希望）", yes: raf });
  parts.filter(x => !/AF/i.test(bare(x))).forEach(x => out.push({ label: x.replace(/[（(].*$/, "").trim() + "（ネット予約）", yes: true }));
  return out;
}
{ const __mpOld = mailParse; mailParse = function(t){
  t = String(t || "").replace(/\r/g, "").replace(/&#(\d+);/g, (x, n) => { try{ return String.fromCodePoint(Number(n)); }catch(e){ return x; } });   // 「&#12316;」などの文字
  arguments[0] = t;
  // ---------- シティヘブン（ネット予約・仮予約） ----------
  if(/シティヘブン|cityheaven/i.test(t) && /◆予約内容◆|▼来店日時/.test(t)){
    const o = { src: "heaven", media: "heaven_net", opts: [] };
    Object.assign(o, mailWhen(mailBlock(t, "来店日時")) || {});
    o.store = mailBlock(t, "店舗名").split("\n")[0];
    o.cast = mailBlock(t, "キャスト").split("\n")[0];
    const co = mailBlock(t, "コース"); o.courseText = co.split("\n")[0]; o.course = (mailZen(co).match(/(\d+)\s*分/) || [])[1] || "";
    o.opts = mailOptList(mailBlock(t, "オプション").replace(/\n/g, ", "));
    o.name = mailBlock(t, "お名前").split("\n")[0].replace(/\s*様$/, "");
    o.phone = mailDigits(mailBlock(t, "お客様電話番号").split("\n")[0]);
    o.email = (mailBlock(t, "お客様メールアドレス").match(/\S+@\S+/) || [""])[0];
    const hotel = mailBlock(t, "ホテル名").split("\n")[0], fee = mailBlock(t, "交通費").split("\n")[0];
    o.place = hotel || mailZen(fee).replace(/[￥¥]\s*[\d,]+.*$/, "").replace(/(駅)?周辺.*$/, "").trim();   // 12/5：「池袋 ￥0」もエリアに
    const req = mailBlock(t, "ご連絡希望時間・ご要望").replace(/連絡希望時間：指定なし\s*/g, "").trim();
    o.other = [o.courseText && "コース：" + o.courseText, fee && "交通費：" + fee, req].filter(Boolean).join("\n");
    return o;   // 12/10 店長：ヘブンネット予約のときは、媒体は「ヘブンネット予約」だけ（「ヘブン」はえらばない）
  }
  // ---------- ぴゅあらば（WEB予約サービス） ----------
  if(/ぴゅあらば/.test(t) && /ご希望日時|予約リクエスト/.test(t)){
    const o = { src: "pure", media: "pure_net", opts: [] };
    Object.assign(o, mailWhen(mailBlock(t, "ご希望日時")) || {});
    o.store = (t.match(/^\s*(\S[^\n]*?)様\s*$/m) || [])[1] || "";
    o.cast = mailBlock(t, "ご希望の女の子").split("\n")[0];
    const co = mailBlock(t, "ご希望コース"); o.courseText = co.split("\n")[0]; o.course = (mailZen(co).match(/(\d+)\s*分/) || [])[1] || "";
    o.name = (t.match(/お名前[：:]\s*([^\n]+)/) || [])[1] || ""; o.name = o.name.replace(/\s*様$/, "").trim();
    o.phone = mailDigits((t.match(/電話番号[：:]\s*([^\n]+)/) || [])[1] || "");
    o.email = ((t.match(/メールアドレス[：:]\s*([^\n]+)/) || [])[1] || "").match(/\S+@\S+/) ? (t.match(/メールアドレス[：:]\s*(\S+@\S+)/) || [])[1] : "";
    const fee = mailBlock(t, "交通費").replace(/\n+/g, " "), placeKind = mailBlock(t, "派遣希望の場所").split("\n"), nom = mailBlock(t, "指名料").split("\n")[0];
    o.place = (placeKind.slice(1).join(" ").trim() || placeKind[0] || "").trim();
    const req = mailBlock(t, "ご要望").trim();
    o.other = [o.courseText && "コース：" + o.courseText, nom && "指名料：" + nom, fee && "交通費：" + fee, placeKind.join(" ").trim() && "派遣希望の場所：" + placeKind.join(" ").trim(), req && "ご要望：" + req].filter(Boolean).join("\n");
    o.site = "ぴゅあらば"; return o;
  }
  // ---------- じゃぱんネット予約（風俗じゃぱん・デリヘルじゃぱん） ----------
  if(/じゃぱん/.test(t) && /■店舗情報/.test(t)){
    if(/新着チャット/.test(t)){ const b = t.match(/本文[：:]\s*([\s\S]*?)(?:\n\s*新着メッセージ|\n\s*予約詳細|$)/); return { chat: true, chatText: b ? b[1].trim() : "", opts: [] }; }
    const o = { src: "japan", media: "fuja_net", opts: [] };
    const dt = (t.match(/日時\s*[：:]\s*([^\n]+(?:\n[^\n■：:]+)?)/) || [])[1] || "";
    Object.assign(o, mailWhen(dt) || {});
    const end = mailZen(dt).match(/[～〜~]\s*(?:\d{1,2}月\d{1,2}日[^\d]*)?(\d{1,2}):(\d{2})/);
    if(end && o.hh != null){ let mins = (Number(end[1]) * 60 + Number(end[2])) - (o.hh * 60 + o.mm); if(mins <= 0) mins += 1440; o.course = String(mins); }
    const shop = (t.match(/■店舗情報\s*\n([\s\S]*?)\n\s*掲載エリア/) || [])[1] || ""; o.store = shop.replace(/\n/g, "").trim();
    o.area = ((t.match(/掲載エリア\s*[：:]\s*([^\n]+)/) || [])[1] || "").trim();
    o.name = ((t.match(/お名前\s*[：:]\s*([^\n]+)/) || [])[1] || "").replace(/\s*様\s*$/, "").trim();
    o.phone = mailDigits((t.match(/電話番号\s*[：:]\s*([^\n]+)/) || [])[1] || "");
    o.cast = ((t.match(/女の子\s*[：:]\s*([^\n]+)/) || [])[1] || "").trim();
    o.courseText = ((t.match(/コース\s*[：:]\s*([^\n]+)/) || [])[1] || "").trim();
    o.place = o.area;
    o.other = [o.courseText && "コース：" + o.courseText, /デリヘルじゃぱん/.test(t) ? "デリヘルじゃぱんのネット予約" : "風俗じゃぱんのネット予約"].filter(Boolean).join("\n");
    o.site = /デリヘルじゃぱん/.test(t) ? "デリじゃ" : "風じゃ"; return o;
  }
  // ---------- 公式HPの予約フォーム（今までの形）＋ お店ごとに少しちがう書き方 ----------
  const o = __mpOld.apply(this, arguments);
  if(!o.name){ const m = t.match(/お名前\s*[：:⇒]\s*([^\n]+)/); if(m) o.name = m[1].replace(/\s*様\s*$/, "").trim(); }
  if(!o.phone){ const m = t.match(/(?:電話番号|TEL|電話)\s*[：:⇒]\s*([0-9０-９\-－ ]{10,})/i); if(m) o.phone = mailDigits(m[1]); }
  if(!o.email){ const m = t.match(/(?:メールアドレス|メール|E-?mail)\s*[：:⇒]\s*(\S+@\S+)/i); if(m) o.email = m[1]; }
  if(!o.month){ const m = t.match(/(?:ご利用日時|ご希望日時|予約日時|来店日時|日時)\s*[：:]\s*([^\n]+)/); const w = m && mailWhen(m[1]); if(w) Object.assign(o, w); }
  if(!o.cast){ const m = t.match(/(?:ご希望のキャスト|ご希望の女の子|キャスト|女の子)\s*[：:]\s*(?:(\d+)\s*[:：])?\s*([^\n]+)/); if(m){ o.castNo = m[1] || ""; o.cast = m[2].trim(); } }
  if(!o.course){ const m = t.match(/コース[^\n：:]*[：:]\s*[^\n]*?(\d+)\s*分/); if(m) o.course = m[1]; }
  if(!o.store){ const m = t.match(/(?:店舗名|店舗|お店)\s*[：:]\s*([^\n]+)/); if(m) o.store = m[1].trim(); }
  // 入れられなかったときに、メールの行のまま出す用（2026/11/29）
  o.rawCast = (t.match(/^[^\n]*ご希望のキャスト[^\n]*$/m) || [])[0] || "";
  o.rawCourse = (t.match(/^(?:コース時間|コース|時間)[ \t]*[：:][^\n]*$/gm) || []).map(s => s.trim()).join("\n");
  mailOfficialMore(t, o);
  return o;
}; }
/* ---------- 公式HPの予約フォームは、お店ごとに項目がちがう（2026/11/29 店長が全店の見本をくれた）
   ・サクラ／ラナ／ドレス／ピーチ：「AF（無料）: 〇」の形（今までどおり）。「〇黒」「1枚」のような書きこみは備考に
   ・キューティー：「コース: 女装レズコース」「時間: 120分」「AF/逆AFの希望: 逆AF」「キス: 〇」・身長・体重・お洋服・ウィッグ
   ・逆AF倶楽部：「希望オプション: AF 逆ＡＦ 前立腺マッサージ …」と1行にならぶ
   ・極門：「AF希望ですか？（入門コースのみ）: AF弱」「叩かれたいですか: はい中」などの質問 → 答えは備考に。コースは「入門120分」「会員《極》100分」
   ・エイティーン：「AF: 〇」「逆AF（75分以上～）: ×」「90分コース」
   ・お店の形がはっきりしているもの（キューティー・逆AF倶楽部・極門・エイティーン）は、売上店舗もえらぶ ---------- */
/* 👗 キューティーの公式メール：身長・体重・お洋服・ウィッグ → 受付の「お客さんの女装」に（2026/12/16 店長）
   ・お洋服の「20番」などはスタイルブックの番号にも。ウィッグは 黒/茶/金 × ショート/ミディアム/ロング が読めたら選ぶ（読めなければ服の欄に文のまま） */
const MAIL_DRESS_RE = /^\s*(身長|体重|お洋服|ウィッグ)/;
function mailDressParse(t, o){
  const d = {};
  String(t || "").split("\n").forEach(l => {
    const k = (l.match(MAIL_DRESS_RE) || [])[1]; if(!k) return;
    const v = l.replace(/^[^（(:：]*(?:[（(][^）)]*[）)])?\s*[:：]\s*/, "").trim(); if(!v || v === l.trim()) return;
    const N = v.normalize("NFKC");
    if(k === "身長"){ const n = (N.match(/\d{3}/) || [])[0]; if(n) d.h = Number(n); }
    else if(k === "体重"){ const n = (N.match(/\d{2,3}/) || [])[0]; if(n) d.w = Number(n); }
    else if(k === "お洋服"){ d.cloth = v; const b = [...N.matchAll(/(\d+)\s*番/g)].map(x => x[1]); if(b.length) d.book = b.join("、"); }
    else if(k === "ウィッグ"){ const c = (N.match(/黒|茶|金/) || [])[0], ln = (N.match(/ショート|ミディアム|ロング/) || [])[0]; if(c && ln) d.wig = c + ln; else d.wigText = v; }
  });
  if(Object.keys(d).length){ o.dress = d; o.dressRaw = String(t || "").split("\n").filter(l => MAIL_DRESS_RE.test(l)).map(l => l.trim()).join("\n"); }
}
function mailDressApply(o, done, left){
  const d = o.dress; if(!d || !$("f_dH")) return;
  if(!$("dressWrap") || $("dressWrap").style.display === "none"){ left.push(...String(o.dressRaw || "").split("\n").filter(Boolean)); return; }
  const cur = (typeof getDress === "function" && getDress()) || {};
  const nd = Object.assign({}, cur);
  if(d.h && !cur.h) nd.h = d.h; if(d.w && !cur.w) nd.w = d.w; if(d.wig && !cur.wig) nd.wig = d.wig;
  const cl = [d.cloth, d.wigText ? "ウィッグ：" + d.wigText : ""].filter(Boolean).join("／");
  if(cl && !cur.cloth) nd.cloth = cl.slice(0, 200); if(d.book && !cur.book) nd.book = d.book;
  setDress(nd); done.push("お客さんの女装（" + [d.h && "身長", d.w && "体重", (d.cloth || d.wigText) && "服", d.wig && "ウィッグ"].filter(Boolean).join("・") + "）");
}
function mailOfficialMore(t, o){
  if(!/希望オプション/.test(t)) return;
  const N = s => String(s || "").normalize("NFKC");
  const sec = t.match(/希望オプション[：:]([^\n]*)\n?([\s\S]*?)(?=\nどちらのサイトをご覧|\nその他[：:]|$)/);
  if(!sec) return;
  const opts = [], notes = [];
  let af = null, raf = null;
  mailDressParse(t, o);
  const yesv = v => /^[〇○◯]/.test(v) || /^はい/.test(v);
  const gq = /AF希望ですか？?（入門/.test(t) || /叩かれたいですか/.test(t);   // 極門の質問の形
  // 1行にならぶ（逆AF倶楽部）
  const inline = N(sec[1]).trim();
  if(inline){
    const toks = inline.split(/\s+/).filter(Boolean);
    af = toks.includes("AF"); raf = toks.includes("逆AF");
    toks.filter(x => x !== "AF" && x !== "逆AF").forEach(x => { if(/お客様/.test(x)) notes.push(x); else opts.push({ label: x + "（希望）", yes: true, raw: x }); });
    o.storeKey = o.storeKey || "gyakuanal";
  }
  // 1行ずつ「項目: 中身」
  sec[2].split("\n").forEach(l => {
    if(o.dress && MAIL_DRESS_RE.test(l)) return;   // 12/16 キューティーの身長・体重・お洋服・ウィッグは「お客さんの女装」へ
    const m = l.match(/^(.*?):[ \t]?(.*)$/); if(!m) return;
    const label = m[1].trim(), v = N(m[2]).trim(), nl = N(label);
    if(!label || !v) return;
    // 12/5 極門：質問（〜ですか・お教え下さい）の答えは希望プレイに1行ずつ。オプションにはしない（「射精管理されたいですか」は キャスト射精 ではない）。レビューは入れない
    const qa = gq && /ですか|下さい|ください/.test(nl) && !/レビュー/.test(nl);
    if(qa){ (o.playQA = o.playQA || []).push(label.replace(/[（(][^）)]*[）)]/g, "").replace(/[？?]\s*$/, "").trim() + "：" + m[2].trim());
      if(/逆AF/.test(nl)) raf = /逆AF/.test(v) || yesv(v); else if(/AF/.test(nl)) af = /AF/.test(v) || yesv(v);
      return; }
    if(gq && /レビュー/.test(nl)) return;
    if(/AF\s*[\/／・]\s*逆AF/.test(nl)){ af = /どちらも|両方/.test(v) || /(^|[^逆])AF/.test(v); raf = /どちらも|両方|逆AF/.test(v); return; }
    if(/逆AF/.test(nl)){ raf = yesv(v) || (/逆AF/.test(v) && !/無し|なし/.test(v)); if(!/^[〇○◯×✕]$/.test(v) && !/^(無し|なし)$/.test(v)) notes.push(label.replace(/[（(].*$/, "") + "：" + v); opts.push({ label: "逆AF（希望）", yes: raf }); return; }
    if(/(^|[^逆])AF/.test(nl)){ af = yesv(v) || (/AF/.test(v) && !/無し|なし/.test(v)); if(!/^[〇○◯×✕]$/.test(v) && !/^(無し|なし)$/.test(v)) notes.push(label.replace(/[（(？?].*$/, "") + "：" + v); opts.push({ label: "AF（希望）", yes: af }); return; }
    // 11/29：入れられなかったものは、メールの行のまま出す（raw）。「〇黒」「OL」「1枚」のような書きこみは、オプションのメモ（memo）に
    const base = /（(無料|有料)/.test(label) ? label : label + "（希望）";
    if(/^[〇○◯]/.test(v)){ opts.push({ label: base, yes: true, memo: v.replace(/^[〇○◯]\s*/, ""), raw: l.trim() }); return; }
    if(/^[×✕xX]$/.test(v)){ opts.push({ label: base, yes: false, raw: l.trim() }); return; }
    if(/^(なし|無し|不要|いいえ)$/.test(v)) return;
    opts.push({ label: base, yes: true, memo: v, raw: l.trim(), text: true });
  });
  // AF・逆AF は1つずつ（ラジオ用）
  const rest = opts.filter(x => !/^(逆)?AF（/.test(x.label));
  const head = [];
  if(af !== null || raf !== null){ head.push({ label: "AF（無料）", yes: !!af }, { label: "逆AF（無料）", yes: !!raf }); }
  o.opts = head.concat(rest);
  // コース：キューティーは「時間: 120分」、極門は「入門120分」など、名前つきは備考にも
  const ct = (t.match(/\nコース(?:時間)?[：:][ \t]*([^\n]*)/) || [])[1] || "";
  if(ct){ const cn = N(ct).replace(/会員|コース|分|[《》<>「」【】()（）\s]/g, ""); if(/^\D+\d+$/.test(cn)) o.courseName = cn; }   // 12/5：「入門80分」→「入門80」・「会員《極》100分」→「極100」
  const tm = (t.match(/\n時間[：:][ \t]*(\d+)\s*分/) || [])[1];
  if(tm) o.course = tm;
  if(!o.course){ const mm = N(ct).match(/(\d+)\s*分/); if(mm) o.course = mm[1]; }
  if(/女装レズ/.test(ct) && o.course) o.courseName = "女レ" + o.course;   // 12/16 キューティー：「女装レズコース」＋「時間: 120分」→ コース「女レ120」
  if(ct && !/^\s*\d+\s*分(コース)?\s*$/.test(ct)) notes.unshift("コース：" + ct.trim() + (tm ? "（" + tm + "分）" : ""));
  // お店の形
  if(!o.storeKey){
    if(/AF希望ですか？（入門/.test(t)) o.storeKey = "gokumon";
    else if(/AF\/逆AFの希望|女装レズコース/.test(t)) o.storeKey = "cutie";
    else if(/逆AF（75分以上/.test(t)) o.storeKey = "eighteen";
  }
  if(notes.length) o.other = notes.join("\n") + (o.other ? "\n" + o.other : "");
}
// 📝 メールの「その他」があるときは、必須項目リストに「備考確認」（読んで ✅ するまで）2026/11/29 店長
{ const __mrMail = missingRequired; missingRequired = function(){
  const l = __mrMail.apply(this, arguments);
  try{ if(!editing && MAIL_LAST && String(MAIL_LAST.other || "").trim() && !MAIL_OTHER_OK) l.push(["備考確認（メールのその他）", "mailOtherChk"]); }catch(e){}
  try{ if(!editing && MAIL_LAST && MAIL_LEFT.length && !MAIL_LEFT_OK) l.push(["メールの残り確認（入れられなかったところ）", "mailLeftChk"]); }catch(e){}
  return l;
}; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .mailother{border:2.5px solid #F2B705;background:#FFFBEA;border-radius:12px;padding:8px 10px;margin-top:4px}
  .mailother-h{font-weight:900;color:#8A6100;font-size:13.5px;margin-bottom:4px}
  .mailother-t{white-space:pre-wrap;font-size:13.5px;line-height:1.6;color:#4A3A3F;background:#fff;border-radius:8px;padding:6px 8px;max-height:260px;overflow:auto}
  .mailother-ok{display:flex;gap:6px;align-items:center;margin-top:6px;font-weight:800;font-size:13px;cursor:pointer;color:#8A6100}
  .mailother-ok input{transform:scale(1.3)}
</style>`);
document.head.insertAdjacentHTML("beforeend", `<style>
  .mailraw{white-space:pre-wrap;font-size:13px;line-height:1.65;background:#FFF5F5;border:1.5px solid #F3B7B9;border-radius:10px;padding:6px 10px;color:#5C3B3F;font-family:inherit}
</style>`);
// ✉ メールを貼った予約は「名前を聞いた ✅」を必須にしない（12/11 店長）。名前はメールの名前、なければ台帳（電話番号）のお客さんの名前
{ const __nan = nameAskNeeded; nameAskNeeded = function(){ return MAIL_LAST ? false : __nan.apply(this, arguments); }; }
