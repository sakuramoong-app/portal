/* 👥 顧客台帳を小窓で開く（2026/12/29 店長）
   ・受付画面の「顧客台帳を開く」のリンクを、「🪟 小窓で開く」「↗ 別タブで開く」のボタン2つにする
   ・小窓＝記録簿の上に顧客台帳（customers.html?id=…）をそのまま出す。小窓の中にも「↗ 別タブで開く」
   ・あとから出てくるリンク（お客さんのカード・同じ番号の人・通知など）も、見つけしだい2つのボタンにする */
document.head.insertAdjacentHTML("beforeend", `<style>
  /* 12/29：顧客台帳の小窓を開いているあいだは、記録簿の ⬆・入力中・ヘブン予約・ダークモードのボタンをかくす（小窓の中の ⬆ だけ） */
  body:has(#cwBg.show) #toTopBtn, body:has(#cwBg.show) #liveBar, body:has(#cwBg.show) .hnfab, body:has(#cwBg.show) #kbDarkBtn{display:none !important}
  .cwPair{display:inline-flex;flex-wrap:wrap;align-items:center;gap:5px;margin-right:10px}
  .cwPair .cwL{font-weight:800;color:var(--pink-deep,#C2185B);font-size:13px}
  .cwPair button{font-family:inherit;font-size:12.5px;font-weight:900;border-radius:10px;padding:4px 10px;cursor:pointer;white-space:nowrap;border:1.5px solid #6E5BD6}
  .cwPair .cwWin{background:#6E5BD6;color:#fff} .cwPair .cwTab{background:#fff;color:#6E5BD6}
  #cwBg .modal{max-width:1180px;width:96vw;height:90vh;display:flex;flex-direction:column;padding:12px 14px}
  #cwBg .cwHd{display:flex;align-items:center;gap:8px;margin:0 34px 8px 0;font-weight:900;font-size:15px}
  #cwBg .cwHd button{font-family:inherit;font-size:12.5px;font-weight:900;border-radius:10px;padding:4px 10px;cursor:pointer;border:1.5px solid #6E5BD6;background:#fff;color:#6E5BD6}
  #cwBg iframe{flex:1;width:100%;border:1.5px solid var(--line,#F3D6E0);border-radius:12px;background:#fff}
</style>`);
const cwUrl = id => id ? "customers.html?id=" + encodeURIComponent(id) + "&from=uke" : "customers.html";   // 12/29：受付から開いたら左の一覧はかくして横いっぱい（from=uke）   // id がなければ顧客台帳のはじめ（さがす画面）
function custTab(id){ window.open(cwUrl(id), "_blank", "noopener"); }
function custWin(id){
  // 12/29：id がなくても開く（スマホの上の「👥 顧客台帳」）
  let bg = $("cwBg");
  if(!bg){ bg = document.createElement("div"); bg.id = "cwBg"; bg.className = "modal-bg"; document.body.appendChild(bg); KB.closeOnBackdrop(bg, () => cwClose()); }
  bg.innerHTML = `<div class="modal"><button class="x" onclick="cwClose()">×</button>
    <div class="cwHd">👥 顧客台帳 <button type="button" onclick="custTab('${esc(String(id))}')">↗ 別タブで開く</button></div>
    <iframe id="cwFrame" src="${esc(cwUrl(id))}" title="顧客台帳"></iframe></div>`;
  // 小窓の中では、顧客台帳の上の見出し・メニューはかくす（同じサイトなので中にさわれる）
  $("cwFrame").addEventListener("load", () => { try{ const d = $("cwFrame").contentDocument; d.head.insertAdjacentHTML("beforeend", `<style>header.kbh{display:none !important}</style>`); }catch(e){} });
  bg.classList.add("show");
}
function cwClose(){ const bg = $("cwBg"); if(!bg) return; bg.classList.remove("show"); bg.innerHTML = ""; }
// リンクの文 → ボタンの前の名前（「顧客台帳で開く」「を開く」「↗」はとる）
function cwLabel(t){
  t = String(t || "").replace(/\s*↗\s*/g, "").trim();
  if(/を顧客台帳で開く$/.test(t)) return t.replace(/を顧客台帳で開く$/, "");
  return t.replace(/顧客台帳(で|を)開く/, "顧客台帳").replace(/^(?!👥)/, "👥 ");
}
function cwFix(root){
  (root || document).querySelectorAll('a[href^="customers.html?id="]:not([data-cw])').forEach(a => {
    const id = new URLSearchParams(a.getAttribute("href").split("?")[1] || "").get("id"); if(!id) return;
    a.setAttribute("data-cw", "1");
    const s = document.createElement("span"); s.className = "cwPair";
    s.innerHTML = `<span class="cwL">${esc(cwLabel(a.textContent))}</span><button type="button" class="cwWin" onclick="custWin('${esc(id)}')">🪟 小窓で開く</button><button type="button" class="cwTab" onclick="custTab('${esc(id)}')">↗ 別タブで開く</button>`;
    a.replaceWith(s);
  });
}
let cwQ = false;   // 画面がたくさん変わっても、まとめて1回だけ見る
new MutationObserver(() => { if(cwQ) return; cwQ = true; setTimeout(() => { cwQ = false; cwFix(); }, 30); }).observe(document.body, { childList: true, subtree: true });
cwFix();
