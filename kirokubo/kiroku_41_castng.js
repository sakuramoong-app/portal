/* 🚫 キャストがアプリのお客さんメモで「NG」「要注意」をつけたら、記録簿の右下の通知（📝 台帳の更新の枠）にも出す（2026/12/17 店長）
   ・kb_cast_memos（SQL 955/957）を1分ごとに見る（この14日に書いた・直したもの）
   ・押すと顧客台帳のそのお客さんを開く。「✓ 読んだ」で消える（台帳の更新と同じ） */
DC_KINDS.castng = { l: "🚫 キャストNG・要注意", c: "dcK-ng" };
DC_ORDER.unshift("castng");   // いちばん上に
document.head.insertAdjacentHTML("beforeend", `<style>#dcBox .dcK-ng{background:#FFE4EA !important;border-color:#D92D20 !important;color:#B42318 !important}
  #dcBox .dcNg{font-size:12px;color:#7A1A1A;background:#FFF5F6;border-left:3px solid #D92D20;padding:2px 6px;margin:2px 0;border-radius:0 4px 4px 0}</style>`);
let CNG_LIST = [];
function cngItems(memos, custs){
  const cn = id => (typeof castName === "function" ? castName(id) : "") || id;
  return (memos || []).filter(m => (m.tags || []).some(t => t === "NG" || t === "要注意")).map(m => {
    const tag = (m.tags || []).includes("NG") ? "NG" : "要注意", cu = (custs[m.customer_id] || {}).name || "お客さん";
    return { id: "cng" + m.id + "_" + String(m.updated_at || ""), at: m.updated_at || m.created_at, by: "キャスト本人（アプリ）", cid: m.cast_id, name: cn(m.cast_id), kind: "castng",
      cust: m.customer_id, what: `🚫 ${tag}：${cu}${m.shop_note ? "「" + String(m.shop_note).replace(/\s+/g, " ").slice(0, 80) + "」" : ""}` };
  });
}
async function cngLoad(){
  try{
    const from = new Date(Date.now() - 14 * 864e5).toISOString();
    const ms = q(await sb.from("kb_cast_memos").select("id,cast_id,customer_id,tags,shop_note,created_at,updated_at").gte("updated_at", from).order("updated_at", { ascending: false }).range(0, 999)) || [];
    const ng = ms.filter(m => (m.tags || []).some(t => t === "NG" || t === "要注意"));
    const ids = [...new Set(ng.map(m => m.customer_id).filter(Boolean))], custs = {};
    for(let i = 0; i < ids.length; i += 200) (q(await sb.from("kb_customers").select("id,name").in("id", ids.slice(i, i + 200))) || []).forEach(c => custs[c.id] = c);
    CNG_LIST = cngItems(ng, custs);
  }catch(e){ console.warn("cngLoad", e); }
}
// 台帳の更新といっしょにならべる（はじめての端末で今までの分を出さないのも同じ）
{ const __dcUn = dcUnread;
  dcUnread = function(){
    DC_LIST = DC_LIST.filter(x => x.kind !== "castng").concat(CNG_LIST);   // ✓ 読んだ（dcRead）も、この中の id を見る
    return __dcUn.apply(this, arguments);
  }; }
// 記録簿の1分ごとの見なおし（kiroku_12 のタイマーは前の dcPoll を持っているので、こちらでも回す）
async function cngPoll(){ await cngLoad(); return dcPoll(); }
setTimeout(cngPoll, 4500); setInterval(cngPoll, 60000);
// 押すと顧客台帳のそのお客さん・NGの中身も出す
{ const __dcCH = dcCastHtml;
  dcCastHtml = function(g){
    let h = __dcCH.apply(this, arguments);
    const ng = g.items.filter(x => x.kind === "castng"); if(!ng.length) return h;
    const cu = ng[0].cust;
    h = h.replace(`window.open('index.html?cast=${encodeURIComponent(g.cid)}&sec=castng','_blank')`, cu ? `window.open('customers.html?id=${encodeURIComponent(cu)}','_blank')` : "");
    const lines = ng.slice(0, 3).map(x => `<div class="dcNg">${esc(x.what)}</div>`).join("");
    return h.replace(/(<\/div>)(<small>)/, `$1${lines}$2`);
  }; }
// 小さくしたときの文字（台帳の更新 ＋ NG）
{ const __dcP = dcPaint;
  dcPaint = function(){ __dcP.apply(this, arguments); const b = document.querySelector("#dcBox.mini button"); if(b && dcUnread().some(x => x.kind === "castng")) b.firstChild.textContent = "🚫📝 NG・台帳の更新 "; }; }
