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

// 📨 届いた答え：送った回ごと
toggleAnsList = async function(){
  const box = $("ansListBox");
  if(box.style.display !== "none"){ box.style.display = "none"; return; }
  box.style.display = ""; box.innerHTML = "読みこみ中…";
  try{
    const [rows, links] = await Promise.all([
      sb.from("prof_confirm_answers").select("*").order("submitted_at", { ascending: false }).range(0, 4999),
      sb.from("prof_confirm_links").select("*").range(0, 4999),
    ]).then(rs => rs.map(r => q(r) || []));
    const lk = {}; links.forEach(l => { lk[l.token] = l; });
    // 回ごとにまとめる
    const R = new Map();
    const round = e => { const k = cfRoundKey(e); if(!R.has(k)) R.set(k, { e, k, vias: new Set(), sent: new Set(), ans: [] }); return R.get(k); };
    links.forEach(l => { if(l.revoked) return; cfEvents(l).forEach(e => { const g = round(e); g.sent.add(l.cast_id); g.vias.add(CF_VIA[e.via] || ""); }); });
    rows.forEach(a => { const l = lk[a.token]; const e = l ? cfEventOf(cfEvents(l), a.submitted_at) : { at: a.submitted_at, by: "" }; const g = round(e); g.ans.push(a); g.sent.add(a.cast_id); });
    const list = [...R.values()].filter(g => g.ans.length || g.sent.size).sort((a, b) => new Date(b.e.at) - new Date(a.e.at));
    const line = r => { const c = casts.find(x => x.id === r.cast_id) || {}, n = ANS_SECTIONS.filter(([k]) => ((r.review_state || {})[k] || {}).done).length;
      return `<div class="ansRow" onclick="openAnswer('${r.cast_id}',${r.id})"><b>${esc(nameOf(c))}</b><span class="hint">📨 ${fmtDT(r.submitted_at)}</span><span style="flex:1"></span>
        ${r.reviewed_at ? `<span class="hint">✅ 照合ずみ（${esc(r.reviewed_by || "")} ${fmtDT(r.reviewed_at)}）</span>` : `<span class="ansProg">対応 ${n} / ${ANS_SECTIONS.length}</span>`}</div>`; };
    const todoAll = rows.filter(r => !r.reviewed_at).length;
    box.innerHTML = `<div style="font-weight:800;margin-bottom:4px">📨 届いた答え（未照合 ${todoAll}件）<span class="hint" style="font-weight:600">　送った回ごと・新しい回が上</span></div>`
      + (list.length ? list.map((g, i) => {
        const todo = g.ans.filter(r => !r.reviewed_at), done = g.ans.filter(r => r.reviewed_at);
        const answered = new Set(g.ans.map(r => r.cast_id)), wait = [...g.sent].filter(id => !answered.has(id)).map(id => nameOf(casts.find(x => x.id === id) || {})).filter(Boolean);
        return `<details class="cfRound" ${i === 0 || todo.length ? "open" : ""} style="margin-top:6px;border:1.5px solid #F1E3E7;border-radius:10px;padding:6px 10px">
          <summary style="cursor:pointer;font-weight:800">📅 ${cfRoundLabel(g.e, [...g.vias].filter(Boolean).join("・"))}
            <span class="hint" style="font-weight:600">　送った ${g.sent.size}人・答え ${answered.size}人・✅ 照合ずみ ${done.length}件${todo.length ? `・<b style="color:#E5638C">未照合 ${todo.length}件</b>` : ""}</span></summary>
          ${todo.map(line).join("")}
          ${done.length ? `<details style="margin-top:4px"><summary class="hint" style="cursor:pointer">✅ 照合ずみ ${done.length}件</summary>${done.map(line).join("")}</details>` : ""}
          ${wait.length ? `<div class="hint" style="margin-top:4px">📭 まだ答えていない子（${wait.length}人）：${wait.map(esc).join("、")}</div>` : ""}
        </details>`; }).join("") : '<div class="hint">まだ答えはありません</div>');
  }catch(e){ box.innerHTML = `<span class="hint">読みこめませんでした：${esc(e.message || e)}</span>`; }
};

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
