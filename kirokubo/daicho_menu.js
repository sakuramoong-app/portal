/* 📋 台帳のメニュー（2026/11/30 店長）
   ・ボタンを「📋 メニュー」（みんな）と「👑 店長だけ」（きゃだけ）の2つにまとめた。開いた・閉じたはこのPCに覚える
   ・？ は、カーソルを合わせると説明。押すと、その下に説明を出す（スマホでも読める）
   ・メニューを閉じていても、新しく届いたプロフ・届いた答え（未照合）の数をメニューの横に出す */
function dkIsBoss(){ try{ return CAN_EDIT && (CLAIM.staff_role === "manager" || operatorName() === "きゃ"); }catch(e){ return false; } }
function dkBadgePaint(){
  const n = id => { const t = ($(id) && $(id).textContent) || ""; const m = t.match(/(\d+)\s*[）)]/); return m ? Number(m[1]) : 0; };
  const a = n("newProfBtn"), b = n("ansListBtn"), el = $("dkBadge"); if(!el) return;
  el.innerHTML = [a ? `📥 新しいプロフ ${a}` : "", b ? `📨 答え ${b}` : ""].filter(Boolean).map(x => `<span>${x}</span>`).join("");
}
function dkMenuInit(){
  const boss = $("dkBoss"); if(boss) boss.style.display = dkIsBoss() ? "" : "none";
  ["dkMenu", "dkBoss"].forEach(id => {
    const d = $(id); if(!d || d.dataset.on) return; d.dataset.on = "1";
    try{ if(localStorage.getItem("dkOpen_" + id) === "1") d.open = true; }catch(e){}
    d.addEventListener("toggle", () => { try{ localStorage.setItem("dkOpen_" + id, d.open ? "1" : "0"); }catch(e){} });
  });
  dkBadgePaint();
}
{ const __n = refreshNewProfCount; refreshNewProfCount = async function(){ const r = await __n.apply(this, arguments); dkBadgePaint(); return r; }; }
{ const __a = refreshAnsCount; refreshAnsCount = async function(){ const r = await __a.apply(this, arguments); dkBadgePaint(); return r; }; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .dkTools{flex-direction:column;align-items:stretch;gap:6px}
  .dkMenu{background:#fff;border:1.5px solid #F1E3E7;border-radius:14px;padding:6px 10px}
  .dkMenu>summary{cursor:pointer;font-weight:900;font-size:14px;color:#D94A7A;padding:4px 2px;list-style-position:inside}
  .dkBoss>summary{color:#8A5A00}
  .dkBadge{margin-left:6px} .dkBadge span{display:inline-block;background:#FF6B9D;color:#fff;border-radius:99px;padding:1px 8px;font-size:11.5px;margin-left:4px}
  .dkItems{display:flex;flex-direction:column;gap:4px;margin:4px 0 4px}
  .dkRow{display:flex;gap:6px;align-items:center} .dkRow .btn{flex:1;text-align:left;justify-content:flex-start}
  .dkQ{flex:none;width:26px;height:26px;border-radius:50%;border:1.5px solid #E5D9F2;background:#FBF7FF;color:#8a6fd1;font-weight:900;cursor:pointer;font-family:inherit;padding:0}
  .dkHelp{background:#FBF7FF;border-radius:10px;padding:6px 10px;font-size:12.5px;color:#5B4A7A;margin:0 0 2px}
  .dkSet{border:1.5px dashed #F5B8CC;border-radius:12px;padding:4px 6px 6px;background:#FFF8FB}
  .dkSetT{font-size:12px;font-weight:800;color:#C2185B;margin:0 0 4px 2px}
  .dkFind{margin:6px 0} .dkFind .search{width:100%;box-sizing:border-box}
</style>`);
// ？ を押すと、その下に説明（もう一度押すと消える）。あとから足したボタンでも動くように document で受ける
document.addEventListener("click", e => {
  const q = e.target.closest && e.target.closest(".dkQ"); if(!q) return;
  const row = q.closest(".dkRow"), h = row && row.nextElementSibling; if(!row) return;
  if(h && h.classList.contains("dkHelp")) h.remove(); else row.insertAdjacentHTML("afterend", `<div class="dkHelp">${esc(q.title)}</div>`);
});
// 台帳がもう開いていたら（このファイルが後から読まれたとき）、ここで初めの用意をする
try{ if($("main") && $("main").style.display !== "none") dkMenuInit(); }catch(e){}
