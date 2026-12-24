/* Lumo Energy: the one-page proposal (PDF, share) and the survey request under the calculator.
   calc.js works out the figures and leaves them in window.lumoCalc. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var plan = $('plan'), form = $('survey');
  if (!plan || !form) return;
  var SITE = 'https://lumoenergy.in/#calculator', PHONE = '+91 98672 61632', EMAIL = 'lumoenergy.sales@gmail.com';
  var FREE = { mumbai: 1, navi: 1, pune: 1, nashik: 1 }; // cities with a free survey
  var DAYS = 14; // days offered, starting tomorrow

  var T = {
    en: {
      title: 'Your solar proposal', sub: 'First estimate, not a quotation', for: 'Prepared for {n}', big: 'solar system',
      where: 'Place', use: 'Units used in a month', size: 'System size', sizeV: '{k} kW, {p} panels', roof: 'Roof space needed', roofV: 'About {n} sq ft',
      made: 'Units made in a year', price: 'Market price range', priceQ: 'Price', pay: 'Pays for itself in', ahead: 'Ahead after 25 years', aheadV: 'About ₹{n} lakh', no: 'Not within 25 years', ask: 'Ask us',
      loan: 'Loan payment', loanV: '₹{e} a month for {y} years', loanS: '{d}% paid at the start, {r}% interest', co2: 'CO₂ avoided', co2V: '{n} tonnes a year',
      bill: 'Monthly bill', now: 'Now', sun: 'With solar', save: 'You could save ₹{m} a month, about ₹{y} in the first year.',
      next: 'Next step', nextV: 'Send us your latest electricity bill on WhatsApp. We check your roof, then give you an exact design and price.',
      fine: 'Based on average units, home electricity rates for April 2026 to March 2027, an unshaded south-facing roof and net metering. {rise} The price is from published market guides, not from Lumo, and includes no subsidy. Payback and 25-year figures allow for cleaning, service and one new inverter. Shade, roof direction, rates and rules can change the result.',
      fineQ: 'Based on average units, home electricity rates for April 2026 to March 2027, an unshaded south-facing roof and net metering. {rise} The price is the one typed by the visitor, not Lumo\'s quotation. Payback and 25-year figures allow for cleaning, service and one new inverter. Shade, roof direction, rates and rules can change the result.',
      flat: 'Rates are kept the same for 25 years.', rise: 'Rates are assumed to rise {n}% a year.',
      share: 'My solar estimate from Lumo Energy: about {k} kW, saving about ₹{m} a month. Work out yours: ', file: 'Lumo solar proposal',
      saved: 'Your proposal is ready. Look in your downloads.', failed: 'The PDF could not be saved here. Please open lumoenergy.in in Chrome or Safari and try again.',
      free: 'Pick a day and time that suit you. An engineer visits to check your roof, shade, structure and wiring. The survey is free in {c}.',
      far: 'Our free surveys are in Mumbai, Navi Mumbai, Pune and Nashik. Send your request and we will call to tell you what we can do in your area.',
      eDay: 'Please choose a day.', eTime: 'Please choose a time.', eName: 'Please add your name.', ePhone: 'Please add a phone number with at least 10 digits.', eAddr: 'Please add your building and area.',
      sending: 'Sending…', fail: 'Sorry, that did not send. Please try again, or <a href="{u}" target="_blank" rel="noopener">send it on WhatsApp</a>.',
      done: 'You asked for {d}, {t}. We will call you within 4 hours to confirm, Monday to Friday 8am to 9pm, and Saturday and Sunday 8am to 10pm. The time is not fixed until we call.'
    },
    mr: {
      title: 'तुमचा सोलर प्रस्ताव', sub: 'प्राथमिक अंदाज, कोटेशन नव्हे', for: '{n} यांच्यासाठी', big: 'सोलर सिस्टिम',
      where: 'ठिकाण', use: 'महिन्याला वापरलेले युनिट', size: 'सिस्टिमची क्षमता', sizeV: '{k} kW, {p} पॅनेल', roof: 'छतावर लागणारी जागा', roofV: 'सुमारे {n} चौ. फूट',
      made: 'वर्षात तयार होणारे युनिट', price: 'बाजारातील किंमत', priceQ: 'किंमत', pay: 'खर्च वसूल होण्याचा काळ', ahead: '25 वर्षांनंतर फायदा', aheadV: 'सुमारे ₹{n} लाख', no: '25 वर्षांत नाही', ask: 'आम्हाला विचारा',
      loan: 'कर्जाचा हप्ता', loanV: '{y} वर्षे महिन्याला ₹{e}', loanS: 'सुरुवातीला {d}%, व्याज {r}%', co2: 'टाळलेला CO₂', co2V: 'वर्षाला {n} टन',
      bill: 'मासिक बिल', now: 'सध्या', sun: 'सोलरसह', save: 'महिन्याला ₹{m}, म्हणजे पहिल्या वर्षी सुमारे ₹{y} बचत होऊ शकते.',
      next: 'पुढचे पाऊल', nextV: 'तुमचे ताजे वीजबिल आम्हाला WhatsApp वर पाठवा. आम्ही छत तपासून अचूक डिझाइन आणि किंमत देतो.',
      fine: 'सरासरी युनिट, एप्रिल 2026 ते मार्च 2027 चे घरगुती वीजदर, सावली नसलेले दक्षिणमुखी छत आणि नेट मीटरिंग गृहीत धरले आहे. {rise} किंमत प्रकाशित बाजार मार्गदर्शकांतील आहे, लुमोची नाही, आणि त्यात अनुदान धरलेले नाही. खर्च वसुली आणि 25 वर्षांच्या आकड्यांत सफाई, सर्व्हिस आणि एक नवीन इन्व्हर्टर धरला आहे. सावली, छताची दिशा, दर आणि नियमांनुसार आकडे बदलू शकतात.',
      fineQ: 'सरासरी युनिट, एप्रिल 2026 ते मार्च 2027 चे घरगुती वीजदर, सावली नसलेले दक्षिणमुखी छत आणि नेट मीटरिंग गृहीत धरले आहे. {rise} किंमत वापरकर्त्याने लिहिलेली आहे, लुमोचे कोटेशन नव्हे. खर्च वसुली आणि 25 वर्षांच्या आकड्यांत सफाई, सर्व्हिस आणि एक नवीन इन्व्हर्टर धरला आहे. सावली, छताची दिशा, दर आणि नियमांनुसार आकडे बदलू शकतात.',
      flat: '25 वर्षे वीजदर तेच धरले आहेत.', rise: 'वीजदर दरवर्षी {n}% वाढतील असे धरले आहे.',
      share: 'लुमो एनर्जीकडून माझा सोलर अंदाज: सुमारे {k} kW, महिन्याला सुमारे ₹{m} बचत. तुमचा आकडा काढा: ', file: 'Lumo solar proposal',
      saved: 'तुमचा प्रस्ताव तयार आहे. डाउनलोडमध्ये पाहा.', failed: 'येथे PDF जतन करता आली नाही. कृपया Chrome किंवा Safari मध्ये lumoenergy.in उघडून पुन्हा प्रयत्न करा.',
      free: 'तुम्हाला सोयीचा दिवस आणि वेळ निवडा. आमचे इंजिनिअर छत, सावली, बांधकाम आणि वायरिंग तपासायला येतात. {c} येथे सर्वेक्षण मोफत आहे.',
      far: 'आमचे मोफत सर्वेक्षण मुंबई, नवी मुंबई, पुणे आणि नाशिकमध्ये आहे. विनंती पाठवा, तुमच्या भागात काय करता येईल ते आम्ही कॉल करून सांगू.',
      eDay: 'कृपया दिवस निवडा.', eTime: 'कृपया वेळ निवडा.', eName: 'कृपया तुमचे नाव लिहा.', ePhone: 'कृपया किमान 10 अंकी फोन नंबर लिहा.', eAddr: 'कृपया इमारत आणि परिसर लिहा.',
      sending: 'पाठवत आहे…', fail: 'माफ करा, हे पाठवले गेले नाही. पुन्हा प्रयत्न करा, किंवा <a href="{u}" target="_blank" rel="noopener">WhatsApp वर पाठवा</a>.',
      done: 'तुम्ही {d}, {t} ही वेळ मागितली आहे. निश्चित करण्यासाठी आम्ही 4 तासांच्या आत कॉल करू: सोमवार ते शुक्रवार सकाळी 8 ते रात्री 9, शनिवार आणि रविवार सकाळी 8 ते रात्री 10. आम्ही कॉल करेपर्यंत वेळ निश्चित नाही.'
    }
  };
  function mr() { return document.documentElement.lang === 'mr'; }
  function t(k, v) { return T[mr() ? 'mr' : 'en'][k].replace(/\{(\w+)\}/g, function (_, x) { return v[x]; }); }
  function num(n, d) { return n.toLocaleString('en-IN', { maximumFractionDigits: d || 0 }); }
  function to(n, step) { return num(Math.round(n / step) * step); }
  function date(d, o) { return d.toLocaleDateString(mr() ? 'mr-IN-u-nu-latn' : 'en-IN', o); }

  /* ---------- The page, drawn at A4 proportions ---------- */
  var cv = $('plan-page'), g = cv.getContext('2d'), W = cv.width, H = cv.height, M = 90;
  var INK = '#010B13', GREY = '#5a6168', RUST = '#B7410E', LINE = '#dcd5cc';
  function text(s, x, y, size, color, weight, align, max) {
    var f = weight >= 600 ? '"Inter Tight",Mukta,sans-serif' : 'Inter,Mukta,sans-serif';
    g.textAlign = align || 'left'; g.fillStyle = color;
    do { g.font = (weight || 400) + ' ' + size + 'px ' + f; } while (max && g.measureText(s).width > max && --size > 14);
    g.fillText(s, x, y);
  }
  function wrap(s, x, y, size, color, max, gap) {
    g.font = '400 ' + size + 'px Inter,Mukta,sans-serif';
    var line = '';
    s.split(' ').forEach(function (w) {
      if (line && g.measureText(line + ' ' + w).width > max) { text(line, x, y, size, color); y += gap; line = w; }
      else line = line ? line + ' ' + w : w;
    });
    text(line, x, y, size, color);
    return y + gap;
  }
  function box(x, y, w, h, r, color) { g.fillStyle = color; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fill(); }
  function logo(x, y, k) {
    g.save(); g.translate(x, y); g.scale(k, k); g.translate(-48, -62);
    g.fillStyle = '#fff'; g.fill(new Path2D(document.querySelector('.logo svg path').getAttribute('d')));
    g.lineWidth = 10.44; g.strokeStyle = '#fff'; g.beginPath(); g.arc(361.79, 104.22, 37.41, 0, 7); g.stroke();
    g.fillStyle = '#D2551C'; g.beginPath(); g.arc(361.79, 104.22, 18.27, 0, 7); g.fill();
    g.fillStyle = '#a9b1b8'; g.font = '29px Michroma,sans-serif'; g.textAlign = 'left';
    'ENERGY'.split('').forEach(function (c, i) { g.fillText(c, 48 + i * 65, 201); });
    g.restore();
  }
  function draw() {
    var r = window.lumoCalc;
    if (!r || r.big) return;
    var name = $('plan-name').value.trim(), R = W - M;
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.fillStyle = INK; g.fillRect(0, 0, W, 400);
    logo(M, 70, 0.62);
    text(date(new Date(), { day: 'numeric', month: 'long', year: 'numeric' }), R, 104, 24, '#a9b1b8', 400, 'right');
    text(t('title'), M, 288, 64, '#fff', 600, 'left', 700);
    text((name ? t('for', { n: name }) + '  ·  ' : '') + t('sub'), M, 338, 26, '#a9b1b8', 400, 'left', 740);
    // the ring from the calculator
    g.lineWidth = 16; g.strokeStyle = '#fff'; g.beginPath(); g.arc(R - 115, 268, 98, 0, 7); g.stroke();
    g.fillStyle = RUST; g.beginPath(); g.arc(R - 115, 268, 78, 0, 7); g.fill();
    text(num(r.kw, 1), R - 115, 281, 60, '#fff', 600, 'center'); text('kW', R - 115, 313, 24, '#fff', 600, 'center');

    // bill before and after
    var y = 470, full = W - 2 * M - 350;
    text(t('bill'), M, y, 28, INK, 600);
    [[t('now'), r.before, '#9aa5ae'], [t('sun'), r.after, '#D2551C']].forEach(function (b, i) {
      var by = y + 30 + i * 62;
      text(b[0], M, by + 31, 25, GREY, 400, 'left', 165);
      box(M + 180, by, Math.max(8, full * b[1] / r.before), 44, 6, b[2]);
      text('₹' + to(b[1], 10), R, by + 32, 28, INK, 600, 'right');
    });
    text(t('save', { m: to(r.save / 12, 10), y: to(r.save, 500) }), M, y + 198, 30, RUST, 600, 'left', W - 2 * M);

    // facts
    var rows = [
      [t('where'), r.city + ', ' + r.company], [t('use'), num(r.units)],
      [t('size'), t('sizeV', { k: num(r.kw, 1), p: r.panels })], [t('roof'), t('roofV', { n: to(r.sqft, 10) })],
      [t('made'), to(r.perYear, 10)], [t('co2'), t('co2V', { n: num(r.co2, 1) })],
      [t(r.typed ? 'priceQ' : 'price'), r.price ? r.priceText : t('ask')]
    ];
    if (r.price) rows.push([t('pay'), r.payText], [t('ahead'), r.ahead > 0 ? t('aheadV', { n: num(r.ahead / 1e5, 1) }) : t('no')],
      [t('loan'), t('loanV', { e: to(r.loan.emi, 10), y: r.loan.years }), t('loanS', { d: r.loan.down, r: num(r.loan.rate, 2) })]);
    y = 740;
    rows.forEach(function (row) {
      g.fillStyle = LINE; g.fillRect(M, y - 42, W - 2 * M, 1);
      text(row[0] + (row[2] ? ' (' + row[2] + ')' : ''), M, y, 25, GREY, 400, 'left', 560);
      text(row[1], R, y, 28, INK, 600, 'right', 470);
      y += 63;
    });

    // next step
    box(M, 1390, W - 2 * M, 176, 20, '#F3EFEA');
    text(t('next'), M + 32, 1434, 27, INK, 600);
    wrap(t('nextV'), M + 32, 1472, 23, GREY, W - 2 * M - 64, 32);
    text('WhatsApp ' + PHONE + '   ·   ' + EMAIL + '   ·   lumoenergy.in', M + 32, 1542, 22, INK, 600, 'left', W - 2 * M - 64);
    var rise = r.rise ? t('rise', { n: num(r.rise * 100) }) : t('flat');
    wrap(t(r.typed ? 'fineQ' : 'fine', { rise: rise }), M, 1604, 18, GREY, W - 2 * M, 25);
  }
  var wait;
  function redraw() {
    clearTimeout(wait);
    wait = setTimeout(function () {
      draw();
      // draw again once the web fonts are in
      if (document.fonts && document.fonts.load) Promise.all(['600 30px "Inter Tight"', '400 30px Inter', '400 30px Mukta', '600 30px Mukta', '29px Michroma'].map(function (f) { return document.fonts.load(f, 'Aa₹मराठी'); })).then(draw, function () {});
    }, 120);
  }

  /* ---------- PDF: one A4 page holding the picture above ---------- */
  function pdf() {
    clearTimeout(wait); draw();
    var jpg = atob(cv.toDataURL('image/jpeg', 0.92).split(',')[1]), out = '%PDF-1.4\n', at = [];
    function obj(s) { at.push(out.length); out += at.length + ' 0 obj\n' + s + '\nendobj\n'; }
    var page = 'q 595 0 0 842 0 0 cm /P Do Q';
    obj('<</Type/Catalog/Pages 2 0 R>>');
    obj('<</Type/Pages/Kids[3 0 R]/Count 1>>');
    obj('<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</P 5 0 R>>>>/Contents 4 0 R>>');
    obj('<</Length ' + page.length + '>>stream\n' + page + '\nendstream');
    obj('<</Type/XObject/Subtype/Image/Width ' + W + '/Height ' + H + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + jpg.length + '>>stream\n' + jpg + '\nendstream');
    var x = out.length;
    out += 'xref\n0 6\n0000000000 65535 f \n' + at.map(function (n) { return ('000000000' + n).slice(-10) + ' 00000 n \n'; }).join('') + 'trailer<</Size 6/Root 1 0 R>>\nstartxref\n' + x + '\n%%EOF';
    var bytes = new Uint8Array(out.length);
    for (var i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i);
    return new File([bytes], t('file') + '.pdf', { type: 'application/pdf' });
  }
  function save(file) {
    if (window.lumoSave) return window.lumoSave(file); // used by the private preview only
    var a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
    return Promise.resolve();
  }
  $('plan-pdf').addEventListener('click', function () {
    var msg = $('plan-msg');
    msg.textContent = '';
    Promise.resolve().then(function () { return save(pdf()); }).then(function () { msg.textContent = t('saved'); }, function () { msg.textContent = t('failed'); });
  });
  /* Phones share the PDF itself. Elsewhere the link opens WhatsApp with a short message. */
  $('plan-share').addEventListener('click', function (e) {
    if (!navigator.canShare) return;
    var file = pdf();
    if (!navigator.canShare({ files: [file] })) return;
    e.preventDefault();
    navigator.share({ files: [file], text: shareText() }).catch(function () {}); // closing the share sheet is not an error
  });
  function shareText() { var r = window.lumoCalc; return t('share', { k: num(r.kw, 1), m: to(r.save / 12, 10) }) + SITE; }
  $('plan-name').addEventListener('input', redraw);

  /* ---------- Survey request ---------- */
  var days = $('survey-days'), f = form.elements, chosenDay = '', sent = false;
  function drawDays() {
    days.innerHTML = '';
    for (var i = 1; i <= DAYS; i++) {
      var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i);
      var iso = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      var l = document.createElement('label'), r = document.createElement('input'), s = document.createElement('span'), a = document.createElement('small'), b = document.createElement('b'), c = document.createElement('small');
      r.type = 'radio'; r.name = 'day-choice'; r.value = iso; r.checked = iso === chosenDay;
      a.textContent = date(d, { weekday: 'short' }); b.textContent = d.getDate(); c.textContent = date(d, { month: 'short' });
      s.append(a, b, c); l.append(r, s); days.append(l);
    }
  }
  days.addEventListener('change', function (e) { chosenDay = e.target.value; f.preferred_date.value = chosenDay; });
  function dayName() { return date(new Date(chosenDay + 'T12:00'), { weekday: 'long', day: 'numeric', month: 'long' }); }
  function timeName() { var r = form.querySelector('[name=preferred_time]:checked'); return r.parentNode.querySelector('span').textContent; }
  function error(html, el) { $('survey-err').innerHTML = html; $('survey-err').hidden = false; if (el) el.focus(); }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    $('survey-err').hidden = true;
    if (!chosenDay) return error(t('eDay'), days.querySelector('input'));
    if (!f.preferred_time.value) return error(t('eTime'), form.querySelector('[name=preferred_time]'));
    if (!f.name.value.trim()) return error(t('eName'), f.name);
    if (f.phone.value.replace(/[०-९]/g, '0').replace(/\D/g, '').length < 10) return error(t('ePhone'), f.phone);
    if (!f.address.value.trim()) return error(t('eAddr'), f.address);
    var btn = form.querySelector('button[type=submit]'), label = btn.innerHTML, body = new URLSearchParams(new FormData(form));
    body.delete('day-choice');
    btn.disabled = true; btn.textContent = t('sending');
    fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() })
      .then(function (r) { if (!r.ok) throw new Error(r.status); })
      .then(function () {
        sent = true;
        $('survey-donep').textContent = t('done', { d: dayName(), t: timeName() });
        form.hidden = true; $('survey-done').hidden = false; $('survey-done').focus();
      })
      .catch(function () {
        var msg = 'Home survey request. ' + f.name.value.trim() + ', ' + f.address.value.trim() + ', ' + f.city.value + '. Day: ' + chosenDay + ', ' + f.preferred_time.value + '. Calculator: ' + f.system_kw.value + ' kW for ' + f.monthly_units.value + ' units a month.';
        error(t('fail', { u: 'https://wa.me/919867261632?text=' + encodeURIComponent(msg).replace(/'/g, '%27') }));
      })
      .then(function () { btn.disabled = false; btn.innerHTML = label; });
  });

  /* ---------- Follow the calculator ---------- */
  document.addEventListener('lumo-calc', function () {
    var r = window.lumoCalc;
    plan.hidden = !r || !!r.big;
    if (!sent) form.hidden = !r;
    if (!r) return;
    f.system_kw.value = r.kw; f.monthly_units.value = Math.round(r.units); f.city.value = r.city; f.electricity_company.value = r.company;
    $('survey-where').textContent = FREE[r.cityKey] ? t('free', { c: r.city }) : t('far');
    drawDays();
    if (r.big) return;
    $('plan-share').href = 'https://wa.me/?text=' + encodeURIComponent(shareText());
    redraw();
  });
})();
