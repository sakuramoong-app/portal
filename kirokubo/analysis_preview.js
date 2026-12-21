/* ============================================================
   🧪 分析のプレビュー（analysis_preview.html だけで使う・2026/12/22）
   本番の analysis.html は変えずに、Excelの名前をキャスト対応表（kb_cast_map・SQL 1083）でそろえてためす。
   ・表にない名前は「〇〇（未確認）」として別に数える（勝手にまとめない）
   ・台帳にいない子はキャスト別の表・ランキングに出さない（お店全体の数字には入れる。店長 12/22）
   OK が出たら analysis.html に入れて、このファイルは消す
   ============================================================ */
const PVA = { map: null };
const pvaLoad0 = load;
load = async function(){
  const [rows, cs] = await Promise.all([
    fetchAll("kb_cast_map", "xl_name,cast_id,agg_name,state,in_cast", "xl_name").catch(() => []),
    fetchAll("master_casts", "id,official_name,temp_name,shift_name", "id"),
  ]);
  PVA.map = KBA.castMap(rows, cs);
  const add0 = KBA.addHist;
  KBA.addHist = (M, r, s, c, a) => add0(M, r, s, c, a, PVA.map);
  try{ return await pvaLoad0(); } finally { KBA.addHist = add0; }
};
if(!EMBED){
  const g = document.getElementById("gate");
  if(g) g.insertAdjacentHTML("beforebegin", `<div style="background:#fff3cd;border:2px dashed #e0a800;color:#6b4e00;border-radius:10px;padding:8px 12px;margin:8px 0;font-weight:700">🧪 プレビュー（ためし）です。本番の分析ページではありません。キャストの名前を対応表でそろえています。</div>`);
}
