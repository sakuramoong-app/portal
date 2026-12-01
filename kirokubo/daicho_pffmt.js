/* 📐 台帳の「プロフ」タブ：年齢・サイズ・Pサイズ・状態は、公式HP・媒体の形でしか入れられないように（2026/11/30 店長）
   ・年齢・Pサイズ＝数字だけ／サイズ＝T・B・カップ・W・H を別々 →「T158-B82(D)-W58-H85」（id の hidden に入る）／状態＝えらぶだけ
   ・キャストプロフの提出フォーム・内勤の画面（staff.html）と同じ形
   ・前の書き方（「16cm 太め」など）は、欄の下に「前の書き方」で出す。読めないサイズは消さない */
const PF_FMT = ["age", "size", "psize", "state"];
const PF_STATES = ["あり/あり", "あり/なし", "なし/なし"];
const pfN = s => String(s == null ? "" : s).normalize("NFKC");
function pfSzParse(s){
  s = pfN(s).toUpperCase(); const g = re => (s.match(re) || [])[1] || "";
  return { t: g(/T\s*(\d{2,3})/), b: g(/B\s*(\d{2,3})/), c: g(/B\s*\d{2,3}\s*\(?\s*([A-L])(?![A-Z])/) || g(/([A-L])\s*カップ/), w: g(/W\s*(\d{2,3})/), h: g(/H\s*(\d{2,3})/) };
}
function pfSzJoin(id){
  const v = k => ($(id + "-" + k) || {}).value || "";
  const z = { t: v("t"), b: v("b"), c: v("c"), w: v("w"), h: v("h") };
  const s = [z.t, z.b, z.w, z.h].every(x => /^\d+$/.test(x)) && z.c ? `T${z.t}-B${z.b}(${z.c})-W${z.w}-H${z.h}` : "";
  const any = Object.values(z).some(Boolean), hid = $(id); if(hid && any) hid.value = s;
  const pv = $(id + "-pv"); if(pv && any) pv.textContent = s ? "公式HPにはこうのります：" + s : "⚠️ T・B・カップ・W・H をぜんぶ入れてください";
  return { s, any };
}
// Pサイズ：「20㎝　ピサの斜塔」→ { n:"20", note:"ピサの斜塔" }／もどすときは「20cm ピサの斜塔」
function pfPsSplit(val){
  const s = pfN(val).trim(), m = s.match(/\d+(?:\.\d)?/);
  if(!m) return { n: "", note: s };
  return { n: m[0], note: s.replace(m[0], "").replace(/^\s*(cm|センチ)/i, "").replace(/^[\s、,。・]+|[\s、,。・]+$/g, "").trim() };
}
const pfPsText = (n, note) => { n = String(n || "").trim(); note = String(note || "").trim(); return n ? n + "cm" + (note ? " " + note : "") : note; };
// プロフ確認フォームの答え：Pサイズ（数字）と特徴（psizeNote）を、ひとつの「20cm ピサの斜塔」にして照合する
function pfAnsPs(d){
  if(!d || !d.profile || d.profile.psize == null) return d;
  const p = d.profile, ps = pfN(p.psize).trim();
  if(!/^\d+(\.\d)?$/.test(ps)) return d;
  return Object.assign({}, d, { profile: Object.assign({}, p, { psize: pfPsText(ps, p.psizeNote) }) });
}
function pfPsJoin(id){ const h = $(id); if(h) h.value = pfPsText(($(id + "-n") || {}).value, ($(id + "-note") || {}).value); }
function pfFmtHtml(id, k, val, ro){
  const n = pfN(val), dis = ro ? "disabled" : "";
  // 12/1 店長：Pサイズは「数字＋特徴（自由文）」→ 保存は「20cm ピサの斜塔」（公式HPの書き方）。媒体は数字だけを読む
  if(k === "psize"){
    const p = pfPsSplit(val);
    return `<span class="pffRow pffPs"><input id="${id}-n" class="pffNum" type="number" inputmode="numeric" value="${p.n}" oninput="pfPsJoin('${id}')" ${dis}> cm
      <input id="${id}-note" class="pffNote" maxlength="40" value="${esc(p.note)}" placeholder="特徴（例：太め）" oninput="pfPsJoin('${id}')" ${dis}></span>
      <input type="hidden" id="${id}" value="${esc(pfPsText(p.n, p.note) || n)}">`;
  }
  if(k === "age"){
    const m = n.match(/\d+/), rest = m ? n.replace(m[0], "").replace(/歳|才|cm|センチ/gi, "").replace(/^[\s、,。・]+|[\s、,。・]+$/g, "") : n;
    return `<span class="pffRow"><input id="${id}" class="pffNum" type="number" inputmode="numeric" value="${m ? m[0] : ""}" ${dis}> ${k === "age" ? "歳" : "cm"}</span>`
      + (rest ? `<div class="pffOld">前の書き方：${esc(n)}${k === "psize" ? "（特徴はメモ・内勤連絡へ）" : ""}</div>` : "");
  }
  if(k === "state"){
    const sv = n.replace(/\s/g, "");
    return `<select id="${id}" class="pffSel" data-orig="${esc(n)}" ${dis}><option value="">えらぶ</option>${PF_STATES.map(v => `<option ${sv === v ? "selected" : ""}>${v}</option>`).join("")}</select>`
      + (n && !PF_STATES.includes(sv) ? `<div class="pffOld">前の書き方：${esc(n)}</div>` : "");
  }
  const z = pfSzParse(n), ok = [z.t, z.b, z.w, z.h].every(Boolean) && z.c, s = ok ? `T${z.t}-B${z.b}(${z.c})-W${z.w}-H${z.h}` : "";
  const box = (kk, ph) => `<input id="${id}-${kk}" class="pffNum pffSz" type="number" inputmode="numeric" value="${z[kk]}" placeholder="${ph}" oninput="pfSzJoin('${id}')" ${dis}>`;
  return `<div class="pffSzRow"><span>T${box("t", "158")}</span><span>B${box("b", "82")}(<select id="${id}-c" class="pffSel" onchange="pfSzJoin('${id}')" ${dis}><option value="">カップ</option>${"ABCDEFGHIJKL".split("").map(c => `<option ${z.c === c ? "selected" : ""}>${c}</option>`).join("")}</select>)</span>
    <span>W${box("w", "58")}</span><span>H${box("h", "85")}</span></div>
    <input type="hidden" id="${id}" value="${esc(s || n)}"><div class="pffOld" id="${id}-pv">${s ? "公式HPにはこうのります：" + esc(s) : n ? "⚠️ 前の書き方：" + esc(n) + "（T・B・カップ・W・H をぜんぶ入れてください）" : ""}</div>`;
}
// 保存の前に：入っているものが形に合っているか（空はOK）。だめなら理由
function pfFmtCheck(prefix){
  if(!$(prefix + "age")) return "";
  const v = id => (($(id) || {}).value || "").trim();
  const age = v(prefix + "age"), ps = $(prefix + "psize-n") ? v(prefix + "psize-n") : v(prefix + "psize");
  if(age && !(/^\d+$/.test(age) && +age >= 18 && +age <= 60)) return "年齢は数字で入れてください（18〜60）";
  if(ps && !(/^\d+$/.test(ps) && +ps >= 5 && +ps <= 35)) return "Pサイズは数字で入れてください（例：15）";
  const sz = pfSzJoin(prefix + "size"); if(sz.any && !sz.s) return "サイズは T・B・カップ・W・H をぜんぶ入れてください";
  const st = $(prefix + "state"); if(st && !st.value && st.dataset.orig) return "状態（竿/玉）をえらんでください（前の書き方：" + st.dataset.orig + "）";
  return "";
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .pffNum{width:70px !important;text-align:center} .pffSz{width:56px !important}
  .pffSel{width:auto !important;min-width:72px}
  .pffSzRow{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;font-weight:700;font-size:13px} .pffSzRow>span{display:inline-flex;align-items:center;gap:2px;white-space:nowrap}
  .pffRow{display:inline-flex;align-items:center;gap:4px}
  .pffPs{display:flex;width:100%} .pffNote{flex:1;min-width:0;width:auto !important}
  .pffOld{font-size:11px;color:#9C8B8F;margin-top:2px}
</style>`);
