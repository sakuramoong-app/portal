/* ============================================================
   💴 お金の計算は、ぜんぶここ（2026/11/10「計算を1か所に」）
   記録簿（kiroku.html）・精算（settle.html）・回収明細（kaishu.html）・集計（stats.html）が、このファイルの計算を使う
   ※ 計算を変えるときは、ここだけを直す。直したら tests/run_tests.sh（kb_money のテスト）で、いままでと同じ答えになるか確かめる
   ・報酬（バック）… 手で直した報酬（back_override）があればそれ。なければ コース＋延長＋OP のバック
   ・雑費 … 報酬＋OP 10,500円ごとに500円（3,000円まで）。雑費なしの曜日（キャストのルール）は0。手で直した額があればそれ
   ・源泉 … 報酬÷9（エクセルと同じく四捨五入。簡易計算）
   ・店落ち … 総額 − 報酬 − OP ＋ 雑費（交通費・プラスマイナスは経費なので入れない）
   ・キャストの手取り … 報酬＋OP＋交通費バック＋プラス − 雑費 − マイナス
   ・投函する額 … 総額 − 手取り − カードで払った分 − 振込の分
   ============================================================ */
(function(){
  const n0 = v => Number(v) || 0;
  const KB_BONUS_RX = /^(待機場所ボーナス|交通費（出勤日）|残業手当|特別ボーナス|特殊ボーナス)$/;   // 12/18 店長：残業手当・特別ボーナスも報酬（源泉・店落ちに入る）
  const bonusLabel = items => { const s = [...new Set((items || []).filter(b => KB_BONUS_RX.test(String(b && b.label || ""))).map(b => b.label === "交通費（出勤日）" ? "待機場所ボーナス" : b.label))]; return (s.length ? s.join("・") : "待機場所ボーナス") + "（報酬）"; };   // 🏠 報酬あつかいのプラス（2026/12/4）
  // キャンセル・トビ・流れた予約は、お金に入れない
  const isLive = r => r.status !== "cancel" && r.status !== "tobi" && r.status !== "flowed";
  // 1予約の報酬（OP込み）
  const backOf = r => r.back_override != null ? n0(r.back_override) : n0(r.course_back) + n0(r.option_back) + n0(r.extra_back);
  // 雑費（自動）：報酬＋OP の合計から
  const zappiAuto = rewardPlusOption => Math.min(3000, Math.floor(n0(rewardPlusOption) / 10500) * 500);
  // 源泉（報酬÷9・四捨五入）
  const gensen = v => Math.round(n0(v) / 9);
  // その日に効いているキャストのルール
  const TB_REWARD_FROM = "2026-12-01";   // 🚃 この日から、固有ルールの交通費バックは報酬（源泉・店落ちに入る）
  // 集計・回収明細用：その日の交通費バック（報酬の分）。精算済なら精算したときの額
  const tbRewardOf = (castId, cd, rs, rules, day) => { if(!day || day < TB_REWARD_FROM) return 0; cd = cd || {}; const s = cd.settle_snapshot;
    if(cd.settled && s) return n0(s.tbReward);   // 精算済：精算したときの額（前のしくみで精算した日は 0＝経費のまま）
    try{ return n0(calcCast({ all: rs || [], cd: Object.assign({}, cd, { settled: false }), rules: rulesOn(rules, castId, day), day }).transportBack); }catch(e){ return 0; } };
  const rulesOff = (rules, cd) => { const off = cd && Array.isArray(cd.rule_off) ? cd.rule_off.map(String) : []; return off.length ? (rules || []).filter(x => !off.includes(String(x.id))) : (rules || []); };
  const rulesOn = (rules, castId, day) => (rules || []).filter(r => r.cast_id === castId && (r.valid_from || "2000-01-01") <= day && (!r.valid_to || r.valid_to > day));
  // 雑費なしの曜日か
  const zappiExempt = (rulesOfDay, day) => { const dow = new Date(day + "T12:00:00Z").getUTCDay(); return (rulesOfDay || []).some(x => x.kind === "zappi_exempt" && ((x.params || {}).days || []).includes(dow)); };

  /* キャスト1人・1日分の精算（記録簿のキャストの枠・精算のページ）
     all＝その日のそのキャストの予約（キャンセルなども入れて渡す）／cd＝kb_cast_days の行／rules＝rulesOn で、その日のルール／skip＝今日は精算しない予約の id の Set */
  function calcCast({ all, cd, rules, day, skip }){
    all = all || []; cd = cd || {};
    // 12/18 店長：キャストの固有ルールは、精算画面で「今回は適用しない」にできる（kb_cast_days.rule_off＝ルールの id。SQL 1057）
    const rulesAll = (rules || []).filter(x => x.kind === "zappi_exempt" || (x.kind === "transport_back" && !(x.params && x.params.daily)));
    rules = rulesOff(rules, cd);
    const allLive = all.filter(isLive);
    // ② 先精算のあとの追加分：前の精算（①…）に入った予約は数えない（unsettled.js の kbSnapParts・kbPartIds）2026/11/4
    //   精算済のあとでふえた予約があるときも、ふえた予約だけで計算する（チェックを外した予約＝今日は精算しない も入れない）
    const prevParts = typeof kbSnapParts === "function" && (!cd.settled || kbPendingAfterSettle(cd, all).length) ? kbSnapParts(cd) : [];
    const doneIds = prevParts.length ? kbPartIds(cd, all, prevParts) : new Set();
    const live = allLive.filter(r => !doneIds.has(r.id) && !(skip && skip.has(r.id)));
    const prevSum = k => prevParts.reduce((a, p) => a + n0(p[k]), 0);
    // 報酬：手で直した報酬があればそれ（OP込みの金額として扱う）
    let reward = 0, option = 0;
    // 🏦 振込待ち・社長の確認待ち（完了前）の予約のバックは、まだキャストに渡さない（振り込まれなければ渡さない。2026/12/10 店長）
    //   振込処理完了にしたとき、もう精算済ならお釣り（未精算）でバックを渡す（kiroku_29_transfer.js）
    const trPend = r => !!r.transfer_status && r.transfer_status !== "done" && n0(r.transfer_amount) > 0;
    const trPendIds = live.filter(trPend).map(r => r.id);
    live.filter(r => !trPend(r)).forEach(r => {
      if(r.back_override != null) reward += r.back_override;
      else { reward += (r.course_back || 0) + (r.extra_back || 0); option += (r.option_back || 0); }
    });
    // 交通費バック（台帳の条件）
    let transportBack = 0; const why = [];
    //   条件がいくつあっても、1つの予約の交通費バックは「いちばん多い条件の額」だけ（足し算しない。交通費より多くならない）2026/11/12
    const tbRules = (rules || []).filter(x => x.kind === "transport_back" && !(x.params && x.params.daily)), tbUsed = new Set();   // 🚃 出勤日ごと（daily）は記録簿のボタンでプラスに入れる
    live.forEach(r => {
      const t = r.transport || 0; if(!t) return;
      let best = 0, bestRule = null;
      tbRules.forEach(x => {
        if(x.params && x.params.min_transport && t < Number(x.params.min_transport)) return;   // 交通費が○円以上のときだけ
        const v = x.params && x.params.amount != null ? Math.min(Number(x.params.amount) || 0, t) : Math.round(t * (Number(x.params && x.params.rate) || 0));
        if(v > best){ best = v; bestRule = x; }
      });
      if(best){ transportBack += Math.min(best, t); tbUsed.add(bestRule); }
    });
    tbUsed.forEach(x => why.push("交通費バック：" + x.note));
    // 雑費（自動・免除の曜日・手で直したとき）
    const exempt = zappiExempt(rules, day);
    // 雑費は1日まとめて計算して、前の精算で払った分を引く（②だけで計算すると多くなったり少なくなったりするので）
    const zFull = rr => zappiAuto(rr.reduce((a, r) => a + (r.back_override != null ? r.back_override : (r.course_back || 0) + (r.extra_back || 0) + (r.option_back || 0)), 0));
    const zappiA = exempt ? 0 : (prevParts.length ? Math.max(0, zFull(allLive.filter(r => !trPend(r))) - prevSum("zappi")) : zappiAuto(reward + option));
    const zappi = cd.zappi_override != null ? Math.max(0, cd.zappi_override - prevSum("zappi")) : zappiA;
    const plusItems = Array.isArray(cd.plus_items) ? cd.plus_items : [];
    const minusItems = Array.isArray(cd.minus_items) ? cd.minus_items : [];
    // ②：前の精算で払ったプラス・マイナスは、上から順に「前で精算ずみ」として見せない（12/17 ゆきな：①で払った交通費が②の明細にまた出ていた）
    //   あとから足したものは下に並ぶので、上から「前の精算の合計」になるところまでが前の分
    const paidN = (items, sum) => { if(!(sum > 0)) return 0; let s = 0; for(let i = 0; i < items.length; i++){ s += n0(items[i].amount); if(s >= sum) return i + 1; } return items.length; };
    const plusPaidN = prevParts.length ? paidN(plusItems, prevSum("plus")) : 0, minusPaidN = prevParts.length ? paidN(minusItems, prevSum("minus")) : 0;
    const plusNewItems = plusItems.slice(plusPaidN), minusNewItems = minusItems.slice(minusPaidN), plusPaidItems = plusItems.slice(0, plusPaidN), minusPaidItems = minusItems.slice(0, minusPaidN);
    const plus = Math.max(0, plusItems.reduce((a, b) => a + n0(b.amount), 0) - prevSum("plus"));     // ②：前の精算で払ったプラス・マイナスは引く
    const minus = Math.max(0, minusItems.reduce((a, b) => a + n0(b.amount), 0) - prevSum("minus"));
    // 🏠 待機場所ボーナス（りぃ 鶯谷1万）は経費ではなく報酬：店落ち・暫定残額からも引く（2026/12/4 店長）
    const bonusSum = plusItems.filter(b => KB_BONUS_RX.test(String(b && b.label || ""))).reduce((a, b) => a + n0(b.amount), 0);
    const bonus = Math.max(0, Math.min(plus, bonusSum - prevSum("bonus")));
    const takeHome = reward + option + transportBack + plus - zappi - minus;
    const total = live.reduce((a, r) => a + (r.total || 0), 0);
    // カードは予約の1時間前までに決済URLで先に払ってもらう（現金はキャストに入らない）。「カード」「カード精算済」どちらも引く
    // 現金＋カード（分けて払う）の予約は、カードの分（card_total）だけ引く 2026/11/4
    const cardPaid = live.reduce((a, r) => a + ((r.payment === "card" || r.payment === "card_paid") ? (r.total || 0) : n0(r.card_total)), 0);
    const cardUnconfirmed = live.filter(r => r.payment === "card").length;
    // 🏦 振込（SQL 173）：あとで振り込んでもらう分は、カードと同じでキャストの手元にない
    const trList = live.filter(r => r.transfer_status && Number(r.transfer_amount)), transferPaid = trList.reduce((a, r) => a + n0(r.transfer_amount), 0), trIds = trList.map(r => r.id);
    const drop = total - takeHome - cardPaid - transferPaid;
    const snapOld = !!(cd.settled && cd.settle_snapshot && !("tbReward" in cd.settle_snapshot) && !prevParts.length);   // もう精算済で前のしくみ（経費）の日は、そのまま
    const tbR = day >= TB_REWARD_FROM && !snapOld ? transportBack : 0;   // 🚃 12/18 店長：台帳の固有ルールの交通費バックも報酬（りぃの待機場所ボーナスと同じ。2026/12/1 から）
    const withholding = gensen(reward + option + bonus + tbR);   // 源泉：エクセルと同じく四捨五入（待機場所ボーナスも報酬なので入れる 12/4）
    const provisional = total - reward - option - bonus - tbR;  // 暫定残額（総額 − 報酬。待機場所ボーナスも報酬）
    const shopDrop = total - reward - option - bonus - tbR + zappi;   // 店落ち＝総額−報酬＋雑費（交通費・プラスマイナスは経費なので入れない。待機場所ボーナスだけは報酬なので引く）
    const realDrop = provisional - withholding;           // 実質的な店落ち（暫定残額 − 源泉）
    // 投函した額：精算済にすると空にもどす（②の精算で前の額が残らないように）。精算済の枠では、精算したときの額を出す（2026/11/5）
    const snapDep = cd.settled && !prevParts.length && cd.settle_snapshot ? cd.settle_snapshot.deposited : null;
    const deposited = cd.deposited != null ? cd.deposited : snapDep != null ? Number(snapDep) : null;
    const diff = deposited != null ? deposited - drop : null;   // マイナス＝未精算／プラス＝お釣り
    return { tbReward: tbR, rulesAll, ruleOff: Array.isArray(cd.rule_off) ? cd.rule_off.map(String) : [], partNo: prevParts.length + 1, prevParts, allLive, transferPaid, trIds, trPendIds, all, live, cd, reward, option, transportBack, why, exempt, zappiAuto: zappiA, zappi, plusItems, minusItems, plusNewItems, minusNewItems, plusPaidItems, minusPaidItems, plus, bonus, minus, takeHome, total, cardPaid, cardUnconfirmed, drop, withholding, provisional, shopDrop, realDrop, deposited, diff };
  }
  /* 🌞🌙 店落ちを「受けた内勤」で分ける（2026/11/14 店長）：🌞＝きゃ・らん・すや が受けた予約／🌙＝わか・かみ が受けた予約
     ・予約の created_by（受付した人）で分ける。合計は今までの店落ち（暫定＋雑費）と同じ（どちらでもない人の分は other）
     ・雑費は、その子のその日最初の予約を受けた人の方に入れる（22時で分けていたときと同じ考え方） */
  const TEAM_ALIAS = { "蘭子": "らん", "上川": "かみ", "若林": "わか", "店長": "きゃ" };
  const teamOf = name => { const b = String(name || "").trim().replace(/[（(].*$/, "").trim(), k = TEAM_ALIAS[b] || b; return ["きゃ", "らん", "すや"].includes(k) ? "day" : ["わか", "かみ"].includes(k) ? "night" : "other"; };
  function dropByTeam(rs, zappiOf, backFn){
    const live = (rs || []).filter(isLive), out = { day: 0, night: 0, other: 0 }, bk = backFn || backOf;
    [...new Set(live.map(r => r.cast_id).filter(Boolean))].forEach(id => {
      const mine = live.filter(r => r.cast_id === id).sort((a, b) => String(a.start_at || "").localeCompare(String(b.start_at || "")));
      mine.forEach(r => { out[teamOf(r.created_by)] += (r.total || 0) - (Number(bk(r)) || 0); });
      try{ if(mine[0]) out[teamOf(mine[0].created_by)] += zappiOf(id) || 0; }catch(e){}
    });
    (rs || []).forEach(r => { const a = trSalesAdj(r); if(a) out[teamOf(r.created_by)] += a; });   // 🏦 振込（12/9）
    return out;
  }
  /* 🏦 振込と売上（2026/12/9 店長：12/4 りん の振込が、完了前に売上に入っていた）
     ・振込待ち・社長の確認待ち：振込の額は、まだお店に入っていないので売上（店落ち）から引く
     ・✅ 振込処理完了：もらい忘れ → ふつうに売上に入る／キャンセル料 → 振込の額 − キャストバック を、その予約の営業日の売上に入れる
     ・キャストの精算（calcCast）は今までどおり（ここは売上の数字だけ） */
  function trSalesAdj(r){
    const st = r && r.transfer_status, amt = n0(r && r.transfer_amount);
    if(!st || !amt) return 0;
    // 12/10 店長：振り込まれなければキャストにもバックを渡さない → 振込待ちの予約は、売上（総額−報酬）に入れない（マイナスにしない）
    if(isLive(r)) return st === "done" ? 0 : -Math.max(0, n0(r.total) - backOf(r));
    return st === "done" ? amt - n0(r.transfer_back) : 0;
  }
  // 振込待ち（完了前）の予約の、まだ入っていない額（総額から引く。集計・分析の「売上」用）
  const trPending = r => isLive(r) && r.transfer_status && r.transfer_status !== "done" ? Math.min(n0(r.transfer_amount), n0(r.total)) : 0;
  window.KBM = { KB_BONUS_RX, bonusLabel, rulesOff, TB_REWARD_FROM, tbRewardOf, isLive, backOf, zappiAuto, gensen, rulesOn, zappiExempt, calcCast, dropByTeam, teamOf, trSalesAdj, trPending };
})();
