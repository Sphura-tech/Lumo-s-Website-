/* Lumo Energy: "What's your roof's number?" calculator on the home page.
   Monthly units / UNITS_PER_KW = the suggested kW. The bill, saving and price figures build on that. */
(function () {
  'use strict';
  /* ===== FIGURES TO KEEP UP TO DATE (checked 23 December 2026) ===== */
  /* Units (kWh) 1 kW of panels makes in a month, averaged over the year. The city pages' PVGIS
     figures work out at 123 (Pune) to 129 (Mumbai), so 120 is slightly careful. */
  var UNITS_PER_KW = 120;
  /* Units a 3 kW system makes: whole year, March, July. Same PVGIS figures as the city pages. */
  var CITY = {
    mumbai: { year: 4660, mar: 490, jul: 240, co: ['adani', 'tata', 'best', 'msedcl'] },
    navi: { year: 4490, mar: 480, jul: 220, co: ['msedcl'] },
    pune: { year: 4440, mar: 470, jul: 210, co: ['msedcl'] },
    nashik: { year: 4510, mar: 480, jul: 210, co: ['msedcl'] },
    other: { year: UNITS_PER_KW * 36, co: ['msedcl'] }
  };
  /* Home tariffs, 1 April 2026 to 31 March 2027, from the regulator's (MERC) orders. REPLACE every 1 April.
     rate = energy + wheeling, in rupees a unit, for units 0-100, 101-300, 301-500 and above 500.
     fixed = rupees a month (single phase) for a bill that ends in each of those slabs.
     MSEDCL: Case 75 of 2025. Adani: 211 of 2024. Tata Power: 210 of 2024. BEST: 207 of 2024. */
  var SLABS = [100, 300, 500, Infinity];
  var TARIFF = {
    msedcl: { name: 'MSEDCL (Mahavitaran)', rate: [5.56, 12.40, 16.63, 19.13], fixed: [130, 130, 130, 130] },
    adani: { name: 'Adani Electricity', rate: [4.93, 8.13, 9.38, 10.63], fixed: [90, 135, 135, 160] },
    tata: { name: 'Tata Power', rate: [4.30, 7.10, 11.64, 12.64], fixed: [90, 135, 135, 160] },
    best: { name: 'BEST', rate: [3.84, 7.17, 11.86, 13.07], fixed: [90, 135, 135, 160] }
  };
  var DUTY = 0.16; // electricity duty on homes
  /* Market price range, rupees per kW before any subsidy, from published price guides.
     It is NOT Lumo's price. Put Lumo's own range here when there is one. */
  var PRICE = [50000, 75000];
  /* Long-run figures, for the 25-year view, the payback time and the loan. */
  var YEARS = 25;
  var AGEING = 0.007;        // panels make about 0.7% less each year
  var UPKEEP = 1500;         // rupees per kW a year for cleaning and service (published guides: 1,000 to 2,500)
  var INVERTER_YEAR = 12;    // one new inverter
  function inverterCost(kw) { return 25000 + (kw - 1) * 65000 / 9; } // published guides: 25,000 (1 kW) to 90,000 (10 kW)
  var CO2 = 0.675;           // kg of CO2 per unit from the Indian grid, 2025-26 (CEA database, version 22)
  var PRICE_MIN_KW = 2;  // very small systems cost more per kW, so no price below this
  var MAX_HOME_KW = 10;  // above this, grid support charges can apply, so no rupee figures
  var PANEL_KW = 0.55, SQFT_PER_PANEL = 55; // same planning rule as the quotation tool
  var MAX_UNITS = 20000, MAX_BILL = 400000; // above these it is almost certainly a typing slip

  var $ = function (id) { return document.getElementById(id); };
  var form = $('calc-form');
  if (!form) return;
  var input = $('calc-units'), city = $('calc-city'), co = $('calc-co'), size = $('calc-size');
  var suggested = 0, chosen = 0; // chosen = size picked on the slider, 0 = follow the suggestion

  var T = {
    en: {
      unitsLabel: 'Units you use in an average month',
      billLabel: 'Your electricity bill in an average month, in rupees',
      unitsTip: 'Look for "units consumed" on your bill. Pick an average month, because a summer bill makes the number too big. Even better, add up the last 12 months and divide by 12.',
      billTip: 'Leave out any old dues. We work back from rupees to units, so typing your units is more accurate.',
      start: 'Type your units to see your number.',
      startBill: 'Type your bill to see your number.',
      result: 'You need <b>about {kw} kW</b> of solar to make {u} units a month, averaged over the year.',
      small: 'You need <b>less than 1 kW</b> of solar to make {u} units a month, averaged over the year.',
      sum: '{u} units &divide; {per} = {raw}',
      sumBill: '₹{b} is about {u} units. {u} &divide; {per} = {raw}',
      round: ', rounded to the nearest half',
      bad: 'Please type a number, such as {eg}.',
      low: 'That is below the fixed charge on a home bill. Please check the amount.',
      big: 'That looks too high for one month. Please check the units on your bill, not the amount in rupees.',
      bigBill: 'That looks too high for one month at home. Please check the amount.',
      month: '₹{n}',
      after: 'Based on a {kw} kW system. The bill that is left is mostly the fixed charge, which solar cannot remove.',
      afterPart: 'Based on a {kw} kW system, which makes about {pct}% of the units you use.',
      panels: '{n} panels', sqft: 'about {n} sq ft of open, unshaded roof',
      made: '{n} units a year', madeSeason: 'about {m} in March, {j} in July', madeAvg: 'more in summer, less in the monsoon',
      saveY: '₹{n} a month', saveN: 'about ₹{y} in the first year, at today\'s rates',
      price: '₹{a} to {b} lakh', priceN: 'market range before any subsidy, not our quotation',
      priceSmall: 'Ask us', priceSmallN: 'very small systems cost more per kW',
      pay: '{a} to {b} years', payN: 'after paying for cleaning, service and a new inverter',
      payLong: 'Over {a} years', payLongN: 'your bill is already low, so solar takes long to pay back',
      priceQ: '₹{a} lakh', priceQN: 'the price you typed',
      payQ: 'About {a} years',
      co2: '{n} tonnes a year', co2N: 'less CO₂ than the same power from the grid',
      fitCap: 'Your roof space fits about {p} panels ({k} kW), so we have sized the system to that.',
      fitOver: 'This size needs more space than you typed. Your roof fits about {p} panels ({k} kW).',
      fitOk: 'You have enough roof space for this size.',
      fitNone: 'That space is too small for a 1 kW system. The figures below are for 1 kW.',
      months: 'Average of {n} months: <b>{u} units</b> a month. Highest: {m}, {x} units.',
      monthsMore: ' All 12 months give the best answer.',
      ahead: 'After {y} years you could be <b>₹{n} lakh ahead</b>, after every cost.',
      behind: 'After {y} years you would still be <b>₹{n} lakh short</b> of getting your money back.',
      at: 'Year {y}: <b>₹{n} lakh ahead</b>', atNo: 'Year {y}: <b>₹{n} lakh still to recover</b>',
      lifeNote: 'Uses a price of ₹{p} lakh{mid}. Tap a bar, or point at it, to see that year.', mid: ', the middle of the market range',
      emi: '₹{n} a month', yr: '{n} years', yr1: '1 year',
      loanLess: 'That is ₹{d} a month <b>less</b> than the ₹{s} you could save in the first year. ',
      loanMore: 'That is ₹{d} a month <b>more</b> than the ₹{s} you could save in the first year. ',
      loanEven: 'That is about the same as you could save in the first year. ',
      loanEnd: 'You pay ₹{dp} at the start and ₹{i} in interest over the loan.',
      bigHome: 'Above {max} kW, extra charges and approvals can apply, so we work out the savings with you. Send us your bill for a free estimate.',
      wa: 'ROOF. My area is ___. I own a home / I\'m in a society. The calculator says about {kw} kW for {u} units a month.'
    },
    mr: {
      unitsLabel: 'सरासरी महिन्यात तुम्ही वापरत असलेले युनिट',
      billLabel: 'सरासरी महिन्याचे तुमचे वीजबिल, रुपयांमध्ये',
      unitsTip: 'तुमच्या बिलावर "वापरलेले युनिट" पाहा. सरासरी महिना निवडा, कारण उन्हाळ्यातील बिलामुळे आकडा खूप मोठा येतो. त्याहून चांगले म्हणजे मागील 12 महिन्यांचे युनिट मिळवून 12 ने भागा.',
      billTip: 'जुनी थकबाकी धरू नका. आम्ही रुपयांवरून युनिट काढतो, म्हणून युनिट लिहिल्यास उत्तर जास्त अचूक येते.',
      start: 'तुमचा आकडा पाहण्यासाठी युनिट लिहा.',
      startBill: 'तुमचा आकडा पाहण्यासाठी बिलाची रक्कम लिहा.',
      result: 'वर्षभराच्या सरासरीने महिन्याला {u} युनिट वीज तयार करण्यासाठी तुम्हाला <b>सुमारे {kw} kW</b> सोलर लागेल.',
      small: 'वर्षभराच्या सरासरीने महिन्याला {u} युनिट वीज तयार करण्यासाठी तुम्हाला <b>1 kW पेक्षा कमी</b> सोलर लागेल.',
      sum: '{u} युनिट &divide; {per} = {raw}',
      sumBill: '₹{b} म्हणजे सुमारे {u} युनिट. {u} &divide; {per} = {raw}',
      round: ', जवळच्या अर्ध्या kW पर्यंत पूर्णांकित',
      bad: 'कृपया आकडा लिहा, उदा. {eg}.',
      low: 'ही रक्कम घरगुती बिलातील स्थिर आकारापेक्षा कमी आहे. कृपया रक्कम तपासा.',
      big: 'एका महिन्यासाठी हा आकडा खूप जास्त वाटतो. कृपया बिलावरील रुपये नव्हे, तर युनिट तपासा.',
      bigBill: 'घरासाठी एका महिन्याची ही रक्कम खूप जास्त वाटते. कृपया रक्कम तपासा.',
      month: '₹{n}',
      after: '{kw} kW सिस्टिमनुसार. उरलेले बिल मुख्यतः स्थिर आकाराचे आहे, तो सोलरमुळे कमी होत नाही.',
      afterPart: '{kw} kW सिस्टिमनुसार. ती तुमच्या वापरातील सुमारे {pct}% युनिट तयार करते.',
      panels: '{n} पॅनेल', sqft: 'सुमारे {n} चौ. फूट मोकळे, सावली नसलेले छत',
      made: 'वर्षाला {n} युनिट', madeSeason: 'मार्चमध्ये सुमारे {m}, जुलैमध्ये {j}', madeAvg: 'उन्हाळ्यात जास्त, पावसाळ्यात कमी',
      saveY: 'महिन्याला ₹{n}', saveN: 'पहिल्या वर्षी सुमारे ₹{y}, आजच्या दरांनुसार',
      price: '₹{a} ते {b} लाख', priceN: 'अनुदानाआधीची बाजारातील किंमत, आमचे कोटेशन नव्हे',
      priceSmall: 'आम्हाला विचारा', priceSmallN: 'खूप लहान सिस्टिमचा प्रति kW खर्च जास्त असतो',
      pay: '{a} ते {b} वर्षे', payN: 'सफाई, सर्व्हिस आणि नवीन इन्व्हर्टरचा खर्च धरून',
      payLong: '{a} वर्षांपेक्षा जास्त', payLongN: 'तुमचे बिल आधीच कमी आहे, म्हणून खर्च वसूल व्हायला वेळ लागतो',
      priceQ: '₹{a} लाख', priceQN: 'तुम्ही लिहिलेली किंमत',
      payQ: 'सुमारे {a} वर्षे',
      co2: 'वर्षाला {n} टन', co2N: 'ग्रिडच्या तेवढ्याच विजेपेक्षा कमी CO₂',
      fitCap: 'तुमच्या छतावर सुमारे {p} पॅनेल ({k} kW) बसतात, म्हणून सिस्टिम तेवढीच धरली आहे.',
      fitOver: 'या क्षमतेला तुम्ही लिहिलेल्या जागेपेक्षा जास्त जागा लागेल. तुमच्या छतावर सुमारे {p} पॅनेल ({k} kW) बसतात.',
      fitOk: 'या क्षमतेसाठी तुमच्या छतावर पुरेशी जागा आहे.',
      fitNone: 'ही जागा 1 kW सिस्टिमसाठीही कमी आहे. खालील आकडे 1 kW साठी आहेत.',
      months: '{n} महिन्यांची सरासरी: महिन्याला <b>{u} युनिट</b>. सर्वात जास्त: {m}, {x} युनिट.',
      monthsMore: ' सर्व 12 महिने लिहिल्यास उत्तर सर्वात अचूक येते.',
      ahead: '{y} वर्षांनंतर, सर्व खर्च वजा करून, तुमचा सुमारे <b>₹{n} लाख फायदा</b> होऊ शकतो.',
      behind: '{y} वर्षांनंतरही <b>₹{n} लाख खर्च वसूल व्हायचा</b> बाकी राहील.',
      at: 'वर्ष {y}: <b>₹{n} लाख फायदा</b>', atNo: 'वर्ष {y}: <b>₹{n} लाख वसूल होणे बाकी</b>',
      lifeNote: '₹{p} लाख किंमत धरली आहे{mid}. कोणतेही वर्ष पाहण्यासाठी त्या बारवर टॅप करा.', mid: ' (बाजारातील किमतींचा मध्य)',
      emi: 'महिन्याला ₹{n}', yr: '{n} वर्षे', yr1: '1 वर्ष',
      loanLess: 'पहिल्या वर्षातील ₹{s} मासिक बचतीपेक्षा हा हप्ता ₹{d} ने <b>कमी</b> आहे. ',
      loanMore: 'पहिल्या वर्षातील ₹{s} मासिक बचतीपेक्षा हा हप्ता ₹{d} ने <b>जास्त</b> आहे. ',
      loanEven: 'हा हप्ता पहिल्या वर्षातील मासिक बचतीइतकाच आहे. ',
      loanEnd: 'सुरुवातीला ₹{dp} आणि कर्जाच्या काळात ₹{i} व्याज द्यावे लागेल.',
      bigHome: '{max} kW पेक्षा मोठ्या सिस्टिमला अतिरिक्त आकार आणि मंजुऱ्या लागू शकतात, म्हणून बचतीचा हिशोब आम्ही तुमच्यासोबत करतो. मोफत अंदाजासाठी तुमचे बिल पाठवा.',
      wa: 'ROOF. My area is ___. I own a home / I\'m in a society. The calculator says about {kw} kW for {u} units a month.'
    }
  };
  function t(k, v) {
    v = v || {}; v.per = UNITS_PER_KW; v.max = MAX_HOME_KW;
    return T[document.documentElement.lang === 'mr' ? 'mr' : 'en'][k].replace(/\{(\w+)\}/g, function (_, x) { return v[x]; });
  }
  function num(n, d) { return n.toLocaleString('en-IN', { maximumFractionDigits: d === undefined ? 2 : d }); }
  function to(n, step) { return num(Math.round(n / step) * step, 0); }

  /* monthly bill in rupees for a number of units */
  function bill(units, name) {
    var c = TARIFF[name], sum = 0, from = 0, i = 0;
    for (; i < SLABS.length; i++) {
      sum += (Math.min(units, SLABS[i]) - from) * c.rate[i];
      if (units <= SLABS[i]) break;
      from = SLABS[i];
    }
    return (sum + c.fixed[i]) * (1 + DUTY);
  }
  /* the other way round: units for a bill, by halving the gap */
  function unitsFor(rupees, name) {
    var lo = 0, hi = MAX_UNITS;
    for (var i = 0; i < 50; i++) { var m = (lo + hi) / 2; if (bill(m, name) < rupees) lo = m; else hi = m; }
    return Math.round(lo);
  }
  function byBill() { return form.elements['calc-mode'].value === 'bill'; }

  function show(state, big, html, small) {
    form.setAttribute('data-state', state);
    input.setAttribute('aria-invalid', String(state === 'error'));
    $('calc-num').textContent = big;
    if ($('calc-out').innerHTML !== html) $('calc-out').innerHTML = html;
    $('calc-sum').innerHTML = small || '';
    if (state !== 'done') { $('calc-more').hidden = true; $('calc-big').hidden = true; tell(null); }
  }
  function tile(id, big, small) { $(id).textContent = big; $(id + '-n').textContent = small; }

  function details(u, kw) {
    $('calc-wa').href = 'https://wa.me/919867261632?text=' + encodeURIComponent(t('wa', { kw: kw < 1 ? 'less than 1' : num(kw), u: num(u, 0) }));
    var big = kw > MAX_HOME_KW;
    $('calc-more').hidden = big; $('calc-big').hidden = !big;
    if (big) { $('calc-big').textContent = t('bigHome'); tell({ big: true, kw: kw, units: u, city: city.options[city.selectedIndex].text, cityKey: city.value, company: TARIFF[co.value].name }); return; }

    var fit = roofFit(), room = fit === null ? 99 : Math.floor(fit.kw * 2) / 2;
    var s = chosen || Math.max(1, Math.min(kw, room)), c = CITY[city.value];
    size.value = s;
    size.setAttribute('aria-valuetext', num(s) + ' kW');
    $('calc-size-out').textContent = num(s) + ' kW';
    $('calc-fit').hidden = fit === null;
    if (fit !== null) {
      $('calc-fit').textContent = t(room < 1 ? 'fitNone' : s > room ? 'fitOver' : room < kw && !chosen ? 'fitCap' : 'fitOk', { p: fit.n, k: num(fit.kw, 1) });
      $('calc-fit').classList.toggle('warn', s > room || room < kw && !chosen);
    }

    var perYear = c.year / 3 * s;
    var before = bill(u, co.value), after = bill(Math.max(0, u - perYear / 12), co.value), save = (before - after) * 12;
    $('calc-before').textContent = t('month', { n: to(before, 10) });
    $('calc-after').textContent = t('month', { n: to(after, 10) });
    $('calc-bar').style.width = Math.max(2, after / before * 100) + '%';
    var pct = Math.round(perYear / 12 / u * 100);
    $('calc-note').textContent = pct >= 100 ? t('after', { kw: num(s) }) : t('afterPart', { kw: num(s), pct: pct });

    var panels = Math.ceil(s / PANEL_KW - 1e-9), co2 = perYear * CO2 / 1000;
    tile('calc-save', t('saveY', { n: to(save / 12, 10) }), t('saveN', { y: to(save, 500) }));
    tile('calc-roof', t('panels', { n: panels }), t('sqft', { n: to(panels * SQFT_PER_PANEL, 10) }));
    tile('calc-made', t('made', { n: to(perYear, 10) }), c.mar ? t('madeSeason', { m: to(c.mar / 3 * s, 10), j: to(c.jul / 3 * s, 10) }) : t('madeAvg'));
    tile('calc-co2', t('co2', { n: num(co2, 1) }), t('co2N'));

    var result = { kw: s, units: u, panels: panels, sqft: panels * SQFT_PER_PANEL, perYear: perYear, before: before, after: after, save: save, co2: co2,
      city: city.options[city.selectedIndex].text, cityKey: city.value, company: TARIFF[co.value].name };
    var typed = quoted(), P = typed ? [typed, typed] : s < PRICE_MIN_KW ? null : [PRICE[0] * s, PRICE[1] * s];
    $('calc-pay-box').hidden = $('calc-money').hidden = !P;
    if (!P) { tile('calc-price', t('priceSmall'), t('priceSmallN')); tell(result); return; }

    if (typed) tile('calc-price', t('priceQ', { a: lakh(typed) }), t('priceQN'));
    else tile('calc-price', t('price', { a: lakh(P[0]), b: lakh(P[1]) }), t('priceN'));
    var rise = +$('calc-rise').value / 100, a = life(u, s, perYear, P[0], rise).payback, b = life(u, s, perYear, P[1], rise).payback;
    if (b === null) tile('calc-pay', t('payLong', { a: a === null ? YEARS : Math.floor(a) }), t('payLongN'));
    else if (typed) tile('calc-pay', t('payQ', { a: num(a, 1) }), t('payN'));
    else tile('calc-pay', t('pay', { a: Math.max(1, Math.round(a)), b: Math.ceil(b) }), t('payN'));

    var mid = (P[0] + P[1]) / 2;
    drawLife(life(u, s, perYear, mid, rise).total, mid, !typed);
    var L = loan(mid, save / 12);
    result.price = P; result.typed = !!typed; result.rise = rise; result.loan = L;
    result.ahead = lifeTotals[YEARS - 1];
    result.priceText = $('calc-price').textContent; result.payText = $('calc-pay').textContent;
    tell(result);
  }

  /* The proposal and the survey request (plan.js) listen for this. null = nothing to show */
  function tell(r) { window.lumoCalc = r; document.dispatchEvent(new Event('lumo-calc')); }
  function lakh(n) { return num(n / 1e5); }
  function plain(el) { // typed number, or 0. Accepts 1,200 and ₹1,200 and Marathi digits
    var n = clean(el.value); return /^\d+(\.\d*)?$/.test(n) ? +n : 0;
  }
  function clean(v) { return v.replace(/[०-९]/g, function (d) { return d.charCodeAt(0) - 0x966; }).replace(/[,\s₹]/g, ''); }

  /* how many panels fit in the open roof space the visitor typed; null if they left it empty */
  function roofFit() {
    var ft = plain($('calc-space'));
    if (!ft) return null;
    var n = Math.floor(ft / SQFT_PER_PANEL);
    return { n: n, kw: n * PANEL_KW };
  }
  /* a price the visitor has been quoted; 0 if empty or clearly not a price */
  function quoted() {
    var el = $('calc-quote'), p = plain(el), ok = p >= 20000 && p <= 5000000;
    el.setAttribute('aria-invalid', String(!!el.value.trim() && !ok));
    return ok ? p : 0;
  }

  /* 25 years, one at a time: saving, less upkeep, less one new inverter.
     total[i] = rupees ahead (or behind, below 0) at the end of year i+1. payback = years, null if never. */
  function life(u, kw, perYear, price, rise) {
    var sum = -price, total = [], payback = null;
    for (var y = 1; y <= YEARS; y++) {
      var made = perYear / 12 * Math.pow(1 - AGEING, y - 1);
      var gain = (bill(u, co.value) - bill(Math.max(0, u - made), co.value)) * 12 * Math.pow(1 + rise, y - 1)
        - UPKEEP * kw - (y === INVERTER_YEAR ? inverterCost(kw) : 0);
      if (sum < 0 && sum + gain >= 0) payback = y - 1 - sum / gain;
      sum += gain;
      if (sum < 0) payback = null; // a new inverter can push it back below zero
      total.push(sum);
    }
    return { total: total, payback: payback };
  }

  var lifeTotals = [], chart = $('calc-chart');
  function drawLife(total, price, isMid) {
    lifeTotals = total;
    var hi = Math.max(0, Math.max.apply(0, total)), lo = Math.min(0, Math.min.apply(0, total)), span = hi - lo;
    chart.style.setProperty('--zero', hi / span * 100 + '%');
    chart.innerHTML = total.map(function (v, i) {
      var h = Math.abs(v) / span * 100, top = v >= 0 ? (hi - v) / span * 100 : hi / span * 100;
      return '<i data-y="' + (i + 1) + '"><em class="' + (v < 0 ? 'neg' : '') + '" style="top:' + top + '%;height:' + h + '%"></em></i>';
    }).join('');
    $('calc-rise-out').textContent = num(+$('calc-rise').value) + '%';
    $('calc-life-note').textContent = t('lifeNote', { p: lakh(price), mid: isMid ? t('mid') : '' });
    pick(0);
  }
  var picked = 0;
  function pick(y) { // 0 = the 25-year result
    picked = y;
    var v = lifeTotals[(y || YEARS) - 1], n = num(Math.abs(v) / 1e5, 1);
    $('calc-life').innerHTML = y ? t(v < 0 ? 'atNo' : 'at', { y: y, n: n }) : t(v < 0 ? 'behind' : 'ahead', { y: YEARS, n: n });
    Array.prototype.forEach.call(chart.children, function (c, i) { c.classList.toggle('on', i + 1 === y); });
  }
  function over(e) { var c = e.target.closest('i'); if (c && +c.dataset.y !== picked) pick(+c.dataset.y); }
  chart.addEventListener('pointerover', over);
  chart.addEventListener('click', over);
  chart.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') pick(0); });
  chart.addEventListener('blur', function () { pick(0); });
  chart.addEventListener('keydown', function (e) {
    var d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    pick(Math.min(YEARS, Math.max(1, picked + d)));
  });

  function loan(price, saving) {
    var down = +$('calc-down').value, rate = +$('calc-rate').value, years = +$('calc-years').value;
    var owed = price * (1 - down / 100), m = rate / 1200, n = years * 12;
    var emi = owed * m / (1 - Math.pow(1 + m, -n)), gap = saving - emi;
    $('calc-down-out').textContent = down + '%';
    $('calc-rate-out').textContent = num(rate) + '%';
    $('calc-years-out').textContent = years === 1 ? t('yr1') : t('yr', { n: years });
    $('calc-emi').textContent = t('emi', { n: to(emi, 10) });
    $('calc-loan').innerHTML = t(Math.abs(gap) < 50 ? 'loanEven' : gap > 0 ? 'loanLess' : 'loanMore', { d: to(Math.abs(gap), 10), s: to(saving, 10) })
      + t('loanEnd', { dp: to(price * down / 100, 500), i: to(emi * n - owed, 500) });
    return { emi: emi, down: down, rate: rate, years: years };
  }

  /* The last 12 months, as printed on most bills: the average goes into the units box */
  var months = Array.prototype.slice.call(document.querySelectorAll('#calc-months input'));
  function useMonths() {
    var v = months.map(plain).map(function (n) { return n > MAX_UNITS ? 0 : n; }), got = v.filter(Boolean), top = Math.max.apply(0, v);
    months.forEach(function (el, i) {
      el.setAttribute('aria-invalid', String(!!el.value.trim() && !v[i] && clean(el.value) !== '0'));
      el.parentNode.style.setProperty('--h', top ? v[i] / top * 100 + '%' : '0%');
    });
    $('calc-avg').hidden = !got.length;
    if (!got.length) return 0;
    var avg = got.reduce(function (a, b) { return a + b; }, 0) / got.length;
    $('calc-avg').innerHTML = t('months', { n: got.length, u: num(avg, 0), m: months[v.indexOf(top)].parentNode.querySelector('span').textContent, x: num(top, 0) }) + (got.length < 12 ? t('monthsMore') : '');
    return Math.round(avg);
  }

  function render() {
    var rupees = byBill();
    $('calc-label').textContent = t(rupees ? 'billLabel' : 'unitsLabel');
    $('calc-tip').textContent = t(rupees ? 'billTip' : 'unitsTip');
    input.placeholder = rupees ? '3,000' : '360';
    var s = clean(input.value);
    if (!s) return show('empty', '?', t(rupees ? 'startBill' : 'start'));
    if (!/^\d*\.?\d+$|^\d+\.$/.test(s) || !(+s > 0)) return show('error', '?', t('bad', { eg: input.placeholder }));
    if (+s > (rupees ? MAX_BILL : MAX_UNITS)) return show('error', '?', t(rupees ? 'bigBill' : 'big'));
    var u = rupees ? unitsFor(+s, co.value) : +s;
    if (u < 1 && rupees) return show('error', '?', t('low'));
    var raw = u / UNITS_PER_KW, kw = Math.round(raw * 2) / 2, small = kw < 1;
    if (kw !== suggested) { suggested = kw; chosen = 0; }
    var line = t(rupees ? 'sumBill' : 'sum', { b: num(+s), u: num(u), raw: num(raw) });
    show('done', small ? '<1' : num(kw), t(small ? 'small' : 'result', { u: num(u), kw: num(kw) }),
      line + (!small && Math.abs(raw - kw) > 0.004 ? t('round') : ''));
    details(u, kw);
  }
  function companies() {
    var list = CITY[city.value].co, was = co.value;
    co.innerHTML = '';
    list.forEach(function (k) { co.add(new Option(TARIFF[k].name, k)); });
    if (list.indexOf(was) >= 0) co.value = was;
    co.disabled = list.length < 2;
  }

  input.addEventListener('input', render);
  size.addEventListener('input', function () { chosen = +size.value; render(); });
  city.addEventListener('change', function () { companies(); render(); });
  co.addEventListener('change', render);
  Array.prototype.forEach.call(form.elements['calc-mode'], function (r) {
    r.addEventListener('change', function () { input.value = ''; render(); });
  });
  ['calc-space', 'calc-quote', 'calc-rise', 'calc-down', 'calc-rate', 'calc-years'].forEach(function (id) { $(id).addEventListener('input', render); });
  months.forEach(function (el) {
    el.addEventListener('input', function () {
      var avg = useMonths();
      if (!avg) return;
      form.elements['calc-mode'].value = 'units';
      input.value = avg;
      render();
    });
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); render(); input.blur(); });
  // redraw when the visitor switches language
  new MutationObserver(function () { useMonths(); render(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  companies();
  render();
})();
