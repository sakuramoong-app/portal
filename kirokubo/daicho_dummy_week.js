/* 👻 18・極門の完全ダミーの、毎週の固定シフト（一括登録）2026/11/29 店長
   ・完全ダミー＝「👤 本物」も「🗓 シフトを使う子」もいないダミー名（いる子は、その子のシフトが入るので出さない）
   ・曜日ごとに「12-22」のように書く（空＝お休み。深夜は「19-29」か「19-5」）→ 💾 保存（kb_dummy_names.weekly・SQL 986）
   ・毎朝7時のロボット（朝のシフトチェック）が、今日〜13日先を公式HP・媒体に自動で入れる（その媒体にいない子はとばす） */
const DW_DAYS = [["1", "月"], ["2", "火"], ["3", "水"], ["4", "木"], ["5", "金"], ["6", "土"], ["0", "日"]];
const dwPure = d => d && d.active !== false && !d.real_cast_id && !d.shift_cast_id;
function dwOk(v){ v = String(v || "").normalize("NFKC").trim(); return !v || /^\d{1,2}(:\d\d)?\s*[-〜~]\s*\d{1,2}(:\d\d)?$/.test(v); }
function dwOpen(){
  let bg = document.getElementById("dwBg");
  if(!bg){ bg = document.createElement("div"); bg.id = "dwBg"; bg.style.cssText = "position:fixed;inset:0;z-index:340;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:14px"; document.body.appendChild(bg); }
  const list = (dmList || []).filter(d => d.store_key === dmStore && dwPure(d));
  const st = (stores.find(s => s.key === dmStore) || {}).label || dmStore;
  bg.innerHTML = `<div style="background:#fff;border-radius:16px;padding:16px;max-width:980px;width:100%;max-height:92vh;overflow:auto;font-size:14px">
    <div style="display:flex;align-items:center;gap:8px"><b style="font-size:17px">👻 ${esc(st)}：完全ダミーの毎週の固定シフト</b><span style="margin-left:auto"></span><button class="btn btn-ghost btn-sm" onclick="document.getElementById('dwBg').remove()">閉じる</button></div>
    <div class="hint" style="margin:4px 0 8px">曜日ごとに「12-22」のように書いてください（空＝お休み。深夜は「19-29」か「19-5」）。<b>毎朝7時</b>に、今日から2週間ぶんを公式HPと媒体（${esc((dmStore === "gokumon" ? "ぴゅあらば・口コミ情報局・デリヘルじゃぱん" : "ぴゅあらば・口コミ情報局・NHF・マンゾク・風俗じゃぱん"))}）に自動で入れます。その媒体にいない子はとばします。<br>「👤 本物」「🗓 シフトを使う子」がいるダミーは、その子のシフトが入るので、ここには出ません。</div>
    ${list.length ? `<table class="dwtbl"><tr><th>ダミー名</th>${DW_DAYS.map(([, l]) => `<th>${l}</th>`).join("")}</tr>
      ${list.map(d => `<tr><td><b>${esc(d.name)}</b>${d.hp_no ? `<small>HP ${esc(d.hp_no)}番</small>` : ""}</td>${DW_DAYS.map(([k]) => `<td><input class="dwin" data-id="${d.id}" data-k="${k}" value="${esc(((d.weekly || {})[k]) || "")}" placeholder="休" ${CAN_EDIT ? "" : "disabled"} oninput="this.classList.toggle('bad', !dwOk(this.value))"></td>`).join("")}</tr>`).join("")}</table>
      ${CAN_EDIT ? `<div style="display:flex;gap:8px;margin-top:10px;justify-content:flex-end"><button class="btn btn-primary" onclick="dwSave()">💾 保存</button></div>` : ""}`
      : `<div class="hint">このお店の完全ダミーはいません。</div>`}
  </div>`;
}
async function dwSave(){
  const ins = [...document.querySelectorAll("#dwBg .dwin")];
  const bad = ins.filter(i => !dwOk(i.value));
  if(bad.length){ bad.forEach(i => i.classList.add("bad")); toast("「12-22」のように書いてください（赤いところ）"); return; }
  const by = {};
  ins.forEach(i => { const v = i.value.normalize("NFKC").trim().replace(/\s+/g, "").replace(/[〜~]/, "-"); (by[i.dataset.id] = by[i.dataset.id] || {})[i.dataset.k] = v; });
  let n = 0;
  for(const [id, w] of Object.entries(by)){
    const d = dmList.find(x => String(x.id) === id); if(!d) continue;
    const val = Object.values(w).some(Boolean) ? w : null;
    if(JSON.stringify(val) === JSON.stringify(d.weekly || null)) continue;
    try{ q(await sb.from("kb_dummy_names").update({ weekly: val }).eq("id", d.id)); d.weekly = val; n++; }
    catch(e){ toast("保存できませんでした（SQL 986 はもう実行しましたか？）：" + (e.message || e)); return; }
  }
  toast(n ? `💾 ${n}人の固定シフトを保存しました（毎朝7時に公式HP・媒体に入ります）` : "変わったところはありません");
  document.getElementById("dwBg").remove();
}
{ const __dmP = dmPaint; dmPaint = function(){
  const r = __dmP.apply(this, arguments);
  try{
    const body = $("dmBody"); if(!body || body.querySelector(".dwbtn")) return r;
    const n = (dmList || []).filter(d => d.store_key === dmStore && dwPure(d)).length;
    body.insertAdjacentHTML("afterbegin", `<details class="dwhelp"><summary>❓ ダミーが増えた・減ったときは？</summary>
      <ol>
        <li><b>増えたとき</b>：いちばん下の「ダミー名を足す」に、公式HPと同じ名前を書いて「足す」。公式HPの番号とプロフは自動で入ります（入らなかったら「✏️ 直す」で番号を入れて「📥 公式HPからプロフを読む」）。</li>
        <li><b>本物の子がいるダミー</b>：「✏️ 直す」で「👤 本物」と「🗓 シフトを使う子」をえらんで保存 → その子のシフトが公式HP・媒体に入ります。</li>
        <li><b>完全ダミー（本物もシフトを使う子もいない）</b>：上の「🗓 完全ダミーの毎週の固定シフト」で曜日ごとの時間を入れて保存 → 毎朝7時に公式HP・媒体に自動で入ります。</li>
        <li><b>減ったとき</b>：「✏️ 直す」→「🗑 一覧から外す」。ロボットはその子を入れなくなります。公式HP・媒体にのっている子は、そちらで手で消してください。</li>
      </ol>
      <div>「📥 全部まとめて読む」は、プロフが空いている子に公式HPのプロフを入れるだけのボタンです（足す・外すはしません）。</div></details>
      <div class="dwbar"><button type="button" class="btn btn-ghost btn-sm dwbtn" onclick="dwOpen()">🗓 完全ダミーの毎週の固定シフト（一括）</button><small>完全ダミー ${n}人・毎朝7時に公式HP・媒体へ自動</small></div>`);
  }catch(e){}
  return r;
}; }
document.head.insertAdjacentHTML("beforeend", `<style>
  .dwbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px} .dwbar small{color:var(--sub,#7A6670)}
  .dwtbl{width:100%;border-collapse:collapse;font-size:13px} .dwtbl th,.dwtbl td{border-bottom:1px solid #F3D6E0;padding:4px;text-align:left}
  .dwtbl th{background:#FFF0F5;font-size:12px;text-align:center} .dwtbl small{display:block;color:#9C8B8F;font-size:11px}
  .dwin{width:100%;min-width:64px;box-sizing:border-box;font-family:inherit;font-size:13px;padding:4px 6px;border:1.5px solid #E5D9F2;border-radius:8px;text-align:center}
  .dwhelp{background:#FFF8E1;border:1.5px solid #F5D98B;border-radius:12px;padding:6px 12px;margin-bottom:8px;font-size:13px}
  .dwhelp summary{cursor:pointer;font-weight:800;color:#8A5A00} .dwhelp ol{margin:6px 0;padding-left:20px} .dwhelp li{margin:3px 0} .dwhelp div{color:var(--sub,#7A6670)}
  .dwin.bad{border-color:#E5484D;background:#FFF1F1}
</style>`);
