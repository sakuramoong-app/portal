/* 📩 ヘブンネット予約 → 記録簿（2026/12/19 店長）
   ・ロボットが5分ごとにサクラムーンのヘブン予約管理を見て、新しい予約を hp_heaven_resv（SQL 1063）に入れる
   ・記録簿の下のまんなか「📩 ヘブン予約 N件」（左下はポータル・ダークモード・通知があるので 12/19）→ 一覧 →「受付に入れる」＝受付の画面に中身が入る（メールを貼ったときと同じしくみ）
   ・内勤が確認して登録 → 返信の文の下の「💬 ヘブンでチャットを送る」＝ロボットがお客さんにチャット（この返信の文）→ ラナに簡単受付で同じ時間を登録
   ・お客さんから返事が来たら「✔ 返事が来た → 確定」＝ヘブンの予約を確定（12/19 店長：確定はお客さんの返事のあと、というルール）
   ・とちゅうで止まったら、もう一度押すと、できていないところから（チャットは2回送らない） */
let HN_ROWS = [], HN_CUR = null, HN_BUSY = false;
const HN_ST = { new: "🆕 まだ", taken: "⏳ 返事まち", error: "⚠️ 止まった", done: "✅ できた", skip: "使わない" };
async function hnLoad(){
  try{ HN_ROWS = q(await sb.from("hp_heaven_resv").select("*").in("status", ["new", "taken", "error"]).order("created_at", { ascending: true }).range(0, 199)) || []; }
  catch(e){ console.warn("hnLoad", e); }
  hnPaint();
}
function hnWhen(v, day){ if(!/\d{4}\D\d{1,2}\D\d{1,2}/.test(String(v || "")) && /^\s*\d{1,2}:\d{2}/.test(String(v || "")) && day) v = String(day) + " " + String(v).trim();   // 12/27：ヘブンが「15:00」だけ → 日付は shop_date
  const m = String(v || "").match(/(\d{4})\D(\d{1,2})\D(\d{1,2})\D+(\d{1,2}):(\d{2})/); return m ? { year: +m[1], month: +m[2], date: +m[3], hh: +m[4], mm: +m[5] } : null; }
function hnHm(iso){ const t = new Date(Date.parse(iso) + 9 * 3600e3); return isNaN(t) ? "" : `${t.getUTCMonth() + 1}/${t.getUTCDate()} ${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}`; }
function hnWhenText(d, day){ const w = hnWhen(d.reservation_start_datetime, day || d.reservation_date); return w ? `${w.month}/${w.date} ${String(w.hh).padStart(2, "0")}:${String(w.mm).padStart(2, "0")}` : "（日時？）"; }
function hnPaint(){
  let b = $("hnFab");
  const n = HN_ROWS.length;
  if(!n){ if(b) b.remove(); return; }
  if(!b){ b = document.createElement("button"); b.id = "hnFab"; b.type = "button"; b.onclick = hnOpen; document.body.appendChild(b); }
  const err = HN_ROWS.some(r => r.status === "error");
  b.className = "hnfab" + (err ? " err" : "");
  const rep = HN_ROWS.filter(r => (r.result || {}).replied && !(r.result || {}).fix).length;
  if(rep) b.className += " rep";
  b.textContent = rep ? `🧪テスト中 💬 お客さんから返事が来ました ${rep}件 → 確定を` : `🧪テスト中 📩 ヘブン予約 ${n}件${err ? "（止まったもの あり）" : ""}`;
  if($("hnBg")) hnListPaint();
}
function hnOpen(){
  let bg = $("hnBg");
  if(!bg){ bg = document.createElement("div"); bg.id = "hnBg"; bg.className = "modal-bg"; document.body.appendChild(bg); KB.closeOnBackdrop(bg, () => bg.remove()); }
  bg.classList.add("show"); hnListPaint();
}
function hnListPaint(){
  const bg = $("hnBg"); if(!bg) return;
  bg.innerHTML = `<div class="modal" style="max-width:640px"><button class="x" onclick="$('hnBg').remove()">×</button>
    <h2>📩 ヘブンネット予約（サクラムーン・ラナ）<span style="color:#C0392B"> 🧪テスト中</span></h2>
    <div class="hnerr" style="margin:6px 0">🧪 いまテスト中です。店長以外は使わないでください（ヘブンの予約は、今までどおりヘブンの画面でやってください）</div>
    <div class="hint">ロボットが5分ごとにヘブンを見て、新しい予約をここに出します。ヘブンの方で確定・キャンセルになったもの、日時から1日すぎたものは、自動で一覧から消えます（1回に10件ずつ見なおします）。「受付に入れる」→ 中身を確認して登録 → 返信の文の下の「💬 ヘブンでチャットを送る」→ お客さんから返事が来たら「✔ 確定」</div>
    <div style="display:flex;gap:6px;margin:8px 0"><button type="button" class="btn btn-ghost btn-sm" onclick="hnPollNow()">🔄 今すぐヘブンを見る</button></div>
    <div class="hnlist">${HN_ROWS.length ? HN_ROWS.map(hnRowHtml).join("") : "新しい予約はありません。"}</div>
    <div style="margin-top:12px;border-top:1px dashed #ccc;padding-top:8px"><button type="button" class="btn btn-ghost btn-sm" onclick="hnImapPing()">✉ ためし：ロボットがメールのサーバーにつなげるか</button><div id="hnImapRes" class="hint"></div></div></div>`;
}
function hnRowHtml(r){
  const d = r.detail || {}, res = r.result || {};
  const ng = d.ngCustomerFlg || d.ourNgCustomerFlg;
  const did = [res.chat && "💬 チャット済", res.lana && !res.lana.self && hnOtherNm(r) + "にも登録済", res.replied && !res.fix && `<b style="color:#1E7A3C">💬 お客さんから返事が来ました（${hnHm(res.replied.at)}）</b>`, res.fix && "✔ 確定済"].filter(Boolean).join("・");
  return `<div class="hnrow${r.status === "error" ? " err" : ""}">
    <div class="hnh">${hnShopTag(r)}<b>${esc(hnWhenText(d, r.shop_date))}</b>　${esc(d.girl_name || "")}　${esc(String(d.course_basic_time || ""))}分　<span class="hnst">${HN_ST[r.status] || r.status}</span></div>
    <div class="hns">${esc(d.customer_name || "")} 様${d.price_list_name ? "・" + esc(d.price_list_name) : ""}${ng ? `　<b style="color:#c0392b">🚫 NG顧客</b>` : ""}</div>
    ${did ? `<div class="hns">${did}</div>` : ""}
    ${res.error || res.lanaError ? `<div class="hnerr">⚠️ ${esc(res.error || res.lanaError)}</div>` : ""}
    <div style="display:flex;gap:6px;margin-top:4px"><button type="button" class="btn btn-primary btn-sm" onclick="hnTake('${esc(r.resv_id)}')">受付に入れる</button>
      ${(r.result || {}).chat && !(r.result || {}).fix ? `<button type="button" class="btn btn-sm" style="background:#1E7A3C;color:#fff" onclick="hnReply('fix','${esc(r.resv_id)}')">✔ 返事が来た → 確定</button>` : ""}
      ${r.status === "new" ? `<button type="button" class="btn btn-ghost btn-sm" onclick="hnSkip('${esc(r.resv_id)}')">使わない</button>` : ""}</div></div>`;
}
// ヘブンの予約の中身 → メールを貼ったときと同じ形（mailApply にわたす）
function hnToMail(r){
  const d = r.detail || {}, w = hnWhen(d.reservation_start_datetime, r.shop_date || d.reservation_date) || {};
  const o = { src: "heaven", media: "heaven_net", opts: typeof mailOptList === "function" ? mailOptList(String(d.reservOptionString || "")) : [] };
  Object.assign(o, w);
  o.store = d.shop_name || (hnIsLana(r) ? "ラナ鶯谷" : "サクラムーン"); o.storeKey = hnIsLana(r) ? "lana_uguisu" : "sakuramoon";
  o.cast = String(d.girl_name || "").trim();
  o.course = String(d.course_basic_time || ""); o.courseText = String(d.price_list_name || "");
  o.name = String(d.customer_name || "").replace(/\s*様$/, "").trim();
  o.phone = String(d.customer_phone_number || "").replace(/[^\d]/g, "");
  o.email = /@/.test(String(d.reservation_mail || "")) ? String(d.reservation_mail) : "";
  o.place = String(d.service_place_name || d.trans_name || "").replace(/(駅)?周辺.*$/, "").trim();
  o.other = [o.courseText && "コース：" + o.courseText + " " + o.course + "分", d.service_place_address && "場所：" + d.service_place_address, d.customer_input_notes && "ご要望：" + d.customer_input_notes, d.notes && "メモ：" + d.notes].filter(Boolean).join("\n");
  return o;
}
async function hnTake(id){
  const r = HN_ROWS.find(x => x.resv_id === id); if(!r) return;
  if($("hnBg")) $("hnBg").remove();
  HN_KEEP_CUR = true; try{ openForm(null); } finally { HN_KEEP_CUR = false; }
  HN_CUR = r;
  try{ mailApply(hnToMail(r)); }catch(e){ toast("受付に入れられませんでした：" + (e.message || e)); }
  if(!r.taken_by){ try{ q(await sb.from("hp_heaven_resv").update({ taken_by: KB.operatorName() || "", updated_at: new Date().toISOString() }).eq("resv_id", id)); }catch(e){} }
  hnBarPaint();
  toast("📩 ヘブンの予約を受付に入れました。確認して登録 → 返信の文の下の「💬 ヘブンでチャットを送る」");
}
async function hnSkip(id){
  if(!confirm("この予約は記録簿では使いませんか？（一覧から消えます。ヘブンには何もしません）")) return;
  q(await sb.from("hp_heaven_resv").update({ status: "skip", taken_by: KB.operatorName() || "", updated_at: new Date().toISOString() }).eq("resv_id", id));
  await hnLoad();
}
async function hnPollNow(){
  if(HN_BUSY) return; HN_BUSY = true; toast("ヘブンを見ています…（30秒くらい）");
  try{ const { data, error } = await sb.functions.invoke("hp-shift-sync", { body: { action: "hn_poll", by: KB.operatorName() } });
    const r = data || {}; toast(error ? "❌ " + error.message : r.ok === false ? "❌ " + (r.error || (r.errors || []).join(" / ")) : `✅ 見ました（新しい予約 ${(r.added || []).length}件${r.sweep && r.sweep.closed && r.sweep.closed.length ? "・ヘブンで終わっていた " + r.sweep.closed.length + "件を一覧から消しました" : ""}）`); }
  catch(e){ toast("❌ " + (e.message || e)); }
  HN_BUSY = false; await hnLoad();
}
// 返信の文の下：① 💬 ヘブンでチャットを送る（＋ラナに登録）→ お客さんから返事が来たら ② ✔ ヘブンで確定（12/19 店長のルール）
function hnBarPaint(){
  const wrap = $("netReplyWrap"); if(!wrap) return;
  let bar = $("hnBar");
  if(!HN_CUR){ if(bar) bar.remove(); return; }
  if(!bar){ bar = document.createElement("div"); bar.id = "hnBar"; bar.className = "hnbar"; wrap.appendChild(bar); }
  const res = HN_CUR.result || {}, d = HN_CUR.detail || {};
  const did = [res.chat && "💬 チャット済", res.lana && !res.lana.self && hnOtherNm(HN_CUR) + "にも登録済", res.replied && !res.fix && `<b style="color:#1E7A3C">💬 お客さんから返事が来ました（${hnHm(res.replied.at)}）</b>`, res.fix && "✔ 確定済"].filter(Boolean).join("・");
  const btn = !res.chat
    ? `<button type="button" class="btn btn-primary" onclick="hnReply('send')" ${HN_BUSY ? "disabled" : ""}>💬 ヘブンでチャットを送る（${hnOtherNm(HN_CUR)}にも登録）</button>
       <div class="hint">上の返信の文を、ロボットがヘブンのチャットでお客さんに送って、${hnOtherNm(HN_CUR)}の受付台帳にも簡単受付で同じ時間を登録します。<b>確定はまだしません</b>（お客さんから返事が来たら、下に出る「✔ 確定」を押す）</div>`
    : !res.fix ? `<button type="button" class="btn btn-primary" style="background:#1E7A3C" onclick="hnReply('fix')" ${HN_BUSY ? "disabled" : ""}>✔ お客さんから返事が来た → ヘブンで確定</button>
       <div class="hint">ヘブンのチャットでお客さんの返事を見てから押してください。ヘブンの予約を「確定」にします${res.lana ? "" : "（${hnOtherNm(HN_CUR)}の登録もやりなおします）"}</div>`
    : `<div class="hns">✅ ぜんぶ終わりました</div>`;
  bar.innerHTML = `<div class="hnbar-h"><span style="color:#C0392B">🧪テスト中（店長以外は使わないでください）</span> 📩 ヘブンネット予約（${esc(hnWhenText(d, HN_CUR.shop_date))} ${esc(d.girl_name || "")}）</div>${btn}
    ${did ? `<div class="hns">${did}</div>` : ""}${res.error || res.lanaError ? `<div class="hnerr">⚠️ ${esc(res.error || res.lanaError)}</div>` : ""}`;
}
async function hnReply(mode, id){
  const r = id ? HN_ROWS.find(x => x.resv_id === id) : HN_CUR; if(!r || HN_BUSY) return;
  const fix = mode === "fix", nm = (r.detail || {}).customer_name || "";
  const msg = fix ? "" : ($("netReply") && $("netReply").value || "").trim();
  if(!fix && !(r.result || {}).chat && !msg){ toast("返信の文が空です"); return; }
  if(!confirm(fix ? `お客さん（${nm} 様）から返事が来ましたか？\nヘブンの予約を「確定」にします。` : `この返信の文を、ヘブンのチャットでお客さん（${nm} 様）に送ります。\nそのあとラナにも登録します（確定はまだしません）。いいですか？`)) return;
  HN_BUSY = true; hnBarPaint(); toast(fix ? "ロボットがヘブンで確定にしています…（30秒くらい）" : "ロボットがヘブンで送っています…（1分くらい）");
  let x = {};
  try{ const { data, error } = await sb.functions.invoke("hp-shift-sync", { body: { action: "hn_reply", mode: fix ? "fix" : "send", id: r.resv_id, message: msg, by: KB.operatorName() } }); x = error ? { ok: false, error: error.message } : (data || {}); }
  catch(e){ x = { ok: false, error: e.message || String(e) }; }
  HN_BUSY = false;
  toast(x.ok ? (fix ? "✅ ヘブンで確定にしました" : "✅ チャットを送りました（" + hnOtherNm(r) + "にも登録しました）。お客さんの返事を待って「✔ 確定」") : "❌ " + (x.error || "できませんでした"));
  try{ const f = q(await sb.from("hp_heaven_resv").select("*").eq("resv_id", r.resv_id).maybeSingle()); if(f && HN_CUR && HN_CUR.resv_id === r.resv_id) HN_CUR = f; }catch(e){}
  hnBarPaint(); hnLoad();
}
// 受付をあけなおしたら、ヘブンの予約とのつながりは消す（「受付に入れる」から開いたときだけ残す）
let HN_KEEP_CUR = false;
{ const __ofHn = openForm; openForm = function(){ if(!HN_KEEP_CUR) HN_CUR = null; const r = __ofHn.apply(this, arguments); try{ hnBarPaint(); }catch(e){} return r; }; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .hnfab{position:fixed;left:50%;transform:translateX(-50%);bottom:72px;z-index:960;background:#E8F4FF;border:2px solid #4A90D9;color:#1B4F8A;font-weight:800;font-size:15px;border-radius:99px;padding:10px 18px;box-shadow:0 4px 14px rgba(0,0,0,.15);cursor:pointer}
  .hnfab.err{background:#FFF1F1;border-color:#D92D20;color:#B42318} .hnfab.rep{background:#E6F6EE;border-color:#1E7A3C;color:#14532D;animation:hnpulse 1.6s infinite} @keyframes hnpulse{50%{box-shadow:0 0 0 8px rgba(30,122,60,.15)}}
  .hnlist{display:grid;gap:8px} .hnrow{border:1.5px solid #CFE3F7;border-radius:12px;padding:8px 10px;background:#F8FBFF} .hnrow.err{border-color:#F3B4B4;background:#FFF7F7}
  .hnh{font-size:15px} .hns{font-size:13px;color:var(--sub)} .hnst{font-size:12px;background:#fff;border-radius:99px;padding:1px 8px;border:1px solid #ddd}
  .hnerr{font-size:13px;color:#B42318;font-weight:700}
  .hnbar{margin-top:10px;padding:10px 12px;border:2px solid #4A90D9;border-radius:14px;background:#F2F8FF;display:grid;gap:6px} .hnbar-h{font-weight:800;color:#1B4F8A}
</style>`);
setTimeout(hnLoad, 3000); setInterval(hnLoad, 60000);
// ✉ ためし（12/19）：ロボットが IMAP（993番）につなげるか。ログインはしない（あいさつの1行を読むだけ）
async function hnImapPing(){
  const el = $("hnImapRes"); el.textContent = "ためしています…";
  const out = [];
  for(const host of ["imap.gmail.com", prompt("お店の info@ のメールの「受信サーバー」の名前（サンダーバードのアカウント設定 → サーバー設定 → サーバー名）。わからなければ空でOK", "") || ""].filter(Boolean)){
    try{ const { data, error } = await sb.functions.invoke("hp-shift-sync", { body: { action: "imap_ping", host } }); const r = error ? { ok: false, error: error.message } : (data || {}); out.push(`${host}：${r.ok ? "✅ つなげました" : "❌ " + (r.error || r.greeting || "だめ")}`); }
    catch(e){ out.push(`${host}：❌ ${e.message || e}`); }
    el.textContent = out.join("　／　");
  }
}

// 12/30 店長：ラナ（鶯谷）のヘブン予約も出す（shop＝lana_uguisu）。12/31：受付台帳は両方同じ → ラナの予約はサクラムーンにも簡単受付
function hnIsLana(r){ return !!r && r.shop === "lana_uguisu"; }
function hnShopTag(r){ return hnIsLana(r) ? '<span class="hnshop hnlana">🐰 ラナ</span>' : '<span class="hnshop">🌙 サクラムーン</span>'; }
document.head.insertAdjacentHTML("beforeend", '<style>.hnshop{display:inline-block;font-size:11.5px;font-weight:800;border-radius:99px;padding:1px 8px;margin-right:6px;background:#FFF0F6;color:#C2185B;border:1px solid #F3B6CB}.hnshop.hnlana{background:#F2F7FF;color:#2457A8;border-color:#9DB7E8}</style>');
function hnOtherNm(r){ return hnIsLana(r) ? "🌙 サクラムーン" : "🐰 ラナ"; }
