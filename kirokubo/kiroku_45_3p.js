/* ============================================================
   👥 3Pの相性（2026/12/25 店長）：キャストどうしの組み合わせ ✖ NG／○ 可／◎ おすすめ（kb_cast_pairs・SQL 1098）
   ・受付の「一緒に行くキャスト」：NG の相手は選べない（グレー）。◎ は名前の前に ◎
   ・「🙆 キャストに確認したので今回は受ける」を押すと、この受付だけ NG の相手も選べる → 予約のメモに残る
   ・SQL 1098 をまだ実行していないときは、今までどおり（何も変わらない）
   ============================================================ */
const P3 = { ok: false, rows: [] };
const p3Key = (a, b) => a < b ? a + "|" + b : b + "|" + a;
function p3Level(a, b){ if(!a || !b || a === b) return ""; const r = P3.rows.find(x => x.cast_a + "|" + x.cast_b === p3Key(a, b)); return r ? r.level : ""; }
function p3Row(a, b){ return P3.rows.find(x => x.cast_a + "|" + x.cast_b === p3Key(a, b)) || null; }
async function p3Load(){
  try{
    const { data, error } = await sb.from("kb_cast_pairs").select("*").range(0, 4999);
    if(error) throw error;
    P3.rows = data || []; P3.ok = true;
  }catch(e){ P3.ok = false; P3.rows = []; }
}
// この受付で選んでいる子（上の子＋一緒に行く子）の中の NG の組み合わせ
function p3NgPairs(){
  const ms = typeof partyMembers === "function" ? partyMembers() : [], out = [];
  for(let i = 0; i < ms.length; i++) for(let j = i + 1; j < ms.length; j++) if(p3Level(ms[i], ms[j]) === "ng") out.push([ms[i], ms[j]]);
  return out;
}
function p3Paint(){
  if(!P3.ok || typeof party === "undefined" || party.kind !== "cast" || (typeof editing !== "undefined" && editing)) return;
  const box = $("partyCasts"); if(!box) return;
  const main = $("f_cast") ? $("f_cast").value : "";
  box.querySelectorAll(".pcast").forEach(sel => {
    const i = Number(sel.dataset.i), others = [main, ...party.casts.filter((c, k) => k !== i)].filter(Boolean);
    [...sel.options].forEach(o => {
      if(!o.value) return;
      if(o.dataset.p3t == null) o.dataset.p3t = o.textContent;
      const lv = others.map(c => p3Level(c, o.value)), ng = lv.includes("ng");
      o.disabled = ng && !party.ngOk;
      o.textContent = (ng ? "✖NG " : lv.includes("best") ? "◎ " : lv.includes("ok") ? "○ " : "") + o.dataset.p3t;
    });
  });
  box.querySelectorAll(".p3note").forEach(n => n.remove());
  const ngWithMain = main ? P3.rows.filter(r => r.level === "ng" && (r.cast_a === main || r.cast_b === main)) : [];
  const best = main ? P3.rows.filter(r => r.level === "best" && (r.cast_a === main || r.cast_b === main)) : [];
  const other = r => r.cast_a === main ? r.cast_b : r.cast_a;
  const cur = p3NgPairs();
  let h = "";
  if(best.length) h += `<div>◎ ${esc(castName(main))}のおすすめの相手：${best.map(r => `<b>${esc(castName(other(r)))}</b>${r.memo ? "（" + esc(r.memo) + "）" : ""}`).join("・")}</div>`;
  if(ngWithMain.length) h += `<div style="color:#c0392b">✖ ${esc(castName(main))}と 3P NG：${ngWithMain.map(r => esc(castName(other(r))) + (r.memo ? "（" + esc(r.memo) + "）" : "")).join("・")}${party.ngOk ? "" : "（選べません）"}</div>`;
  if(cur.length && !party.ngOk) h += `<div style="color:#c0392b;font-weight:800">⚠️ NG の組み合わせになっています：${cur.map(p => p.map(castName).join("×")).join("・")}</div>`;
  if(ngWithMain.length || cur.length || party.casts.some(c => c && P3.rows.some(r => r.level === "ng" && (r.cast_a === c || r.cast_b === c))))
    h += party.ngOk ? `<div style="color:#b9770e;font-weight:800">🙆 キャストに確認したので今回は受ける（NG の相手も選べます。予約のメモに残ります）　<button type="button" class="btn btn-ghost btn-sm" onclick="p3Unlock(false)">もとにもどす</button></div>`
      : `<button type="button" class="btn btn-ghost btn-sm" style="margin-top:4px" onclick="p3Unlock(true)">🙆 キャストに確認したので今回は受ける（NG の相手も選べるようにする）</button>`;
  if(h) box.insertAdjacentHTML("beforeend", `<div class="p3note" style="font-size:12.5px;margin-top:6px;line-height:1.6">${h}</div>`);
}
function p3Unlock(on){
  if(on && !confirm("3P NG の組み合わせを、今回だけ受けます。\n\nキャスト本人に確認しましたか？\n（予約のメモに「キャストに確認したので今回は受ける」と残ります）")) return;
  party.ngOk = !!on;
  if(!on) party.casts = party.casts.map((c, i) => [($("f_cast") || {}).value, ...party.casts.filter((x, k) => k !== i)].some(o => p3Level(o, c) === "ng") ? "" : c);
  paintParty(); try{ recalc(); }catch(e){}
}
{ const __pp45 = paintParty; paintParty = function(){ const r = __pp45.apply(this, arguments); try{ p3Paint(); }catch(e){} return r; }; }
// 保存するとき：NG の組み合わせは止める（🙆 を押したときだけ通して、メモに残す）
{ const __pe45 = partyExtraRows; partyExtraRows = function(row){
  if(P3.ok && !(typeof editing !== "undefined" && editing) && party.kind === "cast"){
    const ng = p3NgPairs();
    if(ng.length){
      const names = ng.map(p => p.map(castName).join("×")).join("・");
      if(!party.ngOk) throw new Error(`👥 ${names} は 3P NG の組み合わせです。\nキャストに確認して受けるときは「🙆 キャストに確認したので今回は受ける」を押してください`);
      row.memo_log = [...(row.memo_log || []), { at: new Date().toISOString(), by: KB.operatorName(), text: `🙆 3P NG の組み合わせ（${names}）→ キャストに確認したので今回は受ける` }];
    }
  }
  return __pe45.apply(this, arguments);
}; }
// 上のキャストを変えたときも、選べる相手を出しなおす
document.addEventListener("change", e => { if(e.target && e.target.id === "f_cast" && typeof party !== "undefined" && party.kind === "cast"){ try{ p3Paint(); }catch(_){} } });
p3Load();
