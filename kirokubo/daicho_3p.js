/* 👥 3Pの相性（2026/12/25 店長）：キャストどうしの組み合わせ ✖ NG／○ 可／◎ おすすめ ＋ メモ（kb_cast_pairs・SQL 1098）
   ・台帳でキャストを開く →「📋 記録簿関連」の中の「👥 3Pの相性」で、相手を選んで入れる。どちらの子から入れても、両方に出る
   ・「📋 全部の組み合わせ」で、店じゅうの組み合わせを一覧（NG だけにもできる）
   ・受付では NG の相手は選べない（kiroku_45_3p.js）。SQL 1098 をまだ実行していないときは、ここに案内だけ出す */
const D3 = { ok: null, rows: [], all: false, ngOnly: false };
const D3LV = { ng: ["✖", "NG", "#c0392b"], ok: ["○", "可", "#1f5d99"], best: ["◎", "おすすめ", "#d4116d"] };
const d3Key = (a, b) => a < b ? [a, b] : [b, a];
async function d3Load(){
  try{ const { data, error } = await sb.from("kb_cast_pairs").select("*").range(0, 4999); if(error) throw error; D3.rows = data || []; D3.ok = true; }
  catch(e){ D3.ok = false; D3.rows = []; }
}
const d3Name = id => { const c = casts.find(x => x.id === id); return c ? nameOf(c) : "（台帳にいない）"; };
function d3Active(c){ return c && (c.status === "active" || c.status === "new"); }
async function d3Paint(cid){
  let box = document.getElementById("e_3p");
  if(!box){
    const pops = document.querySelector('details.pfPanel[data-p="pops"]'); if(!pops) return;
    pops.insertAdjacentHTML("afterend", `<details class="pfPanel" data-p="3p"><summary class="pfHead">👥 3Pの相性 <small style="font-weight:400;color:#9C8B8F">（NG の相手は受付で選べなくなる）</small></summary><div class="pfBody"><div id="e_3p"></div></div></details>`);
    box = document.getElementById("e_3p");
  }
  if(D3.ok === null) await d3Load();
  if(editingId !== cid) return;
  if(!D3.ok){ box.innerHTML = `<div class="hint">⚠️ まだ使えません。SQL「1098_3Pの相性（キャストの組み合わせ）」を実行してください</div>`; return; }
  const mine = D3.rows.filter(r => r.cast_a === cid || r.cast_b === cid).map(r => Object.assign({ other: r.cast_a === cid ? r.cast_b : r.cast_a }, r))
    .sort((a, b) => ["ng", "best", "ok"].indexOf(a.level) - ["ng", "best", "ok"].indexOf(b.level) || d3Name(a.other).localeCompare(d3Name(b.other), "ja"));
  const used = new Set(mine.map(r => r.other));
  const cand = casts.filter(c => c.id !== cid && d3Active(c) && !used.has(c.id)).sort((a, b) => nameOf(a).localeCompare(nameOf(b), "ja"));
  const lvSel = (id, v) => `<select id="${id}">${Object.entries(D3LV).map(([k, x]) => `<option value="${k}"${k === v ? " selected" : ""}>${x[0]} ${x[1]}</option>`).join("")}</select>`;
  box.innerHTML = (mine.length ? mine.map(r => { const x = D3LV[r.level] || ["", r.level, "#333"];
      return `<div class="d3row" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-bottom:1px dashed #eee;padding:5px 0">
        <b style="color:${x[2]};min-width:84px">${x[0]} ${x[1]}</b><b>${esc(d3Name(r.other))}</b><span class="hint" style="margin:0">${esc(r.memo || "")}</span>
        <span class="hint" style="margin:0 0 0 auto">${esc(r.updated_by || "")}</span>
        <button type="button" class="btn btn-ghost btn-sm" onclick="d3Edit('${cid}','${r.other}')">✏️</button><button type="button" class="btn btn-ghost btn-sm" onclick="d3Del('${cid}','${r.other}')">🗑</button></div>`; }).join("")
      : `<div class="hint">まだ入っていません</div>`)
    + `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px">相手：<select id="d3Other"><option value="">（えらぶ）</option>${cand.map(c => `<option value="${c.id}">${esc(nameOf(c))}</option>`).join("")}</select>
        ${lvSel("d3Lv", "ng")}<input type="text" id="d3Memo" placeholder="メモ（例：仲が悪い・本人NG）" style="max-width:220px">
        <button type="button" class="btn btn-sm btn-primary" onclick="d3Save('${cid}')">＋ 入れる</button>
        <button type="button" class="btn btn-sm btn-ghost" onclick="D3.all=!D3.all;d3Paint('${cid}')">📋 全部の組み合わせ${D3.all ? "を閉じる" : ""}</button></div>`
    + (D3.all ? d3AllHtml(cid) : "");
}
function d3AllHtml(cid){
  const rows = D3.rows.filter(r => !D3.ngOnly || r.level === "ng")
    .sort((a, b) => ["ng", "best", "ok"].indexOf(a.level) - ["ng", "best", "ok"].indexOf(b.level) || d3Name(a.cast_a).localeCompare(d3Name(b.cast_a), "ja"));
  return `<div style="margin-top:10px;border:1.5px solid #F2B8CB;border-radius:12px;padding:8px">
    <div style="display:flex;gap:10px;align-items:center"><b>📋 3Pの相性 全部（${rows.length}組）</b><label style="font-size:13px"><input type="checkbox" ${D3.ngOnly ? "checked" : ""} onchange="D3.ngOnly=this.checked;d3Paint('${cid}')"> ✖ NG だけ</label></div>
    ${rows.length ? `<table style="width:100%;font-size:13px;border-collapse:collapse;margin-top:4px">${rows.map(r => { const x = D3LV[r.level] || ["", r.level, "#333"];
      return `<tr style="border-top:1px solid #f3e6ea"><td style="color:${x[2]};font-weight:800;white-space:nowrap">${x[0]} ${x[1]}</td><td>${esc(d3Name(r.cast_a))} × ${esc(d3Name(r.cast_b))}</td><td class="hint">${esc(r.memo || "")}</td></tr>`; }).join("")}</table>` : `<div class="hint">まだありません</div>`}</div>`;
}
async function d3Save(cid, other, level, memo){
  other = other || $("d3Other").value; level = level || $("d3Lv").value; memo = memo != null ? memo : $("d3Memo").value.trim();
  if(!other){ toast("相手のキャストを選んでください"); return; }
  const [a, b] = d3Key(cid, other);
  const row = { cast_a: a, cast_b: b, level, memo, updated_by: operatorName() || "", updated_at: new Date().toISOString() };
  try{ q(await sb.from("kb_cast_pairs").upsert(row, { onConflict: "cast_a,cast_b" })); }catch(e){ alert("保存できませんでした：" + (e.message || e)); return; }
  D3.rows = D3.rows.filter(r => !(r.cast_a === a && r.cast_b === b)).concat([row]);
  toast(`👥 ${d3Name(cid)} × ${d3Name(other)}：${D3LV[level][0]} ${D3LV[level][1]}`);
  d3Paint(cid);
}
function d3Edit(cid, other){
  const [a, b] = d3Key(cid, other), r = D3.rows.find(x => x.cast_a === a && x.cast_b === b); if(!r) return;
  const lv = prompt(`${d3Name(cid)} × ${d3Name(other)}\n\n1 ＝ ✖ NG\n2 ＝ ○ 可\n3 ＝ ◎ おすすめ`, { ng: "1", ok: "2", best: "3" }[r.level]); if(lv == null) return;
  const level = { "1": "ng", "2": "ok", "3": "best" }[String(lv).trim().replace(/[１-３]/, s => String.fromCharCode(s.charCodeAt(0) - 0xFEE0))];
  if(!level){ toast("1・2・3 のどれかを入れてください"); return; }
  const memo = prompt("メモ", r.memo || ""); if(memo == null) return;
  d3Save(cid, other, level, memo.trim());
}
async function d3Del(cid, other){
  const [a, b] = d3Key(cid, other);
  if(!confirm(`${d3Name(cid)} × ${d3Name(other)} の 3Pの相性を消しますか？`)) return;
  try{ q(await sb.from("kb_cast_pairs").delete().eq("cast_a", a).eq("cast_b", b)); }catch(e){ alert("消せませんでした：" + (e.message || e)); return; }
  D3.rows = D3.rows.filter(r => !(r.cast_a === a && r.cast_b === b)); d3Paint(cid);
}
{ const __oe3p = openEdit; openEdit = function(id){ const r = __oe3p.apply(this, arguments); setTimeout(() => d3Paint(id), 260); return r; }; }
