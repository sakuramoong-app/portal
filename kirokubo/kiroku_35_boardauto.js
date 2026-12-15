/* ============================================================
   🗺 ボードの自動移動（2026/12/16 店長 ⑦⑧）
   ⑦ 📞 出勤前連絡 の子は、シフトの出勤時刻になったら、出勤前連絡にある場所（待機場所）の「⏳ 待機中」に
   ⑧ 待機中・予約スタート・出勤前連絡 の子は、次の予約まで1時間を切ったら、その予約の場所の「💼 仕事中」に
   ・見え方だけ（データベースは書かない）なので、どのパソコンでも同じに出る
   ・その時刻のあとに内勤さんが手で札を動かした・状態を変えたら、手で動かしたほうが勝ち
   ・待機場所ボーナス（交通費）の自動は、この自動移動では足さない（本当に着いたときだけ。お金はずれないように）
   ============================================================ */
const BA_LIVE = x => (x.bks || []).filter(b => !["done", "cancel", "tobi", "flowed"].includes(b.r.status)).sort((a, b) => a.s - b.s);
const baMs = h => Date.parse(day + "T00:00:00+09:00") + h * 3600000;
const boardStateBase = boardState;   // 自動移動の前の形（kiroku_5_1019 の boardState）
function boardAuto(x){
  if(!x || !x.c || day !== KB.bizDateOf()) return null;
  const st = boardStateBase(x);
  if(!["wait", "start", "precall"].includes(st)) return null;
  const n = nowHour(), man = manualT(x), cd = x.cd || {};
  const nx = BA_LIVE(x).find(b => b.s >= n - 0.02 && b.s - n <= 1);
  if(nx && baMs(nx.s - 1) >= man) return { st: "work", b: nx, why: "soon" };
  const sh = x.shift, s0 = sh && sh.start != null && sh.start !== "" ? Number(sh.start) : NaN;
  if(st === "precall" && cd.standby && isFinite(s0) && n >= s0 && baMs(s0) >= man) return { st: "wait", why: "shift" };
  return null;
}
boardState = function(x){ const a = boardAuto(x); return a ? a.st : boardStateBase(x); };
{ const __bc = boardCol;
  boardCol = function(x, state){
    const a = boardAuto(x);
    if(a && a.why === "soon" && state === "work"){ const ar = a.b.r.area || ""; return STANDBY.find(s => ar.includes(s)) || __bc(x, "wait") || "出張・他エリア"; }
    return __bc(x, state);
  };
}
// 1分ごとの描きなおしは、もとからある（renderTL → renderBoard）
