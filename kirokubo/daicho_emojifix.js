/* 🔣 公式HPのこわれた絵文字（☒）を直す（2026/12/1 店長「みんなそうなってる」→ B：まとめて探す）
   ・前のロボットは、公式HPの絵文字（&#128222; 📞 など）を読みまちがえて、保存のたびに「☒」に変えていた（入れていない欄も）
   ・全部のお店の管理画面を読んで（1店1〜2分・読むだけ）、☒がある子と欄を出す → 「直す」で元の絵文字にもどして保存（ほかの欄はそのまま）
   ・ロボット側：cast_profiles が broken（☒がある欄）を返す／cast_save は ☒ の欄を元の絵文字にして入れなおす */
let emfx = null;
const EMFX_LABEL = k => (typeof HP_CMS_LABEL !== "undefined" && HP_CMS_LABEL[k]) || k;
function emfxOpen(){
  let bg = document.getElementById("emfxBg");
  if(!bg){ bg = document.createElement("div"); bg.id = "emfxBg"; bg.style.cssText = "position:fixed;inset:0;z-index:300;background:rgba(0,0,0,.4);display:flex;align-items:flex-start;justify-content:center;padding:14px;overflow:auto"; document.body.appendChild(bg); bg.addEventListener("click", e => { if(e.target === bg && !(emfx && emfx.busy)) bg.remove(); }); }
  emfx = { list: [], log: [], busy: false, read: false, stop: false };
  emfxPaint();
}
function emfxPaint(){
  const bg = document.getElementById("emfxBg"); if(!bg || !emfx) return;
  const a = emfx, todo = a.list.filter(x => x.state !== "ok");
  const st = x => x.state === "ok" ? "✅ 直しました" : x.state === "ng" ? "❌ " + esc(x.msg || "") : x.state === "run" ? "⏳" : "";
  bg.innerHTML = `<div style="background:#fff;border-radius:16px;max-width:760px;width:100%;padding:16px 18px;box-shadow:0 10px 30px rgba(0,0,0,.2)">
    <h3 style="margin:0 0 6px">🔣 公式HPのこわれた絵文字（☒）を直す</h3>
    <div style="font-size:12.5px;color:#7A6670;margin-bottom:10px">全部のお店の管理画面を読んで、絵文字が「☒」になっている子をさがします（読むだけ。1店1〜2分）。「直す」で元の絵文字（📞 など）にもどして保存します（ほかの欄はそのまま）。</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
      <button class="btn btn-ghost" ${a.busy ? "disabled" : ""} onclick="emfxRead()">🔎 さがす（読むだけ）</button>
      ${a.read && todo.length ? `<button class="btn btn-primary" ${a.busy ? "disabled" : ""} onclick="emfxFix()">🔣 ${todo.length}か所を直す</button>` : ""}
      ${a.busy ? `<button class="btn btn-ghost" onclick="emfx.stop=true">⏹ 止める</button>` : `<button class="btn btn-ghost" onclick="document.getElementById('emfxBg').remove()">閉じる</button>`}
    </div>
    ${a.log.length ? `<div style="font-size:12.5px;color:#5C4B4F;margin-bottom:8px">${a.log.map(esc).join("<br>")}</div>` : ""}
    ${a.read ? (a.list.length ? `<table class="list" style="width:100%;font-size:13px"><tr><th>お店</th><th>番号</th><th>名前</th><th>☒がある欄</th><th></th></tr>${a.list.map(x => `<tr><td>${esc(x.label)}</td><td>${x.no}</td><td>${esc(x.name)}</td><td>${esc(x.fields.map(EMFX_LABEL).join("・"))}</td><td>${st(x)}</td></tr>`).join("")}</table>`
      : `<div style="font-weight:800;color:#2e8b57">✅ 絵文字がこわれている子はいません</div>`) : ""}
  </div>`;
}
async function emfxRead(){
  const a = emfx; a.busy = true; a.stop = false; a.list = []; a.log = []; a.read = false; emfxPaint();
  for(const s of stores.filter(x => HP_SITE_OF[x.key])){
    if(a.stop) break;
    a.log.push(`${s.label}：読んでいます…`); emfxPaint();
    const r = await hpFn({ action: "cast_list", store: s.key });
    if(!r || !r.ok){ a.log[a.log.length - 1] = `${s.label}：❌ 読めませんでした（${(r && r.error) || "?"}）`; emfxPaint(); continue; }
    const nos = r.nos || []; let n = 0;
    for(let i = 0; i < nos.length && !a.stop; i += 8){
      const p = await hpFn({ action: "cast_profiles", store: s.key, nos: nos.slice(i, i + 8) });
      for(const x of ((p && p.profiles) || [])){
        if(x.error || !x.name || !Array.isArray(x.broken) || !x.broken.length) continue;
        a.list.push({ sk: s.key, label: s.label, no: x.no, name: x.name, fields: x.broken, state: "" }); n++;
      }
      a.log[a.log.length - 1] = `${s.label}：${Math.min(i + 8, nos.length)}／${nos.length}人 読みました（☒あり ${n}人）`; emfxPaint();
    }
  }
  a.busy = false; a.read = true; emfxPaint();
}
async function emfxFix(){
  const a = emfx, todo = a.list.filter(x => x.state !== "ok");
  if(!todo.length || !confirm(`${todo.length}人ぶんの公式HPの☒を、元の絵文字にもどして保存します。いいですか？`)) return;
  a.busy = true; a.stop = false; emfxPaint();
  for(const x of todo){
    if(a.stop) break;
    x.state = "run"; emfxPaint();
    try{
      const r = await hpFn({ action: "cast_save", store: x.sk, no: x.no, set: {}, dry: false, publish: true });
      if(r && r.ok && r.saved !== false){ x.state = "ok"; } else { x.state = "ng"; x.msg = (r && (r.error || r.note)) || ((r && r.failed) || []).join("・") || "保存できませんでした"; }
    }catch(e){ x.state = "ng"; x.msg = e.message || String(e); }
    emfxPaint();
  }
  a.busy = false; emfxPaint();
  const ng = a.list.filter(x => x.state === "ng").length;
  toast(ng ? `🔣 直しました（できなかった子 ${ng}人）` : "🔣 公式HPの絵文字を元にもどしました");
}
// 👑 店長だけ のメニューに出す
(function(){
  const box = document.querySelector("#dkBoss .dkItems"); if(!box || document.getElementById("emfxRow")) return;
  box.insertAdjacentHTML("beforeend", `<div class="dkRow" id="emfxRow"><button class="btn btn-ghost btn-sm edit-only" onclick="emfxOpen()">🔣 公式HPのこわれた絵文字（☒）を直す</button><button type="button" class="dkQ" title="前のロボットで公式HPの絵文字が☒になった子を、全部のお店からさがして、元の絵文字にもどします">？</button></div>`);
})();
