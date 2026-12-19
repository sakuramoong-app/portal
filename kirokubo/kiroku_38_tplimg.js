/* 🖼 テンプレ（送る文）に画像も（2026/12/16 店長：キャストに送る説明の画像と文をここに集めたい）
   ・直す画面で、画像を貼り付け（Ctrl＋V）か「画像をえらぶ」で足す。文と画像はセットで保存（msg_templates の imgs）
   ・一覧：「📋 文」「🖼 画像」は別々にコピー／「📋 文＋画像」は1回でコピー（貼る先によっては片方だけ出ます）
   ・置き場所は tpl-images（非公開・内勤だけ。SQL 1052） */
const TI_BUCKET = "tpl-images";
let TI_ED = { id: null, imgs: [] };   // 直している途中の画像
const TI_URL = {};                    // path → 見るためのURL（1時間）
async function tiUrls(paths){
  const need = paths.filter(p => !TI_URL[p]);
  if(need.length){
    try{ const r = await sb.storage.from(TI_BUCKET).createSignedUrls(need, 3600); ((r && r.data) || []).forEach((d, i) => { if(d && d.signedUrl) TI_URL[need[i]] = d.signedUrl; }); }catch(e){}
  }
  return paths.map(p => TI_URL[p] || "");
}
async function tiShrink(file){
  const img = await new Promise((ok, ng) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ng; im.src = URL.createObjectURL(file); });
  const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
  return await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.85));
}
async function tiAdd(files){
  if(!KB.CAN_EDIT) return;
  files = [...(files || [])].filter(f => /^image\//.test(f.type || "")); if(!files.length) return;
  toast("🖼 画像を入れています…");
  for(const f of files){
    try{
      const blob = await tiShrink(f), path = "tpl/" + Date.now() + "_" + Math.random().toString(36).slice(2, 8) + ".jpg";
      const r = await sb.storage.from(TI_BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if(r && r.error) throw r.error;
      TI_ED.imgs.push(path);
    }catch(e){ toast("画像を入れられませんでした：" + (e.message || e) + "（SQL 1052 は実行ずみ？）"); }
  }
  tiPaintEd();
}
function tiDel(i){ TI_ED.imgs.splice(i, 1); tiPaintEd(); }   // 保存したときに消える（ほかのテンプレの画像はさわらない）
async function tiPaintEd(){
  const box = $("tiEd"); if(!box) return;
  const urls = await tiUrls(TI_ED.imgs);
  box.querySelector(".tiThumbs").innerHTML = TI_ED.imgs.map((p, i) => `<span class="tiTh"><img src="${esc(urls[i])}" alt=""><button type="button" title="この画像をはずす" onclick="tiDel(${i})">×</button></span>`).join("") || `<small style="color:var(--sub)">まだ画像はありません</small>`;
}
async function tiPaintList(){
  const bg = $("tplBg"); if(!bg) return;
  for(const t of tplList()){
    if(!(t.imgs || []).length) continue;
    const btn = [...bg.querySelectorAll("button")].find(b => (b.getAttribute("onclick") || "") === "copyTpl('" + t.id + "')");
    const row = btn && btn.closest(".tplrow"); if(!row || row.querySelector(".tiRow")) continue;
    const urls = await tiUrls(t.imgs);
    const d = document.createElement("div"); d.className = "tiRow";
    d.innerHTML = t.imgs.map((p, i) => `<span class="tiTh"><img src="${esc(urls[i])}" alt=""><button type="button" class="tiCp" title="この画像をコピー" onclick="tiCopyImg('${esc(t.id)}',${i})">🖼 コピー</button></span>`).join("");
    row.querySelector("div").appendChild(d);
    btn.textContent = "📋 文"; btn.title = "文だけコピー";
    const both = document.createElement("button"); both.type = "button"; both.className = "btn btn-primary btn-sm"; both.textContent = "📋 文＋画像"; both.title = "1回でコピー（貼る先によっては片方だけ出ます。そのときは別々に）";
    both.onclick = () => tiCopyBoth(t.id); btn.after(both);
    if(t.imgs.length > 1){   // 12/20：まとめて
      const nx = document.createElement("button"); nx.type = "button"; nx.className = "btn btn-ghost btn-sm tiNext"; nx.dataset.id = t.id; nx.textContent = `🖼 つぎつぎコピー（${t.imgs.length}枚）`; nx.title = "押すたびに1枚目→2枚目…をコピー。LINEに貼ってまた押す"; nx.onclick = () => tiCopyNext(t.id);
      const dl = document.createElement("button"); dl.type = "button"; dl.className = "btn btn-ghost btn-sm tiDl"; dl.textContent = "⬇ 全部保存"; dl.title = "画像を全部ダウンロード → フォルダで全部えらんでLINEにドラッグ"; dl.onclick = () => tiDownAll(t.id);
      both.after(nx); nx.after(dl);
    }
  }
}
async function tiPng(path){
  const url = (await tiUrls([path]))[0]; const b = await (await fetch(url)).blob();
  const img = await new Promise((ok, ng) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ng; im.src = URL.createObjectURL(b); });
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0); URL.revokeObjectURL(img.src);
  return await new Promise(ok => c.toBlob(ok, "image/png"));
}
async function tiCopyImg(id, i){
  const t = tplList().find(x => x.id === id); if(!t || !t.imgs || !t.imgs[i]) return;
  try{ const png = await tiPng(t.imgs[i]); await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]); toast("🖼 画像をコピーしました（" + (i + 1) + "枚目）"); }
  catch(e){ toast("画像をコピーできませんでした：" + (e.message || e)); }
}
/* 🖼 12/20 店長：画像をまとめてLINEに送りたい
   ・「🖼 つぎつぎコピー」：押すたびに 1枚目 → 2枚目 → … をコピー（LINEに貼る → また押す → 貼る）。ブラウザは1回に1枚しかコピーできないため
   ・「⬇ 全部保存」：画像を全部ダウンロード → ダウンロードのフォルダで全部えらんで、LINEにまとめてドラッグ */
const TI_NEXT = {};
async function tiCopyNext(id){
  const t = tplList().find(x => x.id === id); if(!t || !(t.imgs || []).length) return;
  const i = (TI_NEXT[id] || 0) % t.imgs.length;
  try{
    const png = await tiPng(t.imgs[i]); await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    TI_NEXT[id] = i + 1;
    const b = document.querySelector(`.tiNext[data-id="${CSS.escape(id)}"]`);
    if(b) b.textContent = TI_NEXT[id] >= t.imgs.length ? `🖼 つぎつぎコピー（ぜんぶ済・もう一度は1枚目から）` : `🖼 つぎをコピー（${TI_NEXT[id] + 1}／${t.imgs.length}枚目）`;
    if(TI_NEXT[id] >= t.imgs.length) TI_NEXT[id] = 0;
    toast(`🖼 ${i + 1}／${t.imgs.length}枚目をコピーしました。LINEに貼って、またこのボタン`);
  }catch(e){ toast("画像をコピーできませんでした：" + (e.message || e)); }
}
async function tiDownAll(id){
  const t = tplList().find(x => x.id === id); if(!t || !(t.imgs || []).length) return;
  const base = String(t.title || "テンプレ").replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 30);
  const urls = await tiUrls(t.imgs);
  for(let i = 0; i < urls.length; i++){
    try{
      const b = await (await fetch(urls[i])).blob(), u = URL.createObjectURL(b), a = document.createElement("a");
      a.href = u; a.download = `${base}_${i + 1}.jpg`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
      await new Promise(r => setTimeout(r, 350));   // まとめて押すと、ブラウザが止めることがあるので少しずつ
    }catch(e){ toast("保存できませんでした：" + (e.message || e)); return; }
  }
  toast(`⬇ ${urls.length}枚 保存しました（ダウンロードのフォルダで全部えらんで、LINEにドラッグ）`);
}
async function tiCopyBoth(id){
  const t = tplList().find(x => x.id === id); if(!t) return;
  const text = tplFill(t.text);
  try{
    const png = await tiPng(t.imgs[0]), url = (await tiUrls([t.imgs[0]]))[0];
    const html = `<div>${esc(text).replace(/\n/g, "<br>")}</div><img src="${esc(url)}">`;
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }), "image/png": png })]);
    toast("📋 文と画像（1枚目）をコピーしました" + (t.imgs.length > 1 ? "。2枚目からは 🖼 で" : ""));
  }catch(e){ toast("1回でコピーできませんでした。📋 文 と 🖼 を別々に押してください"); }
}
{ const __otTI = openTplBox;
  openTplBox = function(editId){
    const r = __otTI.apply(this, arguments);
    try{
      if($("tpl_text")){
        const eid = editId === "new" ? "new" : editId;
        if(editId != null && TI_ED.id !== eid){ const t = tplList().find(x => x.id === editId); TI_ED = { id: eid, imgs: [...((t && t.imgs) || [])] }; }
        if(!$("tiEd")){
          const d = document.createElement("div"); d.id = "tiEd"; d.className = "f";
          d.innerHTML = `<label>🖼 画像（文とセットで保存）<small style="font-weight:600;color:var(--sub)">ここをクリックして Ctrl＋V で貼り付け、または</small> <input type="file" accept="image/*" multiple onchange="tiAdd(this.files);this.value=''" style="font-size:12px"></label><div class="tiThumbs tiPaste" tabindex="0" title="クリックしてから Ctrl＋V"></div>`;
          $("tpl_text").closest(".f").after(d);
          d.querySelector(".tiPaste").addEventListener("paste", e => { const fs = [...((e.clipboardData && e.clipboardData.files) || [])]; if(fs.length){ e.preventDefault(); tiAdd(fs); } });
          $("tpl_text").addEventListener("paste", e => { const fs = [...((e.clipboardData && e.clipboardData.files) || [])].filter(f => /^image\//.test(f.type || "")); if(fs.length){ e.preventDefault(); tiAdd(fs); } });
        }
        tiPaintEd();
      } else TI_ED = { id: null, imgs: [] };
      tiPaintList();
    }catch(e){}
    return r;
  };
}
// 保存：もとの保存と同じ＋画像（imgs）
saveTpl = async function(id){
  if(!KB.CAN_EDIT) return;
  const t = { id: id || ("t" + Date.now()), scene: $("tpl_scene").value.trim(), title: $("tpl_title").value.trim(), text: $("tpl_text").value };
  if(TI_ED.imgs.length) t.imgs = [...TI_ED.imgs];
  if(!t.text.trim() && !(t.imgs || []).length){ toast("文か画像を入れてください"); return; }
  const list = tplList().filter(x => x.id !== t.id); const i = tplList().findIndex(x => x.id === t.id);
  if(i >= 0) list.splice(i, 0, t); else list.push(t);
  if(await saveTplList(list)){ TI_ED = { id: null, imgs: [] }; toast("保存しました"); openTplBox(null, null, t.scene || "そのほか"); }
};
if(!document.getElementById("tiCss")){ const s = document.createElement("style"); s.id = "tiCss";
  s.textContent = ".tiThumbs,.tiRow{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.tiPaste{min-height:64px;border:2px dashed #d8c;border-radius:8px;padding:6px;cursor:text}.tiPaste:focus{outline:none;border-color:#c38;background:#fff7fb}.tiTh{position:relative;display:inline-flex;flex-direction:column;align-items:center;gap:2px}.tiTh img{width:88px;height:88px;object-fit:cover;border-radius:6px;border:1px solid #ddd}.tiTh>button{font-size:11px;padding:1px 6px;border:1px solid #ccc;border-radius:10px;background:#fff;cursor:pointer}.tiEd .tiTh>button,#tiEd .tiTh>button{position:absolute;top:-6px;right:-6px;border-radius:50%;padding:0 5px}";
  document.head.appendChild(s); }
