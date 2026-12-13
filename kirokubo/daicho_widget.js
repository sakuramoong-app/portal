/* ============================================================
   📷 写メ日記ウィジェット（2026/12/14 店長）
   ・お店ごとに出すウィジェット
       池袋 → 池袋ヘブン ／ ラナ鶯谷・ラナ錦糸町 → ラナ鶯谷ヘブン
       ドレス・ピーチ・逆AF・キューティー・極門・エイティーン → 口コミ情報局（そのお店）。色はお店のイメージカラー
   ・女の子の番号はキャストに1回だけ入れる（master_casts.onboarding.wid）
       hv_sakuramoon / hv_lana_uguisu ＝ ヘブンの girlId
       jo_<お店> ＝ 情報局の女の子の id、jo_<お店>_sh ＝ 情報局のお店の番号
   ・番号はロボット（widget_id）が名前で探してくる。写メ日記の登録の流れのあとにも自動で
   ============================================================ */
const WG = {
  sakuramoon:  { kind: "hv", src: "sakuramoon",  shop: "1210007164", label: "池袋ヘブン" },
  lana_uguisu: { kind: "hv", src: "lana_uguisu", shop: "1200004722", label: "ラナ鶯谷ヘブン" },
  lana_kinshi: { kind: "hv", src: "lana_uguisu", shop: "1200004722", label: "ラナ鶯谷ヘブン" },
  dressgarden: { kind: "jo", src: "dressgarden", ct: "lightblue", bg: "#39a5ff", dk: "#2781cc", label: "情報局 ドレスガーデン" },
  peachmoon:   { kind: "jo", src: "peachmoon",   ct: "pink",      bg: "#ff8fb8", dk: "#e0679a", label: "情報局 ピーチムーン" },
  gyakuanal:   { kind: "jo", src: "gyakuanal",   ct: "purple",    bg: "#9b5de5", dk: "#7136b8", label: "情報局 逆AF倶楽部" },
  cutie:       { kind: "jo", src: "cutie",       ct: "yellow",    bg: "#f2b400", dk: "#b88400", label: "情報局 キューティー" },
  gokumon:     { kind: "jo", src: "gokumon",     ct: "red",       bg: "#e53935", dk: "#b3261e", label: "情報局 極門" },
  eighteen:    { kind: "jo", src: "eighteen",    ct: "green",     bg: "#2fb35a", dk: "#1f8442", label: "情報局 エイティーン" },
};
const WG_SRC_LABEL = { hv_sakuramoon: "池袋ヘブン", hv_lana_uguisu: "ラナ鶯谷ヘブン", jo_dressgarden: "情報局 ドレス", jo_peachmoon: "情報局 ピーチ", jo_gyakuanal: "情報局 逆AF", jo_cutie: "情報局 キューティー", jo_gokumon: "情報局 極門", jo_eighteen: "情報局 18" };
const wgKey = mk => WG[mk] ? WG[mk].kind + "_" + WG[mk].src : "";
function wgCastOf(cid){
  const id = cid || (typeof tplCur !== "undefined" && tplCur && tplCur.cid) || (typeof pf !== "undefined" && pf && pf.c && pf.c.id) || "";
  return (typeof casts !== "undefined" && casts.find(x => x.id === id)) || null;
}
const wgIds = c => (c && c.onboarding && c.onboarding.wid) || {};
// このお店のウィジェットの番号（キャストに入っている番号）
function wgGid(mk, c){ const k = wgKey(mk); return k ? String(wgIds(c || wgCastOf())[k] || "").replace(/\D/g, "") : ""; }
function wgSh(mk, c){ const w = WG[mk]; return w && w.kind === "jo" ? String(wgIds(c || wgCastOf())["jo_" + w.src + "_sh"] || "").replace(/\D/g, "") : ""; }
// 口コミ情報局のウィジェット（情報局のカスタムバナー「ヒメ日記」スマホ版と同じ形。色だけお店の色）
function wgJoHtml(mk, gid, sh){
  const w = WG[mk]; if(!w || !gid || !sh) return "";
  const list = `https://fujoho.jp/index.php?p=shop_girl_girl_blog_list&amp;id=${gid}&amp;shopId=${sh}`;
  return `<div class="fujoho_custom_banner" style="position: relative;width: 310px;height: 235px;margin: 0 auto;"><a class="fujoho_header_area" target="_top" href="${list}" style="height: 40px;line-height: 40px;padding: 0 7px;display: block;background-color: ${w.bg};text-decoration: none;text-align: left;" ><span class="fujoho_banner_title" style="font-size: 16px;font-weight: bold;color: #fff;text-shadow: 1px 1px 0 ${w.dk};">ヒメ日記</span><span class="fujoho_btn_more" style="border-radius: 3px;font-size: 12px;color: #fff;height: 26px;line-height: 26px;display: inline-block;float: right;margin-top: 7px;padding: 0 6px;letter-spacing: -0.3px;background-color: ${w.dk};">もっと見る<span class="fujoho_btn_chevron_icon" style="margin-left: 2px;">&raquo;</span></span></a><div class="fujoho_iphone_scroll_size_box" style="height: 155px;margin: 0 auto;overflow: auto;-webkit-overflow-scrolling: touch;border-left: solid 1px ${w.bg};border-right: solid 1px ${w.bg};"><iframe class="fujoho_contents_box" frameborder="0" src="https://fujoho.jp/index.php?p=sp_shop_girl_girl_blog_list&amp;id=${gid}&amp;shopId=${sh}&amp;ct=color_${w.ct}&amp;iframe=ON2" style="width: 100%;height: 100%;display: block;"></iframe></div><div class="fujoho_footer_area" style="position: absolute;bottom: 0;width: 100%;padding: 10px 0;line-height: 19px;text-align: center;color: #fff;background-color: ${w.bg};text-shadow: 1px 1px 0px ${w.dk};text-decoration: none;"><div class="fujoho_centering_box"><a class="fujoho_site_name" target="_top" href="https://fujoho.jp/" style="font-size: 15px;font-weight: 700;color: #fff;margin-left: 3px;display: inline-block;white-space: nowrap;overflow: hidden;text-overflow: ellipsis;max-width: 100%;vertical-align: text-bottom;text-decoration: none;">口コミ風俗情報局</a></div></div></div><br />`;
}
// ヘブンのウィジェット（今までと同じ形）
function wgHvHtml(shop, gid){
  if(!shop || !gid) return "";
  return `<iframe id="preview" width="100%" style="border:none;" src="https://blogparts.cityheaven.net/widget/?shopId=${shop}&mode=3&type=21&girlId=${gid}&limitedKind=0&num=8&color=2&width=1130 " scrolling="no"></iframe>
<script>
window.addEventListener('message', function(e){
if(e.origin=="https://blogparts.cityheaven.net"){
document.getElementById('preview').height = e.data;
}
}, false);<\/script><br />
<br />`;
}
// 📷 ブロックの HTML。キャストの番号 → なければ、今の公式HPに入っていた番号（b.gid・b.sh）のまま
function wgBlockHtml(b, m, st){
  const mk = st && st.key, w = WG[mk];
  if(!w) return "";
  const gid = wgGid(mk) || String(b.gid || "").replace(/\D/g, "") || (w.kind === "hv" ? String((m && m.girlId) || "").replace(/\D/g, "") : "");
  if(w.kind === "hv") return wgHvHtml(w.shop, gid);
  return wgJoHtml(mk, gid, wgSh(mk) || String(b.sh || "").replace(/\D/g, ""));
}
// 公式HPのHTMLの中の、写メ日記ウィジェット → 番号
function wgReadNode(n){
  const src = n.getAttribute && n.getAttribute("src") || "", h = n.outerHTML || "";
  if(/blogparts\.cityheaven/.test(src)) return { gid: (src.match(/girlId=(\d+)/i) || [])[1] || "" };
  if(/fujoho_custom_banner/.test(n.getAttribute && n.getAttribute("class") || "") || /fujoho\.jp\/index\.php\?p=sp_shop_girl_girl_blog_list/.test(h)){
    const m = h.match(/blog_list&(?:amp;)?id=(\d+)&(?:amp;)?shopId=(\d+)/); return { gid: m ? m[1] : "", sh: m ? m[2] : "" };
  }
  return null;
}
// ---------- 番号をとってくる ----------
let wgAlias = null;
async function wgNames(c, mk){
  const n = [c.official_name, c.temp_name].map(s => String(s || "").trim()).filter(Boolean);
  if(["gokumon", "eighteen"].includes(mk)){
    if(!wgAlias){ try{ const r = q(await sb.from("shift_master").select("data").eq("id", 1).maybeSingle()); wgAlias = (r && r.data && r.data.castAliases) || {}; }catch(e){ wgAlias = {}; } }
    const a = (wgAlias[c.shift_name || c.official_name] || {})[mk === "gokumon" ? "極門" : "18"]; if(a) n.unshift(a);
  }
  return [...new Set(n)];
}
async function wgSave(cid, patch){
  const cur = casts.find(x => x.id === cid); if(!cur) return null;
  const o = Object.assign({}, cur.onboarding || {}); o.wid = Object.assign({}, o.wid || {}, patch);
  const u = q(await sb.from("master_casts").update({ onboarding: o }).eq("id", cid).select().single()) || { onboarding: o };
  casts = casts.map(y => y.id === cid ? Object.assign({}, y, { onboarding: u.onboarding }) : y);
  if(typeof pf !== "undefined" && pf && pf.c && pf.c.id === cid) pf.c = Object.assign({}, pf.c, { onboarding: u.onboarding });
  return u;
}
// このキャストの番号をとってくる（mks＝お店。なければ、在籍しているお店で必要なもの全部。force＝入っていてもとりなおす）
async function wgFetch(cid, mks, force){
  const c = casts.find(x => x.id === cid); if(!c) return [];
  const want = mks && mks.length ? mks : Object.keys(WG).filter(k => c.stores && c.stores[k]);
  const srcs = [...new Set(want.map(k => WG[k] && WG[k].src).filter(Boolean))];
  const out = [];
  for(const src of srcs){
    const k = (WG[src].kind) + "_" + src;
    if(!force && wgIds(casts.find(x => x.id === cid))[k]){ out.push({ src, ok: true, skip: true, id: wgIds(casts.find(x => x.id === cid))[k] }); continue; }
    try{
      const r = await hpFn({ action: "widget_id", store: src, names: await wgNames(c, src) });
      if(r && r.ok && r.id){
        const patch = { [k]: String(r.id) }; if(r.sh) patch[k + "_sh"] = String(r.sh);
        await wgSave(cid, patch); out.push({ src, ok: true, id: r.id, name: r.name, how: r.how });
      } else out.push({ src, ok: false, error: (r && r.error) || "見つかりませんでした" });
    }catch(e){ out.push({ src, ok: false, error: String(e.message || e) }); }
  }
  return out;
}
const wgMsg = rs => rs.map(r => `${WG_SRC_LABEL[(WG[r.src].kind) + "_" + r.src] || r.src}：${r.ok ? (r.skip ? "✅ " + r.id + "（入っていた）" : "✅ " + r.id + (r.name ? "（" + r.name + "）" : "")) : "⚠ " + r.error}`).join("\n");
// 🎨 テンプレで作る の中の「📷 写メ日記ウィジェット」の行（番号がなければ「とってくる」ボタン）
function wgLine(mk){
  const w = WG[mk]; if(!w) return "";
  const gid = wgGid(mk), sh = wgSh(mk), ok = gid && (w.kind === "hv" || sh);
  return `<div class="wgline ${ok ? "ok" : "ng"}">📷 写メ日記ウィジェット：<b>${esc(w.label)}</b> ${ok ? `女の子番号 <b>${esc(gid)}</b> ✅` : `<span>番号がまだありません</span>`}
    ${typeof CAN_EDIT === "undefined" || CAN_EDIT ? `<button type="button" class="btn btn-ghost btn-sm" onclick="wgFetchHere('${mk}',${ok ? "true" : "false"})">${ok ? "🔄 とりなおす" : "🔍 番号を自動でとってくる"}</button>` : ""}</div>`;
}
async function wgFetchHere(mk, force){
  const c = wgCastOf(); if(!c) return;
  if(force && !confirm(`${WG[mk].label}の番号を、もう一度とってきます。いいですか？`)) return;
  toast("📷 番号をとってきています…（10〜30秒）");
  const rs = await wgFetch(c.id, [mk], true);
  if(rs.some(r => !r.ok)) alert(wgMsg(rs)); else toast(wgMsg(rs));
  document.querySelectorAll(".wgline").forEach(el => { el.outerHTML = wgLine(mk); });
  try{ if(tplCur && tplCur.inline){ iePaint(); if(typeof ieSync === "function") ieSync(); } else if(tplCur){ tplPaint(true); } }catch(e){}
}
// 🩷 写メ日記の登録の流れのあと：まだない番号を全部とってくる（静かに）
async function wgAuto(cid){
  try{ const rs = await wgFetch(cid); const got = rs.filter(r => r.ok && !r.skip); const ng = rs.filter(r => !r.ok); return { got, ng, rs }; }catch(e){ return { got: [], ng: [], rs: [] }; }
}
// 写メ日記の流れの中に出す「📷 ウィジェットの番号」
function wgFlowHtml(cid){
  const c = casts.find(x => x.id === cid); if(!c) return "";
  const srcs = [...new Set(Object.keys(WG).filter(k => c.stores && c.stores[k]).map(k => WG[k].kind + "_" + WG[k].src))];
  if(!srcs.length) return "";
  const ids = wgIds(c);
  return `<div class="wgflow"><b>📷 写メ日記ウィジェットの女の子番号</b>（紹介文のウィジェットに使う。池袋・ラナ鶯谷はヘブン、ほかは口コミ情報局）
    <div class="wgids">${srcs.map(k => `<span class="${ids[k] ? "ok" : "ng"}">${esc(WG_SRC_LABEL[k] || k)}：${ids[k] ? esc(ids[k]) + " ✅" : "まだ"}</span>`).join("")}</div>
    ${CAN_EDIT ? `<button type="button" class="btn btn-ghost btn-sm" onclick="wgFlowFetch('${cid}')">🔍 まだない番号をとってくる</button>` : ""}</div>`;
}
async function wgFlowFetch(cid){
  const x = typeof NC_CUR !== "undefined" ? NC_CUR : null;
  if(x){ x.busy = true; x.msg = "⏳ 写メ日記ウィジェットの番号をとってきています…"; ncPaint(); }
  const r = await wgAuto(cid);
  if(x){ x.busy = false; x.msg = esc(wgMsg(r.rs)).replace(/\n/g, "<br>") || "とってくる番号はありませんでした"; ncPaint(); }
}
document.head.insertAdjacentHTML("beforeend", `<style>
  .wgline{margin-top:8px;padding:6px 10px;border-radius:10px;font-size:13px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .wgline.ok{background:#F0FAF3;color:#1E7A3C} .wgline.ng{background:#FFF6E8;color:#B7791F}
  .wgflow{margin:8px 0;padding:8px 10px;border:1.5px dashed #F2A7C3;border-radius:12px;background:#FFF7FA;font-size:13px}
  .wgids{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0} .wgids span{padding:2px 8px;border-radius:99px;font-size:12px} .wgids .ok{background:#E3F6E9;color:#1E7A3C} .wgids .ng{background:#FFF0D9;color:#B7791F}
</style>`);
