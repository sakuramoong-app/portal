/* 🕘 受付の開始時刻を変えたら、キャストの一覧もその時刻で出しなおす（2026/12/16 店長：21時の予約なのに 12〜18時のつばきが出ていた）
   ・退勤のあと（シフトの終わりと最後の予約の終わりより、あとの時刻）の子は「今いない」へ（fillCastSel の endedOff）
   ・時刻のボタン（このあと入室など）でも変わるので、recalc のときに時刻が変わっていたら出しなおす */
let CE_LAST = null;
{ const __rcCE = recalc;
  recalc = function(){
    const r = __rcCE.apply(this, arguments);
    try{
      const v = ($("f_start") && $("f_start").value) || "";
      if($("formBg") && $("formBg").classList.contains("show") && v !== CE_LAST){ CE_LAST = v; const keep = $("f_cast").value; fillCastSel(); if(keep && [...$("f_cast").options].some(o => o.value === keep)) $("f_cast").value = keep; }
    }catch(e){}
    return r;
  };
}
{ const __ofCE = openForm; openForm = function(){ CE_LAST = null; return __ofCE.apply(this, arguments); }; }
