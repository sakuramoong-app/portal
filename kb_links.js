/* ============================================================
   🔑 管理ページ・HP の一覧（2026/12/29 店長）
   ・ポータルのどの画面でも、左下（🌙 の上）の 🔑 から開く。公式HPの管理ページ・実際のページ・媒体の管理ページ … をグループごとに
   ・「開く」＝新しいタブで開く／「🔑 ログイン」＝PCの Chrome の追加（一括在籍登録アプリ 1.7〜）が ID・パスワードを入れてログインまで押す
   ・「📂 まとめて開く」＝そのグループを全部開く（ブックマークの「タブですべて開く」と同じ）
   ・ID・パスワードは Supabase の kb_links（SQL 1111）。内勤みんなが使える（店長 OK 12/29）。キャスト・外の人は読めない
   ・「⬇ ブックマークを取りこむ」：Chrome の「ブックマークをエクスポート」で作ったファイルから、フォルダごとに入れる
   ============================================================ */
(function(){
  if (window.__kbLinks) return; window.__kbLinks = true;
  if (window.self !== window.top) return;   // 小窓（iframe）の中には出さない
  const URL_ = "https://tuxqpqokbvkrckgxcfdn.supabase.co", KEY_ = "sb_publishable_PyvCZHSzYlaqauYbdZybng_zbftghak", TOKEN_KEY = "sb-tuxqpqokbvkrckgxcfdn-auth-token";
  const STAFF_EMAIL = "naikin@sakuramoong.internal";
  const claimOf = t => { try { let p = String(t || "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); while (p.length % 4) p += "="; return JSON.parse(decodeURIComponent(escape(atob(p)))) || {}; } catch (e) { return {}; } };
  const sess = () => { try { const s = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null"); return s && s.access_token ? s : null; } catch (e) { return null; } };
  const isStaff = s => !!s && !!s.user && (String(s.user.email || "").toLowerCase() === STAFF_EMAIL || ["staff", "manager", "owner"].includes(claimOf(s.access_token).staff_role));
  const isTencho = () => { const s = sess(); return !!s && claimOf(s.access_token).staff_role === "manager"; };   // 🤖 ロボットの取りこみは店長だけ（12/30）
  const who = () => { const s = sess(); return claimOf(s && s.access_token).staff_name || (() => { try { return localStorage.getItem("currentOperator") || ""; } catch (e) { return ""; } })(); };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const L = { rows: [], ok: false, grp: "", edit: false, q: "", form: null, err: "" };
  window.KBL = L;   // テスト用
  async function api(path, opt){
    const s = sess(); if (!s) throw new Error("ログインしていません");
    const r = await fetch(URL_ + "/rest/v1/" + path, Object.assign({}, opt, { headers: Object.assign({ apikey: KEY_, Authorization: "Bearer " + s.access_token, "Content-Type": "application/json", Prefer: "return=representation" }, (opt && opt.headers) || {}) }));
    const tx = await r.text(); const j = tx ? JSON.parse(tx) : null;
    if (!r.ok) throw new Error((j && (j.message || j.hint)) || ("エラー " + r.status));
    return j;
  }
  async function load(){
    try { L.rows = await api("kb_links?select=*&order=grp.asc,sort.asc,id.asc&limit=1000"); L.ok = true; L.err = ""; }   // 1000件OK（一覧は多くても数百）
    catch (e) { L.err = /kb_links/.test(String(e.message)) ? "表がまだありません（SQL 1111 を流してください）" : String(e.message || e); }
    paint();
  }
  const groups = () => { const g = []; L.rows.forEach(r => { if (!g.includes(r.grp)) g.push(r.grp); }); return g; };
  const hasExt = () => document.documentElement.dataset.kbExt === "1";
  let seq = 0;
  function extLogin(r){
    return new Promise(res => {
      const id = ++seq, done = ev => { if (ev.source === window && ev.data && ev.data.kbExtRes === "login" && ev.data.id === id) { window.removeEventListener("message", done); res(ev.data); } };
      window.addEventListener("message", done);
      window.postMessage({ kbExt: "login", id, url: r.url, user: r.login_id, pass: r.login_pass }, location.origin);
      setTimeout(() => { window.removeEventListener("message", done); res({ ok: false, error: "追加から返事がありません" }); }, 30000);
    });
  }
  function open1(id, login){
    const r = L.rows.find(x => x.id === id); if (!r || !r.url) return;
    if (login && hasExt()) { extLogin(r).then(x => { if (!x.ok && x.error) toast("🔑 " + r.name + "：" + x.error); }); return; }
    if (login && !hasExt()) toast("🔑 自動ログインは、PCの Chrome に「一括在籍登録アプリ」（1.7 から）が入っているときだけできます。ページだけ開きました");
    window.open(r.url, "_blank", "noopener");
  }
  // 12/30 店長：媒体ごとに「お客さんのページ」もまとめて開く
  function openAllPub(g){
    const l = L.rows.filter(r => r.grp === g && r.public_url);
    if (!l.length) return;
    // 1/1 店長：1つ目しか開かない（ブラウザが2つめから止める）→ 追加が入っていれば、追加に開いてもらう（止められない）
    if (hasExt()) { l.forEach(r => extLogin({ url: r.public_url })); return; }
    let n = 0; l.forEach(r => { const w = window.open(r.public_url, "_blank"); if (w) { try { w.opener = null; } catch (_e) {} n++; } });
    if (n < l.length) toast("ブラウザが2つめから止めました。アドレスバーの右の「ポップアップ」の印で「常に許可」にすると、全部開けます");
  }
  function openAll(g){
    const l = L.rows.filter(r => r.grp === g && r.url);
    if (!l.length) return;
    if (hasExt()) { l.forEach(r => extLogin(r)); return; }   // 追加があれば、パスワードの入っているものはログインまで
    let n = 0; l.forEach(r => { if (window.open(r.url, "_blank", "noopener")) n++; });
    if (n < l.length) toast("ブラウザが2つめから止めました。アドレスバーの右の「ポップアップ」の印で「常に許可」にすると、全部開けます");
  }
  function toast(t){ const el = document.getElementById("kblToast") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "kblToast" })); el.textContent = t; el.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 6000); }
  // 12/30 店長：媒体の名前は上に1つだけ。行は「媒体（お店）」→「お店」だけにする（さがしているときは全部の名前）
  function shortName(r){ const n = String(r.name || r.url || ""), g = String(r.grp || ""); const m = g && n.startsWith(g) ? n.slice(g.length).trim().match(/^[（(](.+)[）)]$/) : null; return m ? m[1] : (g && n.startsWith(g) && n.length > g.length ? n.slice(g.length).trim() : n); }
  function paint(){
    const p = document.getElementById("kblPanel"); if (!p) return;
    if (!p.classList.contains("show")) return;
    const gs = groups(); if (!gs.includes(L.grp)) L.grp = gs[0] || "";
    const q = L.q.trim().toLowerCase();
    const list = L.rows.filter(r => q ? (r.name + " " + r.url + " " + r.grp + " " + r.memo + " " + (r.public_url || "")).toLowerCase().includes(q) : r.grp === L.grp);
    const f = L.form;
    p.innerHTML = `<div class="kblH"><b>🔑 管理ページ・HP</b><span>
        <button type="button" data-a="add">＋ 足す</button><button type="button" data-a="edit" class="${L.edit ? "on" : ""}">✏️ 直す</button><button type="button" data-a="x" title="閉じる">×</button></span></div>
      ${L.err ? `<div class="kblErr">${esc(L.err)}</div>` : ""}
      <input class="kblQ" type="search" placeholder="🔎 さがす（名前・URL）" value="${esc(L.q)}">
      ${q ? "" : `<div class="kblG">${gs.map(g => `<button type="button" data-g="${esc(g)}" class="${g === L.grp ? "on" : ""}">📁 ${esc(g)}</button>`).join("")}</div>`}
      ${f ? formHtml(f, gs) : ""}
      ${!q && L.grp ? `<div class="kblGH">📁 ${esc(L.grp)}</div>` : ""}
      <div class="kblL">${list.map(r => `<div class="kblR">
          <span class="kblN" title="${esc(r.name + "　" + r.url)}">${esc(q ? (r.name || r.url) : shortName(r))}${r.memo ? `<small>${esc(r.memo)}</small>` : ""}</span>
          <span class="kblB">${L.edit ? `<button type="button" data-e="${r.id}">✏️</button>` : ""}
            <button type="button" data-o="${r.id}">開く</button>${r.login_pass ? `<button type="button" data-l="${r.id}" class="lg" title="${hasExt() ? "ID・パスワードを入れてログインまで" : "PCの Chrome に追加が入っているときだけ"}">🔑 ログイン</button>` : ""}${r.public_url ? `<button type="button" data-p="${r.id}" class="pb" title="${esc(r.public_url)}">👀 お客さんのページ</button>` : ""}</span></div>`).join("") || `<div class="kblNone">${L.ok ? "まだありません。「＋ 足す」か「⬇ ブックマークを取りこむ」で入れてください" : "読みこんでいます…"}</div>`}</div>
      <div class="kblF">${!q && L.grp && list.length ? `<button type="button" data-all="${esc(L.grp)}">📂 「${esc(L.grp)}」をまとめて開く</button>` : ""}${!q && L.grp && list.some(r => r.public_url) ? `<button type="button" data-allp="${esc(L.grp)}" class="pb">👀 「${esc(L.grp)}」のお客さんのページをまとめて開く</button>` : ""}
        ${L.edit && isTencho() ? `<button type="button" data-a="robot" class="kblImp">🤖 ロボットのID・パスワードを取りこむ</button><button type="button" data-a="pub" class="kblImp">👀 お客さんのページをさがす</button>` : ""}
        ${L.edit ? `<label class="kblImp">⬇ ブックマークを取りこむ<input type="file" accept=".html,.htm" hidden></label>` : ""}
        <small>${hasExt() ? "✅ 自動ログインの追加が入っています" : "自動ログインは PC の Chrome に「一括在籍登録アプリ」1.7 を入れると使えます"}</small></div>
      ${L.dbg && isTencho() ? `<div class="kblDbg"><b>🔧 手がかり</b> <button type="button" data-a="dbgcopy">📋 コピー</button> <button type="button" data-a="dbgx">消す</button><textarea readonly rows="5">${esc(L.dbg)}</textarea></div>` : ""}`;
  }
  function formHtml(f, gs){
    return `<div class="kblE"><b>${f.id ? "✏️ 直す" : "＋ 足す"}</b>
      <label>グループ<input data-f="grp" list="kblGl" value="${esc(f.grp)}"><datalist id="kblGl">${gs.map(g => `<option value="${esc(g)}">`).join("")}</datalist></label>
      <label>名前<input data-f="name" value="${esc(f.name)}" placeholder="例：1池袋 管理"></label>
      <label>URL<input data-f="url" value="${esc(f.url)}" placeholder="https://…（ログインの画面のURL）"></label>
      <label>お客さんのページ<input data-f="public_url" value="${esc(f.public_url || "")}" placeholder="https://…（お客さんが見るページ。なくてもOK）"></label>
      <label>ID<input data-f="login_id" value="${esc(f.login_id)}" autocomplete="off"></label>
      <label>パスワード<span class="kblPw"><input data-f="login_pass" type="password" value="${esc(f.login_pass)}" autocomplete="new-password"><button type="button" data-a="eye">👁</button></span></label>
      <label>メモ<input data-f="memo" value="${esc(f.memo)}"></label>
      <label>並び<input data-f="sort" type="number" value="${esc(f.sort)}" style="width:80px"></label>
      <div class="kblEB"><button type="button" data-a="save" class="go">保存</button><button type="button" data-a="cancel">やめる</button>${f.id ? `<button type="button" data-a="del" class="del">🗑 消す</button>` : ""}</div></div>`;
  }
  async function save(){
    const p = document.getElementById("kblPanel"), f = L.form; if (!f) return;
    p.querySelectorAll("[data-f]").forEach(el => { f[el.dataset.f] = el.value; });
    if (!f.url.trim()) { alert("URL を入れてください"); return; }
    const row = { grp: f.grp.trim() || "その他", name: f.name.trim(), url: f.url.trim(), login_id: f.login_id, login_pass: f.login_pass, memo: f.memo, sort: Number(f.sort) || 0, by_name: who(), at: new Date().toISOString() };
    if (L.rows.some(r => "public_url" in r) || String(f.public_url || "").trim()) row.public_url = String(f.public_url || "").trim();   // SQL 1115 の列
    try {
      if (f.id) await api("kb_links?id=eq." + f.id, { method: "PATCH", body: JSON.stringify(row) });
      else await api("kb_links", { method: "POST", body: JSON.stringify(row) });
      L.grp = row.grp; L.form = null; await load();
    } catch (e) { alert("保存できませんでした：" + (e.message || e)); }
  }
  async function del(){
    const f = L.form; if (!f || !f.id || !confirm("「" + (f.name || f.url) + "」を一覧から消しますか？")) return;
    try { await api("kb_links?id=eq." + f.id, { method: "DELETE" }); L.form = null; await load(); } catch (e) { alert("消せませんでした：" + (e.message || e)); }
  }
  // Chrome の「ブックマークをエクスポート」の HTML：<DT><H3>フォルダ</H3><DL> … <DT><A HREF=…>名前</A> …
  function parseBookmarks(html){
    const doc = new DOMParser().parseFromString(html, "text/html"), out = [];
    const walk = (dl, path) => { [...dl.children].forEach(dt => {
      const h = dt.querySelector(":scope > h3"), a = dt.querySelector(":scope > a"), sub = dt.querySelector(":scope > dl");
      if (h && sub) walk(sub, path.concat(h.textContent.trim()));
      else if (a && /^https?:/i.test(a.getAttribute("href") || "")) out.push({ grp: path.filter(x => !/^(ブックマーク バー|ブックマークバー|Bookmarks bar|その他のブックマーク|Other bookmarks)$/i.test(x)).slice(-1)[0] || "その他", name: a.textContent.trim(), url: a.getAttribute("href") });
    }); };
    const top = doc.querySelector("dl"); if (top) walk(top, []);
    return out;
  }
  window.kblParseBookmarks = parseBookmarks;   // テスト用
  async function importFile(file){
    const list = parseBookmarks(await file.text()), have = new Set(L.rows.map(r => r.url));
    const add = list.filter(x => !have.has(x.url));
    if (!add.length) { alert(list.length ? "全部もう入っています" : "ブックマークが見つかりませんでした"); return; }
    const gs = [...new Set(add.map(x => x.grp))];
    if (!confirm(`${add.length}件を入れます（グループ：${gs.join("・")}）。\nID・パスワードは、あとで ✏️ 直す から入れてください。よろしいですか？`)) return;
    try { const by = who(), at = new Date().toISOString(); await api("kb_links", { method: "POST", body: JSON.stringify(add.map((x, i) => ({ grp: x.grp, name: x.name, url: x.url, sort: i, by_name: by, at }))) }); L.grp = gs[0]; await load(); }
    catch (e) { alert("取りこめませんでした：" + (e.message || e)); }
  }
  // 🤖 ロボット（hp-shift-sync）が使っている ID・パスワード（Supabase の Secrets）を一覧に入れる。同じグループ・同じ名前があれば ID・パスワード・URL を新しくする
  async function fromRobot(){
    if (!isTencho()) { alert("店長だけ使えます"); return; }
    const s = sess(); if (!s) return;
    let j;
    try {
      const r = await fetch(URL_ + "/functions/v1/hp-shift-sync", { method: "POST", headers: { apikey: KEY_, Authorization: "Bearer " + s.access_token, "Content-Type": "application/json" }, body: JSON.stringify({ action: "kb_links_secrets" }) });
      j = await r.json().catch(() => null);
      if (!j || !j.ok || !Array.isArray(j.list)) throw new Error((j && j.error) || ("エラー " + r.status));
    } catch (e) { alert("ロボットから読めませんでした：" + (e.message || e)); return; }
    if (!j.list.length) { alert("ロボットのID・パスワードが見つかりませんでした（Supabase の hp-shift-sync が古いかも）"); return; }
    const key = x => x.grp + "\n" + x.name, have = new Map(L.rows.map(r => [key(r), r]));
    const add = j.list.filter(x => !have.has(key(x)));
    // URL は、前のロボットのまちがった URL のときだけ新しくする（手で直した URL は残す）12/30
    const oldUrl = u => /\/cgi-bin\/flogin\.cgi$|deli-fuzoku\.jp\/entry\/login$/.test(String(u || ""));
    const upd = j.list.filter(x => { const r = have.get(key(x)); return r && (r.login_id !== x.login_id || r.login_pass !== x.login_pass || (oldUrl(r.url) && r.url !== x.url)); });
    if (!add.length && !upd.length) { alert("全部もう入っています（" + j.list.length + "件）"); return; }
    const gs = [...new Set(add.concat(upd).map(x => x.grp))];
    if (!confirm(`ロボットの ID・パスワードを入れます。\n新しく ${add.length}件・新しくする ${upd.length}件（${gs.join("・")}）\nよろしいですか？`)) return;
    try {
      const by = who(), at = new Date().toISOString();
      if (add.length) await api("kb_links", { method: "POST", body: JSON.stringify(add.map((x, i) => Object.assign({}, x, { sort: i, by_name: by, at }))) });
      for (const x of upd) await api("kb_links?id=eq." + have.get(key(x)).id, { method: "PATCH", body: JSON.stringify(Object.assign({ login_id: x.login_id, login_pass: x.login_pass, by_name: by, at }, oldUrl(have.get(key(x)).url) ? { url: x.url } : {})) });
      L.grp = gs[0]; await load(); toast("🤖 " + (add.length + upd.length) + "件 入れました");
    } catch (e) { alert("入れられませんでした：" + (e.message || e)); }
  }
  window.kblFromRobot = fromRobot;   // テスト用
  // 👀 ロボットが管理画面から「お客さんのページ」をさがす（店長だけ・12/30）。まだ空の行だけに入れる（手で入れた URL はそのまま）
  const PUB_MEDIA = ["heaven", "pure", "joho", "nhf", "manzoku", "ekichika", "fuja", "delija"];
  async function findPublic(){
    if (!isTencho()) { alert("店長だけ使えます"); return; }
    if (!confirm("ロボットが媒体の管理画面に1店ずつ入って、お客さんのページのURLをさがします（数分かかります。管理画面には何も書きません）。\nまだお客さんのページが空の行だけに入れます。よろしいですか？")) return;
    const s = sess(); if (!s) return;
    await load();   // 12/30：SQL で空にしたあと、画面の古い一覧のままだと「全部見つかりました」になる → 先に読みなおす
    const got = [], miss = [], dbg = [];
    const MED_GRP = { heaven: "ヘブン", pure: "ぴゅあらば", joho: "口コミ情報局", nhf: "NHF", manzoku: "マンゾク", ekichika: "駅チカ", fuja: "風俗じゃぱん", delija: "デリヘルじゃぱん" };
    for (const m of PUB_MEDIA) {
      // もう全部入っている媒体はとばす。入っているお店も、ロボットにとばしてもらう（skip）12/30
      const mine = L.rows.filter(r => r.grp === MED_GRP[m]);
      if (mine.length && mine.every(r => r.public_url)) continue;
      const skip = mine.filter(r => r.public_url).map(r => r.name);
      let keys = null, n = 0;
      do {
        toast("👀 さがしています… " + MED_GRP[m] + (n ? "（つづき）" : ""));
        let j = null;
        try {
          const r = await fetch(URL_ + "/functions/v1/hp-shift-sync", { method: "POST", headers: { apikey: KEY_, Authorization: "Bearer " + s.access_token, "Content-Type": "application/json" }, body: JSON.stringify({ action: "kb_links_public", media: m, skip, keys }) });
          j = await r.json().catch(() => null);
        } catch (e) { j = null; }
        if (!j || !j.ok) { miss.push(MED_GRP[m] + "：" + ((j && j.error) || "ロボットの返事がありません（時間切れかも）")); break; }
        for (const x of j.list || []) {
          const row = L.rows.find(r => r.grp === j.grp && r.name === x.name);
          if (!x.url) { miss.push(x.name + (x.error ? "（" + x.error + "）" : "")); if (x.seen || x.pages || x.error) dbg.push("■ " + x.name + (x.error ? "\n" + x.error : "") + "\n" + (x.pages || []).join("\n") + "\n" + (x.seen || []).join("\n")); continue; }
          if (!row) { miss.push(x.name + "（一覧にない：先に 🤖 ID・パスワードを取りこむ）"); continue; }
          if (row.public_url) continue;
          try { await api("kb_links?id=eq." + row.id, { method: "PATCH", body: JSON.stringify({ public_url: x.url }) }); row.public_url = x.url; got.push(x.name); }
          catch (e) { miss.push(x.name + "（" + (e.message || e) + "）"); }
        }
        keys = Array.isArray(j.next) && j.next.length ? j.next : null; n++;
      } while (keys && n < 10);
    }
    L.dbg = dbg.length ? "👀 お客さんのページ 手がかり（" + new Date().toLocaleString("ja-JP") + "）\n" + dbg.join("\n\n") : "";
    await load();
    alert(`👀 お客さんのページ\n入れた：${got.length}件\n${miss.length ? "見つからなかった：" + miss.length + "件" + (L.dbg ? "\n🔑 の小窓の下に「🔧 手がかり」が出ます。📋 コピーして、チャットに貼ってください" : "") : "全部見つかりました"}\n\n入ったURLは「👀 お客さんのページ」で開いて、合っているか見てください`);
  }
  window.kblFindPublic = findPublic;   // テスト用
  function onClick(ev){
    const t = ev.target.closest("button,[data-g]"); if (!t) return;
    const d = t.dataset;
    if (d.g != null){ L.grp = d.g; paint(); return; }
    if (d.o){ open1(Number(d.o), false); return; }
    if (d.p){ const r = L.rows.find(x => x.id === Number(d.p)); if (r && r.public_url) window.open(r.public_url, "_blank", "noopener"); return; }
    if (d.l){ open1(Number(d.l), true); return; }
    if (d.all != null){ openAll(d.all); return; }
    if (d.allp != null){ openAllPub(d.allp); return; }
    if (d.e){ const r = L.rows.find(x => x.id === Number(d.e)); if (r) { L.form = Object.assign({}, r); paint(); } return; }
    if (d.a === "x"){ close(); return; }
    if (d.a === "edit"){ L.edit = !L.edit; paint(); return; }
    if (d.a === "add"){ L.form = { id: 0, grp: L.grp || "", name: "", url: "", public_url: "", login_id: "", login_pass: "", memo: "", sort: 0 }; paint(); return; }
    if (d.a === "cancel"){ L.form = null; paint(); return; }
    if (d.a === "save"){ save(); return; }
    if (d.a === "del"){ del(); return; }
    if (d.a === "robot"){ fromRobot(); return; }
    if (d.a === "pub"){ findPublic(); return; }
    if (d.a === "dbgcopy"){ const ta = t.parentNode.querySelector("textarea"); ta.select(); (navigator.clipboard ? navigator.clipboard.writeText(L.dbg) : Promise.reject()).then(() => toast("📋 コピーしました。チャットに貼ってください")).catch(() => { try { document.execCommand("copy"); toast("📋 コピーしました"); } catch (e) {} }); return; }
    if (d.a === "dbgx"){ L.dbg = ""; paint(); return; }
    if (d.a === "eye"){ const i = t.parentNode.querySelector("input"); i.type = i.type === "password" ? "text" : "password"; return; }
  }
  function close(){ const p = document.getElementById("kblPanel"); if (p) p.classList.remove("show"); }
  function toggle(){
    let p = document.getElementById("kblPanel");
    if (!p){
      p = document.createElement("div"); p.id = "kblPanel"; document.body.appendChild(p);
      p.addEventListener("click", onClick);
      p.addEventListener("input", ev => { if (ev.target.dataset.f && L.form) { L.form[ev.target.dataset.f] = ev.target.value; return; } if (ev.target.classList.contains("kblQ")) { L.q = ev.target.value; const pos = ev.target.selectionStart; paint(); const q = p.querySelector(".kblQ"); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (e) {} } } });
      p.addEventListener("change", ev => { if (ev.target.type === "file" && ev.target.files[0]) importFile(ev.target.files[0]); });
    }
    p.classList.toggle("show");
    if (p.classList.contains("show")) { paint(); load(); }
  }
  window.kblToggle = toggle;
  document.addEventListener("click", ev => {   // 外をクリックしたら閉じる
    const p = document.getElementById("kblPanel"); if (!p || !p.classList.contains("show")) return;
    if (!document.contains(ev.target) || ev.target.closest("#kblPanel,#kblBtn")) return;
    close();
  });
  function addBtn(){
    if (!isStaff(sess()) || document.getElementById("kblBtn")) return;
    const b = document.createElement("button"); b.id = "kblBtn"; b.type = "button"; b.textContent = "🔑"; b.title = "管理ページ・HP の一覧（自動ログイン）";
    b.addEventListener("click", toggle); document.body.appendChild(b);
  }
  document.head.insertAdjacentHTML("beforeend", `<style>
    #kblBtn{position:fixed;left:12px;bottom:106px;z-index:9400;width:40px;height:40px;border-radius:50%;border:1.5px solid #ffc2d1;background:#fff;font-size:18px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.18);display:flex;align-items:center;justify-content:center;padding:0}
    #kblPanel{display:none;position:fixed;left:60px;bottom:20px;z-index:9450;width:min(460px,calc(100vw - 72px));max-height:calc(100vh - 40px);overflow:auto;background:#fff;border:2px solid #F3D6E0;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.2);padding:10px 12px;font-size:13.5px;color:#4A3A40;font-family:inherit}
    #kblPanel.show{display:block}
    #kblPanel button{font-family:inherit;font-weight:700;font-size:12.5px;border:1.5px solid #F3D6E0;background:#fff;border-radius:99px;padding:3px 10px;cursor:pointer;color:inherit}
    #kblPanel button.on{background:#E5638C;color:#fff;border-color:#E5638C}
    .kblH{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px} .kblH span{display:flex;gap:4px}
    .kblQ{width:100%;box-sizing:border-box;border:1.5px solid #F3D6E0;border-radius:10px;padding:5px 8px;margin-bottom:6px;font-family:inherit}
    .kblG{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px}
    .kblR{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 2px;border-bottom:1px dashed #F3D6E0}
    .kblN{min-width:0;overflow-wrap:anywhere;font-weight:600} .kblGH{font-weight:700;color:#C2185B;padding:4px 2px;border-bottom:2px solid #F3D6E0} .kblN small{display:block;color:#8C7B80;font-size:11px}
    .kblB{display:flex;gap:4px;flex:0 0 auto} #kblPanel button.lg{background:#FFF0F6;border-color:#E5638C;color:#C2185B} #kblPanel button.pb{background:#F2F7FF;border-color:#7FA6E6;color:#2457A8} .kblDbg{margin-top:8px;font-size:12px} .kblDbg textarea{width:100%;box-sizing:border-box;font-size:11px;margin-top:4px}
    .kblF{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px} .kblF small{color:#8C7B80;font-size:11px;width:100%}
    .kblImp{font-weight:700;font-size:12.5px;border:1.5px dashed #F3D6E0;border-radius:99px;padding:3px 10px;cursor:pointer}
    .kblE{border:1.5px solid #F3D6E0;border-radius:12px;padding:8px;margin:6px 0;background:#FFF8FB;display:grid;gap:4px}
    .kblE label{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700} .kblE input{flex:1;min-width:0;border:1.5px solid #F3D6E0;border-radius:8px;padding:4px 6px;font-family:inherit}
    .kblPw{display:flex;flex:1;gap:4px} .kblEB{display:flex;gap:6px;margin-top:4px} #kblPanel button.go{background:#E5638C;color:#fff;border-color:#E5638C} #kblPanel button.del{color:#B42318;margin-left:auto}
    .kblErr{background:#FFF1F1;color:#B42318;border-radius:8px;padding:4px 8px;margin-bottom:6px;font-size:12px} .kblNone{color:#8C7B80;padding:8px 2px}
    #kblToast{position:fixed;left:60px;bottom:110px;z-index:9460;max-width:min(420px,calc(100vw - 80px));background:#4A3A40;color:#fff;border-radius:12px;padding:8px 12px;font-size:12.5px;opacity:0;pointer-events:none;transition:opacity .2s} #kblToast.show{opacity:1}
    html.kb-dark #kblBtn{background:#2A2A30;border-color:#55505A} html.kb-dark #kblPanel{background:#26262B;color:#eee;border-color:#55505A}
    html.kb-dark #kblPanel button{background:#2C2C33;border-color:#55505A} html.kb-dark .kblE{background:#2C2C33} html.kb-dark .kblE input,html.kb-dark .kblQ{background:#1F1F24;color:#eee;border-color:#55505A}
    @media print{#kblBtn,#kblPanel{display:none !important}}
    body.mob:has(#formBg.show) #kblBtn, body:has(#cwBg.show) #kblBtn{display:none !important}
  </style>`);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addBtn); else addBtn();
})();
