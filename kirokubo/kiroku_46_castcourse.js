/* ⭐ キャスト専用のコース（2026/12/27 店長：ニーア（前：らぱんくん）を指名したときだけ、専用のコースを出す）
   ・kb_settings の cast_courses ＝ { お店: { コース名: キャストID } }（SQL 1100）
   ・受付のコースの選択：選んでいるキャストの専用コースは いちばん上（⭐）。ほかの子の専用コースは出さない
   ・「✏️ コース・料金を直す」は今までどおり全部出す（ここではしぼらない） */
const CC_OWN = (store, course) => (((M.set || {}).cast_courses || {})[store] || {})[course] || "";
function ccOk(p, castId){ const o = CC_OWN(p.store_key, p.course); return !o || o === castId; }
let ccFilter = false;
(function(){
  if(typeof coursesSorted !== "function") return;
  const base = coursesSorted;
  coursesSorted = function(store){
    const list = base(store);
    if(!ccFilter) return list;
    const cid = ($("f_cast") && $("f_cast").value) || "";
    const mine = list.filter(p => CC_OWN(store, p.course) && CC_OWN(store, p.course) === cid);
    return mine.concat(list.filter(p => !CC_OWN(store, p.course)));
  };
  const wrap = name => { const f = window[name]; if(typeof f !== "function") return;
    window[name] = function(){ ccFilter = true; try{ return f.apply(this, arguments); } finally{ ccFilter = false; ccStar(); } }; };
  wrap("onStore"); wrap("refreshCourses");
  // キャストを選びなおしたら、コースの選択肢も選びなおす（専用コースを出す・消す）
  const oc = window.onCast;
  if(typeof oc === "function") window.onCast = function(){
    // 専用コースがあるお店のときだけ（ほかのお店は今までどおり、さわらない）
    if(typeof refreshCourses === "function" && $("f_store") && $("f_store").value && Object.keys(((M.set || {}).cast_courses || {})[$("f_store").value] || {}).length){
      const before = $("f_course").value; refreshCourses();
      if(before && !$("f_course").value) toast("⭐ 専用のコースは、その子のときだけです。コースを選びなおしてください");
      else if(!before){ const cid = $("f_cast").value, st = $("f_store").value;
        if(cid && Object.values(((M.set || {}).cast_courses || {})[st] || {}).includes(cid)) toast("⭐ この子は専用のコースがあります（コースのいちばん上）"); }
    }
    return oc.apply(this, arguments);
  };
})();
// 専用コースの名前に ⭐ をつける（選択肢の見た目だけ）
function ccStar(){
  const el = $("f_course"), st = $("f_store") && $("f_store").value; if(!el || !st) return;
  [...el.options].forEach(o => { if(o.value && CC_OWN(st, o.value) && !o.textContent.startsWith("⭐")) o.textContent = "⭐ " + o.textContent; });
}
