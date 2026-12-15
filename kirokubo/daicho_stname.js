/* ② 2026/12/16 店長：在籍店舗の「その店での名前」が元。台帳を保存したら、プロフのそのお店の基本情報「源氏名」もそろえる
   （例：極門＝千春 なら、プロフの極門タブの源氏名も 千春）。名前が空のお店はさわらない。公式HPには入れない（プロフだけ） */
async function stNameSync(id){
  const c = (casts || []).find(x => x.id === id);
  if(!c || !c.prof_id || !CAN_EDIT) return [];
  const want = {};
  Object.entries(c.stores || {}).forEach(([k, v]) => { const sk = PROF_STORE_OF[k], nm = String((v && v.name) || "").trim(); if(sk && nm) want[sk] = nm; });
  if(!Object.keys(want).length) return [];
  const prof = q(await sb.from("prof_casts").select("id,name,data").eq("id", c.prof_id).single());
  const data = JSON.parse(JSON.stringify((prof && prof.data) || {})); data.storeProfiles = data.storeProfiles || {};
  const ch = [];
  Object.entries(want).forEach(([sk, nm]) => {
    if(String(profGet(data, sk, "name") || "").trim() === nm) return;
    const sp = data.storeProfiles[sk] = data.storeProfiles[sk] || { active: true };
    sp.name = nm; ch.push(sk + "「" + nm + "」");
  });
  if(!ch.length) return [];
  const r = q(await sb.rpc("prof_update_confirmed", { p: profPayload(prof, data) }));
  if(!r || r.result !== "ok"){ toast("プロフの源氏名をそろえられませんでした"); return []; }
  if(pf && pf.c && pf.c.id === id){   // 開いているプロフにも（直しかけのところは消さない）
    pfCollect();
    pf.prof.data = data;
    pf.data.storeProfiles = pf.data.storeProfiles || {};
    Object.entries(want).forEach(([sk, nm]) => { const sp = pf.data.storeProfiles[sk] = pf.data.storeProfiles[sk] || { active: true }; sp.name = nm; });
    if(typeof paintProf === "function") paintProf();
  }
  toast("プロフの源氏名もそろえました：" + ch.join("・"));
  return ch;
}
{ const __sc = saveCast;
  saveCast = async function(){
    const id = editingId;
    await __sc.apply(this, arguments);
    try{ await stNameSync(editingId || id); }catch(e){ toast("プロフの源氏名をそろえられませんでした：" + (e.message || e)); }
  };
}
