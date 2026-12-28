/* 📌 12/9 店長：まだ決まっていない予約・振込待ちを知らせる
   ・📌 仮予約／💬 返事待ち（キャスト返事待ち・お客様返事待ち・外国人1コール待ち・確認中）の予約がある日
   ・💸 前の日の 振込待ち（キャンセル料・もらい忘れの振込がまだ）
   → 🔔 通知（その日はじめて・中身が変わったとき。内勤ごと）＋ 📅 カレンダーの日にしるし
   ・キャンセル・トビ・流れた・終了の予約は数えない。半年前まで見る */
NTF_KINDS.pending = { label: "📌 仮予約・返事待ち・振込待ちがある日", def: "triple", voice: true, text: "📌 {内容}", say: "仮予約や返事待ち、振込待ちがあります" };
const PD_REPLY = ["wait_cast_reply", "wait_guest_reply", "wait_foreign_call", "checking"];
const PD_END = ["cancel", "tobi", "flowed", "done"];
let PD = { days: {}, at: 0 };   // { "2026-12-10": { kari, reply, transfer } }
async function pdLoad(){
  const from = addDays(KB.bizDateOf(), -180), all = [];
  for(let i = 0; ; i += 1000){
    const r = await sb.from("kb_reservations").select("id,biz_date,status,kari_at,transfer_status")
      .eq("deleted", false).gte("biz_date", from).or("kari_at.not.is.null,status.in.(" + PD_REPLY.join(",") + "),transfer_status.eq.wait")   // 1000件OK：下の range で1000件ずつ全部読む
      .order("biz_date").range(i, i + 999);
    if(r.error) throw r.error;
    all.push(...(r.data || [])); if((r.data || []).length < 1000) break;
  }
  const today = KB.bizDateOf(), days = {}, ndays = {};   // ndays：⏰ 次に鳴らす で止めている予約をのぞいた数（鳴らすのはこちら。カレンダーのしるしは days のまま）12/29
  const snz = id => typeof ncSnoozed === "function" && ncSnoozed(id);
  all.forEach(x => {
    const d = days[x.biz_date] = days[x.biz_date] || { kari: 0, reply: 0, transfer: 0 };
    const n = ndays[x.biz_date] = ndays[x.biz_date] || { kari: 0, reply: 0, transfer: 0 };
    const live = !PD_END.includes(x.status), quiet = snz(x.id);
    if(live && x.kari_at){ d.kari++; if(!quiet) n.kari++; }
    else if(live && PD_REPLY.includes(x.status)){ d.reply++; if(!quiet) n.reply++; }
    if(x.transfer_status === "wait" && x.biz_date < today){ d.transfer++; n.transfer++; }
  });
  [days, ndays].forEach(o => Object.keys(o).forEach(k => { const d = o[k]; if(!d.kari && !d.reply && !d.transfer) delete o[k]; }));
  PD = { days, ndays, at: Date.now() };
  return PD;
}
const pdMd = d => Number(d.slice(5, 7)) + "/" + Number(d.slice(8));
function pdText(days){
  const ks = Object.keys(days).sort();
  const a = ks.filter(k => days[k].kari || days[k].reply).map(k => `${pdMd(k)}（${[days[k].kari ? "📌仮予約" + days[k].kari : "", days[k].reply ? "💬返事待ち" + days[k].reply : ""].filter(Boolean).join("・")}）`);
  const b = ks.filter(k => days[k].transfer).map(k => `${pdMd(k)}（${days[k].transfer}件）`);
  return [a.length ? "仮予約・返事待ち：" + a.join("、") : "", b.length ? "💸 前の振込待ち：" + b.join("、") : ""].filter(Boolean).join("　／　");
}
// 🔔 その日はじめて・ふえたときだけ（内勤ごと・このPC）
//   12/29 店長：⏰ 次に鳴らす で止めた予約は数えない。へっただけ（止めた・決まった）なら鳴らさない。ふえた（新しい・止めた時間が来た）ら鳴らす
function pdSig(days){ const s = {}; Object.keys(days).forEach(k => { const d = days[k]; s[k] = [d.kari, d.reply, d.transfer]; }); return s; }
function pdGrew(now, last){ return Object.keys(now).some(k => now[k].some((v, i) => v > ((last[k] || [])[i] || 0))); }
async function pdCheck(){
  if(!M.casts || KB.PRACTICE) return;
  try{ await pdLoad(); }catch(e){ return; }
  const nd = PD.ndays || PD.days, t = pdText(nd), key = "kbPdSig2:" + (KB.operatorName() || "-") + ":" + KB.bizDateOf(), sig = pdSig(nd);
  let last = null; try{ last = JSON.parse(localStorage.getItem(key) || "null"); }catch(e){ last = null; }
  try{ localStorage.setItem(key, JSON.stringify(sig)); }catch(e){}
  if(!t) return;
  if(last && !pdGrew(sig, last)) return;
  const first = Object.keys(nd).sort().find(k => nd[k].kari || nd[k].reply) || Object.keys(nd).sort()[0];
  notify("pending", { 内容: t, 名前: KB.operatorName() }, `$('day').value='${first}';loadDay()`);
}
setTimeout(pdCheck, 9000); setInterval(pdCheck, 10 * 60000);
// 📅 カレンダーの日にしるし（📌 仮予約・返事待ち／💸 振込待ち）
document.head.insertAdjacentHTML("beforeend", `<style>
  .ccal-d .pdm{position:absolute;left:2px;top:1px;font-size:10px;line-height:1;font-weight:900;display:flex;gap:1px}
  .ccal-d.pd-k{background:#FFF4D6;border-color:#F2A900} .ccal-d.pd-t{box-shadow:inset 0 -4px 0 #E5484D}
  .ccal-note{font-size:11.5px;color:#7a5a64;margin-top:8px;line-height:1.6}
</style>`);
function pdMarkCal(){
  const box = document.getElementById("ccalBox"); if(!box) return;
  box.querySelectorAll(".ccal-d").forEach(b => {
    const m = String(b.getAttribute("onclick") || "").match(/'(\d{4}-\d{2}-\d{2})'/); if(!m) return;
    const d = PD.days[m[1]]; if(!d || b.querySelector(".pdm")) return;
    const k = d.kari + d.reply;
    if(k) b.classList.add("pd-k"); if(d.transfer) b.classList.add("pd-t");
    b.insertAdjacentHTML("beforeend", `<span class="pdm">${k ? "📌" + k : ""}${d.transfer ? "💸" : ""}</span>`);
    b.title = [d.kari ? "📌 仮予約 " + d.kari + "件" : "", d.reply ? "💬 返事待ち " + d.reply + "件" : "", d.transfer ? "💸 振込待ち " + d.transfer + "件" : ""].filter(Boolean).join("・");
  });
  if(!box.querySelector(".ccal-note")) box.insertAdjacentHTML("beforeend", `<div class="ccal-note">📌 黄色＝仮予約・返事待ちがある日（数は件数）　💸 下が赤＝前の振込待ちがある日</div>`);
}
// kb_cal.js はこのファイルのあとに読みこむので、ページを読み終えてからつなぐ
function pdHookCal(){ ["openCuteCal", "moveCuteCal"].forEach(fn => {
  const o = window[fn]; if(typeof o !== "function") return;
  window[fn] = function(){
    const r = o.apply(this, arguments); pdMarkCal();
    if(Date.now() - PD.at > 60000) pdLoad().then(pdMarkCal).catch(() => {});   // 1分より前に読んだものなら、読みなおす
    return r;
  };
}); }
if(document.readyState === "complete") pdHookCal(); else window.addEventListener("load", pdHookCal);
