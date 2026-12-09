/* 🏷 はじめてのお客さんにも、受付（💾 登録する の前）で特徴タグを選べる（2026/12/9 店長）
   ・顧客台帳にまだいないお客さん：選んだタグは覚えておいて、登録したときにつける（kiroku_1_uketsuke.js の保存）
   ・もういるお客さん：今までどおり（押すとすぐ保存） */
let newCustTags = [];
function newTagList(){ return tagSort([...new Set([...(Array.isArray(M.set.cust_tags) ? M.set.cust_tags : []), ...newCustTags])]); }
function newTagHtml(){
  if(!KB.CAN_EDIT || (curCustomer && curCustomer.id)) return "";
  const list = newTagList();
  if(!list.length) return "";
  return `<div class="ctags-in">🏷 はじめてのお客さんのタグ <small style="color:var(--sub);font-weight:700">（選んでおくと、💾 登録したときにつきます）</small></div>
    <div style="display:flex;gap:5px;flex-wrap:wrap;margin:0 0 8px">${list.map((t, i) => `<button type="button" class="ctag-b ${newCustTags.includes(t) ? tagCls(t) : "off " + tagCls(t)}" style="cursor:pointer;font-size:13px;padding:2px 10px" onclick="newTagToggle(${i})">${newCustTags.includes(t) ? "✓ " : ""}${esc(t)}</button>`).join("")}</div>`;
}
function newTagPaint(){
  const info = document.getElementById("custInfo"); if(!info) return;
  let el = document.getElementById("newTagBox");
  if(!el){ el = document.createElement("div"); el.id = "newTagBox"; info.insertAdjacentElement("afterend", el); }
  el.innerHTML = newTagHtml();
}
function newTagToggle(i){ const t = newTagList()[i]; if(!t) return; newCustTags = newCustTags.includes(t) ? newCustTags.filter(x => x !== t) : newCustTags.concat(t); newTagPaint(); }
{ const __lcNT = lookupCustomer; lookupCustomer = async function(){ const r = await __lcNT.apply(this, arguments); try{ newTagPaint(); }catch(e){} return r; }; }
{ const __ofNT = openForm; openForm = function(){ newCustTags = []; const r = __ofNT.apply(this, arguments); try{ newTagPaint(); }catch(e){} return r; }; }
