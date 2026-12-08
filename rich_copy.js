/* 📋 12/9 店長：文＋画像をいっしょにコピー（Claude などに Ctrl＋V で貼ると、文と画像が入る）
   ・クリップボードに「文」「画像（1枚目・PNG）」「文＋画像ぜんぶ（HTML）」を入れる。貼る先が受けとれる形で入る
   ・画像が2枚以上のときは、画像を大きく開いて「📋 この画像をコピー」で1枚ずつ */
function rcBlob(url){ return fetch(url).then(r => r.blob()).then(b => createImageBitmap(b)); }
function rcPng(url){ return rcBlob(url).then(bm => { const c = document.createElement("canvas"); c.width = bm.width; c.height = bm.height; c.getContext("2d").drawImage(bm, 0, 0); return new Promise(res => c.toBlob(res, "image/png")); }); }
function rcData(url){ return rcBlob(url).then(bm => { const k = Math.min(1, 1200 / Math.max(bm.width, bm.height)), c = document.createElement("canvas"); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.85); }); }
async function richCopy(text, urls){
  urls = (urls || []).filter(Boolean);
  const esc2 = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  try{
    const items = { "text/plain": new Blob([text], { type: "text/plain" }) };
    if(urls.length){
      items["image/png"] = rcPng(urls[0]);
      items["text/html"] = Promise.all(urls.map(rcData)).then(ds => new Blob([`<div>${esc2(text).replace(/\n/g, "<br>")}</div>` + ds.map(d => `<img src="${d}">`).join("")], { type: "text/html" }));
    }
    await navigator.clipboard.write([new ClipboardItem(items)]);
    return true;
  }catch(e){
    try{ await navigator.clipboard.writeText(text); }catch(_){}
    alert("画像はコピーできませんでした（文だけコピーしました）：" + ((e && e.message) || e));
    return false;
  }
}
async function rcImg(url){
  try{ await navigator.clipboard.write([new ClipboardItem({ "image/png": rcPng(url) })]); return true; }
  catch(e){ alert("画像をコピーできませんでした：" + ((e && e.message) || e)); return false; }
}
