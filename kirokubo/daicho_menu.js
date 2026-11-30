/* 📋 台帳のメニュー（2026/11/30 店長）
   ・ボタンを「📋 メニュー」（みんな）と「👑 店長だけ」（きゃだけ）の2つにまとめた。開くたびに閉じた状態（11/30 店長「普段閉じておこう」）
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
  });
  dkBadgePaint();
}
{ const __n = refreshNewProfCount; refreshNewProfCount = async function(){ const r = await __n.apply(this, arguments); dkBadgePaint(); return r; }; }
{ const __a = refreshAnsCount; refreshAnsCount = async function(){ const r = await __a.apply(this, arguments); dkBadgePaint(); return r; }; }
document.head.insertAdjacentHTML("beforeend", `<style>
  /* 2026/11/30 店長：ボタンっぽくない、よくあるサイドバーのメニュー（四角・左そろえ・押せる所は薄く色がつく） */
  .dkTools{flex-direction:column;align-items:stretch;gap:0;background:#fff;border:1px solid #F1E3E7;border-radius:10px;padding:4px 0;margin-bottom:10px}
  .dkMenu{border:none;background:none;padding:0}
  .dkMenu+.dkMenu{border-top:1px solid #F3E6EA}
  .dkMenu>summary{cursor:pointer;font-weight:800;font-size:13.5px;color:#5A4650;padding:9px 12px;list-style:none;display:flex;align-items:center;gap:6px;user-select:none}
  .dkMenu>summary::-webkit-details-marker{display:none}
  .dkMenu>summary::after{content:"";margin-left:auto;width:7px;height:7px;border-right:2px solid #B9A3AC;border-bottom:2px solid #B9A3AC;transform:rotate(-45deg);transition:transform .15s}
  .dkMenu[open]>summary::after{transform:rotate(45deg)}
  .dkMenu>summary:hover{background:#FFF5F8}
  .dkBoss>summary{color:#8A5A00}
  .dkBadge span{display:inline-block;background:#E5484D;color:#fff;border-radius:99px;padding:0 7px;font-size:11px;line-height:18px;margin-left:2px}
  .dkItems{display:flex;flex-direction:column;gap:0;padding:0 6px 6px}
  .dkRow{display:flex;gap:4px;align-items:center;border-radius:6px} .dkRow:hover{background:#FFF0F5}
  .dkRow .btn{flex:1;text-align:left;justify-content:flex-start;background:none !important;border:none !important;box-shadow:none !important;border-radius:6px;padding:7px 8px;font-size:13px;font-weight:700;color:#4A3A42;min-height:0;transform:none !important}
  .dkQ{flex:none;width:20px;height:20px;border-radius:4px;border:none;background:none;color:#B9A3AC;font-weight:900;font-size:12px;cursor:pointer;font-family:inherit;padding:0;margin-right:4px}
  .dkQ:hover{background:#EFE7FB;color:#8a6fd1}
  .dkHelp{background:#FBF7FF;border-radius:6px;padding:6px 10px;font-size:12px;color:#5B4A7A;margin:0 4px 4px 8px}
  /* セット：左と下の線（ㄴ）でまとめる。字の左はほかの行とそろえる */
  .dkSet{margin:2px 0 4px 0;padding:0}
  .dkSetT{font-size:11.5px;font-weight:800;color:#C2185B;padding:6px 8px 2px}
  .dkSet .dkRow{margin-left:10px;border-left:2px solid #F5B8CC;border-radius:0 6px 6px 0}
  .dkSet .dkRow:last-child{border-bottom:2px solid #F5B8CC;border-bottom-left-radius:6px}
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
// 📝📷 媒体に入れる項目のえらび（index.html の mpPartsBar）2026/11/30
document.head.insertAdjacentHTML("beforeend", `<style>
  .mpParts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#F6F3F4;border-radius:12px;padding:8px 10px;margin:6px 0 10px}
  .mpPartsH{font-weight:900;font-size:13px;color:#4A3A42;margin-right:4px}
  .mpPart{display:flex;gap:6px;align-items:center;background:#fff;border:1.5px solid #DCD5D9;border-radius:10px;padding:5px 10px;cursor:pointer;font-size:13px}
  .mpPart.on{border-color:#E5638C;background:#FFF0F5}
  .mpPart small{color:#8a7a80;font-weight:600;margin-left:4px}
  .mpParts .warn{flex-basis:100%}
</style>`);
