/* ============================================================
   💰 キャッシュフローの「出た」を入れる部品（2026/12/25 店長）— cashflow.html と kaishu.html（回収明細）でいっしょに使う
   ・領収書の日付は数字で入れる：「12/25」→ 2026/12/25、12月に「1/1」→ 2027/1/1（今日にいちばん近い年）
   ・キャスト名は えらぶだけ：あかさたな… の行 → その行の子（あいうえお順）
   ・同じ日・同じ金額の領収書は「3枚」で1行 → 入れると枚数ぶんの行になる
   ============================================================ */
const CFE = (() => {
  const GY = [["あ","あいうえおぁぃぅぇぉゔ"],["か","かきくけこがぎぐげご"],["さ","さしすせそざじずぜぞ"],["た","たちつてとだぢづでどっ"],["な","なにぬねの"],
    ["は","はひふへほばびぶべぼぱぴぷぺぽ"],["ま","まみむめも"],["や","やゆよゃゅょ"],["ら","らりるれろ"],["わ","わをんゎ"]];
  const hira = s => String(s || "").replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60)).trim();
  const gyouOf = s => { const ch = hira(s).charAt(0), g = GY.find(([, x]) => x.includes(ch)); return g ? g[0] : "他"; };
  const z2h = s => String(s || "").replace(/[０-９／－．]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).replace(/[年月]/g, "/").replace(/日/g, "");
  const pad = n => String(n).padStart(2, "0");
  const e = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // 「12/25」「1225」「2026/12/25」「12.25」→ YYYY-MM-DD（年がないときは、今日にいちばん近い年）
  function ymd(text, base){
    const t = z2h(text).trim(); if(!t) return "";
    let y = 0, m = 0, d = 0, mt;
    if((mt = t.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/))){ y = +mt[1]; m = +mt[2]; d = +mt[3]; }
    else if((mt = t.match(/^(\d{1,2})[\/\-.](\d{1,2})$/))){ m = +mt[1]; d = +mt[2]; }
    else if((mt = t.match(/^(\d{1,2})(\d{2})$/))){ m = +mt[1]; d = +mt[2]; }
    else return "";
    if(m < 1 || m > 12 || d < 1 || d > 31) return "";
    const b = base ? new Date(base + "T12:00:00") : new Date();
    if(!y){
      const by = b.getFullYear();
      y = [by - 1, by, by + 1].map(yy => [yy, Math.abs(new Date(yy, m - 1, d, 12) - b)]).sort((p, q) => p[1] - q[1])[0][0];
    }
    const dt = new Date(y, m - 1, d, 12);
    if(dt.getMonth() !== m - 1) return "";   // 2/30 など
    return `${y}-${pad(m)}-${pad(d)}`;
  }
  const md = s => { const p = String(s).split("-"); return `${Number(p[1])}/${Number(p[2])}`; };
  const slash = s => { const p = String(s).split("-"); return `${p[0]}/${Number(p[1])}/${Number(p[2])}`; };
  // キャスト（在籍・新人）を読みやすく：[{ id, name, g }] あいうえお順
  function castList(all){
    return (all || []).filter(c => c.status === "active" || c.status === "new")
      .map(c => ({ id: c.id, name: c.official_name || c.temp_name || c.id, k: hira(c.kana || c.official_name || c.temp_name || "") }))
      .map(c => Object.assign(c, { g: gyouOf(c.k) })).sort((a, b) => a.k.localeCompare(b.k, "ja"));
  }
  // 行の入力欄（日付・枚数・金額）
  function lineHtml(p, i, L){
    const d = L.d ? md(L.d) : (L.t || "");
    return `<div class="cfeL" data-i="${i}" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:3px 0">
      <input class="cfeD" value="${e(d)}" placeholder="12/25" inputmode="numeric" style="width:84px" oninput="CFE.hint(this)">
      <span class="cfeY" style="font-size:12px;color:#2e8b57;min-width:92px">${L.d ? "→ " + slash(L.d) : ""}</span>
      <input class="cfeN" type="number" min="1" value="${e(L.n || 1)}" style="width:64px" oninput="CFE.sum('${p}')"><span>枚 ×</span>
      <input class="cfeA" type="number" min="0" value="${e(L.a == null ? "" : L.a)}" placeholder="1枚の金額" inputmode="numeric" style="width:110px" oninput="CFE.sum('${p}')"><span>円</span>
      <button type="button" class="btn btn-ghost btn-sm" title="この行を消す" onclick="this.closest('.cfeL').remove();CFE.sum('${p}')">✕</button></div>`;
  }
  function hint(inp){
    const y = inp.parentNode.querySelector(".cfeY"), v = ymd(inp.value, window.KB && KB.bizDateOf ? KB.bizDateOf() : "");
    y.textContent = !inp.value.trim() ? "" : v ? "→ " + slash(v) : "⚠️ 日付？";
    y.style.color = v || !inp.value.trim() ? "#2e8b57" : "#c0392b";
  }
  function addLine(p){ const box = document.getElementById(p + "Lines"); const n = box.querySelectorAll(".cfeL").length; box.insertAdjacentHTML("beforeend", lineHtml(p, n, {})); sum(p); }
  function lines(p){
    const base = window.KB && KB.bizDateOf ? KB.bizDateOf() : "";
    return [...document.querySelectorAll(`#${p}Lines .cfeL`)].map(r => ({ t: r.querySelector(".cfeD").value.trim(), d: r.querySelector(".cfeD").value.trim() ? ymd(r.querySelector(".cfeD").value, base) : base,
      n: Math.max(0, Math.round(Number(r.querySelector(".cfeN").value) || 0)), a: Math.round(Number(r.querySelector(".cfeA").value) || 0) }));
  }
  function sum(p){
    const L = lines(p), n = L.reduce((s, x) => s + x.n, 0), y = L.reduce((s, x) => s + x.n * x.a, 0), el = document.getElementById(p + "Sum");
    if(!el) return;
    const want = Number(el.dataset.want || 0);
    el.innerHTML = `合計 <b>${n}枚・${y.toLocaleString()}円</b>` + (want ? (y === want ? ` <span style="color:#2e8b57">✅ 交通費・プラス ${want.toLocaleString()}円 と合っています</span>` : ` <span style="color:#c0392b;font-weight:800">⚠️ 交通費・プラスは ${want.toLocaleString()}円（${(y - want > 0 ? "+" : "") + (y - want).toLocaleString()}円）</span>`) : "");
  }
  // フォーム全体。o = { p, casts, cid（決まっているキャスト）, castName, memo, shop, lines, want, shops, quick }
  function formHtml(o){
    const p = o.p, cs = o.casts || [], gs = GY.map(([g]) => g).concat(["他"]).filter(g => cs.some(c => c.g === g));
    const cur = o.cid ? cs.find(c => c.id === o.cid) : null, g0 = cur ? cur.g : "";
    const castBox = o.fixed ? `<b>${e(o.castName || (cur && cur.name) || "")}</b><span class="leg" style="margin:0 0 0 6px">（✅ した子）</span>`
      : `<input type="hidden" id="${p}G" value="${o.noCast ? "-" : g0}"><input type="hidden" id="${p}C" value="${e(o.cid || "")}">
        <div id="${p}GB" class="cfeGB" style="display:flex;gap:4px;flex-wrap:wrap">${gs.map(g => `<button type="button" data-g="${g}" onclick="CFE.pickG('${p}','${g}')">${g}</button>`).join("")}<button type="button" data-g="-" onclick="CFE.pickG('${p}','-')">キャストではない</button></div>
        <div id="${p}CB" class="cfeCB" style="display:flex;gap:4px;flex-wrap:wrap;margin-top:5px"></div>
        <style>.cfeGB button,.cfeCB button{font-family:inherit;font-size:14px;font-weight:800;border:1.5px solid #FFC2D1;background:#fff;color:#B0124F;border-radius:10px;padding:4px 11px;cursor:pointer;min-width:38px}.cfeGB button.on,.cfeCB button.on{background:#e5638c;border-color:#e5638c;color:#fff}</style>`;
    const ls = (o.lines && o.lines.length ? o.lines : [{}]);
    return `<div class="frm cfeF" id="${p}F">
      <label class="k">キャスト</label><div>${castBox}</div>
      <label class="k">収支内容</label><div><input id="${p}M" value="${e(o.memo || "")}" maxlength="60" placeholder="収支内容（例：交通費・タクシー）">
        <div class="qk">${(o.quick || []).map(w => `<button type="button" onclick="document.getElementById('${p}M').value='${w}'">${w}</button>`).join("")}</div></div>
      <label class="k">購入先</label><div><input id="${p}S" value="${e(o.shop || "")}" maxlength="60" list="${p}SL" placeholder="購入先（例：JR）"><datalist id="${p}SL">${(o.shops || []).map(s => `<option value="${e(s)}">`).join("")}</datalist></div>
      <label class="k">領収書</label><div><div id="${p}Lines">${ls.map((L, i) => lineHtml(p, i, L)).join("")}</div>
        <button type="button" class="btn btn-ghost btn-sm" onclick="CFE.addLine('${p}')">＋ 日付・金額のちがう領収書を足す</button>
        <div id="${p}Sum" data-want="${e(o.want || 0)}" style="margin-top:4px;font-size:13px"></div>
        <div class="leg" style="margin:4px 0 0">📅 日付は<b>数字だけ</b>でOK：「12/25」→ 2026/12/25。年は今日にいちばん近い年になります（12月に「1/1」→ 2027/1/1）。「2026/12/25」とも入れられます。<b>空欄 ＝ 今日の領収書</b><br>
        🧾 同じ日・同じ金額の領収書は、<b>枚数</b>を「3」にすれば1行でOK（入れると3行になります）。日付や金額がちがうときは「＋ 足す」</div></div>
    </div>`;
  }
  function castOpts(p, keep){
    const G = document.getElementById(p + "G"), C = document.getElementById(p + "C"), box = document.getElementById(p + "CB"); if(!G || !C || !box) return;
    const g = G.value || "", cs = (CFE._casts[p] || []).filter(c => c.g === g);
    if(keep != null) C.value = keep;
    if(!cs.some(c => c.id === C.value)) C.value = "";
    document.querySelectorAll(`#${p}GB button`).forEach(b => b.classList.toggle("on", b.dataset.g === g));
    box.innerHTML = g === "-" ? `<span class="leg" style="margin:0">（キャスト名なしで入ります）</span>` : !g ? `<span class="leg" style="margin:0">↑ 行をえらぶと、その行の子が出ます</span>`
      : cs.map(c => `<button type="button" data-id="${e(c.id)}" class="${c.id === C.value ? "on" : ""}" onclick="CFE.pickC('${p}',this.dataset.id)">${e(c.name)}</button>`).join("") || `<span class="leg" style="margin:0">この行の子はいません</span>`;
  }
  function pickG(p, g){ document.getElementById(p + "G").value = g; castOpts(p); }
  function pickC(p, id){ document.getElementById(p + "C").value = id; castOpts(p); }
  function mount(o){ CFE._casts[o.p] = o.casts || []; if(!o.fixed) castOpts(o.p); sum(o.p); document.querySelectorAll(`#${o.p}Lines .cfeD`).forEach(hint); }
  // 入れる行を作る。ok=false のときは why
  function read(o){
    const p = o.p, memo = (document.getElementById(p + "M").value || "").trim(), shop = (document.getElementById(p + "S").value || "").trim();
    let cid = o.fixed ? o.cid : "", cname = o.fixed ? o.castName : "";
    if(!o.fixed){
      const g = document.getElementById(p + "G").value;
      if(!g) return { ok: false, why: "キャストの行（あかさたな）をえらんでください（キャストでないときは「キャストではない」）" };
      if(g !== "-"){ cid = document.getElementById(p + "C").value; if(!cid) return { ok: false, why: "キャストをえらんでください" }; cname = ((CFE._casts[p] || []).find(c => c.id === cid) || {}).name || ""; }
    }
    if(!memo) return { ok: false, why: "収支内容を入れてください（交通費などのボタンでも入ります）" };
    const L = lines(p).filter(x => x.t || x.a);
    if(!L.length) return { ok: false, why: "領収書の日付と金額を入れてください" };
    for(const x of L){
      if(!x.d) return { ok: false, why: `「${x.t || "（空）"}」は日付になりません（例：12/25）` };
      if(!(x.n > 0)) return { ok: false, why: "枚数を入れてください" };
      if(!(x.a > 0)) return { ok: false, why: `${md(x.d)} の金額を入れてください` };
      if(x.n > 30) return { ok: false, why: "枚数が多すぎます（30枚まで）" };
    }
    const rows = [];
    L.forEach(x => { for(let k = 0; k < x.n; k++) rows.push({ memo: `${md(x.d)}${cname}${memo}`.slice(0, 80), shop, amount: x.a, rd: x.d }); });
    return { ok: true, rows, cid, cname, memo, shop, total: rows.reduce((s, r) => s + r.amount, 0) };
  }
  // 入っている行 → 同じ日・同じ金額をまとめた行（memo の先頭の「12/17」が領収書の日付。キャスト名を外したのこりが収支内容）
  function group(rows, cname, base){
    const out = [], info = { memo: "", shop: "" };
    rows.forEach(r => {
      const m = String(r.memo || "").match(/^(\d{1,2})\/(\d{1,2})(.*)$/), d = m ? ymd(m[1] + "/" + m[2], base || r.d) : "";
      let rest = m ? m[3] : String(r.memo || ""); if(cname && rest.startsWith(cname)) rest = rest.slice(cname.length);
      if(!info.memo) info.memo = rest; if(!info.shop) info.shop = r.shop || "";
      const a = Number(r.amount) || 0, hit = out.find(x => x.d === d && x.a === a);
      if(hit) hit.n++; else out.push({ d, t: d ? "" : "", a, n: 1 });
    });
    return Object.assign(info, { lines: out });
  }
  return { ymd, md, slash, castList, formHtml, mount, read, group, hint, sum, addLine, castOpts, pickG, pickC, lines, gyouOf, _casts: {} };
})();
