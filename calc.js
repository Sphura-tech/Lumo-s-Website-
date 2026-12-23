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
      saveY: '₹{n} a year', saveN: 'off your bill, at this year\'s rates',
      price: '₹{a} to {b} lakh', priceN: 'market range before any subsidy, not our quotation',
      priceSmall: 'Ask us', priceSmallN: 'very small systems cost more per kW',
      pay: '{a} to {b} years', payN: 'market price divided by yearly saving',
      payLong: 'Over {a} years', payLongN: 'your bill is already low, so solar takes long to pay back',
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
      saveY: 'वर्षाला ₹{n}', saveN: 'यंदाच्या दरांनुसार बिलात बचत',
      price: '₹{a} ते {b} लाख', priceN: 'अनुदानाआधीची बाजारातील किंमत, आमचे कोटेशन नव्हे',
      priceSmall: 'आम्हाला विचारा', priceSmallN: 'खूप लहान सिस्टिमचा प्रति kW खर्च जास्त असतो',
      pay: '{a} ते {b} वर्षे', payN: 'बाजारातील किंमत भागिले वार्षिक बचत',
      payLong: '{a} वर्षांपेक्षा जास्त', payLongN: 'तुमचे बिल आधीच कमी आहे, म्हणून खर्च वसूल व्हायला वेळ लागतो',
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
    if (state !== 'done') { $('calc-more').hidden = true; $('calc-big').hidden = true; }
  }
  function tile(id, big, small) { $(id).textContent = big; $(id + '-n').textContent = small; }

  function details(u, kw) {
    $('calc-wa').href = 'https://wa.me/919867261632?text=' + encodeURIComponent(t('wa', { kw: kw < 1 ? 'less than 1' : num(kw), u: num(u, 0) }));
    var big = kw > MAX_HOME_KW;
    $('calc-more').hidden = big; $('calc-big').hidden = !big;
    if (big) { $('calc-big').textContent = t('bigHome'); return; }

    var s = chosen || Math.max(1, kw), c = CITY[city.value];
    size.value = s;
    size.setAttribute('aria-valuetext', num(s) + ' kW');
    $('calc-size-out').textContent = num(s) + ' kW';

    var perYear = c.year / 3 * s, left = Math.max(0, u - perYear / 12);
    var before = bill(u, co.value), after = bill(left, co.value), save = (before - after) * 12;
    $('calc-before').textContent = t('month', { n: to(before, 10) });
    $('calc-after').textContent = t('month', { n: to(after, 10) });
    $('calc-bar').style.width = Math.max(2, after / before * 100) + '%';
    var pct = Math.round(perYear / 12 / u * 100);
    $('calc-note').textContent = pct >= 100 ? t('after', { kw: num(s) }) : t('afterPart', { kw: num(s), pct: pct });

    var panels = Math.ceil(s / PANEL_KW - 1e-9);
    tile('calc-save', t('saveY', { n: to(save, 500) }), t('saveN'));
    tile('calc-roof', t('panels', { n: panels }), t('sqft', { n: to(panels * SQFT_PER_PANEL, 10) }));
    tile('calc-made', t('made', { n: to(perYear, 10) }), c.mar ? t('madeSeason', { m: to(c.mar / 3 * s, 10), j: to(c.jul / 3 * s, 10) }) : t('madeAvg'));
    if (s < PRICE_MIN_KW) { tile('calc-price', t('priceSmall'), t('priceSmallN')); $('calc-pay-box').hidden = true; return; }
    tile('calc-price', t('price', { a: num(PRICE[0] * s / 1e5), b: num(PRICE[1] * s / 1e5) }), t('priceN'));
    var a = PRICE[0] * s / save, b = PRICE[1] * s / save;
    $('calc-pay-box').hidden = false;
    if (b > 25) tile('calc-pay', t('payLong', { a: Math.min(25, Math.floor(a)) }), t('payLongN'));
    else tile('calc-pay', t('pay', { a: Math.max(1, Math.floor(a)), b: Math.ceil(b) }), t('payN'));
  }

  function render() {
    var rupees = byBill();
    $('calc-label').textContent = t(rupees ? 'billLabel' : 'unitsLabel');
    $('calc-tip').textContent = t(rupees ? 'billTip' : 'unitsTip');
    input.placeholder = rupees ? '3,000' : '360';
    // accept 1,200 and ₹1,200 and Marathi digits
    var s = input.value.replace(/[०-९]/g, function (d) { return d.charCodeAt(0) - 0x966; }).replace(/[,\s₹]/g, '');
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
  form.addEventListener('submit', function (e) { e.preventDefault(); render(); input.blur(); });
  // redraw when the visitor switches language
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  companies();
  render();
})();
