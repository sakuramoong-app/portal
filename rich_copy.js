/* 📋 12/9 店長：文＋画像をいっしょにコピー（Claude などに Ctrl＋V で1回貼ると、文と画像が全部入る）
   ・クリップボードに入る画像は1枚だけなので、「文（上）＋画像ぜんぶ（下にならべる）」を1枚の画像にしてコピーする
   ・文だけ（text/plain）も入れておく（文しか受けとらない所に貼ったとき用） */
function rcBm(url){ return fetch(url).then(r => r.blob()).then(b => createImageBitmap(b)); }
function rcWrap(ctx, text, w){
  const out = [];
  String(text || "").split("\n").forEach(par => {
    let line = "";
    for(const ch of [...par]){ if(ctx.measureText(line + ch).width > w && line){ out.push(line); line = ch; } else line += ch; }
    out.push(line);
  });
  return out;
}
async function rcSheet(text, urls){
  const bms = [];
  for(const u of urls){ try{ bms.push(await rcBm(u)); }catch(e){} }
  const W = 1200, P = 28, FS = 30, LH = 44, GAP = 18;
  const c = document.createElement("canvas"), ctx = c.getContext("2d");
  ctx.font = `bold ${FS}px "Yu Gothic","Hiragino Sans","Meiryo",sans-serif`;
  const lines = text ? rcWrap(ctx, text, W - P * 2) : [];
  const hs = bms.map(b => Math.round(b.height * Math.min(1, (W - P * 2) / b.width)));
  c.width = W; c.height = P + lines.length * LH + (lines.length ? GAP : 0) + hs.reduce((a, h) => a + h + GAP, 0) + P - GAP;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.font = `bold ${FS}px "Yu Gothic","Hiragino Sans","Meiryo",sans-serif`; ctx.fillStyle = "#222"; ctx.textBaseline = "top";
  let y = P; lines.forEach(l => { ctx.fillText(l, P, y + (LH - FS) / 2); y += LH; });
  if(lines.length) y += GAP;
  bms.forEach((b, i) => { const w = Math.round(b.width * (hs[i] / b.height)); ctx.drawImage(b, P, y, w, hs[i]); y += hs[i] + GAP; });
  return new Promise(res => c.toBlob(res, "image/png"));
}
async function richCopy(text, urls){
  urls = (urls || []).filter(Boolean);
  try{
    const items = { "text/plain": new Blob([text], { type: "text/plain" }) };
    if(urls.length) items["image/png"] = rcSheet(text, urls);
    await navigator.clipboard.write([new ClipboardItem(items)]);
    return true;
  }catch(e){
    try{ await navigator.clipboard.writeText(text); }catch(_){}
    alert("画像はコピーできませんでした（文だけコピーしました）：" + ((e && e.message) || e));
    return false;
  }
}
async function rcImg(url){
  try{ await navigator.clipboard.write([new ClipboardItem({ "image/png": rcSheet("", [url]) })]); return true; }
  catch(e){ alert("画像をコピーできませんでした：" + ((e && e.message) || e)); return false; }
}
