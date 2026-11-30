/* 📝 キャスト台帳を更新したら、内勤に通知（2026/11/18 店長）
   ・（11/30 から受付ルール・個人オプション・バック条件・記録の追加だけ）台帳で保存したら「だれが・いつ・どのキャストの・何を」を kb_settings 'daicho_updates' に残す（新しい順・100件まで）
   ・記録簿の画面が1分ごとに見て、まだ見ていない更新を 🔔 通知に出す（自分で書いたものは出さない）
   ・連絡先（電話・住所など）は中身を書かない（「連絡先」とだけ）
   ・保存がうまくいかなかったとき（「〜できませんでした」と出たとき）は残さない */
async function daichoNote(cid, name, what, kind){
  if(!cid || !what) return;
  try{
    const cur = q(await sb.from("kb_settings").select("value").eq("key", "daicho_updates").maybeSingle());
    const list = Array.isArray(cur && cur.value) ? cur.value : [];
    list.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), by: operatorName() || "", cid, name: name || "", what: String(what).slice(0, 200), kind: kind || "" });
    q(await sb.from("kb_settings").upsert({ key: "daicho_updates", value: list.slice(0, 100), note: "📝 キャスト台帳の更新（記録簿で内勤に通知）" }));
  }catch(e){ console.warn("daichoNote", e); }
}
const DC_SHORT = (v, n = 30) => { const s = (typeof v === "string" ? v : JSON.stringify(v == null ? "" : v)).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n) + "…" : s; };
// 保存の関数を包む：保存のあいだに出た toast に「できませんでした」があれば、残さない
function dcWrap(fnName, describe){
  const orig = window[fnName]; if(typeof orig !== "function") return;
  window[fnName] = async function(){
    const msgs = [], kt = toast; toast = m => { msgs.push(String(m)); return kt(m); };
    let pre = null; try{ pre = describe.before ? describe.before() : null; }catch(e){}
    let r; try{ r = await orig.apply(this, arguments); } finally { toast = kt; }
    if(msgs.some(m => /できませんでした|期限が切れ|入れてね|書いてください|選んで/.test(m))) return r;
    try{ const d = describe.after(pre); if(d && d.what) await daichoNote(d.cid, d.name, d.what, d.kind); }catch(e){ console.warn("dcWrap", fnName, e); }
    return r;
  };
}
const DC_FIELDS = [["official_name", "名前"], ["temp_name", "仮の名前"], ["kana", "読み"], ["status", "状態"], ["join_date", "入店日"], ["leave_date", "退店日"], ["aliases", "別名"],
  ["stores", "在籍店舗"], ["special_notes", "特記事項"], ["ng_notes", "NG"], ["note", "メモ"], ["interval_min", "インターバル"], ["onboarding", "その他必要情報"], ["look", "見た目"],
  ["long_max", "長いコースの上限"], ["area_note", "エリア"]];
const dcCast = id => (typeof casts !== "undefined" ? casts : []).find(c => c.id === id);
const dcName = c => c ? (c.official_name || c.temp_name || c.id) : "";
/* 2026/11/30 店長：通知を出すのは、受付にかかわる4つだけ（新人のプロフなどは、たくさん出てしまうので出さない）
   kind：rule＝📋 受付ルール／pop＝🎁 個人オプション／terms＝💴 バック条件／log＝🗓 記録・ログに足した
   記録簿の「開く」で、台帳のその場所にジャンプする（index.html?cast=…&sec=kind） */
dcWrap("saveTerms", { after: () => { const c = dcCast(editingId); return c ? { cid: c.id, name: dcName(c), what: "💴 バック条件・ランク", kind: "terms" } : null; } });
dcWrap("saveRule", { after: () => { const c = dcCast(editingId); return c ? { cid: c.id, name: dcName(c), what: "📋 受付ルール", kind: "rule" } : null; } });
["popAdd", "popSave", "popDel", "popFromAnswer"].forEach(fn => dcWrap(fn, {
  before: () => JSON.stringify(typeof popRows !== "undefined" ? popRows : null),
  after: pre => { const c = dcCast(typeof popCastId !== "undefined" && popCastId || editingId);
    if(!c || pre === JSON.stringify(typeof popRows !== "undefined" ? popRows : null)) return null;   // やめた（消すのをキャンセルなど）ときは出さない
    return { cid: c.id, name: dcName(c), what: "🎁 個人オプション", kind: "pop" }; } }));
dcWrap("pfAddLog", {
  before: () => ({ t: ($("pf_lt") || {}).value || "", c: ($("pf_lc") || {}).value || "" }),
  after: pre => { const c = (typeof pf !== "undefined" && pf && pf.c) || dcCast(editingId); return c && pre && pre.c.trim() ? { cid: c.id, name: dcName(c), what: `🗓 記録（${pre.t || "ヒアリング"}）：「${DC_SHORT(pre.c, 40)}」`, kind: "log" } : null; } });
