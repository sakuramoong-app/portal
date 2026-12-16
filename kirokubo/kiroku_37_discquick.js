/* 🏷 割引の理由：よく使うものをボタンで（2026/12/16 店長）
   ・この180日の予約から「割引の理由」を数えて、多い順に8つまでボタンに
   ・押すと 理由＋その理由でいちばん多い金額 が入る（金額はあとで変えてよい）
   ・「📋 履歴」で全部の一覧（回数つき）も出せる */
let DQ_LIST = null;
function dqCount(rows){
  const m = {};
  (rows || []).forEach(r => {
    const t = String(r.discount_note || "").trim(); const a = Number(r.discount) || 0;
    if(!t) return;
    const o = m[t] = m[t] || { note: t, n: 0, amt: {} };
    o.n++; if(a > 0) o.amt[a] = (o.amt[a] || 0) + 1;
  });
  return Object.values(m).map(o => {
    const best = Object.entries(o.amt).sort((a, b) => b[1] - a[1] || Number(b[0]) - Number(a[0]))[0];
    return { note: o.note, n: o.n, amount: best ? Number(best[0]) : 0 };
  }).sort((a, b) => b.n - a.n || a.note.localeCompare(b.note, "ja"));
}
async function dqLoad(){
  if(DQ_LIST) return DQ_LIST;
  const from = new Date(Date.now() - 180 * 864e5).toISOString().slice(0, 10), all = [];
  try{
    for(let i = 0; i < 20; i++){
      const r = await sb.from("kb_reservations").select("discount,discount_note").gte("biz_date", from).eq("deleted", false).not("discount_note", "is", null).neq("discount_note", "").order("id").range(i * 1000, i * 1000 + 999);
      const d = (r && r.data) || []; all.push(...d); if(d.length < 1000) break;
    }
  }catch(e){}
  DQ_LIST = dqCount(all);
  return DQ_LIST;
}
function dqPick(x){
  $("f_discnote").value = x.note;
  if(x.amount > 0) $("f_discount").value = x.amount;
  if(typeof recalc === "function") recalc();
}
function dqBtn(x, wide){
  const b = document.createElement("button"); b.type = "button"; b.className = "dqBtn";
  b.textContent = x.note + (x.amount ? "　−" + x.amount.toLocaleString() : "") + (wide ? "（" + x.n + "回）" : "");
  b.title = x.n + "回つかった"; b.onclick = () => { dqPick(x); const h = $("dqHist"); if(h) h.style.display = "none"; };
  return b;
}
async function dqPaint(){
  const note = $("f_discnote"); if(!note) return;
  let box = $("dqBox");
  if(!box){
    box = document.createElement("div"); box.id = "dqBox";
    const row = note.closest("div[style*='flex']") || note.parentElement; row.after(box);
    if(!$("dqCss")){ const s = document.createElement("style"); s.id = "dqCss";
      s.textContent = "#dqBox{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;align-items:center}#dqBox .dqBtn,#dqHist .dqBtn{font-size:12px;padding:2px 8px;border:1px solid #c9b;border-radius:12px;background:#fff7fb;cursor:pointer}#dqHist{display:none;width:100%;max-height:220px;overflow:auto;border:1px solid #ddd;border-radius:6px;padding:4px;background:#fff}#dqHist .dqBtn{display:block;width:100%;text-align:left;margin:2px 0;border-radius:4px}";
      document.head.appendChild(s); }
  }
  const list = await dqLoad();
  box.innerHTML = "";
  if(!list.length){ box.style.display = "none"; return; }
  box.style.display = "";
  const lab = document.createElement("span"); lab.textContent = "よく使う："; lab.style.fontSize = "12px"; lab.style.color = "#888"; box.appendChild(lab);
  list.slice(0, 8).forEach(x => box.appendChild(dqBtn(x)));
  const hb = document.createElement("button"); hb.type = "button"; hb.className = "dqBtn"; hb.id = "dqHistBtn"; hb.textContent = "📋 履歴（" + list.length + "）";
  const hist = document.createElement("div"); hist.id = "dqHist"; list.forEach(x => hist.appendChild(dqBtn(x, true)));
  hb.onclick = () => { hist.style.display = hist.style.display === "block" ? "none" : "block"; };
  box.appendChild(hb); box.appendChild(hist);
}
{ const __ofDQ = openForm; openForm = function(){ const r = __ofDQ.apply(this, arguments); try{ dqPaint(); }catch(e){} return r; }; }
