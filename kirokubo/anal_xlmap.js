/* ============================================================
   🗂 分析：Excelの名前をキャスト対応表（kb_cast_map・SQL 1083）でそろえる（2026/12/22 店長 OK。プレビューで答え合わせしてから本番に入れた）
   ・表にない名前は「〇〇（未確認）」として別に数える（勝手にまとめない）
   ・台帳にいない子はキャスト別の表・ランキングに出さない（お店全体の数字には入れる）
   ・基本料金なしの行（キャンセル料・カード清算済など）の 暫定＋雑費 もお店の店落ちに入れる（kb_anal.js の addHist）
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
