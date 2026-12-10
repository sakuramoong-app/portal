/* 📨 確認フォーム（2026/12/8 店長）
   ① 送った記録：URLを送ったら「いつ・だれが・どうやって」を prof_confirm_links.sends に残す（SQL 1019）
      「📨 届いた答え」は、送った回ごと（日付・送った人）に分けて出す。その回の 送った人数・答え・照合ずみ・まだの子
   ② 紹介文：確認フォームは前に取りこんだ公式HPの控え（hp_casts）の紹介文を出していた → 送るときに、今の公式HPの文に入れかえる */

// ---------- ② 確認フォームの紹介文を、今の公式HPの文にする ----------
function cfHtmlText(h){
  h = String(h || "").replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)[\s\S]*?<\/\1>/gi, "");
  if(!/[<&]/.test(h)) return h.trim();
  const d = document.createElement("div");
  d.innerHTML = h.replace(/<br\s*\/?>/gi, "\n").replace(/<\/?(p|div|li|h\d|tr)\b[^>]*>/gi, "\n");
  return String(d.textContent || "").replace(/[ \t　]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
//   できたら true。できなかったら false（cfHpWhy に理由）
let cfHpWhy = "";
async function cfHpRefresh(c){
  cfHpWhy = "";
  if(!c || !c.id){ cfHpWhy = "キャストがわからない"; return false; }
  try{
    let all = q(await sb.from("hp_casts").select("store_key,hp_no,data").eq("cast_id", c.id).eq("gone", false)) || [], isNew = false;
    // 在籍番号：控えの番号、なければ台帳の番号
    const siteNo = k => Number(c.stores && c.stores[k] && c.stores[k].siteNo) || 0;
    const noOf = h => Number(h.hp_no) || siteNo(h.store_key);
    // 📝 12/9：控えがない子（10月より後に入った子など）は、台帳の在籍番号のお店で、控えを新しく作る（SQL 1020）
    if(!all.length){
      all = Object.keys(typeof PROF_STORE_OF !== "undefined" ? PROF_STORE_OF : {}).filter(k => siteNo(k) > 0).map(k => ({ store_key: k, hp_no: String(siteNo(k)), data: {} }));
      if(!all.length){ cfHpWhy = "台帳に公式HPの在籍番号がない"; return false; }
      isNew = true;
    }
    const hs = all.filter(h => noOf(h) > 0 && typeof PROF_STORE_OF !== "undefined" && PROF_STORE_OF[h.store_key]);
    if(!hs.length){ cfHpWhy = "公式HPの在籍番号がない"; return false; }
    // 確認フォームと同じ順（サクラムーン → ほかの店）で、いちばん先のお店
    const so = k => { const s = (typeof stores !== "undefined" && Array.isArray(stores) ? stores : []).find(x => x.key === k); return s && s.sort != null ? s.sort : 999; };
    const h = hs.sort((a, b) => so(a.store_key) - so(b.store_key))[0];
    const r = await hpFn({ action: "cast_fields", store: h.store_key, no: noOf(h) });
    if(!r || !r.ok || !r.fields){ cfHpWhy = "公式HPが読めなかった" + (r && r.error ? "：" + r.error : ""); return false; }
    const f = r.fields, self = cfHtmlText(f.comm1a || f.comm1), mgr = cfHtmlText(f.comm2a || f.comm2);
    if(!self && !mgr){ cfHpWhy = "公式HPの紹介文が空"; return false; }
    const data = Object.assign({}, h.data || {}, { comment: self, mgrComment: mgr, introAt: new Date().toISOString() });
    if(isNew){
      const site = typeof HP_SITE_OF !== "undefined" ? HP_SITE_OF[h.store_key] : "";
      if(site) data.url = `https://www.${site}.com/gal/gal-${noOf(h)}.html`;
      const res = await sb.from("hp_casts").upsert({ store_key: h.store_key, hp_no: String(noOf(h)), name: r.name || nameOf(c), cast_id: c.id, match_how: "manual", gone: false, data, fetched_at: new Date().toISOString() }, { onConflict: "store_key,hp_no" });
      if(res.error){ cfHpWhy = "公式HPの控えを作れなかった" + (/permission|denied/i.test(res.error.message || "") ? "（SQL 1020 がまだ）" : "：" + res.error.message); return false; }
      return true;
    }
    q(await sb.from("hp_casts").update({ data }).eq("cast_id", c.id).eq("store_key", h.store_key));
    return true;
  }catch(e){ cfHpWhy = String((e && e.message) || e); return false; }
}

// ---------- ① 送った記録 ----------
async function cfLogSend(token, via){
  if(!token) return;
  try{
    const l = q(await sb.from("prof_confirm_links").select("sends").eq("token", token).maybeSingle());
    if(!l || !("sends" in l)) return;   // SQL 1019 がまだ
    const sends = (Array.isArray(l.sends) ? l.sends : []).concat([{ at: new Date().toISOString(), by: operatorName() || "", via }]);
    q(await sb.from("prof_confirm_links").update({ sends }).eq("token", token));
  }catch(e){}
}
const CF_VIA = { app: "📲 シフトアプリ", copy: "📋 LINEの文", make: "🔗 URLを作った" };
const cfYmdJ = t => { const d = new Date(new Date(t).getTime() + 9 * 36e5); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
// そのURLの「送った回」：URLを作ったとき＋送った記録（古い順）
//   URLを作ってすぐ（10分以内）に送ったときは、作った回は出さない（同じ回）
function cfEvents(l){
  const s = (Array.isArray(l.sends) ? l.sends : []).filter(e => e && e.at), t0 = new Date(l.created_at).getTime();
  const ev = s.some(e => Math.abs(new Date(e.at).getTime() - t0) <= 6e5) ? s.slice() : [{ at: l.created_at, by: l.created_by || "", via: "make" }].concat(s);
  return ev.sort((a, b) => new Date(a.at) - new Date(b.at));
}
// 答えがどの回のものか（答えた時刻より前の、いちばん新しい回）
function cfEventOf(evs, t){ let e = evs[0]; evs.forEach(x => { if(new Date(x.at) <= new Date(t)) e = x; }); return e; }
const cfRoundKey = e => cfYmdJ(e.at) + "|" + (e.by || "");
const cfRoundLabel = (e, via) => `${cfYmdJ(e.at)} に送った分（${e.by ? esc(e.by) : "送った人の記録なし"}${via ? "・" + via : ""}）`;

// 📨 届いた答え：送った回ごと（12/10 店長：見やすく＝回ごとのカード・数はチップ・名前はチップ／まちがえて送った回は 🗑 で消せる）
let CF_ROUNDS = [];
toggleAnsList = async function(force){
  const box = $("ansListBox");
  if(box.style.display !== "none" && force !== true){ box.style.display = "none"; return; }
  box.style.display = ""; box.innerHTML = "読みこみ中…";
  try{
    const [rows, links] = await Promise.all([
      sb.from("prof_confirm_answers").select("*").order("submitted_at", { ascending: false }).range(0, 4999),
      sb.from("prof_confirm_links").select("*").range(0, 4999),
    ]).then(rs => rs.map(r => q(r) || []));
    const lk = {}; links.forEach(l => { lk[l.token] = l; });
    // 回ごとにまとめる（items：その回に入っているURLと、その回の記録）
    const R = new Map();
    const round = e => { const k = cfRoundKey(e); if(!R.has(k)) R.set(k, { e, k, vias: new Set(), sent: new Set(), ans: [], items: [] }); return R.get(k); };
    links.forEach(l => { if(l.revoked) return; cfEvents(l).forEach(e => { const g = round(e); g.sent.add(l.cast_id); g.vias.add(CF_VIA[e.via] || ""); g.items.push({ token: l.token, e }); }); });
    rows.forEach(a => { const l = lk[a.token]; const e = l ? cfEventOf(cfEvents(l), a.submitted_at) : { at: a.submitted_at, by: "" }; const g = round(e); g.ans.push(a); g.sent.add(a.cast_id); });
    const list = CF_ROUNDS = [...R.values()].filter(g => g.ans.length || g.sent.size).sort((a, b) => new Date(b.e.at) - new Date(a.e.at));
    const line = r => { const c = casts.find(x => x.id === r.cast_id) || {}, n = ANS_SECTIONS.filter(([k]) => ((r.review_state || {})[k] || {}).done).length;
      return `<div class="cfA ${r.reviewed_at ? "ok" : ""}" onclick="openAnswer('${r.cast_id}',${r.id})"><b class="cfAn">${esc(nameOf(c))}</b><span class="cfAt">📨 ${fmtDT(r.submitted_at)}</span><span style="flex:1"></span>
        ${r.reviewed_at ? `<span class="cfChip ok">✅ 照合ずみ ${esc(r.reviewed_by || "")}</span>` : `<span class="cfChip todo">対応 ${n} / ${ANS_SECTIONS.length}　開く ›</span>`}</div>`; };
    const todoAll = rows.filter(r => !r.reviewed_at).length;
    box.innerHTML = `<div class="cfHead">📨 届いた答え ${todoAll ? `<span class="cfChip todo">未照合 ${todoAll}件</span>` : `<span class="cfChip ok">ぜんぶ照合ずみ</span>`}<span class="hint">　送った回ごと・新しい回が上</span></div>`
      + (list.length ? list.map((g, i) => {
        const todo = g.ans.filter(r => !r.reviewed_at), done = g.ans.filter(r => r.reviewed_at);
        const answered = new Set(g.ans.map(r => r.cast_id)), wait = [...g.sent].filter(id => !answered.has(id)).map(id => nameOf(casts.find(x => x.id === id) || {})).filter(Boolean);
        const via = [...g.vias].filter(Boolean).join("・");
        return `<details class="cfR ${todo.length ? "has" : ""}" ${i === 0 || todo.length ? "open" : ""}>
          <summary><span class="cfRd">📅 ${cfYmdJ(g.e.at)}</span><span class="cfRw">${g.e.by ? esc(g.e.by) : "送った人の記録なし"}${via ? "・" + via : ""}</span>
            <span class="cfChips"><span class="cfChip">送った ${g.sent.size}人</span><span class="cfChip">答え ${answered.size}人</span>${done.length ? `<span class="cfChip ok">✅ 照合ずみ ${done.length}</span>` : ""}${todo.length ? `<span class="cfChip todo">未照合 ${todo.length}</span>` : ""}</span>
            ${!g.ans.length && typeof CAN_EDIT !== "undefined" && CAN_EDIT ? `<button type="button" class="cfDel" onclick="event.preventDefault();event.stopPropagation();cfDelRound(${i})">🗑 この回を消す</button>` : ""}</summary>
          ${todo.length ? `<div class="cfSec">📝 まだ照合していない（${todo.length}件）</div>${todo.map(line).join("")}` : ""}
          ${done.length ? `<details class="cfDone"><summary>✅ 照合ずみ ${done.length}件</summary>${done.map(line).join("")}</details>` : ""}
          ${wait.length ? `<div class="cfSec">📭 まだ答えていない子（${wait.length}人）</div><div class="cfWait">${wait.map(n => `<span>${esc(n)}</span>`).join("")}</div>` : ""}
        </details>`; }).join("") : '<div class="hint">まだ答えはありません</div>');
  }catch(e){ box.innerHTML = `<span class="hint">読みこめませんでした：${esc(e.message || e)}</span>`; }
};
// 🗑 まちがえて送った回を消す（答えが来ていない回だけ）：URLを作っただけの回 → そのURLを使えなくする（revoked）／送った記録 → その記録を消す
async function cfDelRound(i){
  const g = CF_ROUNDS[i]; if(!g || g.ans.length) return;
  const names = [...g.sent].map(id => nameOf(casts.find(x => x.id === id) || {})).filter(Boolean);
  if(!confirm(`📅 ${cfYmdJ(g.e.at)} に送った分（${g.e.by || "送った人なし"}）を消しますか？\n${names.join("、")}\n\nURLを作っただけの分は、そのURLが使えなくなります（キャストが開いても答えられません）`)) return;
  try{
    for(const it of g.items){
      const l = q(await sb.from("prof_confirm_links").select("token,sends,created_at").eq("token", it.token).maybeSingle()); if(!l) continue;
      const sends = Array.isArray(l.sends) ? l.sends : [];
      const left = sends.filter(s => !(s && s.at === it.e.at && (s.by || "") === (it.e.by || "")));
      if(left.length !== sends.length && cfEvents(Object.assign({}, l, { sends: left })).length) q(await sb.from("prof_confirm_links").update({ sends: left }).eq("token", it.token));
      else q(await sb.from("prof_confirm_links").update({ revoked: true }).eq("token", it.token));
    }
    toast("🗑 消しました");
  }catch(e){ toast("消せませんでした：" + (e.message || e)); }
  toggleAnsList(true);
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .cfHead{font-weight:900;font-size:15px;margin-bottom:6px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  .cfR{margin-top:8px;border:2px solid #F1E3E7;border-radius:14px;padding:0;background:#fff;overflow:hidden}
  .cfR.has{border-color:#F48FB1}
  .cfR>summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 12px;background:#FFF7FA}
  .cfR>summary::-webkit-details-marker{display:none}
  .cfR>summary::before{content:"▶";font-size:11px;color:#C2185B} .cfR[open]>summary::before{content:"▼"}
  .cfRd{font-size:16px;font-weight:900;color:#C2185B} .cfRw{font-size:13px;font-weight:800;color:#6b5a5f}
  .cfChips{display:flex;gap:4px;flex-wrap:wrap;margin-left:auto}
  .cfChip{display:inline-block;font-size:12px;font-weight:800;border-radius:99px;padding:2px 10px;background:#F1EEF0;color:#5C4B4F;white-space:nowrap}
  .cfChip.ok{background:#E5F6EC;color:#1E7A3C} .cfChip.todo{background:#FFE0EA;color:#C2185B}
  .cfDel{font-family:inherit;font-size:12px;font-weight:800;border:1.5px solid #E5484D;color:#c0392b;background:#fff;border-radius:99px;padding:2px 10px;cursor:pointer}
  .cfSec{font-size:12.5px;font-weight:900;color:#7a4a5a;padding:8px 12px 2px}
  .cfA{display:flex;gap:10px;align-items:center;margin:4px 10px;padding:8px 12px;border:1.5px solid #F8BBD0;border-radius:12px;background:#FFF5F8;cursor:pointer}
  .cfA:hover{background:#FFE8F0} .cfA.ok{border-color:#CDEBD7;background:#F6FBF8}
  .cfAn{font-size:15px} .cfAt{font-size:12.5px;color:#7a6a6f}
  .cfDone{margin:4px 10px} .cfDone>summary{cursor:pointer;font-size:12.5px;font-weight:800;color:#1E7A3C;padding:4px 2px}
  .cfWait{display:flex;flex-wrap:wrap;gap:4px;padding:2px 12px 10px} .cfWait span{font-size:12.5px;font-weight:700;background:#F4F1F2;border-radius:8px;padding:2px 8px;color:#5C4B4F}
</style>`);

// 1人の画面：送った記録と、答えがどの回のものか
if(typeof renderConfirm === "function"){
  const __rcH = renderConfirm;
  renderConfirm = async function(id){
    const r = await __rcH.apply(this, arguments);
    try{
      if(!id) return r;
      const ls = q(await sb.from("prof_confirm_links").select("*").eq("cast_id", id).order("created_at", { ascending: false }).limit(5)) || [];
      if(editingId !== id || !$("e_confirm")) return r;
      const evs = ls.filter(l => !l.revoked).flatMap(l => cfEvents(l)).sort((a, b) => new Date(b.at) - new Date(a.at));
      if(!evs.length) return r;
      const old = document.getElementById("cfSendHist"); if(old) old.remove();
      const ans = $("e_answer");
      ans.insertAdjacentHTML("beforebegin", `<details id="cfSendHist" style="margin-top:8px;font-size:13px"><summary style="cursor:pointer;font-weight:800">🕒 送った記録（${evs.length}回）</summary>
        ${evs.map(e => `<div style="padding:2px 0">・${fmtDT(e.at)}　${e.by ? esc(e.by) : "（送った人の記録なし）"}　${CF_VIA[e.via] || ""}</div>`).join("")}</details>`);
    }catch(e){}
    return r;
  };
}
