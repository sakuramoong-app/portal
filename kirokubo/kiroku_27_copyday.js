/* 📋 12/8 スタッフ案：予約を別の日にコピー
   ・予約を開いて「📋 別の日にコピー」→ 日付をえらぶ →「この日にコピー」
   ・フォームはそのまま（お客さん・キャスト・コース・場所・OP・時刻…）で、新しい受付になる。もとの予約はそのまま
   ・状態・キャストに伝えたか は空にもどす（えらびなおして 登録）。料金は今の料金表で計算しなおす */
(function(){
  const box = () => document.getElementById("copyDayBox");
  function ensure(){
    if(box()) return;
    const del = document.getElementById("delBtn"); if(!del) return;
    del.insertAdjacentHTML("beforebegin", `<div id="copyDayBox" class="edit-only" style="display:none;margin-bottom:8px">
      <button type="button" class="btn btn-ghost btn-sm" id="copyDayBtn" onclick="copyDayOpen()">📋 別の日にコピー</button>
      <span id="copyDayPick" style="display:none;gap:6px;align-items:center;flex-wrap:wrap">
        <input type="date" id="copyDayDate" style="font-family:inherit;padding:5px 8px;border:1.5px solid var(--line);border-radius:9px">
        <button type="button" class="btn btn-primary btn-sm" onclick="copyDayGo()">この日にコピー</button>
        <button type="button" class="btn btn-ghost btn-sm" onclick="copyDayClose()">やめる</button>
      </span></div>`);
  }
  window.copyDayOpen = function(){
    if(!editing) return;
    const d = new Date((editing.biz_date || day) + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 7);   // 最初は1週間あと
    document.getElementById("copyDayDate").value = d.toISOString().slice(0, 10);
    document.getElementById("copyDayBtn").style.display = "none";
    document.getElementById("copyDayPick").style.display = "inline-flex";
  };
  window.copyDayClose = function(){
    const b = document.getElementById("copyDayBtn"), p = document.getElementById("copyDayPick");
    if(b) b.style.display = ""; if(p) p.style.display = "none";
  };
  window.copyDayGo = function(){
    if(!editing || !KB.CAN_EDIT) return;
    const nd = document.getElementById("copyDayDate").value;
    if(!nd){ toast("📅 コピーする日をえらんでください"); return; }
    const src = editing;
    editing = null;   // ここから「新しい受付」（保存すると新しい予約が増える。もとの予約は変わらない）
    $("f_day").value = nd;
    $("f_status").value = ""; try{ stColor(); }catch(e){}
    $("f_notified").checked = false; $("notifiedInfo").textContent = "";
    $("delBtn").style.display = "none"; box().style.display = "none"; copyDayClose();
    $("logInfo").textContent = "";
    $("formTitle").textContent = `＋ 受付（No.${src.id} を ${Number(nd.slice(5, 7))}/${Number(nd.slice(8))} にコピー）`;
    try{ fillCastSel(); }catch(e){}
    $("f_cast").value = src.cast_id || "";
    try{ onCast(); }catch(e){}
    recalc();
    $("f_status").scrollIntoView({ block: "center" });
    toast(`📋 ${Number(nd.slice(5, 7))}/${Number(nd.slice(8))} の新しい受付にしました。時刻・状態をたしかめて「登録」してください（もとの予約はそのまま）`);
  };
  if(typeof openForm === "function"){
    const __of27 = openForm;
    openForm = function(id){
      const r = __of27.apply(this, arguments);
      try{ ensure(); copyDayClose(); const b = box(); if(b) b.style.display = id && KB.CAN_EDIT ? "" : "none"; }catch(e){}
      return r;
    };
  }
})();
