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

/* 🏷 キャスト専用の割引（2026/12/27 店長：ニーアのリピ割）
   ・kb_settings の cast_disc ＝ { キャストID: { label, store, rate, back_rate, floor } }（SQL 1107）
   ・その子の専用コースを選んだときだけ、割引のところに ☑ が出る
   ・☑ すると：（専用コースの料金＋指名料）の rate（20%）を割引に入れる。オプション・交通費・延長は割引しない
   ・料金は price_ceil 円単位に繰り上げ。コースのバック：（繰り上げる前の）割引した額 × back_rate（60%）、floor 円未満は切り捨て（本指名でも同じ） */
const CD_OF = cid => (cid && ((M.set || {}).cast_disc || {})[cid]) || null;
function cdNow(){
  const cid = $("f_cast") && $("f_cast").value, st = $("f_store") && $("f_store").value, co = $("f_course") && $("f_course").value;
  const d = CD_OF(cid); if(!d) return null;
  if(d.store && d.store !== st) return null;
  if(!co || CC_OWN(st, co) !== cid) return null;
  return d;
}
function cdPaint(){
  const note = $("f_discnote"); if(!note) return;
  let w = $("cdWrap");
  if(!w){
    w = document.createElement("label"); w.id = "cdWrap";
    w.style.cssText = "display:none;margin-top:4px;padding:4px 8px;border:1px solid #e9a;border-radius:6px;background:#fff0f6;font-size:13px;cursor:pointer";
    w.innerHTML = '<input type="checkbox" id="f_cdisc"> <span id="cdTxt"></span>';
    const row = note.closest("div[style*='flex']") || note.parentElement; row.after(w);
    $("f_cdisc").onchange = () => {
      const d = cdNow(), cb = $("f_cdisc");
      if(cb.checked && d) $("f_discnote").value = d.label;
      else if(!cb.checked){ const dd = CD_OF($("f_cast").value); if(dd && $("f_discnote").value.trim() === dd.label){ $("f_discnote").value = ""; $("f_discount").value = 0; } }
      recalc();
    };
  }
  const d = cdNow(), cb = $("f_cdisc");
  if(!d){
    if(cb.checked){ cb.checked = false; const dd = CD_OF($("f_cast") && $("f_cast").value); const lab = (dd || {}).label || ""; if(!lab || $("f_discnote").value.trim() === lab){ $("f_discnote").value = ""; $("f_discount").value = 0; } }
    w.style.display = "none"; return;
  }
  $("cdTxt").textContent = `🏷 ${d.label}（料金の${Math.round(d.rate * 100)}%引き・バックは${Math.round(d.back_rate * 100)}%）`;
  w.style.display = "inline-block";
}
(function(){
  if(typeof calc !== "function") return;
  const base = calc;
  calc = function(){
    const cb = $("f_cdisc"), d = cb && cb.checked ? cdNow() : null;
    let c = base.apply(this, arguments);
    if(!d) return c;
    // 12/27 店長：リピ割の料金は 1,000円単位に繰り上げ（150分 41,600→42,000）、バックは割引の計算どおりの額×60%を 1,000円単位で切り捨て（24,960→24,000）
    const full = c.price + c.nomination, net0 = full - Math.round(full * d.rate), pu = d.price_ceil || 1, off = full - Math.ceil(net0 / pu) * pu;
    if((Number($("f_discount").value) || 0) !== off){ $("f_discount").value = off; c = base.apply(this, arguments); }
    const unit = d.floor || 100, back = Math.floor(net0 * d.back_rate / unit) * unit;
    c.courseBack = back; c.nomiBack = 0; c.backMissing = null;
    c.why = (c.why || []).filter(t => !/^コースのバック|^（うち本指名バック|^⚠️ バック表に/.test(t));
    c.why.unshift(`${d.label}：${yen(full)} − ${yen(off)} ＝ ${yen(full - off)}／コースのバック ${yen(net0)}×${Math.round(d.back_rate * 100)}%（${unit}円未満切り捨て）→ ${yen(back)}`);
    return c;
  };
  if(typeof recalc === "function"){ const rc = recalc; recalc = function(){ try{ cdPaint(); }catch(e){} return rc.apply(this, arguments); }; }
  if(typeof openForm === "function"){ const of = openForm; openForm = function(){
    const cb = $("f_cdisc"); if(cb) cb.checked = false;
    const r = of.apply(this, arguments);
    try{ cdPaint(); const cb2 = $("f_cdisc"), d = cdNow(); if(cb2 && d && $("f_discnote").value.trim() === d.label){ cb2.checked = true; cdPaint(); } }catch(e){}
    return r; }; }
})();
