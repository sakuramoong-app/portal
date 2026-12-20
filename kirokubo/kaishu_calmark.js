/* 📅 回収明細のカレンダーに、袋が ぴったり／プラス（多い）／マイナス（足りない）を出す（2026/12/10 店長）
   ・袋を数えた日（kb_handovers.bag_amount）だけ。ずれは上の赤い枠と同じ（kb_settings 'bag_diffs'）
   ・✅ ぴったり＝緑／＋多い＝青／−足りない＝赤
   ・🤝 社長が全部受け取った日（kb_handovers.rcv_full：未回収なし。SQL 1079）＝右上に黄色の ✓（2026/12/21 店長）
     未回収があって一部だけ受け取った日は出さない */
const KCM = { ym: "", bag: {}, rcv: {} };
async function kcmLoad(ym){
  const from = ym + "-01", d = new Date(from + "T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + 1); const to = d.toISOString().slice(0, 10);
  try{
    const l = q(await sb.from("kb_handovers").select("*").gte("biz_date", from).lt("biz_date", to)) || [];   // 1000件OK：1か月ぶん（1日1行）。* ＝ SQL 1079 の前でも読める
    KCM.bag = {}; KCM.rcv = {};
    l.forEach(h => { if(h.bag_amount != null) KCM.bag[h.biz_date] = true; if(h.received_at && h.rcv_full) KCM.rcv[h.biz_date] = true; }); KCM.ym = ym;
    // 開いていない日も、その月の全部の日で「全部受け取ったか」を計算しなおす（11/21 のような日の ✓ が残らないように。2026/12/21 店長）
    if(typeof readRange === "function" && typeof rcvState === "function" && l.some(h => h.received_at)){
      try{
        const R = await readRange(from, to);
        l.filter(h => h.received_at).forEach(h => {
          const d = h.biz_date, hand = totalsFor(d, R).hand, nc = rowsFor(d, R).filter(r => (r.state === "none" || !r.state) && r.amt);
          const full = rcvState(h, hand, nc).full;
          if(full) KCM.rcv[d] = true; else delete KCM.rcv[d];
          if("rcv_full" in h && !!h.rcv_full !== full && KB.CAN_EDIT) sb.from("kb_handovers").update({ rcv_full: full }).eq("biz_date", d).then(() => {}, () => {});
        });
      }catch(e){ console.warn("kcm rcv", e); }
    }
  }catch(e){}
  try{ if(typeof bagDiffLoad === "function") await bagDiffLoad(); }catch(e){}
}
function kcmMark(){
  const box = document.getElementById("ccalBox"); if(!box) return;
  box.querySelectorAll(".ccal-d").forEach(b => {
    const m = String(b.getAttribute("onclick") || "").match(/'(\d{4}-\d{2}-\d{2})'/); if(!m || b.querySelector(".kcm,.kcmr")) return;
    const d = m[1];
    if(KCM.rcv[d]){ b.insertAdjacentHTML("beforeend", `<span class="kcmr" title="🤝 社長が全部受け取った">✓</span>`); b.title = "🤝 社長が全部受け取った"; }
    if(!KCM.bag[d]) return;
    const df = typeof BAGD !== "undefined" && BAGD[d] != null ? Number(BAGD[d]) : 0;
    const [cls, txt, tip] = !df ? ["ok", "✅", "ぴったり"] : df > 0 ? ["plus", "+" + df.toLocaleString("ja-JP"), "袋が多い +" + df.toLocaleString("ja-JP") + "円"] : ["minus", "−" + Math.abs(df).toLocaleString("ja-JP"), "袋が足りない −" + Math.abs(df).toLocaleString("ja-JP") + "円"];
    b.classList.add("kcm-" + cls); b.title = "👛 " + tip + (KCM.rcv[d] ? "・🤝 社長が全部受け取った" : "");
    b.insertAdjacentHTML("beforeend", `<span class="kcm ${cls}">${txt}</span>`);
  });
  if(!box.querySelector(".kcm-note")) box.insertAdjacentHTML("beforeend", `<div class="kcm-note">👛 袋：<b class="ok">✅ ぴったり</b>　<b class="plus">＋ 多い</b>　<b class="minus">− 足りない</b>（数えた日だけ）　<b class="rcv"><span class="kcmr in">✓</span> 社長が全部受け取った</b></div>`);
}
function kcmYm(){ const h = document.querySelector("#ccalBox .ccal-h b"); const m = h && h.textContent.match(/(\d{4})年\s*(\d{1,2})月/); return m ? m[1] + "-" + String(m[2]).padStart(2, "0") : ""; }
["openCuteCal", "moveCuteCal"].forEach(fn => {
  const o = window[fn]; if(typeof o !== "function") return;
  window[fn] = function(){
    const r = o.apply(this, arguments), ym = kcmYm();
    if(ym && ym === KCM.ym) kcmMark(); else if(ym) kcmLoad(ym).then(kcmMark);
    return r;
  };
});
document.head.insertAdjacentHTML("beforeend", `<style>
  .ccal-d .kcm{position:absolute;left:0;right:0;bottom:2px;font-size:9.5px;line-height:1;font-weight:900}
  .ccal-d.kcm-ok{background:#E5F6EC;border-color:#2e8b57} .ccal-d .kcm.ok{color:#2e8b57}
  .ccal-d.kcm-plus{background:#E7F0FF;border-color:#1E6FD9} .ccal-d .kcm.plus{color:#1E6FD9}
  .ccal-d.kcm-minus{background:#FFECEC;border-color:#E0001B} .ccal-d .kcm.minus{color:#E0001B}
  .ccal-d.today .kcm{bottom:12px}
  .ccal-d{position:relative} .kcmr{position:absolute;top:1px;right:1px;width:15px;height:15px;border-radius:50%;background:#F2C94C;color:#5a4300;font-size:10px;line-height:15px;text-align:center;font-weight:900}
  .kcmr.in{position:static;display:inline-block;vertical-align:middle}
  .kcm-note{font-size:11.5px;color:#7a5a64;margin-top:8px} .kcm-note .ok{color:#2e8b57} .kcm-note .plus{color:#1E6FD9} .kcm-note .minus{color:#E0001B} .kcm-note .rcv{color:#9a7400}
</style>`);
