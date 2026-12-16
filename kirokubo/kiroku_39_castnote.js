/* 📝 キャストに伝えること（2026/12/16 ムム・店長：「日本語しゃべれない中国人」などをシフトアプリにも漏れなく）
   A：「キャストに伝える特記事項」を有料OPの下から、希望プレイのすぐ下へ出す（予約連絡の文・シフトアプリに出る）
   B：備考を書くときに「👩 キャストにも見せる」にチェック → その文を「キャストに伝えること」にも足す */
function cnPlace(){
  try{
    const cn = $("f_castnote"), pl = $("f_play"); if(!cn || !pl) return;
    const box = cn.closest(".f"), pb = pl.closest(".f") || pl;
    if(box && pb && box !== pb && pb.nextElementSibling !== box){ pb.after(box); box.classList.add("cnOut"); }
    const lab = box && box.querySelector("label"); if(lab && !/伝えること/.test(lab.textContent)) lab.innerHTML = "📝 キャストに伝えること <small style='font-weight:600;color:var(--sub)'>（予約連絡の文・キャストのシフトアプリに出ます。例：日本語が話せないお客さん）</small>";
    cn.maxLength = 400; cn.placeholder = "例：日本語が話せない中国のお客さん／個人コスプレ「私物コス6番」";
  }catch(e){}
}
// v2 の並び（DOMContentLoaded で作る）のあとで動かす。先に動かすと「のこりの項目」ができてしまう
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(cnPlace, 0)); else setTimeout(cnPlace, 0);
{ const __ofCN = openForm; openForm = function(){ try{ cnPlace(); }catch(e){} return __ofCN.apply(this, arguments); }; }
function cnAppend(t){
  const cn = $("f_castnote"); t = String(t || "").trim(); if(!cn || !t) return false;
  const cur = cn.value.trim(); if(cur.includes(t)) return true;
  cn.value = ((cur ? cur + "／" : "") + t).slice(0, 400);
  try{ recalc(); }catch(e){}
  return true;
}
{ const __rfl = renderFormLog;
  renderFormLog = function(){
    const r = __rfl.apply(this, arguments);
    try{
      const inp = $("formLogText");
      if(inp && !$("formLogCast")){
        const row = inp.parentElement, l = document.createElement("label"); l.className = "cnChk";
        l.innerHTML = `<input type="checkbox" id="formLogCast"> 👩 キャストにも見せる（「キャストに伝えること」にも足す → 予約連絡の文・シフトアプリに出ます）`;
        row.after(l);
      }
    }catch(e){}
    return r;
  };
}
{ const __afl = addFormLog;
  addFormLog = async function(){
    const chk = $("formLogCast"), t = $("formLogText") ? $("formLogText").value : "";
    const on = !!(chk && chk.checked && t.trim());
    const r = await __afl.apply(this, arguments);
    if(on && cnAppend(t)){ toast("👩 キャストに伝えることにも足しました（保存すると、シフトアプリにも出ます）"); const c = $("formLogCast"); if(c) c.checked = false; }
    return r;
  };
}
document.head.insertAdjacentHTML("beforeend", `<style>.cnChk{display:flex;gap:6px;align-items:center;font-size:12.5px;font-weight:700;margin-top:4px;cursor:pointer;color:#8a2a55}.cnChk input{transform:scale(1.2)}.cnOut{margin-top:8px}</style>`);
