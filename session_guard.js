/* ============================================================
   session_guard.js … 内勤の退勤時刻で自動ログアウト（2026/10/22〜）
   ------------------------------------------------------------
   ポータルで選んだ担当（currentOperator）の、内勤カレンダーのシフト（naikin_shifts の "20-5" など）を見て、
   退勤時刻＋20分 になったら、このPCのログインを切る（ほかのPC・スマホのログインはそのまま）。
   ・10分前から下に「まもなくログアウト」と出す →「30分のばす」で延長できる（何回でも）
   ・その日にシフトがない（社長・休みの日の作業など）→ 今までどおりログインから20時間（各アプリのしくみ）
   ・シフトが終わってからログインしなおした人は、そのログインでは切らない（20時間のまま）
   全部のアプリ（ポータル・内勤カレンダー・サクラシフト・キャストプロフ・在籍作成ルーム・記録簿）で読みこむ。
   ログインは sakuramoong-app.github.io 全体で1つなので、どのアプリで切っても全部ログアウトになる。
   ============================================================ */
(function(){
  if (window.__sessionGuard) return;
  window.__sessionGuard = true;
  const SUPABASE_URL = "https://tuxqpqokbvkrckgxcfdn.supabase.co";
  const SUPABASE_KEY = "sb_publishable_PyvCZHSzYlaqauYbdZybng_zbftghak";
  const TOKEN_KEY = "sb-tuxqpqokbvkrckgxcfdn-auth-token";
  const STAFF_EMAIL = "naikin@sakuramoong.internal";
  const OPERATOR_KEY = "currentOperator";
  const EXT_KEY = "portalLogoutExt";   // {op, end, until}：「30分のばす」
  const OFF_KEY = "sessionGuardOff";   // "1"：この端末は退勤で切らない（店長の家のPC。端末登録のページで合言葉を入れて押す）
  const APP_SESSION_KEYS = ["portalStaffSession", "naikinSession", "naikinSessionExp", "profPortalSession", "roomPortalSession"];
  const STAFF_IDS = { "きゃ": "kya", "すや": "suya", "らん": "ran", "かみ": "kami", "わか": "waka" };
  const AFTER_MIN = 20, WARN_MIN = 10, EXTEND_MIN = 30, BEFORE_START_H = 3;   // 退勤＋20分でログアウト（2026/11/18 店長：5分→20分）
  const MIN = 60 * 1000;

  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const lsDel = k => { try { localStorage.removeItem(k); } catch (e) {} };
  // 👤 Googleで入った内勤は、通行証の印（staff_name・staff_role。SQL 192）でわかる
  function claimOf(token){ try { let p = String(token || "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); while (p.length % 4) p += "="; return JSON.parse(decodeURIComponent(escape(atob(p)))) || {}; } catch (e) { return {}; } }
  const isStaff = s => !!s && !!s.user && (String(s.user.email || "").toLowerCase() === STAFF_EMAIL || ["staff", "manager", "owner"].includes(claimOf(s.access_token).staff_role));
  const opOf = s => claimOf(s && s.access_token).staff_name || lsGet(OPERATOR_KEY) || "";   // Googleならその人、共通アカウントならポータルで選んだ担当者
  function session(){
    try { const s = JSON.parse(lsGet(TOKEN_KEY) || "null"); return s && s.access_token ? s : null; } catch (e) { return null; }
  }
  // ログインした時刻（トークンの amr。ポータルと同じ読み方）
  function loginAtMs(token){
    try {
      let p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      while (p.length % 4) p += "=";
      const amr = JSON.parse(atob(p)).amr || [];
      const pw = amr.filter(a => a.method === "password").map(a => a.timestamp);
      const all = amr.map(a => a.timestamp).filter(Boolean);
      return (pw.length ? Math.max(...pw) : (all.length ? Math.min(...all) : 0)) * 1000;
    } catch (e) { return 0; }
  }
  // 日本時間の日付 "2026-10-22"（n 日ずらす）と、その日の h時m分（日本時間）の時刻
  const jstDate = (ms, n) => new Date(ms + 9 * 3600e3 + (n || 0) * 864e5).toISOString().slice(0, 10);
  const jstAt = (ds, h, m) => Date.parse(ds + "T00:00:00+09:00") + (h * 60 + m) * MIN;
  // "20-5" / "12:30-20" → {start, end}（終わりが始まり以前なら次の日）
  function interval(ds, time){
    const m = String(time || "").match(/^(\d{1,2})(?::(\d{2}))?-(\d{1,2})(?::(\d{2}))?$/);
    if (!m) return null;
    const start = jstAt(ds, +m[1], +(m[2] || 0));
    let end = jstAt(ds, +m[3], +(m[4] || 0));
    if (end <= start) end += 24 * 60 * MIN;
    return { start, end };
  }

  let cache = { key: "", at: 0, list: [] };
  async function shiftsOf(staffId, token){
    const now = Date.now(), d0 = jstDate(now, -1), d1 = jstDate(now, 0), key = staffId + d0 + d1;
    if (cache.key === key && now - cache.at < 10 * MIN) return cache.list;
    const url = `${SUPABASE_URL}/rest/v1/naikin_shifts?select=date,time&staff_id=eq.${staffId}&date=in.(${d0},${d1})`;
    const r = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + token } });
    if (!r.ok) throw new Error("shift " + r.status);
    const rows = await r.json();
    cache = { key, at: now, list: rows.map(x => interval(x.date, x.time)).filter(Boolean) };
    return cache.list;
  }
  function extOf(op, end){
    try { const e = JSON.parse(lsGet(EXT_KEY) || "null"); return e && e.op === op && e.end === end ? e.until : 0; } catch (e) { return 0; }
  }
  const limitOf = (op, it) => Math.max(it.end + AFTER_MIN * MIN, extOf(op, it.end));

  // いまの状態：{ at: ログアウトする時刻, it: そのシフト } / null（このしくみでは切らない）
  async function plan(){
    const s = session();
    if (!isStaff(s)) return null;
    const op = opOf(s), staffId = STAFF_IDS[op];
    if (!staffId) return null;
    // 店長の家のPC：端末登録のページで「このPCは退勤で自動ログアウトしない」を押した端末は、きゃのときだけ20時間のまま
    if (op === "きゃ" && lsGet(OFF_KEY) === "1") return null;
    const list = await shiftsOf(staffId, s.access_token);
    const now = Date.now(), loginAt = loginAtMs(s.access_token);
    // いま入っているシフト（始まる3時間前〜退勤＋5分・延長ぶん）
    const cur = list.filter(it => now >= it.start - BEFORE_START_H * 3600e3 && now <= limitOf(op, it)).sort((a, b) => a.end - b.end)[0];
    if (cur) return { op, it: cur, at: limitOf(op, cur) };
    // シフト中にログインしていて、そのシフトが終わった → すぐ切る
    const ended = list.find(it => now > limitOf(op, it) && it.end > loginAt);
    if (ended) return { op, it: ended, at: now };
    return null;
  }

  async function logoutNow(){
    const s = session();
    APP_SESSION_KEYS.forEach(lsDel);
    lsDel(OPERATOR_KEY); lsDel(EXT_KEY);
    // このPCのログインだけ切る（scope=local：ほかのPC・スマホは切らない）
    if (s) { try { await fetch(`${SUPABASE_URL}/auth/v1/logout?scope=local`, { method: "POST", headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + s.access_token } }); } catch (e) {} }
    lsDel(TOKEN_KEY);
    location.href = "/portal/index.html?auto=shift";
  }

  const hm = ms => { const d = new Date(ms + 9 * 3600e3); return d.getUTCHours() + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
  function banner(p){
    let el = document.getElementById("sessionGuardBar");
    if (!p) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement("div");
      el.id = "sessionGuardBar";
      el.style.cssText = "position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;background:#FFF1F1;border:2.5px solid #E5484D;border-radius:16px;padding:12px 14px;box-shadow:0 6px 24px rgba(0,0,0,.25);font-family:inherit;font-size:14px;color:#5a2a2a;display:flex;gap:10px;align-items:center;flex-wrap:wrap";
      document.body.appendChild(el);
    }
    el.innerHTML = `<div style="flex:1;min-width:200px"><b style="color:#C62828">⏰ ${p.op}さんの退勤時刻（${hm(p.it.end)}）をすぎたので、${hm(p.at)} に自動でログアウトします</b><br><span style="font-size:12px">まだ作業するときは「30分のばす」を押してください。帰るときは「今ログアウトする」。</span></div>
      <button type="button" data-ext style="border:none;border-radius:12px;padding:10px 14px;background:#E5638C;color:#fff;font-weight:900;cursor:pointer;font-family:inherit">⏱ 30分のばす</button>
      <button type="button" data-out style="border:1.5px solid #ddd;border-radius:12px;padding:10px 14px;background:#fff;font-weight:900;cursor:pointer;font-family:inherit">今ログアウトする</button>`;
    el.querySelector("[data-ext]").onclick = () => {
      lsSet(EXT_KEY, JSON.stringify({ op: p.op, end: p.it.end, until: Math.max(p.at, Date.now()) + EXTEND_MIN * MIN }));
      tick();
    };
    el.querySelector("[data-out]").onclick = logoutNow;
  }

  let busy = false;
  async function tick(){
    if (busy) return; busy = true;
    try {
      const p = await plan();
      if (!p) { banner(null); return; }
      const left = p.at - Date.now();
      if (left <= 0) { await logoutNow(); return; }
      banner(left <= WARN_MIN * MIN ? p : null);
    } catch (e) { /* 読めないときは何もしない（今までどおり20時間） */ }
    finally { busy = false; }
  }
  /* ---------- 📱 スマホのとき（2026/11/02）
     ・開けるのは：ポータル・記録簿の受付（kiroku）・精算・キャスト台帳・顧客台帳（2026/11/20）・端末の登録・内勤カレンダー・在籍ルーム。ほかは「スマホでは開けません」
     ・回収明細は、店長・社長だけスマホでも開ける
     ・1分さわらないと画面をロック → ロックの合言葉（SQL 189。まだなら端末の合言葉）で解除（ページを開きなおしてもロックのまま） ---------- */
  const IS_PHONE = /iPhone|iPod|Android.+Mobile/i.test(navigator.userAgent) || (matchMedia("(max-width:640px)").matches && matchMedia("(pointer:coarse)").matches);
  const PHONE_OK = [/^\/portal\/?$/, /^\/portal\/index\.html$/, /^\/portal\/kirokubo\/(kiroku|settle|index|device|customers|cashflow)\.html$/, /^\/portal\/kirokubo\/?$/, /^\/naikin-shift\//, /^\/sakura-newcast\//];
  const LOCK_KEY = "phoneLockAt", LOCK_MIN = 1;
  const BOSS_OK = /^\/portal\/(kirokubo\/kaishu|worklog)\.html$/;   // 店長・社長だけ（店長作業ログもスマホで開ける。2026/11/6）
  const overlay = (html) => {
    let el = document.getElementById("phoneGuard");
    if (!el) { el = document.createElement("div"); el.id = "phoneGuard"; el.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#FFF0F5;display:flex;align-items:center;justify-content:center;padding:20px;font-family:inherit"; document.body.appendChild(el); }
    el.innerHTML = `<div style="width:100%;max-width:360px;background:#fff;border:2px solid #FFC2D1;border-radius:20px;padding:22px;text-align:center;line-height:1.8;color:#5C4B4F">${html}</div>`;
    return el;
  };
  function phoneBlock(){
    overlay(`<div style="font-size:40px">📱</div><div style="font-size:17px;font-weight:900;color:#e5638c">このページはスマホでは開けません</div>
      <div style="font-size:13.5px;margin:6px 0 14px">PCで開いてください。<br>スマホで使えるのは、記録簿の受付・精算、キャスト台帳、内勤カレンダー、在籍ルームです（回収明細は店長・社長だけ）。</div>
      <a href="/portal/index.html" style="display:inline-block;background:#e5638c;color:#fff;border-radius:99px;padding:10px 20px;font-weight:900;text-decoration:none">🏠 ポータルへ</a>`);
  }
  let lastAct = Date.now();
  function phoneLock(){
    lsSet(LOCK_KEY, String(Date.now()));
    const el = overlay(`<div style="font-size:40px">🔒</div><div style="font-size:17px;font-weight:900;color:#e5638c">画面をロックしました</div>
      <div style="font-size:13px;margin:4px 0 12px">1分さわらなかったので、ロックしました。<br>ロックの合言葉を入れてください。</div>
      <input type="password" id="pgPass" autocomplete="off" style="width:100%;box-sizing:border-box;font-size:18px;padding:12px;border:2px solid #FFC2D1;border-radius:12px;text-align:center;font-family:inherit">
      <div id="pgMsg" style="color:#c0392b;font-weight:800;font-size:13px;min-height:20px;margin-top:6px"></div>
      <button type="button" id="pgOk" style="width:100%;border:none;border-radius:99px;padding:12px;background:#e5638c;color:#fff;font-weight:900;font-size:16px;font-family:inherit">🔓 解除</button>`);
    const ok = async () => {
      const s = session(), v = el.querySelector("#pgPass").value;
      if (!s) { location.href = "/portal/index.html"; return; }
      try {
        const call = fn => fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + s.access_token, "Content-Type": "application/json" }, body: JSON.stringify({ p_pass: v }) });
        let r = await call("phone_lock_ok");
        if (r.status === 404) r = await call("device_pass_ok");   // SQL 189 の前は、端末の合言葉
        if (r.ok && (await r.json()) === true) { lsDel(LOCK_KEY); lastAct = Date.now(); el.remove(); return; }
        el.querySelector("#pgMsg").textContent = "合言葉がちがいます";
      } catch (e) { el.querySelector("#pgMsg").textContent = "確かめられませんでした（電波を確かめてください）"; }
    };
    el.querySelector("#pgOk").onclick = ok;
    el.querySelector("#pgPass").onkeydown = e => { if (e.key === "Enter") ok(); };
  }
  function phoneSetup(){
    if (!IS_PHONE) return;
    const s = session();
    if (!isStaff(s)) return;   // 内勤のログインのときだけ
    const role = claimOf(s.access_token).staff_role;
    const boss = ["staff", "manager", "owner"].includes(role) ? ["manager", "owner"].includes(role) : false;   // 共通アカウントでは、店長・社長あつかいにしない
    if (!PHONE_OK.some(re => re.test(location.pathname)) && !(boss && BOSS_OK.test(location.pathname))) { phoneBlock(); return; }
    if (lsGet(LOCK_KEY)) { phoneLock(); return; }   // 開きなおしてもロックのまま
    ["pointerdown", "keydown", "touchstart", "scroll"].forEach(ev => document.addEventListener(ev, () => { if (!lsGet(LOCK_KEY)) lastAct = Date.now(); }, { passive: true, capture: true }));
    const check = () => { if (!document.getElementById("phoneGuard") && Date.now() - lastAct >= LOCK_MIN * MIN) phoneLock(); };
    setInterval(check, 10 * 1000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
  }
  window.SessionGuard = { tick, plan };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", phoneSetup); else phoneSetup();
  const start = () => { tick(); setInterval(tick, 30 * 1000); };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") tick(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

/* ============================================================
   🌙 ダークモード（全部の内勤アプリ共通。2026/11/4 → 11/30 作りなおし）
   ・右下の 🌙／☀️ で切りかえ。この端末（ブラウザ）に覚える（ポータル・記録簿・サクラシフトなど、同じ場所のアプリは全部同じ設定）
   ・11/30 店長「ネオン街っぽい」「ライトとダークのちがいは、文字と背景だけ。ほかの色はそのまま」
     → 色をひっくり返すのをやめた。明るい背景だけ暗く（色みは少し残す）・黒っぽい文字だけ白っぽく・うすい線は暗く
       ボタンやチップのこい色・写真・絵文字はそのまま
   ・しくみ：画面の部品の色を読んで、変える色だけ「data-kbd」の決まり（!important）で上からぬる（元の色はさわらない → 戻すと元どおり）
   ============================================================ */
(function(){
  if (window.__kbDark) return; window.__kbDark = true;
  const KEY = "kbDarkMode";
  const get = () => { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } };
  const css = document.createElement("style");
  css.textContent = `
    html.kb-dark{color-scheme:dark;background:#17171B !important}   /* 12/17：在籍ルームは html に白を !important でつけていて、下が白いままだった */
    html.kb-dark.kb-pending body{visibility:hidden}
    html.kb-dark *,html.kb-dark *::before,html.kb-dark *::after{transition-property:transform,opacity !important}
    html.kb-dark ::placeholder{color:#8E8E98 !important}
    #kbDarkBtn{position:fixed;left:12px;bottom:58px;z-index:9400;width:40px;height:40px;border-radius:50%;border:1.5px solid #ffc2d1;background:#fff;font-size:18px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.18);display:flex;align-items:center;justify-content:center;padding:0;}
    html.kb-dark #kbDarkBtn{background:#2A2A30;border-color:#55505A}`;
  (document.head || document.documentElement).appendChild(css);
  const rules = document.createElement("style"); rules.id = "kbDarkRules";
  // ---- 色の計算 ----
  const parse = s => { const m = /rgba?\(([^)]+)\)/.exec(s || ""); if (!m) return null; const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const hsl = c => { const r = c.r / 255, g = c.g / 255, b = c.b / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
    if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return { h, s, l, a: c.a }; };
  const rgb = (h, s, l, a) => { const f = n => { const k = (n + h * 12) % 12, x = s * Math.min(l, 1 - l); return Math.round(255 * (l - x * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return a < 1 ? `rgba(${f(0)}, ${f(8)}, ${f(4)}, ${a})` : `rgb(${f(0)}, ${f(8)}, ${f(4)})`; };
  const darkBg = c => { const x = hsl(c); if (x.l < .8) return null; return rgb(x.h, Math.min(x.s, .5) * .3, .11 + (1 - x.l) * .6, x.a); };      // 白 → こいグレー／うすいピンク → こいピンクみのグレー
  const lightText = c => { const x = hsl(c); if (x.l > .46) return null; return rgb(x.h, x.s * .75, .9 - x.l * .35, x.a); };                     // 黒 → 白っぽく／こい赤 → 明るい赤
  const darkLine = c => { const x = hsl(c); if (x.l < .74) return null; return rgb(x.h, x.s * .45, .3, x.a); };                                   // うすい線 → 暗い線
  const gradFix = s => s.replace(/rgba?\([^)]+\)/g, t => { const c = parse(t); return (c && darkBg(c)) || t; });
  const SKIP = /^(IMG|VIDEO|CANVAS|IFRAME|SVG|PATH|STYLE|SCRIPT|BR|HR|LINK|META|NOSCRIPT|PICTURE|SOURCE|HEAD|TITLE|HTML)$/i;
  const SIDES = ["top", "right", "bottom", "left"];
  const combos = new Map(); let on = false, obs = null;
  // 部品ごとの「ぬったあとの背景の明るさ」（文字を白くするかを決める：明るいまま残した背景（黄色の見出しなど）の上の文字は黒のまま）
  const bgL = new WeakMap();
  const under = el => { for (let p = el.parentElement; p; p = p.parentElement) if (bgL.has(p)) return bgL.get(p); return .1; };
  function want(el){
    const cs = getComputedStyle(el), out = [];
    const bg = parse(cs.backgroundColor);
    if (bg && bg.a > .02) { const d = darkBg(bg); if (d) out.push("background-color:" + d); bgL.set(el, d ? .15 : (bg.a < .5 ? under(el) : hsl(bg).l)); } else bgL.delete(el);
    const bi = cs.backgroundImage; if (bi && bi !== "none" && /gradient/.test(bi)) { const g = gradFix(bi); if (g !== bi) out.push("background-image:" + g);
      else if (!bgL.has(el)) { const ls = (bi.match(/rgba?\([^)]+\)/g) || []).map(parse).filter(Boolean).map(c => hsl(c).l); if (ls.length) bgL.set(el, ls.reduce((a, b) => a + b, 0) / ls.length); } }   // 明るいまま残したグラデーション（虹のボタンなど）は、文字を白くしない
    const fg = parse(cs.color), lightBg = (bgL.has(el) ? bgL.get(el) : under(el)) >= .55;
    if (fg && !lightBg) { const d = lightText(fg); if (d) out.push("color:" + d); }
    else if (fg && bgL.has(el) && hsl(fg).l < .46) out.push("color:" + cs.color);   // 明るいまま残した背景（黄色の見出しなど）は、文字を元の黒のままに（親の白い文字をひきつがない）
    else if (fg && bgL.has(el) && bgL.get(el) >= .68 && hsl(fg).l > .6 && el.parentElement && getComputedStyle(el.parentElement).color === cs.color) out.push("color:#1E1A1C");   // 12/3：明るい背景の上に、親からひきついだ白い文字（エリアの見出し 池袋・五反田・出張）→ 黒に（明るい背景に白い文字は、もとの画面でもありえない）
    SIDES.forEach(sd => { if (parseFloat(cs.getPropertyValue(`border-${sd}-width`)) > 0) { const c = parse(cs.getPropertyValue(`border-${sd}-color`)), d = c && darkLine(c); if (d) out.push(`border-${sd}-color:` + d); } });
    return out.join(";");
  }
  function idOf(decl){
    if (!combos.has(decl)) { const n = combos.size + 1; combos.set(decl, n); rules.textContent += `html.kb-dark [data-kbd="${n}"]:not(#kbd_a):not(#kbd_b):not(#kbd_c){${decl.split(";").map(x => x + " !important").join(";")}}\n`; }
    return combos.get(decl);
  }
  // まとめて：先にしるしを外す → 全部の色を読む → 全部書く（1つずつ読み書きすると遅い）
  function paint(list){
    const els = list.filter(el => el && el.nodeType === 1 && !SKIP.test(el.tagName) && el.id !== "kbDarkBtn" && el.isConnected);
    els.forEach(el => { if (el.hasAttribute("data-kbd")) el.removeAttribute("data-kbd"); });
    const w = els.map(el => { try { return want(el); } catch (e) { return ""; } });   // 1つでつまずいても、ほかはぬる（画面を止めない）
    els.forEach((el, i) => { if (w[i]) el.setAttribute("data-kbd", idOf(w[i])); });
  }
  const all = root => [root, ...root.querySelectorAll("*")];
  let queue = new Set(), timer = 0;
  const flush = () => { timer = 0; const l = [...queue]; queue = new Set(); if (on) { obs && obs.takeRecords(); paint(l); obs && obs.takeRecords(); } };
  const later = els => { els.forEach(e => queue.add(e)); if (!timer) timer = setTimeout(flush, 30); };   // 30ms まとめて（rAF だと、うしろのタブで止まる）
  function start(){
    if (!document.body) return;
    if (!rules.isConnected) (document.head || document.documentElement).appendChild(rules);
    paint(all(document.body));
    // 12/1 店長「読みこみなおすと、ライトとダークが高速で点滅してまぶしい」：新しい部品は、画面に出る前に（MutationObserver の中ですぐ）ぬる
    //   （前は 30ms あとにぬっていた → 記録簿は読みこみ中に部品をどんどん足すので、そのたびに白→暗がチカチカ）
    if (!obs) obs = new MutationObserver(ms => {
      const l = [];
      ms.forEach(m => { if (m.type === "childList") m.addedNodes.forEach(n => { if (n.nodeType === 1) l.push(...all(n)); }); else if (m.target.nodeType === 1) l.push(m.target); });
      if (l.length && on) { try { paint(l); } catch (e) { later(l); } obs && obs.takeRecords(); }
    });
    document.documentElement.classList.remove("kb-pending");
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "open"] });
  }
  function stop(){ if (obs) { obs.disconnect(); obs = null; } document.querySelectorAll("[data-kbd]").forEach(e => e.removeAttribute("data-kbd")); }
  const apply = v => {
    on = v; document.documentElement.classList.toggle("kb-dark", v);
    document.documentElement.style.background = v ? "#17171B" : "";   // ページの頭で先に暗くした分（白い一瞬を出さない）も、明るくするときは外す
    const b = document.getElementById("kbDarkBtn"); if (b) { b.textContent = v ? "☀️" : "🌙"; b.title = v ? "明るい画面にする" : "暗い画面（ダークモード）にする"; }
    if (v) start(); else stop();
  };
  window.kbDarkApply = apply;   // テスト用
  // 12/1 店長「カーソルを合わせると真っ白になる」：カーソルを合わせたとき（:hover）に色が変わる部品は、そのときの色を読んでぬりなおす。はなしたら、もとの色でぬりなおす
  const hoverChain = t => { const l = []; for (let e = t; e && e !== document.body && l.length < 5; e = e.parentElement) if (e.nodeType === 1) l.push(e); return l; };
  document.addEventListener("mouseover", e => { if (on && e.target && e.target.nodeType === 1) { try { paint(hoverChain(e.target)); obs && obs.takeRecords(); } catch (_e) {} } }, true);
  document.addEventListener("mouseout", e => { if (on && e.target && e.target.nodeType === 1) { const l = hoverChain(e.target); setTimeout(() => { try { paint(l); obs && obs.takeRecords(); } catch (_e) {} }, 0); } }, true);
  window.kbDarkHover = el => paint(hoverChain(el));   // テスト用
  // 色の決まり（css）を読みおわる前にぬると、白いままのところが出る → 読みおわったら、もう一度全部ぬる
  window.addEventListener("load", () => { if (on && document.body) paint(all(document.body)); });
  document.documentElement.classList.toggle("kb-dark", get());   // 読みこんですぐ（まぶしい一瞬を少なく）
  // ダークのときは、最初にぬり終わるまで中身を見せない（白い画面が一瞬出ないように）。何かあっても2秒で必ず出す
  if (get()) { document.documentElement.classList.add("kb-pending"); setTimeout(() => document.documentElement.classList.remove("kb-pending"), 2000); }
  const addBtn = () => {
    if (!document.getElementById("kbDarkBtn")) {
      const b = document.createElement("button"); b.id = "kbDarkBtn"; b.type = "button";
      b.addEventListener("click", () => { const v = !on; try { localStorage.setItem(KEY, v ? "1" : "0"); } catch (e) {} apply(v); });
      document.body.appendChild(b);
    }
    apply(get());
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addBtn); else addBtn();
  // ほかのタブで切りかえたら、こちらもそろえる
  window.addEventListener("storage", e => { if (e.key === KEY) apply(get()); });
})();

/* ============================================================
   👤 内勤のアイコン（2026/11/11）：記録簿の「👤 自分のアイコン」で変えたもの（kb_settings の staff_icons）を、全部のアプリで同じに
   ・この端末にとっておく（kbf_staff_icons。sakuramoong-app.github.io 全体で1つ）→ 各アプリは StaffIcons.patch(内勤の一覧) で絵文字・色を上書き
   ・開いたときに新しいのを読みにいく。変わっていたら "staff-icons" のお知らせ（アプリは描きなおせる）
   ============================================================ */
(function(){
  if (window.StaffIcons) return;
  const URL_ = "https://tuxqpqokbvkrckgxcfdn.supabase.co", KEY_ = "sb_publishable_PyvCZHSzYlaqauYbdZybng_zbftghak", TOKEN_KEY = "sb-tuxqpqokbvkrckgxcfdn-auth-token", LS = "kbf_staff_icons";
  const okCol = c => /^#[0-9a-fA-F]{3,8}$/.test(String(c || "")), okPic = p => /^https:\/\/[^\s"'<>]+$/.test(String(p || ""));
  function read(){ try { const v = JSON.parse(localStorage.getItem(LS) || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } }
  // 内勤の一覧（{ きゃ: {emoji,color} } でも [{name,emoji,color}] でも）を、変えたアイコンで上書き
  function patch(target){
    const m = read();
    const ap = (o, n) => { const x = o && n && m[n]; if (!x) return; if (x.e) o.emoji = String(x.e); if (okCol(x.c)) o.color = x.c; o.photo = okPic(x.p) ? x.p : ""; };
    if (Array.isArray(target)) target.forEach(o => ap(o, o && o.name)); else if (target && typeof target === "object") Object.keys(target).forEach(k => ap(target[k], k));
    return target;
  }
  async function refresh(){
    let s = null; try { s = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null"); } catch (e) {}
    if (!s || !s.access_token) return false;
    const r = await fetch(`${URL_}/rest/v1/kb_settings?select=value&key=eq.staff_icons`, { headers: { apikey: KEY_, Authorization: "Bearer " + s.access_token } });
    if (!r.ok) return false;
    const j = await r.json(), v = (Array.isArray(j) && j[0] && j[0].value) || {};
    const nw = JSON.stringify(v && typeof v === "object" && !Array.isArray(v) ? v : {});
    if (nw === (localStorage.getItem(LS) || "{}")) return false;
    try { localStorage.setItem(LS, nw); } catch (e) {}
    try { window.dispatchEvent(new Event("staff-icons")); } catch (e) {}
    return true;
  }
  // 表示用：Googleの写真にした人は丸い写真、ほかは絵文字（各アプリの名前の前に）
  function html(o){ const p = o && o.photo; return okPic(p) ? `<img src="${p}" alt="" referrerpolicy="no-referrer" style="width:1.35em;height:1.35em;border-radius:50%;object-fit:cover;vertical-align:-0.3em;box-shadow:0 0 0 1.5px ${okCol(o.color) ? o.color : "#ccc"}">` : String((o && o.emoji) || ""); }
  window.StaffIcons = { read, patch, refresh, html };
  setTimeout(() => { refresh().catch(() => {}); }, 300);
})();

/* 🔑 管理ページ・HP の一覧（2026/12/29 店長）：どの画面でも左下の 🔑 から。中身は kb_links.js（このファイルと同じ場所） */
(function(){
  try {
    const me = document.currentScript && document.currentScript.src;
    if (!me || window.__kbLinksLoad) return; window.__kbLinksLoad = true;
    const s = document.createElement("script"); s.src = new URL("kb_links.js?v=10", me).href; s.defer = true;
    (document.head || document.documentElement).appendChild(s);
  } catch (e) {}
})();
