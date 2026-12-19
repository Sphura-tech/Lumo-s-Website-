/* Lumo Energy: "Get a free quotation" map popup.
   The visitor finds their home on a satellite map, taps the corners of their roof,
   and sends it with their contact details. The form is a Netlify Form named
   "quotation"; Netlify emails each new entry to the address set in its Forms settings.
   Map: Leaflet (free, open source) with Esri satellite photos. Search: OpenStreetMap.
   No API key is needed. */
(function () {
  'use strict';
  var modal = document.getElementById('quote');
  if (!modal) return;

  var LEAFLET = 'https://unpkg.com/leaflet@1.9.4/dist/';
  var START = [19.0213, 72.8424]; // Dadar, Mumbai, until the visitor searches
  /* Panel estimate. EDIT these to change the assumptions.
     USABLE: share of the marked area that can hold panels (gaps, walkways, shade, tanks).
     PANEL_M2: area of one panel (about 2.28 m x 1.13 m). PANEL_KW: power of one panel. */
  var USABLE = 0.5, PANEL_M2 = 2.58, PANEL_KW = 0.55;
  function panels(m2) { return Math.floor(m2 * USABLE / PANEL_M2); }
  function kw(n) { return (Math.round(n * PANEL_KW * 10) / 10).toLocaleString('en-IN'); }
  var mapEl = document.getElementById('q-map');
  var areaEl = document.getElementById('q-area');
  var form = document.getElementById('q-form');
  var errEl = document.getElementById('q-err');
  var addrEl = document.getElementById('q-addr');
  var results = document.getElementById('q-results');
  var findIn = document.getElementById('q-find');
  var map, poly, pts = [], markers = [], lastFocus, addrTouched = false, geoTimer;

  /* Short texts that the script writes, in English and Marathi */
  var T = {
    en: {
      none: 'No outline yet. Tap the corners of your roof on the map.',
      more: 'Keep going: tap at least {n} more corner(s).',
      area: 'Marked area: <b>{ft} sq ft</b> <span>({m} m&sup2;)</span>',
      fit: '<br>Fits about <b>{p} solar panels</b> <span>(roughly {kw} kW)</span><br><small>A first estimate assuming half the area is usable. We confirm it on the site visit.</small>',
      noOutline: 'Please mark your roof on the map first (at least 3 corners).',
      need: 'Please add your name and phone number.',
      fail: 'Sorry, that did not send. Please try again, or email us at lumoenergy.sales@gmail.com.',
      sending: 'Sending…',
      searching: 'Searching…',
      nothing: 'Nothing found. Try a nearby landmark, area or PIN code.',
      noGeo: 'We could not get your location. Please search for your area instead.',
      mapFail: 'The map could not load. Please check your internet connection and try again.'
    },
    mr: {
      none: 'अजून आकार नाही. नकाशावर तुमच्या छताच्या कोपऱ्यांवर टॅप करा.',
      more: 'पुढे चला: अजून किमान {n} कोपरे टॅप करा.',
      area: 'चिन्हांकित क्षेत्र: <b>{ft} चौ. फूट</b> <span>({m} चौ. मी.)</span>',
      fit: '<br>अंदाजे <b>{p} सोलर पॅनेल</b> बसू शकतात <span>(सुमारे {kw} kW)</span><br><small>अर्धे क्षेत्र वापरता येईल असे गृहीत धरून केलेला प्राथमिक अंदाज. साइट भेटीत आम्ही तो निश्चित करतो.</small>',
      noOutline: 'कृपया आधी नकाशावर तुमचे छत चिन्हांकित करा (किमान 3 कोपरे).',
      need: 'कृपया तुमचे नाव आणि फोन नंबर लिहा.',
      fail: 'माफ करा, हे पाठवले गेले नाही. पुन्हा प्रयत्न करा, किंवा lumoenergy.sales@gmail.com वर ईमेल करा.',
      sending: 'पाठवत आहे…',
      searching: 'शोधत आहे…',
      nothing: 'काहीही सापडले नाही. जवळचे ठिकाण, परिसर किंवा पिन कोड वापरून पहा.',
      noGeo: 'तुमचे स्थान मिळाले नाही. कृपया तुमचा परिसर शोधा.',
      mapFail: 'नकाशा लोड झाला नाही. इंटरनेट तपासा आणि पुन्हा प्रयत्न करा.'
    }
  };
  function t(k, v) {
    var s = (T[document.documentElement.lang === 'mr' ? 'mr' : 'en'][k]) || T.en[k];
    if (v) Object.keys(v).forEach(function (x) { s = s.replace('{' + x + '}', v[x]); });
    return s;
  }

  /* ---------- Load Leaflet only when the popup is first opened ---------- */
  var loading;
  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise(function (ok, bad) {
      var css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = LEAFLET + 'leaflet.css';
      css.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY='; css.crossOrigin = '';
      document.head.appendChild(css);
      var js = document.createElement('script');
      js.src = LEAFLET + 'leaflet.js';
      js.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='; js.crossOrigin = '';
      js.onload = ok; js.onerror = function () { loading = null; bad(); };
      document.head.appendChild(js);
    });
    return loading;
  }

  function initMap() {
    map = L.map(mapEl, { zoomControl: true, attributionControl: true, maxZoom: 21 }).setView(START, 16);
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    map.zoomControl.setPosition('topright');
    map.zoomControl.getContainer().style.marginTop = '70px';
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxNativeZoom: 19, maxZoom: 21,
      attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics'
    }).addTo(map);
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
      maxNativeZoom: 19, maxZoom: 21, opacity: .85
    }).addTo(map);
    map.attributionControl.addAttribution('Search &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>');
    poly = L.polygon([], { color: '#F07A3E', weight: 3, fillColor: '#D2551C', fillOpacity: .3 }).addTo(map);
    map.on('click', function (e) { addPoint(e.latlng); });
  }

  /* ---------- Drawing the outline ---------- */
  function icon(first) {
    return L.divIcon({ className: '', html: '<div class="q-pt' + (first ? ' first' : '') + '"></div>', iconSize: [16, 16], iconAnchor: [8, 8] });
  }
  function addPoint(ll) {
    pts.push(ll);
    var m = L.marker(ll, { icon: icon(pts.length === 1), draggable: true, keyboard: false }).addTo(map);
    m.on('drag', function () { pts[markers.indexOf(m)] = m.getLatLng(); redraw(); });
    m.on('dragend', function () { lookupAddress(); });
    markers.push(m);
    redraw();
    if (pts.length === 3 || (pts.length > 3 && !addrTouched)) lookupAddress();
  }
  function undo() {
    if (!pts.length) return;
    pts.pop(); map.removeLayer(markers.pop()); redraw();
  }
  function clearAll() {
    pts = []; markers.forEach(function (m) { map.removeLayer(m); }); markers = []; redraw();
  }

  /* Area of a shape on the Earth's surface, in square metres */
  function areaM2(p) {
    var R = 6378137, rad = Math.PI / 180, a = 0, n = p.length;
    if (n < 3) return 0;
    for (var i = 0; i < n; i++) {
      var p1 = p[i], p2 = p[(i + 1) % n];
      a += (p2.lng - p1.lng) * rad * (2 + Math.sin(p1.lat * rad) + Math.sin(p2.lat * rad));
    }
    return Math.abs(a * R * R / 2);
  }
  function centre(p) {
    var la = 0, lo = 0;
    p.forEach(function (x) { la += x.lat; lo += x.lng; });
    return { lat: la / p.length, lng: lo / p.length };
  }
  function num(n) { return Math.round(n).toLocaleString('en-IN'); }

  function redraw() {
    poly.setLatLngs(pts);
    document.getElementById('q-undo').disabled = !pts.length;
    document.getElementById('q-clear').disabled = !pts.length;
    var f = form.elements;
    if (pts.length < 3) {
      areaEl.classList.remove('ok');
      areaEl.innerHTML = pts.length ? t('more', { n: 3 - pts.length }) : t('none');
      ['latitude', 'longitude', 'area_sq_m', 'area_sq_ft', 'estimated_panels', 'estimated_kw', 'outline_points', 'google_maps_link'].forEach(function (k) { f[k].value = ''; });
      return;
    }
    var m2 = areaM2(pts), c = centre(pts);
    areaEl.classList.add('ok');
    var np = panels(m2);
    // The panel estimate appears only once the outline is complete and big enough for a panel
    areaEl.innerHTML = t('area', { ft: num(m2 * 10.7639), m: num(m2) }) + (np >= 1 ? t('fit', { p: num(np), kw: kw(np) }) : '');
    f.estimated_panels.value = np;
    f.estimated_kw.value = kw(np);
    f.latitude.value = c.lat.toFixed(6);
    f.longitude.value = c.lng.toFixed(6);
    f.area_sq_m.value = Math.round(m2);
    f.area_sq_ft.value = Math.round(m2 * 10.7639);
    f.outline_points.value = pts.map(function (x) { return x.lat.toFixed(6) + ',' + x.lng.toFixed(6); }).join(' | ');
    f.google_maps_link.value = 'https://www.google.com/maps/search/?api=1&query=' + c.lat.toFixed(6) + ',' + c.lng.toFixed(6);
  }

  /* ---------- Address from the map (OpenStreetMap) ---------- */
  addrEl.addEventListener('input', function () { addrTouched = true; });
  function lookupAddress() {
    if (addrTouched || pts.length < 3) return;
    clearTimeout(geoTimer);
    geoTimer = setTimeout(function () {
      var c = centre(pts);
      fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=' + c.lat + '&lon=' + c.lng, { headers: { 'Accept-Language': 'en' } })
        .then(function (r) { return r.json(); })
        .then(function (d) { if (!addrTouched && d && d.display_name) addrEl.value = d.display_name; })
        .catch(function () {});
    }, 700);
  }

  /* ---------- Search ---------- */
  document.getElementById('q-searchform').addEventListener('submit', function (e) {
    e.preventDefault();
    var q = findIn.value.trim();
    if (!q || !map) return;
    results.hidden = false;
    results.innerHTML = '<li class="muted">' + t('searching') + '</li>';
    fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=in&q=' + encodeURIComponent(q), { headers: { 'Accept-Language': 'en' } })
      .then(function (r) { return r.json(); })
      .then(function (list) {
        results.innerHTML = '';
        if (!list.length) { results.innerHTML = '<li class="muted">' + t('nothing') + '</li>'; return; }
        list.forEach(function (it) {
          var li = document.createElement('li');
          li.tabIndex = 0; li.textContent = it.display_name;
          function go() {
            results.hidden = true;
            var b = it.boundingbox;
            if (b && (b[1] - b[0]) > 0.003) map.fitBounds([[+b[0], +b[2]], [+b[1], +b[3]]], { maxZoom: 19 });
            else map.setView([+it.lat, +it.lon], 19);
          }
          li.addEventListener('click', go);
          li.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') go(); });
          results.appendChild(li);
        });
      })
      .catch(function () { results.innerHTML = '<li class="muted">' + t('nothing') + '</li>'; });
  });
  findIn.addEventListener('input', function () { if (!findIn.value) results.hidden = true; });

  document.getElementById('q-here').addEventListener('click', function () {
    if (!navigator.geolocation || !map) { alert(t('noGeo')); return; }
    navigator.geolocation.getCurrentPosition(function (p) {
      map.setView([p.coords.latitude, p.coords.longitude], 19);
    }, function () { alert(t('noGeo')); }, { enableHighAccuracy: true, timeout: 10000 });
  });
  document.getElementById('q-undo').addEventListener('click', undo);
  document.getElementById('q-clear').addEventListener('click', clearAll);

  /* ---------- Sending ---------- */
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    errEl.hidden = true;
    if (pts.length < 3) return showErr(t('noOutline'));
    if (!form.elements.name.value.trim() || !form.elements.phone.value.trim()) return showErr(t('need'));
    var btn = form.querySelector('button[type=submit]'), label = btn.innerHTML;
    btn.disabled = true; btn.textContent = t('sending');
    snapshot().catch(function () { return null; }).then(function (blob) {
      var fd = new FormData(form);
      fd.delete('roof_image');
      if (blob) fd.append('roof_image', blob, 'roof-' + Date.now() + '.jpg');
      // Sent as multipart (no Content-Type header) so Netlify keeps the picture
      return fetch('/', { method: 'POST', body: fd });
    }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      document.getElementById('q-form-wrap').hidden = true;
      document.getElementById('q-done').hidden = false;
    }).catch(function () { showErr(t('fail')); })
      .then(function () { btn.disabled = false; btn.innerHTML = label; });
  });
  function showErr(msg) { errEl.textContent = msg; errEl.hidden = false; }

  /* ---------- Picture of the marked roof, sent with the request ----------
     Draws the satellite photo around the outline onto a canvas, then the outline,
     its corners and a caption with the area and location. */
  var TILE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/';
  function snapshot() {
    return new Promise(function (resolve, reject) {
      if (!window.L || pts.length < 3) return reject();
      var W = 1200, H = 900, CAP = 70, bounds = L.latLngBounds(pts), z = 19;
      // Highest zoom at which the outline (plus a margin) fits in the picture
      for (; z > 12; z--) {
        var a = L.CRS.EPSG3857.latLngToPoint(bounds.getNorthWest(), z), b = L.CRS.EPSG3857.latLngToPoint(bounds.getSouthEast(), z);
        if ((b.x - a.x) * 1.6 < W && (b.y - a.y) * 1.6 < H - CAP) break;
      }
      var c = L.CRS.EPSG3857.latLngToPoint(bounds.getCenter(), z);
      var ox = c.x - W / 2, oy = c.y - (H - CAP) / 2;
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var g = cv.getContext('2d');
      g.fillStyle = '#0b1a25'; g.fillRect(0, 0, W, H);
      var x0 = Math.floor(ox / 256), x1 = Math.floor((ox + W) / 256), y0 = Math.floor(oy / 256), y1 = Math.floor((oy + H - CAP) / 256);
      var jobs = [];
      for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) jobs.push(tile(g, x, y, z, ox, oy));
      var timer = setTimeout(finish, 8000); // draw whatever has loaded if the photos are slow
      Promise.all(jobs).then(finish);
      var done = false;
      function finish() {
        if (done) return; done = true; clearTimeout(timer);
        var px = pts.map(function (p) { var q = L.CRS.EPSG3857.latLngToPoint(p, z); return [q.x - ox, q.y - oy]; });
        g.beginPath();
        px.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
        g.closePath();
        g.fillStyle = 'rgba(210,85,28,.28)'; g.fill();
        g.lineWidth = 4; g.strokeStyle = '#F07A3E'; g.stroke();
        px.forEach(function (q) { g.beginPath(); g.arc(q[0], q[1], 7, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#D2551C'; g.stroke(); });
        var m2 = areaM2(pts), ctr = centre(pts);
        g.fillStyle = '#010B13'; g.fillRect(0, H - CAP, W, CAP);
        g.fillStyle = '#F07A3E'; g.fillRect(0, H - CAP, 8, CAP);
        g.fillStyle = '#ffffff'; g.font = '600 23px Inter, Arial, sans-serif';
        g.fillText('Marked area: ' + num(m2 * 10.7639) + ' sq ft (' + num(m2) + ' m²)   ·   about ' + num(panels(m2)) + ' panels (' + kw(panels(m2)) + ' kW)', 28, H - CAP + 32);
        g.fillStyle = '#9aa5ae'; g.font = '18px Inter, Arial, sans-serif';
        g.fillText(ctr.lat.toFixed(6) + ', ' + ctr.lng.toFixed(6) + '   ·   Imagery © Esri, Maxar   ·   Lumo Energy', 28, H - CAP + 58);
        try { cv.toBlob(function (bl) { bl ? resolve(bl) : reject(); }, 'image/jpeg', 0.85); } catch (err) { reject(err); }
      }
    });
  }
  function tile(g, x, y, z, ox, oy) {
    return new Promise(function (res) {
      var n = Math.pow(2, z);
      if (y < 0 || y >= n) return res();
      var im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = function () { g.drawImage(im, x * 256 - ox, y * 256 - oy); res(); };
      im.onerror = function () { res(); };
      im.src = TILE + z + '/' + y + '/' + (((x % n) + n) % n);
    });
  }

  /* ---------- Opening and closing ---------- */
  function open(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('quote-open');
    requestAnimationFrame(function () { modal.classList.add('is-on'); });
    if (!document.getElementById('q-done').hidden) {
      // A fresh request after a previous one was sent
      document.getElementById('q-done').hidden = true;
      document.getElementById('q-form-wrap').hidden = false;
      form.reset(); addrTouched = false; if (map) clearAll();
    }
    loadLeaflet().then(function () {
      if (!map) initMap();
      setTimeout(function () { map.invalidateSize(); }, 60);
      redraw();
      findIn.focus();
    }, function () { areaEl.textContent = t('mapFail'); });
    if (location.hash !== '#quote') history.pushState(null, '', '#quote');
  }
  function close() {
    modal.classList.remove('is-on');
    document.body.classList.remove('quote-open');
    setTimeout(function () { modal.hidden = true; }, 300);
    if (location.hash === '#quote') history.replaceState(null, '', location.pathname + location.search);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.querySelectorAll('.js-quote').forEach(function (a) { a.addEventListener('click', open); });
  modal.querySelectorAll('.quote-x, .quote-close').forEach(function (b) { b.addEventListener('click', close); });
  modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !modal.hidden) { if (!results.hidden) results.hidden = true; else close(); }
  });
  window.addEventListener('popstate', function () {
    if (location.hash === '#quote' && modal.hidden) open();
    else if (location.hash !== '#quote' && !modal.hidden) close();
  });
  areaEl.innerHTML = t('none');
  document.querySelectorAll('[data-lang]').forEach(function (b) { b.addEventListener('click', function () { setTimeout(function () { if (map) redraw(); else areaEl.innerHTML = t('none'); }, 260); }); });
  if (location.hash === '#quote') open();
})();
