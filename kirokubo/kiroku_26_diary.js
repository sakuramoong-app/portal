/* ============================================================
   📷 今どこに誰が：その営業日のヘブン（サクラムーン池袋）の写メ日記の本数を、キャストの札に出す（2026/12/5 店長）
   ・札の「📷3」＝全体公開＋マイガール限定＋動画（マウスをのせると内わけ）。サクラに在籍していて0本の子は うすく「📷0」
   ・出勤していない子が上げた日記は、表の下に小さく別枠で出す
   ・データ：kb_heaven_diary（SQL 1015）。ロボットが10分ごとにヘブンを読む（SQL 1017）。この画面は3分ごとに読みなおす
   ・ヘブンの名前 ↔ 台帳：本名（official_name）・仮名（temp_name）・サクラでの名前（stores.sakuramoon.name）。空白なしでくらべる
   ============================================================ */
const DYB = { day: "", rows: [], at: 0, busy: false };
const dybKey = s => String(s || "").normalize("NFKC").replace(/[\s　]/g, "");
async function dybLoad(force){
  if(DYB.busy) return;
  if(!force && DYB.day === day && Date.now() - DYB.at < 3 * 60000) return;
  DYB.busy = true;
  try{
    const out = [];
    for(let from = 0;; from += 1000){
      const r = await sb.from("kb_heaven_diary").select("pd,girl_id,name,kind,posted_at").eq("store_key", "sakuramoon").eq("biz_date", day).order("pd").range(from, from + 999);
      if(r.error) throw r.error;
      out.push(...(r.data || [])); if((r.data || []).length < 1000) break;
    }
    const changed = DYB.day !== day || DYB.rows.length !== out.length;
    DYB.rows = out; DYB.day = day; DYB.at = Date.now();
    if(changed) dybPaint();
  }catch(e){ DYB.rows = []; DYB.day = day; DYB.at = Date.now(); }   // SQL 1015 の前など：出さないだけ
  finally{ DYB.busy = false; }
}
// ヘブンの名前ごとの本数 → 台帳のキャスト
function dybCount(){
  const byName = {};
  DYB.rows.forEach(r => { const k = dybKey(r.name), o = byName[k] || (byName[k] = { name: r.name, gid: r.girl_id || "", open: 0, limit: 0, movie: 0 }); if(o[r.kind] != null) o[r.kind]++; });
  const idx = {};
  (M.casts || []).forEach(c => [c.official_name, c.temp_name, c.stores && c.stores.sakuramoon && c.stores.sakuramoon.name].forEach(n => { const k = dybKey(n); if(k && !idx[k]) idx[k] = c.id; }));
  const byCast = {}, other = [];
  Object.entries(byName).forEach(([k, o]) => { const id = idx[k]; if(id){ const t = byCast[id] || (byCast[id] = { open: 0, limit: 0, movie: 0, name: o.name, gid: o.gid }); t.open += o.open; t.limit += o.limit; t.movie += o.movie; } else other.push(Object.assign({ id: "" }, o)); });
  return { byCast, other };
}
const dybSum = o => o.open + o.limit + o.movie;
const dybTip = o => `写メ日記（ヘブン サクラムーン）：全体公開 ${o.open}・マイガール限定 ${o.limit}・動画 ${o.movie}` + (o.gid ? "\n押すと、ヘブンのこの子の写メ日記が開きます" : "");
// 押すとヘブンのその子の写メ日記（別のタブ）。札を押したときの動き（キャストの枠・ドラッグ）にはしない（button なのでドラッグも始まらない）
const dybUrl = gid => `https://www.cityheaven.net/tokyo/A1305/A130506/sakura_moon/girlid-${encodeURIComponent(gid)}/diary/`;
function dybOpen(ev, gid){ if(ev){ ev.stopPropagation(); ev.preventDefault(); } if(gid) window.open(dybUrl(gid), "_blank", "noopener"); }
const dybTag = (cls, o, text) => o && o.gid
  ? `<button type="button" class="${cls} link" title="${esc(dybTip(o))}" onclick="dybOpen(event,'${esc(o.gid)}')">${text}</button>`
  : `<span class="${cls}" title="${esc(o ? dybTip(o) : "写メ日記（ヘブン サクラムーン）：まだ0本")}">${text}</span>`;
function dybPaint(){
  const el = $("boardGrid"); if(!el || !el.querySelector("table.board")) return;
  el.querySelectorAll(".dyb, .dyb-out").forEach(n => n.remove());
  if(DYB.day !== day) return;
  const { byCast, other } = dybCount(), onBoard = new Set();
  el.querySelectorAll(".chipc[data-cid]").forEach(b => {
    const id = b.dataset.cid; if(!id) return;
    onBoard.add(id);
    const c = (M.casts || []).find(z => z.id === id), o = byCast[id];
    if(!o && !(c && c.stores && c.stores.sakuramoon)) return;   // サクラにいない子は出さない
    const n = o ? dybSum(o) : 0;
    (b.querySelector(".cc-nm") || b).insertAdjacentHTML(b.querySelector(".cc-nm") ? "afterend" : "beforeend", dybTag("dyb" + (n ? "" : " zero"), o, "📷" + n));
  });
  const out = Object.entries(byCast).filter(([id]) => !onBoard.has(id)).map(([id, o]) => { const c = (M.casts || []).find(z => z.id === id); return Object.assign({}, o, { label: c && typeof castLabel === "function" ? castLabel({ c, name: o.name }) : o.name }); })
    .concat(other.map(o => Object.assign({}, o, { label: o.name })))
    .sort((a, b) => dybSum(b) - dybSum(a));
  if(out.length) el.insertAdjacentHTML("beforeend", `<div class="dyb-out"><b>📷 出勤していない子の写メ日記</b>${out.map(o => dybTag("dyb-o", o, `${esc(o.label || o.name)} 📷${dybSum(o)}`)).join("")}</div>`);
}
{ const __rbDy = renderBoard; renderBoard = function(){
  const r = __rbDy.apply(this, arguments);
  try{ dybPaint(); dybLoad(); }catch(e){}
  return r;
}; }
setInterval(() => { try{ dybLoad(true); }catch(e){} }, 3 * 60000);
document.head.insertAdjacentHTML("beforeend", `<style>
  .chipc .dyb{white-space:nowrap;display:inline-block;margin-left:4px;padding:0 5px;border-radius:99px;background:#FFE1EC;color:#B2456B;font-size:11px;font-weight:900;line-height:16px;vertical-align:1px}
  .chipc .dyb.zero{background:transparent;color:#bbb;font-weight:700}
  .dyb-out{margin:6px 2px 2px;font-size:11.5px;color:#8a7a80;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center}
  .dyb-out b{font-size:11.5px;color:#8a7a80}
  .dyb-o{background:#F6F0F3;border-radius:99px;padding:1px 8px;border:0;font:inherit;color:inherit}
  .dyb.link,.dyb-o.link{cursor:pointer;border:0;font-family:inherit} .dyb.link:hover,.dyb-o.link:hover{text-decoration:underline;background:#FFC9DC}
</style>`);
