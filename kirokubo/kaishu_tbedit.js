/* ============================================================
   🚃 回収明細の「交通費・プラス」✅ → キャッシュフローに入れる中身を、その場で入れる・あとで直す（2026/12/25 店長）
   ・前は ✅ で「精算した日＋名前＋交通費」の1行が自動で入っていた → 領収書の日付・収支内容がちがっていた
   ・今は ✅ すると小窓：キャストは ✅ した子で決まり。領収書の日付（数字）・枚数・1枚の金額・収支内容・購入先 → 枚数ぶんの行に
   ・✏️ で、入っている行を出して直せる（同じ日・同じ金額は「3枚」でまとめて出る）。直すとキャッシュフローもそのまま
   ・✅ をはずすと、今までどおり消える。印（ref）は tb:日:キャスト（2行目からは #2, #3 …）
   ============================================================ */
const TBE = { R: {} };
const tbRef = (cid, day) => `tb:${day}:${cid}`;
async function tbRows(ref){
  const a = q(await sb.from("kb_cash_ledger").select("*").eq("ref", ref)) || [];
  let b = []; try{ b = q(await sb.from("kb_cash_ledger").select("*").like("ref", ref + "#%")) || []; }catch(e){}
  return [...a, ...b].filter(x => x && (!x.book || x.book === "cf")).sort((x, y) => (x.id || 0) - (y.id || 0));
}
async function tbDelAll(ref){
  q(await sb.from("kb_cash_ledger").delete().eq("ref", ref));
  try{ q(await sb.from("kb_cash_ledger").delete().like("ref", ref + "#%")); }catch(e){}
}
cfTbSync = async function(cid, day, on, r){
  const ref = tbRef(cid, day);
  try{
    if(!on){ await tbDelAll(ref); toast("💰 キャッシュフローの交通費も消しました"); return; }
    const amt = r ? Number(tbOf(r).v) || 0 : 0;
    if(!(amt > 0)) return;
    if(r) TBE.R[day + "|" + cid] = r;
    await tbEditOpen(cid, day, r, true);
  }catch(e){ toast("💰 キャッシュフローに入れられませんでした：" + (e.message || e)); }
};
function tbClose(){ const b = document.getElementById("tbeBg"); if(b) b.remove(); }
async function tbEditOpen(cid, day, r, fromCheck){
  r = r || TBE.R[day + "|" + cid];
  const amt = r ? Number(tbOf(r).v) || 0 : 0, ref = tbRef(cid, day), nm = names[cid] || cid;
  let have = [];
  try{ have = await tbRows(ref); }catch(e){ toast("キャッシュフローが読めませんでした：" + (e.message || e)); return; }
  if(fromCheck && have.length) return;   // もう入っている（✓ をつけなおしたなど）→ 2回入れない
  const labs = [...new Set((Array.isArray(r && r.cd && r.cd.plus_items) ? r.cd.plus_items : []).filter(x => Number(x.amount) > 0).map(x => String(x.label || "").trim()).filter(Boolean))];
  const g = have.length ? CFE.group(have, nm, day) : { memo: labs.join("・") || "交通費", shop: "", lines: [{ n: 1, a: amt }] };
  const o = { p: "tbe", fixed: true, cid, castName: nm, memo: g.memo, shop: g.shop, lines: g.lines, want: amt, quick: ["交通費", "タクシー", "チャージ", "定期", "駐車場代"],
    shops: ["JR", "東京メトロ", "都営", "日本交通(株)"] };
  tbClose();
  const bg = document.createElement("div"); bg.id = "tbeBg";
  bg.style.cssText = "position:fixed;inset:0;z-index:1300;background:rgba(40,20,30,.55);display:flex;align-items:flex-start;justify-content:center;padding:40px 16px;overflow:auto";
  bg.innerHTML = `<div style="width:100%;max-width:640px;background:#fff;border-radius:18px;padding:16px 18px">
    <div style="display:flex;align-items:center;gap:8px"><b style="font-size:16px;color:#e5638c">💰 キャッシュフローに入れる交通費・プラス（${esc(nm)}・${md(day)}の精算 ${num(amt)}円）</b><span style="flex:1"></span>
      <button type="button" class="btn btn-ghost btn-sm" onclick="tbClose()">とじる</button></div>
    ${have.length ? `<div class="leg" style="margin:6px 0">今キャッシュフローに入っている ${have.length}行です。直して「💾 保存」で、キャッシュフローもこのとおりになります</div>` : `<div class="leg" style="margin:6px 0">領収書を見て、日付・枚数・金額・収支内容を入れてください。保存すると、キャッシュフローに枚数ぶんの「出た」が入ります</div>`}
    <style>#tbeBg .frm{display:grid;grid-template-columns:90px 1fr;gap:8px 10px;align-items:center}#tbeBg .frm input{font-family:inherit;font-size:15px;padding:5px 8px;border:1.5px solid #E0CCD3;border-radius:10px;box-sizing:border-box}#tbeBg .frm label.k{font-weight:800;font-size:13px;color:#7a4a5a}#tbeBg .qk{display:flex;gap:5px;flex-wrap:wrap;margin-top:4px}#tbeBg .qk button{font-family:inherit;font-size:12px;font-weight:800;border:1.5px solid #FFC2D1;background:#fff;color:#B0124F;border-radius:99px;padding:2px 10px;cursor:pointer}</style>
    ${CFE.formHtml(o)}
    <div style="display:flex;gap:8px;margin-top:12px"><button type="button" class="btn btn-primary" onclick="tbEditSave('${esc(cid)}','${day}')">💾 保存（キャッシュフローに入れる）</button>
      <button type="button" class="btn btn-ghost" onclick="tbClose()">${have.length ? "やめる" : "あとで入れる"}</button></div>
    ${have.length ? "" : `<div class="leg" style="margin-top:6px">「あとで入れる」：✅ はついたまま、キャッシュフローにはまだ入りません。あとで「✏️ キャッシュフローの中身」から入れてください</div>`}</div>`;
  document.body.appendChild(bg);
  TBE.o = o; TBE.have = have; CFE.mount(o);
}
async function tbEditSave(cid, day){
  const o = TBE.o, x = CFE.read(o); if(!x.ok){ toast(x.why); return; }
  if(o.want && x.total !== o.want && !confirm(`合計 ${num(x.total)}円 は、交通費・プラス ${num(o.want)}円 と合いません。\nこのまま入れますか？`)) return;
  const ref = tbRef(cid, day), by = KB.operatorName(), d = (TBE.have[0] && TBE.have[0].d) || KB.bizDateOf();
  try{
    await tbDelAll(ref);
    q(await sb.from("kb_cash_ledger").insert(x.rows.map((r, i) => ({ book: "cf", d, kind: "out", memo: r.memo, shop: r.shop, amount: r.amount, ref: i ? ref + "#" + (i + 1) : ref, created_by: by }))));
  }catch(e){ toast("保存できませんでした：" + (e.message || e)); return; }
  tbClose();
  toast(`💰 キャッシュフローに ${x.rows.length}行（${num(x.total)}円）入れました`);
}
// 「🚃 交通費・プラス」の横に ✏️（✅ したあと）
{ const __xl = extraList; extraList = function(r){
  const a = __xl.apply(this, arguments);
  try{
    const it = a.find(x => x.key === "tb");
    if(it && doneItems(r).includes("tb")){ TBE.R[r.day + "|" + r.id] = r; it.html += ` <button type="button" class="btn btn-ghost btn-sm" style="padding:1px 8px" onclick="event.preventDefault();event.stopPropagation();tbEditOpen('${r.id}','${r.day}')">✏️ キャッシュフローの中身</button>`; }
  }catch(e){}
  return a;
}; }
