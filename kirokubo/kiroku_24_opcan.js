/* ============================================================
   🎯 受付のオプション一覧に、えらんだキャストの可否（◎ ○ △ ×）を出す（2026/12/5 店長）
   ・例：キャスト射精 ×　→ その子のプロフのオプションの可否から
   ・名前が同じものを先に。なければ「ふくむ」もの（いちばん長い名前）。「射精」が「無限射精」に当たらないように
   ・📌 今日のこと も、上の受付ルール（必須項目のすぐ下）に出す（kiroku_21_rqcast.js）
   ============================================================ */
const opCanCore = s => String(s || "").replace(/（.*?）|\(.*?\)/g, "").replace(/^[^\p{L}\p{N}]+/u, "").replace(/^キャスト/, "").replace(/のお客様$/, "").replace(/\s/g, "").trim();
function opCanMark(o, label){
  const lc = opCanCore(label); if(!lc || !o) return "";
  const keys = Object.keys(o).filter(k => o[k]);
  const ex = keys.find(k => opCanCore(k) === lc);
  if(ex) return o[ex];
  const inc = keys.filter(k => { const kc = opCanCore(k); return kc.length >= 2 && (lc.includes(kc) || kc.includes(lc)) && !(/無限/.test(kc) !== /無限/.test(lc)); })
    .sort((a, b) => opCanCore(b).length - opCanCore(a).length)[0];
  return inc ? o[inc] : "";
}
function opCanPaint(){
  const box = $("f_opts"); if(!box) return;
  box.querySelectorAll(".opcan").forEach(x => x.remove());
  const cid = $("f_cast") && $("f_cast").value, c = cid && M.casts.find(x => x.id === cid);
  const o = c && typeof profOpts === "function" ? profOpts(c) : null;
  if(!o) return;
  box.querySelectorAll('input[type=checkbox][id^="o_"]').forEach(b => {
    const lb = box.querySelector(`label[for="${b.id}"]`); if(!lb) return;
    const op = M.options.find(x => "o_" + x.code === b.id); if(!op) return;
    const mk = opCanMark(o, op.label); if(!mk) return;
    lb.insertAdjacentHTML("beforeend", `<span class="opcan ${mk === "×" ? "x" : mk === "△" ? "t" : "o"}" title="${esc((typeof castName === "function" && castName(cid)) || "")}のプロフの可否">${esc((typeof castName === "function" && castName(cid)) || "")} ${esc(mk)}</span>`);
  });
}
{ const __rccOc = renderCastChecks; renderCastChecks = function(){ const r = __rccOc.apply(this, arguments); try{ opCanPaint(); }catch(e){} return r; }; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .opcan{display:inline-block;margin-left:8px;padding:0 8px;border-radius:99px;font-size:12px;font-weight:900;line-height:1.7;vertical-align:middle}
  .opcan.o{background:#E6F4EA;color:#1E7A3C} .opcan.t{background:#FFF4D6;color:#8A6100} .opcan.x{background:#FDE2E2;color:#C0392B}
</style>`);
