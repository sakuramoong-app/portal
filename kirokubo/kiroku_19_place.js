/* ============================================================
   📍 場所の欄をわかりやすく（2026/12/2 店長「出張の行き先はエリア？最寄り駅？自宅の住所はホテル名の欄でいいの？あいまいで迷う」）
   ・出張の行き先 ＝ 行く先の「市区町村・駅」（例：横浜駅・川崎市）… 交通費とキャストへの案内に使う
   ・右の欄 ＝ ラブホ・ビジホなら「ホテル名 部屋番号」／自宅なら「住所（建物名・部屋番号まで）」
   ・種類をえらぶと、見出しと薄い字（例）がその形に変わる
   ============================================================ */
function placeHint(){
  const kind = ($("f_place") || {}).value || "", ad = $("f_address"), tr = $("f_trip");
  const lb = ad && ad.closest(".f") ? ad.closest(".f").querySelector("label") : null;
  const T = { love: ["🏨 ラブホのホテル名（部屋番号）", "例：ホテル〇〇 302"], biz: ["🏢 ビジホのホテル名（部屋番号）", "例：東横イン池袋 1105"],
              home: ["🏠 自宅の住所（建物名・部屋番号まで）", "例：渋谷区笹塚1-55-6 トーシンビル 203"], "": ["ホテル・自宅（部屋番号）", "先に左で種類をえらぶ"] };
  const t = T[kind] || T[""];
  if(lb){ let s = lb.querySelector(".plHint"); if(!s){ lb.childNodes.forEach(n => { if(n.nodeType === 3) n.textContent = ""; }); s = document.createElement("span"); s.className = "plHint"; lb.prepend(s); } s.textContent = t[0]; }
  if(ad) ad.placeholder = t[1];
  if(tr) tr.placeholder = "出張の行き先：市区町村か駅（例：横浜駅・川崎市）";
}
{ const __ofPl = openForm; openForm = function(){ const r = __ofPl.apply(this, arguments); try{ placeHint(); }catch(e){} return r; }; }
document.addEventListener("change", e => { if(e.target && (e.target.id === "f_place" || e.target.id === "f_area")) try{ placeHint(); }catch(_e){} }, true);
setTimeout(() => { try{ placeHint(); }catch(e){} }, 500);
