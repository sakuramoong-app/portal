/* 🏷 割引の理由：よく使うものをボタンで（2026/12/16 店長）
   ・この180日の予約から「割引の理由」を数えて、「▼ よく使う割引」を押すと多い順にずらっと出る（12/16 店長：ボタンは幅をとるので）
   ・押すと 理由＋その理由でいちばん多い金額 が入る（金額はあとで変えてよい）
   ・12/17：自分で足した・直したものもまぜて、使った回数の多い順 */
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
  b.textContent = x.note + (x.amount ? "　−" + x.amount.toLocaleString() : "") + (wide ? (x.n ? "（" + x.n + "回）" : "") + (x.mine && !x.n ? "　⭐" : "") : "");
  b.title = x.n + "回つかった"; b.onclick = () => { dqPick(x); const h = $("dqHist"); if(h) h.style.display = "none"; const hb = $("dqHistBtn"); if(hb) hb.textContent = hb.textContent.replace("▲", "▼"); };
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
  const hb = document.createElement("button"); hb.type = "button"; hb.className = "dqBtn"; hb.id = "dqHistBtn"; hb.textContent = "▼ よく使う割引（" + list.length + "）";
  const hist = document.createElement("div"); hist.id = "dqHist"; list.forEach(x => hist.appendChild(dqBtn(x, true)));
  hb.onclick = () => { const op = hist.style.display !== "block"; hist.style.display = op ? "block" : "none"; hb.textContent = (op ? "▲" : "▼") + " よく使う割引（" + list.length + "）"; };
  box.appendChild(hb); box.appendChild(hist);
}
{ const __ofDQ = openForm; openForm = function(){ const r = __ofDQ.apply(this, arguments); try{ dqPaint(); }catch(e){} return r; }; }

/* ✏ よく使う割引を 追加・編集・削除（2026/12/17 店長）
   ・kb_settings 'disc_quick' = { items:[{note,amount}]（自分で入れたもの・上に出る）, hide:[理由]（一覧から消したもの） }
   ・予約から数えた分は、消すと hide に入って出なくなる。編集すると items に入って、もとの理由は hide に */
let DQ_SET = null;
async function dqSetLoad(){
  if(DQ_SET) return DQ_SET;
  try{ const r = await sb.from("kb_settings").select("value").eq("key", "disc_quick").maybeSingle(); DQ_SET = (r && r.data && r.data.value) || null; }catch(e){}
  DQ_SET = Object.assign({ items: [], hide: [] }, DQ_SET || {});
  return DQ_SET;
}
function dqMerge(counted, set){
  const cnt = s => (counted.find(c => c.note === s) || {}).n || 0;   // 12/17 店長：自分で入れたものも、使った回数で並べる（名前を直したものは、もとの名前の回数も）
  const items = (set.items || []).filter(x => x && String(x.note || "").trim()).map(x => { const note = String(x.note).trim(); return { note, amount: Number(x.amount) || 0, from: x.from || "", n: cnt(note) + (x.from && x.from !== note ? cnt(x.from) : 0), mine: true }; });
  const skip = new Set([...(set.hide || []), ...items.map(x => x.note)]);
  return items.concat(counted.filter(c => !skip.has(c.note))).sort((a, b) => b.n - a.n || a.note.localeCompare(b.note, "ja"));
}
async function dqSetSave(set){
  DQ_SET = set;
  try{ const r = await sb.from("kb_settings").upsert({ key: "disc_quick", value: set, note: "🏷 よく使う割引（受付の割引の理由 ▼）" }); if(r && r.error) throw r.error; }
  catch(e){ alert("保存できませんでした：" + (e.message || e)); return false; }
  return true;
}
{ const __dqLoad0 = dqLoad;
  dqLoad = async function(){ const L = await __dqLoad0.apply(this, arguments); return dqMerge(L, await dqSetLoad()); }; }
function dqEditOpen(){
  const hist = $("dqHist"); if(!hist) return;
  const set = DQ_SET || { items: [], hide: [] };
  dqLoad().then(list => {
    hist.innerHTML = '<div style="font-size:12px;color:#666;margin:2px 0 4px">✏ 理由・金額を直す／🗑 で一覧から消す（予約の記録は消えません）</div>';
    const rowsBox = document.createElement("div"); hist.appendChild(rowsBox);
    const addRow = (x) => {
      const d = document.createElement("div"); d.className = "dqEd"; d.style.cssText = "display:flex;gap:4px;margin:2px 0;align-items:center";
      d.dataset.orig = x ? x.note : ""; d.dataset.from = x && x.from ? x.from : "";
      d.innerHTML = '<input class="dqN" placeholder="理由" style="flex:1;min-width:0;font-size:13px"><input class="dqA" type="number" placeholder="金額" style="width:80px;font-size:13px"><button type="button" class="dqDel" title="一覧から消す">🗑</button>';
      d.querySelector(".dqN").value = x ? x.note : ""; d.querySelector(".dqA").value = x && x.amount ? x.amount : "";
      d.querySelector(".dqDel").onclick = () => { d.dataset.del = "1"; d.style.display = "none"; };
      rowsBox.appendChild(d);
    };
    list.forEach(addRow);
    const bar = document.createElement("div"); bar.style.cssText = "display:flex;gap:6px;margin-top:6px";
    bar.innerHTML = '<button type="button" class="dqBtn" id="dqAdd">＋ 追加</button><button type="button" class="dqBtn" id="dqSave" style="background:#e8f5e9">💾 保存</button><button type="button" class="dqBtn" id="dqCancel">やめる</button>';
    hist.appendChild(bar);
    $("dqAdd").onclick = () => { addRow(null); const ns = rowsBox.querySelectorAll(".dqN"); ns[ns.length - 1].focus(); };
    $("dqCancel").onclick = () => dqPaint(true);
    $("dqSave").onclick = async () => {
      const items = [], hide = new Set(set.hide || []), seen = new Set();
      rowsBox.querySelectorAll(".dqEd").forEach(d => {
        const note = d.querySelector(".dqN").value.trim(), amount = Number(d.querySelector(".dqA").value) || 0, orig = d.dataset.orig;
        if(d.dataset.del === "1"){ if(orig) hide.add(orig); return; }
        if(!note || seen.has(note)) { if(orig && !note) hide.add(orig); return; }
        seen.add(note); hide.delete(note);
        if(orig && orig !== note) hide.add(orig);
        const from = d.dataset.from || (orig && orig !== note ? orig : "");
        items.push(from && from !== note ? { note, amount, from } : { note, amount });
      });
      if(await dqSetSave({ items, hide: [...hide] })) dqPaint(true);
    };
  });
}
{ const __dqPaint0 = dqPaint;
  dqPaint = async function(open){
    await __dqPaint0.apply(this, arguments);
    const box = $("dqBox"); if(!box) return;
    if(box.style.display === "none"){   // まだ1つもない：追加だけできる
      box.style.display = ""; box.innerHTML = '<button type="button" class="dqBtn" id="dqHistBtn">▼ よく使う割引（0）</button><div id="dqHist"></div>';
    }
    const hist = $("dqHist"), hb = $("dqHistBtn"); if(!hist || !hb) return;
    const eb = document.createElement("button"); eb.type = "button"; eb.className = "dqBtn"; eb.id = "dqEditBtn"; eb.textContent = "✏ 追加・編集・削除";
    eb.style.cssText = "display:block;width:100%;text-align:center;margin:4px 0 2px;background:#f3f3f3";
    eb.onclick = dqEditOpen; hist.appendChild(eb);
    if(!hb.onclick){ hb.onclick = () => { const op = hist.style.display !== "block"; hist.style.display = op ? "block" : "none"; hb.textContent = hb.textContent.replace(/^[▼▲]/, op ? "▲" : "▼"); }; }
    if(open === true){ hist.style.display = "block"; hb.textContent = hb.textContent.replace(/^▼/, "▲"); }
  };
}
