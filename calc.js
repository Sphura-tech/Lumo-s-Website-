/* Lumo Energy: "What's your roof's number?" calculator on the home page.
   Monthly units on the electricity bill / UNITS_PER_KW = roughly the kW of solar the home needs. */
(function () {
  'use strict';
  /* EDIT this to change the calculation. It is the units (kWh) that 1 kW of panels makes in a month,
     averaged over the year. The city pages' PVGIS figures work out at 123 (Pune) to 129 (Mumbai)
     for a clear, south-facing roof, so 120 is slightly careful. The texts below follow this number. */
  var UNITS_PER_KW = 120;
  var MAX_UNITS = 20000; // above this it is almost certainly a typing slip

  var form = document.getElementById('calc-form');
  if (!form) return;
  var input = document.getElementById('calc-units');
  var ring = document.getElementById('calc-num');
  var out = document.getElementById('calc-out');
  var sum = document.getElementById('calc-sum');
  var basis = document.getElementById('calc-basis');

  var T = {
    en: {
      basis: 'How it works: over a year, 1 kW of panels in Maharashtra makes about {per} units a month on average, more in summer and less in the monsoon. This is a first estimate. Shade, direction and roof space can change it, so we confirm the size on a site visit.',
      start: 'Type your units to see your number.',
      result: 'You need <b>about {kw} kW</b> of solar to make {u} units a month, averaged over the year.',
      small: 'You need <b>less than 1 kW</b> of solar to make {u} units a month, averaged over the year.',
      sum: '{u} units &divide; {per} = {raw}',
      round: ', rounded to the nearest half',
      bad: 'Please type the units as a number, such as 360.',
      big: 'That looks too high for one month. Please check the units on your bill, not the amount in rupees.'
    },
    mr: {
      basis: 'हे कसे काढतो: महाराष्ट्रात 1 kW पॅनेल वर्षभराच्या सरासरीने महिन्याला सुमारे {per} युनिट वीज तयार करतात, उन्हाळ्यात जास्त आणि पावसाळ्यात कमी. हा प्राथमिक अंदाज आहे. सावली, दिशा आणि छतावरील जागेनुसार तो बदलू शकतो, म्हणून साइट भेटीत आम्ही क्षमता निश्चित करतो.',
      start: 'तुमचा आकडा पाहण्यासाठी युनिट लिहा.',
      result: 'वर्षभराच्या सरासरीने महिन्याला {u} युनिट वीज तयार करण्यासाठी तुम्हाला <b>सुमारे {kw} kW</b> सोलर लागेल.',
      small: 'वर्षभराच्या सरासरीने महिन्याला {u} युनिट वीज तयार करण्यासाठी तुम्हाला <b>1 kW पेक्षा कमी</b> सोलर लागेल.',
      sum: '{u} युनिट &divide; {per} = {raw}',
      round: ', जवळच्या अर्ध्या kW पर्यंत पूर्णांकित',
      bad: 'कृपया युनिट आकड्यात लिहा, उदा. 360.',
      big: 'एका महिन्यासाठी हा आकडा खूप जास्त वाटतो. कृपया बिलावरील रुपये नव्हे, तर युनिट तपासा.'
    }
  };
  function t(k, v) {
    var s = T[document.documentElement.lang === 'mr' ? 'mr' : 'en'][k];
    v = v || {}; v.per = UNITS_PER_KW;
    return s.replace(/\{(\w+)\}/g, function (_, x) { return v[x]; });
  }
  function num(n) { return n.toLocaleString('en-IN', { maximumFractionDigits: 2 }); }

  function show(state, big, html, small) {
    form.setAttribute('data-state', state);
    input.setAttribute('aria-invalid', String(state === 'error'));
    ring.textContent = big;
    if (out.innerHTML !== html) out.innerHTML = html;
    sum.innerHTML = small || '';
  }
  function render() {
    basis.textContent = t('basis');
    // accept 1,200 and Marathi digits
    var s = input.value.replace(/[०-९]/g, function (d) { return d.charCodeAt(0) - 0x966; }).replace(/[,\s]/g, '');
    if (!s) return show('empty', '?', t('start'));
    if (!/^\d*\.?\d+$|^\d+\.$/.test(s) || !(+s > 0)) return show('error', '?', t('bad'));
    var u = +s;
    if (u > MAX_UNITS) return show('error', '?', t('big'));
    var raw = u / UNITS_PER_KW, kw = Math.round(raw * 2) / 2;
    var line = t('sum', { u: num(u), raw: num(raw) });
    if (raw < 1 && kw < 1) return show('done', '<1', t('small', { u: num(u) }), line);
    show('done', num(kw), t('result', { u: num(u), kw: num(kw) }), line + (Math.abs(raw - kw) > 0.004 ? t('round') : ''));
  }
  input.addEventListener('input', render);
  form.addEventListener('submit', function (e) { e.preventDefault(); render(); input.blur(); });
  // redraw when the visitor switches language
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  render();
})();
