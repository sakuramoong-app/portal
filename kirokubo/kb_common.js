/* ============================================================
   kb_common.js — 記録簿（全ページ共通）
   ・Supabase につなぐ／ポータルのログイン（内勤・20時間）を確かめる
   ・担当者（ポータルで選んだ人）・作成中の「店長だけ直せる」
   ・ページの上の切りかえ（受付／キャスト台帳）
   ============================================================ */
(function(){
  const SUPABASE_URL = "https://tuxqpqokbvkrckgxcfdn.supabase.co";
  const SUPABASE_KEY = "sb_publishable_PyvCZHSzYlaqauYbdZybng_zbftghak";
  const STAFF_EMAIL = "naikin@sakuramoong.internal";
  const MANAGER_NAME = "きゃ";
  // 端末の合い鍵（このブラウザで1回だけ作って覚えておく）。見るたびにサーバーへ送り、登録した端末か確かめてもらう（SQL 125）
  function deviceKey(){
    let k = "";
    try{ k = localStorage.getItem("kbDeviceKey") || ""; }catch(e){}
    if(k.length < 40){
      const a = new Uint8Array(32); crypto.getRandomValues(a);
      k = Array.from(a, b=>b.toString(16).padStart(2, "0")).join("");
      try{ localStorage.setItem("kbDeviceKey", k); }catch(e){}
    }
    return k;
  }
  const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }, global: { headers: { "x-device-key": deviceKey() } } });

  // 🧪 練習モード（?practice=1）：「練習の日」（2000-01-01）に入れる。本物の画面と同じ。1時間で自動で消える（SQL 204）
  //   ・お客さんの情報・NG・場所・未精算・キャストの設定などは変えない（書いたふりだけ）。新しいお客さんは src='practice'
  //   ・練習の日以外の予約などは書きかえない（update・delete は練習の日だけ）
  //   ・練習でないときは、練習の日の予約・練習のお客さんを読まない（本番の画面・集計に出ない）
  const PRACTICE_DAY = "2000-01-01";
  const PRACTICE = new URLSearchParams(location.search).has("practice");
  const DAY_TABLES = ["kb_reservations", "kb_cast_days", "kb_staff_work", "kb_day_notes", "kb_seat_logs"];
  const PRACTICE_BLOCK = ["kb_cust_cast_ng", "kb_cust_rules", "kb_customer_places", "kb_unsettled", "kb_cust_history", "kb_envelope_checks", "kb_collections", "kb_handovers",
    "master_casts", "kb_cast_rules", "kb_settings", "prof_settings", "kb_media_fees", "kb_hotels", "kb_secrets", "staff_accounts", "kb_prices", "kb_back", "kb_options", "prof_hotels"];
  function fakeQ(){
    const p = Promise.resolve({ data: { id: 0 }, error: null });
    const px = new Proxy(function(){}, { get(_, k){ if(k === "then") return p.then.bind(p); if(k === "catch") return p.catch.bind(p); if(k === "finally") return p.finally.bind(p); return () => px; } });
    return px;
  }
  const toPractice = v => Array.isArray(v) ? v.map(toPractice) : (v && typeof v === "object" && "biz_date" in v ? Object.assign({}, v, { biz_date: PRACTICE_DAY }) : v);
  const _from = sb.from.bind(sb);
  sb.from = function(t){
    const b = _from(t);
    if(!PRACTICE){
      if(DAY_TABLES.includes(t) || t === "kb_customers"){
        const sel = b.select.bind(b);
        b.select = (...a) => t === "kb_customers" ? sel(...a).neq("src", "practice") : sel(...a).neq("biz_date", PRACTICE_DAY);
      }
      return b;
    }
    if(PRACTICE_BLOCK.includes(t)){ ["insert", "update", "upsert", "delete"].forEach(k => { b[k] = () => fakeQ(); }); return b; }
    if(t === "kb_customers"){
      const ins = b.insert.bind(b);
      b.insert = (v, o) => ins(Array.isArray(v) ? v.map(x => Object.assign({}, x, { src: "practice" })) : Object.assign({}, v, { src: "practice" }), o);
      ["update", "upsert", "delete"].forEach(k => { b[k] = () => fakeQ(); });
      return b;
    }
    if(DAY_TABLES.includes(t)){
      const ins = b.insert.bind(b), ups = b.upsert.bind(b), upd = b.update.bind(b), del = b.delete.bind(b);
      b.insert = (v, o) => ins(toPractice(v), o);
      b.upsert = (v, o) => ups(toPractice(v), o);
      b.update = (v, o) => upd(toPractice(v), o).eq("biz_date", PRACTICE_DAY);
      b.delete = o => del(o).eq("biz_date", PRACTICE_DAY);
    }
    return b;
  };
  if(PRACTICE){
    const _rpc = sb.rpc.bind(sb);
    sb.rpc = (fn, args, o) => ["kb_set_cast_hotel", "kb_daicho_import", "kb_daicho_clear", "kb_xl_day_import", "kb_xl_uns_import"].includes(fn) ? fakeQ() : _rpc(fn, args, o);
    document.addEventListener("DOMContentLoaded", () => {
      const bar = document.createElement("div");
      bar.style.cssText = "position:sticky;top:0;z-index:9000;background:#FFF1B8;border-bottom:2px solid #F2C94C;color:#6B5200;font-weight:800;font-size:14px;padding:8px 14px;text-align:center;line-height:1.6";
      const off = location.pathname.split("/").pop() || "kiroku.html";
      bar.innerHTML = `🧪 練習モード：ここで入れたものは本番には入りません。1時間で自動で消えます（お客さんの情報・NG・未精算は変わりません）　<a href="${off}" style="color:#B0213F">練習をやめる</a>`;
      document.body.prepend(bar);
    });
  }

  function loginAt(s){
    try{
      const p = JSON.parse(decodeURIComponent(escape(atob(s.access_token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")))));
      let t = 0; (p.amr || []).forEach(a=>{ if(a && Number(a.timestamp) > t) t = Number(a.timestamp); });
      return t;
    }catch(e){ return 0; }
  }
  async function staffSession(opts){
    const { data } = await sb.auth.getSession();
    const s = data && data.session;
    if(!s || !isStaffSession(s)) return null;   // 共通アカウント、または内勤の一覧のGoogleアカウント（SQL 192）
    if(Date.now() >= (loginAt(s) + 20*3600) * 1000) return null;
    // 作成中は、店長（きゃ）だけが開ける（キャスト台帳は別：ほかの内勤も見られる）。回収明細は社長も。画面の上での分け方
    if(!IS_BOSS && !(STAFF_OPEN && STAFF_PAGES.includes(PAGE)) && !namedOK()){ managerBlock(); return null; }   // 店長・社長は全部見られて直せる
    // 「登録した端末だけ」が ON で、この端末が登録されていない → 見せない（端末の登録ページは別）
    if(!(opts && opts.skipDevice)){
      const st = await deviceStatus();
      if(st && st.lock_on && !st.registered){ deviceBlock(); return null; }
    }
    return s;
  }
  let _devSt;
  async function deviceStatus(){
    if(_devSt !== undefined) return _devSt;
    try{ const r = await sb.rpc("device_status"); _devSt = r.error ? null : ((r.data && r.data[0]) || null); }catch(e){ _devSt = null; }
    return _devSt;
  }
  function deviceBlock(){
    const d = document.createElement("div");
    d.style.cssText = "position:fixed;inset:0;z-index:99999;background:#FBF7F8;display:flex;align-items:center;justify-content:center;padding:24px;font-family:inherit";
    d.innerHTML = `<div style="max-width:440px;background:#fff;border:2px solid #FFC2D1;border-radius:18px;padding:22px;text-align:center;line-height:1.8">
      <div style="font-size:40px">🔒</div><div style="font-size:17px;font-weight:800;color:#e5638c;margin:6px 0">この端末は登録されていません</div>
      <div style="font-size:13.5px;color:#5C4B4F">お客さんの情報があるページは、お店で登録した端末だけで見られます。<br>この端末を使う場合は、店長に登録してもらってください。</div>
      <div style="margin-top:14px"><a href="device.html" style="font-weight:800;color:#e5638c">🔑 端末の登録ページへ（店長用）</a></div></div>`;
    document.body.appendChild(d);
  }
  function managerBlock(){
    const d = document.createElement("div");
    d.style.cssText = "position:fixed;inset:0;z-index:99999;background:#FBF7F8;display:flex;align-items:center;justify-content:center;padding:24px;font-family:inherit";
    d.innerHTML = `<div style="max-width:440px;background:#fff;border:2px solid #FFC2D1;border-radius:18px;padding:22px;text-align:center;line-height:1.8">
      <div style="font-size:40px">🚧</div><div style="font-size:17px;font-weight:800;color:#e5638c;margin:6px 0">店長が準備中のページです</div>
      <div style="font-size:13.5px;color:#5C4B4F">できあがるまでは、店長（きゃ）だけが開けます。</div>
      <div style="margin-top:14px"><a href="index.html" style="font-weight:800;color:#e5638c">📒 キャスト台帳へ</a></div></div>`;
    document.body.appendChild(d);
  }
  // 👤 だれか：Googleで入った人は、通行証の印（staff_name・staff_role。SQL 192）でわかる。共通アカウントのときは、ポータルで選んだ担当者
  function claimOf(token){
    try{ let p = String(token || "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); while(p.length % 4) p += "="; return JSON.parse(decodeURIComponent(escape(atob(p)))) || {}; }catch(e){ return {}; }
  }
  function isStaffSession(s){ return !!s && !!s.user && (String(s.user.email || "").toLowerCase() === STAFF_EMAIL || ["staff", "manager", "owner"].includes(claimOf(s.access_token).staff_role)); }
  function myClaim(){ try{ const t = JSON.parse(localStorage.getItem("sb-tuxqpqokbvkrckgxcfdn-auth-token") || "null"); return t && t.access_token ? claimOf(t.access_token) : {}; }catch(e){ return {}; } }
  const CLAIM = myClaim(), GOOGLE = ["staff", "manager", "owner"].includes(CLAIM.staff_role);
  function operatorName(){ if(GOOGLE) return CLAIM.staff_name || ""; try{ return localStorage.getItem("currentOperator") || ""; }catch(e){ return ""; } }
  // 店長（きゃ）と社長のときだけ直せる。Googleで入った人は、内勤の一覧の役わり（店長・社長）で決まる
  const OWNER_NAME = "社長", IS_OWNER = GOOGLE && CLAIM.staff_role === "owner";   // 共通アカウントでは、社長にはなれない（Googleだけ）
  // 🔑 切りかえ（本番）のスイッチ：true にすると、内勤（Googleの内勤・共通アカウントの すや など）も 受付・精算・顧客台帳 を開けて直せる
  //    回収明細・集計・バックアップ・台帳の取りこみ・端末の登録は、ずっと店長・社長だけ
  const STAFF_OPEN = true;
  const STAFF_PAGES = ["kiroku.html", "settle.html", "customers.html", "cashflow.html", "pickup.html", "news.html"];   // 📰 月初更新（news.html）：12/19 店長「みんなにも見えるように」（前は店長だけ）   // 🌟 HPピックアップ（12/13：テンプレは内勤みんな）   // 💰 キャッシュフロー・キキララ（12/10）
  const PAGE = location.pathname.split("/").pop() || "index.html";
  const IS_BOSS = GOOGLE && ["manager", "owner"].includes(CLAIM.staff_role);
  // 🔑 名前で開けるページ（2026/11/19）：極門・五反田の売上は、店長・社長のほかに すや も（すやは極門だけ。ページの中で分ける）
  const NAMED_PAGES = { "substores.html": ["すや"] };
  function namedOK(page){ return (NAMED_PAGES[page || PAGE] || []).includes(operatorName()); }
  // 社長（owner）は見るだけ（直せない）2026/11/4 社長の希望。回収明細の「社長が受け取った」は IS_OWNER で別に動く
  const CAN_EDIT = !IS_OWNER && (IS_BOSS || (STAFF_OPEN && STAFF_PAGES.includes(PAGE)));   // 店長・社長はGoogleで入ったときだけ（共通アカウントでは、きゃ・社長は選べない）

  function q(res){ if(res.error) throw res.error; return res.data; }
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const yen = n => (Number(n)||0).toLocaleString("ja-JP") + "円";
  function toast(m){
    // うまくいかなかった知らせ（〜できませんでした・失敗・エラー）は、赤く大きく、押して閉じるまで出したまま（見落とさないように。2026/11/4）
    if(/できませんでした|失敗|エラー|error|Error|見つかりません/.test(String(m))){ errBox(m); return; }
    let t = document.getElementById("kbToast");
    if(!t){ t = document.createElement("div"); t.id = "kbToast"; t.className = "toast"; document.body.appendChild(t); }
    t.textContent = m; t.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(()=>t.classList.remove("show"), 2400);
  }
  function errBox(m){
    let b = document.getElementById("kbErrBox");
    if(!b){ b = document.createElement("div"); b.id = "kbErrBox"; b.style.cssText = "position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:99990;max-width:92vw;background:#FFE8EC;border:3px solid #D9304F;color:#9B1230;border-radius:14px;padding:12px 16px;font-size:15px;font-weight:800;box-shadow:0 8px 26px rgba(0,0,0,.25);display:flex;gap:12px;align-items:flex-start;line-height:1.6;font-family:inherit"; document.body.appendChild(b); }
    b.innerHTML = `<span style="font-size:20px">⚠️</span><span style="flex:1;white-space:pre-wrap"></span><button type="button" style="font-family:inherit;font-weight:800;border:1.5px solid #D9304F;background:#fff;color:#9B1230;border-radius:10px;padding:4px 10px;cursor:pointer">閉じる</button>`;
    b.children[1].textContent = String(m) + "\n（もう一度やってもだめなときは、このまま店長に見せてください）";
    b.querySelector("button").onclick = () => b.remove();
  }
  // ⏳ 登録中・読み込み中：画面のまんなかに出して、ほかを押せないようにする（二重に登録しないように）
  function busy(on, label){
    let o = document.getElementById("kbBusy");
    if(!on){ if(o) o.remove(); return; }
    if(!o){ o = document.createElement("div"); o.id = "kbBusy"; o.style.cssText = "position:fixed;inset:0;z-index:99980;background:rgba(40,20,30,.28);display:flex;align-items:center;justify-content:center;font-family:inherit"; document.body.appendChild(o); }
    o.innerHTML = `<div style="background:#fff;border:3px solid #F4A3BE;border-radius:16px;padding:16px 26px;font-size:17px;font-weight:900;color:#B2456B;box-shadow:0 8px 26px rgba(0,0,0,.2)">⏳ ${String(label || "保存しています…").replace(/[<>&]/g, "")}</div>`;
  }
  // 営業日（朝6時で切りかえ）。日本時間で計算
  function bizDateOf(d){ return PRACTICE ? PRACTICE_DAY : realBizDateOf(d); }   // 練習モードはいつも「練習の日」
  function realBizDateOf(d){
    const j = new Date((d || new Date()).getTime() + 9*3600*1000);   // 日本時間の時刻を UTC の欄に入れて扱う
    if(j.getUTCHours() < 6) j.setUTCDate(j.getUTCDate() - 1);
    return j.toISOString().slice(0,10);
  }
  // 見ている日を、ページを行き来しても同じにする（記録簿・精算・回収明細）。同じタブの中だけ・6時間まで
  function rememberDay(d){ if(PRACTICE) return; try{ if(/^\d{4}-\d{2}-\d{2}$/.test(d || "")) sessionStorage.setItem("kbDay", JSON.stringify({ d, at: Date.now() })); }catch(e){} }
  function startDay(){
    if(PRACTICE) return PRACTICE_DAY;
    const u = new URLSearchParams(location.search).get("d");
    if(/^\d{4}-\d{2}-\d{2}$/.test(u || "")) return u;
    try{ const s = JSON.parse(sessionStorage.getItem("kbDay") || "null"); if(s && s.d && Date.now() - s.at < 6 * 3600 * 1000) return s.d; }catch(e){}
    return bizDateOf();
  }
  // ページの上の切りかえ
  function nav(active){
    // 練習モードは、記録簿と精算だけ（練習のまま行き来する）
    if(PRACTICE) return `<nav class="kbnav">${[["kiroku.html","📒 記録簿（練習）"],["settle.html","💴 精算（練習）"]].map(([h,l])=>`<a href="${h}?practice=1" class="${h===active?"on":""}">${l}</a>`).join("")}</nav>`;
    const all = [["kiroku.html","📒 記録簿"],["settle.html","💴 精算"],["index.html","📒 キャスト台帳"],["customers.html","👥 顧客台帳"],["cashflow.html","💰 キャッシュフロー"],["cashflow.html?kiki","🪙 キキララ"],["stats.html","📈 集計・分析"],["substores.html","⛓ 極門・五反田"],["pickup.html","🌟 HPピックアップ"],["news.html","📰 月初更新"],["backup.html","💾 バックアップ"]];
    const items = IS_BOSS ? all : all.filter(([h])=>h === "index.html" || (STAFF_OPEN && STAFF_PAGES.includes(h.split("?")[0])) || namedOK(h));   // 店長・社長は全部、ほかの内勤はキャスト台帳だけ
    // スマホでは、スマホで開けるページだけ（session_guard.js と同じ：受付・精算・キャスト台帳。回収明細は店長・社長）
    const phone = /iPhone|iPod|Android.+Mobile/i.test(navigator.userAgent) || matchMedia("(max-width:640px)").matches;
    const shown = phone ? items.filter(([h]) => ["kiroku.html", "settle.html", "index.html", "customers.html", "cashflow.html", "cashflow.html?kiki"].includes(h) || (h === "kaishu.html" && IS_BOSS)) : items;
    // 12/18 店長：メニューが多くて場所をとる → 小さめにして、よく使う4つ（＋今のページ）だけ出す。ほかは「▾ ほか」で開く（開いたかは覚える）
    const MAIN = ["kiroku.html", "settle.html", "index.html", "customers.html"];
    const a = ([h,l]) => `<a href="${h}" target="_blank" rel="opener" class="${h===active?"on":""}">${l}</a>`;
    const extra = [`<a href="kiroku.html?practice=1" target="_blank" rel="opener">🧪 練習</a>`, `<a href="../guide.html" target="_blank" rel="opener">📖 使い方</a>`].concat(window.KBF && KBF.staffEditor ? [`<a href="javascript:void 0" onclick="KBF.staffEditor()">👤 自分のアイコン</a>`] : []);
    const main = shown.filter(([h]) => MAIN.includes(h) || h === active), rest = shown.filter(x => !main.includes(x));
    let open = false; try{ open = localStorage.getItem("kbNavOpen") === "1"; }catch(e){}
    return `<nav class="kbnav kbnav2 ${open ? "open" : ""}">${main.map(a).join("")}<button type="button" class="kbmore" onclick="KB.navMore(this)">${open ? "▴ とじる" : "▾ ほか（" + (rest.length + extra.length) + "）"}</button><span class="kbrest">${rest.map(a).join("")}${extra.join("")}</span></nav>`;
  }
  function navMore(btn){ const n = btn.closest(".kbnav"); const open = !n.classList.contains("open"); n.classList.toggle("open", open); try{ localStorage.setItem("kbNavOpen", open ? "1" : "0"); }catch(e){}
    btn.textContent = open ? "▴ とじる" : "▾ ほか（" + n.querySelectorAll(".kbrest a").length + "）"; }
  // 🚧「作成中です」の帯は、本番で使いはじめたので出さない（2026/11/5 店長の希望）
  function wipBanner(){ return ""; }
  // 外側を押したら閉じる小窓（押すのも離すのも外のときだけ。中で押し始めた・文字を選んでいる間は閉じない）
  function closeOnBackdrop(bg, close){
    let down = false, up = false;
    bg.addEventListener("pointerdown", e=>{ down = e.target === bg; up = false; }, true);
    bg.addEventListener("pointerup", e=>{ up = e.target === bg; }, true);
    bg.addEventListener("click", e=>{
      const sel = window.getSelection ? String(window.getSelection()) : "";
      const ok = e.target === bg && down && up && !sel;
      down = up = false;
      if(ok) close();
    });
  }

  // 🔒 店長・社長だけのページ（回収明細・集計・バックアップ）は、開くときに端末の登録の合言葉。同じタブで一度入れたら、そのタブを閉じるまで聞かない
  function passGate(label){
    try{ if(sessionStorage.getItem("kbPassOK") === "1") return Promise.resolve(true); }catch(e){}
    return new Promise(resolve => {
      const d = document.createElement("div");
      d.style.cssText = "position:fixed;inset:0;z-index:99998;background:#FBF7F8;display:flex;align-items:center;justify-content:center;padding:20px;font-family:inherit";
      d.innerHTML = `<div style="width:100%;max-width:380px;background:#fff;border:2px solid #FFC2D1;border-radius:18px;padding:22px;text-align:center;line-height:1.8">
        <div style="font-size:36px">🔒</div><div style="font-size:17px;font-weight:800;color:#e5638c">${esc(label)}は合言葉で開きます</div>
        <div style="font-size:12.5px;color:#9C8B8F;margin-bottom:10px">端末の登録の合言葉です（店長・社長だけ）</div>
        <input type="password" id="kbPass" autocomplete="off" style="width:100%;box-sizing:border-box;font-size:17px;padding:11px;border:2px solid #FFC2D1;border-radius:12px;text-align:center;font-family:inherit">
        <div id="kbPassMsg" style="color:#c0392b;font-weight:800;font-size:13px;min-height:20px;margin-top:6px"></div>
        <button type="button" id="kbPassOk" style="width:100%;border:none;border-radius:99px;padding:11px;background:#e5638c;color:#fff;font-weight:900;font-size:16px;font-family:inherit;cursor:pointer">開く</button></div>`;
      document.body.appendChild(d);
      const inp = d.querySelector("#kbPass"), msg = d.querySelector("#kbPassMsg");
      const go = async () => {
        if(!inp.value){ msg.textContent = "合言葉を入れてください"; return; }
        msg.textContent = "たしかめています…";
        try{
          const r = await sb.rpc("device_pass_ok", { p_pass: inp.value });
          if(r.error) throw r.error;
          if(r.data !== true){ msg.textContent = "合言葉がちがいます"; return; }
          try{ sessionStorage.setItem("kbPassOK", "1"); }catch(e){}
          d.remove(); resolve(true);
        }catch(e){ msg.textContent = "たしかめられませんでした：" + (e.message || e); }
      };
      d.querySelector("#kbPassOk").onclick = go;
      inp.onkeydown = e => { if(e.key === "Enter") go(); };
      setTimeout(() => inp.focus(), 50);
    });
  }

  // 🔴 メニューの「📒 キャスト台帳」に通知の数（2026/11/30 店長）：新しく届いたプロフ（台帳にまだいない子）＋届いた答え（未照合）
  async function navBadge(){
    try{
      const links = [...document.querySelectorAll('.kbnav a[href="index.html"]')]; if(!links.length) return;
      const [pr, kc, an] = await Promise.all([
        sb.from("prof_casts").select("id,retired:data->retired").eq("deleted", false).range(0, 4999),
        sb.from("master_casts").select("prof_id").not("prof_id", "is", null).range(0, 4999),
        sb.from("prof_confirm_answers").select("id", { count: "exact", head: true }).is("reviewed_at", null)]);
      // 11/30：プロフが読めなくても、答えの数は出す（前は1つでもつまずくと何も出さなかった。台帳の表は master_casts）
      const linked = new Set(kc.error ? [] : (kc.data || []).map(c => c.prof_id));
      const np = pr.error || kc.error ? 0 : (pr.data || []).filter(r => !linked.has(r.id) && !r.retired && !(r.data && r.data.retired)).length, na = an.error ? 0 : (an.count || 0), n = np + na;
      const tip = [np ? `新しく届いたプロフ ${np}人` : "", na ? `届いた答え（未照合）${na}件` : ""].filter(Boolean).join("・");
      [...links, ...document.querySelectorAll("#kbMenu .kbside-h")].forEach(a => {   // 記録簿は左の「メニュー」の見出しにも（閉じていても見える）
 let b = a.querySelector(".kbnbadge"); if(!n){ if(b) b.remove(); return; }
        if(!b){ b = document.createElement("span"); b.className = "kbnbadge"; a.appendChild(b); } b.textContent = n; a.title = tip; });
    }catch(e){}
  }
  if(!PRACTICE){
    document.head.insertAdjacentHTML("beforeend", `<style>.kbnbadge{display:inline-block;min-width:18px;height:18px;line-height:18px;padding:0 5px;margin-left:5px;border-radius:99px;background:#E5484D;color:#fff;font-size:11px;font-weight:900;text-align:center;vertical-align:1px;box-sizing:border-box}</style>`);
    setTimeout(navBadge, 2500); setTimeout(navBadge, 10000); setInterval(navBadge, 300000);
  }
  window.KB = { navBadge, navMore, sb, staffSession, deviceStatus, operatorName, CAN_EDIT, IS_BOSS, MANAGER_NAME, IS_OWNER, OWNER_NAME, q, esc, yen, toast, busy, errBox, bizDateOf, realBizDateOf, rememberDay, startDay, nav, wipBanner, closeOnBackdrop, passGate, PRACTICE, PRACTICE_DAY };

  /* ---------- 🐞 画面のエラーを見えるように・記録に残す（2026/11/29：精算済を押して OK しても何も起きなかった → 原因が見えない）
     ・ボタンを押したあとに、プログラムのまちがいで止まると、今までは何も出なかった（だまって止まる）
     ・赤い枠で出す（押して閉じるまで）＋ kb_client_errors（SQL 984）に残す（あとで原因を見る用。表がなければ何もしない） ---------- */
  const errSeen = {};
  function errReport(msg, stack){
    msg = String(msg || "");
    if(!msg || /ResizeObserver|^Script error\.?$|AbortError|Load failed|Failed to fetch/i.test(msg)) return;
    const k = msg.slice(0, 120), now = Date.now(); if(errSeen[k] && now - errSeen[k] < 15000) return; errSeen[k] = now;
    errBox("画面のエラーで、いまの操作が最後までできていないかもしれません：" + msg.slice(0, 200));
    try{ sb.from("kb_client_errors").insert({ page: location.pathname.split("/").pop() + location.search.slice(0, 40), msg: msg.slice(0, 500), stack: String(stack || "").slice(0, 2000), by_name: operatorName() }).then(() => {}, () => {}); }catch(e){}
  }
  window.addEventListener("error", e => errReport(e.message, e.error && e.error.stack));
  window.addEventListener("unhandledrejection", e => { const r = e.reason; errReport(r && (r.message || r) , r && r.stack); });
})();

/* ---------- ⬆ 上に戻るボタン（記録簿のページ共通）：ある程度下までスクロールしたら右下に出る。
   受付の窓（#formBg）を開いているときは、窓の中を上に戻す ---------- */
(function(){
  function setup(){
    const css = document.createElement("style");
    css.textContent = `#toTopBtn{position:fixed;right:16px;bottom:64px;z-index:1100;width:52px;height:52px;border-radius:50%;border:2px solid #FFC2D1;background:#fff;color:#e5638c;font-size:22px;font-weight:900;cursor:pointer;box-shadow:0 6px 16px rgba(229,99,140,.3);display:none;align-items:center;justify-content:center;font-family:inherit;line-height:1}
    #toTopBtn:hover{background:#FFE4EC} #toTopBtn.show{display:flex}`;
    document.head.appendChild(css);
    const b = document.createElement("button");
    b.id = "toTopBtn"; b.type = "button"; b.title = "いちばん上に戻る"; b.textContent = "⬆";
    document.body.appendChild(b);
    const form = () => { const f = document.getElementById("formBg"); return f && f.classList.contains("show") ? f : null; };
    const paint = () => { const f = form(); b.classList.toggle("show", (f ? f.scrollTop : window.scrollY) > 600); };
    b.addEventListener("click", () => { const f = form(); (f || window).scrollTo({ top: 0, behavior: "smooth" }); });
    window.addEventListener("scroll", paint, { passive: true });
    document.addEventListener("scroll", e => { if(e.target && e.target.id === "formBg") paint(); }, { passive: true, capture: true });
    const f = document.getElementById("formBg");
    if(f) new MutationObserver(paint).observe(f, { attributes: true, attributeFilter: ["class"] });
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup); else setup();
})();

/* ---------- 数字の欄（記録簿のページ共通）：スクロールしても数字を変えない・クリックで中身をぜんぶ選ぶ ---------- */
document.addEventListener("wheel", e => { const t = e.target; if(t && t.matches && t.matches("input[type=number]") && document.activeElement === t) t.blur(); }, { passive: true, capture: true });
document.addEventListener("focusin", e => { const t = e.target; if(t && t.matches && t.matches("input[type=number]")) setTimeout(() => { try{ t.select(); }catch(err){} }, 0); });

/* ---------- 📱 スマホでは出さないもの（記録簿のページ共通）：あかさたな・今日の数字・内勤の日払い ---------- */
(function(){
  const phone = /iPhone|iPod|Android.+Mobile/i.test(navigator.userAgent) || matchMedia("(max-width:640px)").matches;
  if(!phone) return;
  document.documentElement.classList.add("is-phone");
  const css = document.createElement("style");
  css.textContent = `.is-phone .kanabar, .is-phone #kanaBar, .is-phone #todayBox, .is-phone #staffPayBox{display:none !important}`;
  (document.head || document.documentElement).appendChild(css);
})();

/* ---------- 📖 説明：出す／かくす（2026/11/9 店長：説明の文が多いと見づらい人・あったほうがわかりやすい人がいるので、ログインした人ごとに選べる）
   かくすと、小さい説明の文（.hint2・.hint・.leg・欄の名前の横の小さい字・たたむ箱の見出しの横の小さい字）だけが「？」になる。押すとその説明だけ出る
   項目・ボタン・箱の場所や並びは変えない（「そこの？を押して」で伝わるように）。赤い注意（NG・必須・お金のずれ）はいつも出す ---------- */
(function(){
  const KEY = "kbHintsOff";   // { ログインした人の名前: true }
  const who = () => { try{ return (window.KB && KB.operatorName && KB.operatorName()) || localStorage.getItem("currentOperator") || "_"; }catch(e){ return "_"; } };
  const get = () => { try{ return !!(JSON.parse(localStorage.getItem(KEY) || "{}")[who()]); }catch(e){ return false; } };
  const set = v => { try{ const m = JSON.parse(localStorage.getItem(KEY) || "{}"); m[who()] = !!v; localStorage.setItem(KEY, JSON.stringify(m)); }catch(e){} };
  const SEL = ".hint2, .hint, .leg, label > small, .f > label > small, details > summary > small, .kbh-sub";
  const css = document.createElement("style");
  css.textContent = `
    html.hints-off :is(${SEL}):not(.hshow){font-size:0 !important;line-height:0 !important;padding:0 !important;margin:2px 0 !important;border:0 !important;background:none !important;display:inline-block !important;width:auto !important;min-height:0 !important}
    html.hints-off :is(${SEL}):not(.hshow) *{display:none !important}
    html.hints-off :is(${SEL}):not(.hshow)::before{content:"？";display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:99px;background:#EEE6F7;color:#7a5fa8;font-size:12px;font-weight:900;line-height:1;cursor:pointer;vertical-align:middle}
    #hintToggle{font-family:inherit;font-size:12.5px;font-weight:900;border:1.5px solid #E3D6F2;background:linear-gradient(180deg,#fff,#F8F3FD);color:#6b4f9a;border-radius:99px;padding:5px 12px;cursor:pointer;box-shadow:0 2px 0 #E8DCF5;white-space:nowrap}
    #hintToggle.off{background:#6b4f9a;color:#fff;border-color:#6b4f9a}`;
  (document.head || document.documentElement).appendChild(css);
  const apply = () => { document.documentElement.classList.toggle("hints-off", get()); const b = document.getElementById("hintToggle"); if(b){ b.classList.toggle("off", get()); b.textContent = get() ? "📖 説明：かくす中（押すと出す）" : "📖 説明：出す（押すとかくす）"; } };
  // かくしている説明を押したら、その説明だけ出す（もう一度ページを描きなおすと、また「？」にもどる）
  document.addEventListener("click", e => {
    if(!document.documentElement.classList.contains("hints-off")) return;
    const t = e.target && e.target.closest && e.target.closest(SEL);
    if(t && !t.classList.contains("hshow")){ t.classList.add("hshow"); e.preventDefault(); e.stopPropagation(); }
  }, true);
  function setup(){
    apply();
    if(document.getElementById("hintToggle")) return;
    const b = document.createElement("button"); b.id = "hintToggle"; b.type = "button"; b.title = "小さい説明の文を出す／かくす（ログインした人ごとに覚えます）";
    b.onclick = () => { set(!get()); apply(); };
    const h = document.querySelector("header.kbh");
    if(h) h.appendChild(b); else { b.style.cssText = "position:fixed;right:12px;top:8px;z-index:900"; document.body.appendChild(b); }
    apply();
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup); else setup();
})();
