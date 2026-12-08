/* Scrollytelling：How did the Mall get here?
 * 資料：data/memorials.geojson、data/zones.geojson、data/sites.csv、data/steps.csv
 * 設定：config.js
 */
(async function () {
  const C = window.CONFIG;
  const DEBUG = new URLSearchParams(location.search).has('debug');
  const isMobile = () => window.innerWidth < 700;
  const SUBJ = Object.keys(C.SUBJECT_LABELS);
  const ZONES = ['Reserve', 'Area I', 'Area II'];
  const list = s => (s || '').split(';').map(x => x.trim()).filter(Boolean);

  const NOCACHE = '?v=' + Date.now();   // 每次重新整理都讀最新的資料檔，避免瀏覽器快取
  const [memorials, zones, sitesCsv, steps] = await Promise.all([
    d3.json('data/memorials.geojson' + NOCACHE),
    d3.json('data/zones.geojson' + NOCACHE),
    d3.csv('data/sites.csv' + NOCACHE),
    d3.csv('data/steps.csv' + NOCACHE),
  ]);
  const feats = memorials.features.map(f => f.properties);
  const mallYears = feats.filter(p => p.in_mall).map(p => +p.year).sort(d3.ascending);
  const byId = new Map(memorials.features.map(f => [f.properties.id, { title: f.properties.title, coords: f.geometry.coordinates, year: f.properties.year }]));
  sitesCsv.forEach(r => { if (r.lat && r.lon) byId.set(r.id, { title: r.title, coords: [+r.lon, +r.lat] }); });
  const missingSite = new Set(sitesCsv.filter(r => !(r.lat && r.lon)).map(r => r.id));

  // ---------- 封面圖模式：網址加 ?cover ----------
  // ?cover            DC 視角＋橘色方塊（沒有 Area I／Reserve、文字卡、圖表）
  // ?cover&nodots     只有底圖
  // ?cover&w=1600&h=900  指定圖片大小（預設 1600×900，輸出時再乘 2 倍解析度）
  const Q = new URLSearchParams(location.search);
  if (Q.has('cover')) { runCover(); return; }
  function runCover() {
    const W = +Q.get('w') || 1600, H = +Q.get('h') || 900, view = Q.get('view') || 'dc';
    const css = document.createElement('style');
    css.textContent = `body > *:not(#cover-wrap) { display:none !important; } body { margin:0; background:#eee; }
      #cover-wrap { padding:16px; font-family:Arial, sans-serif; }
      #cover-map { width:${W}px; height:${H}px; }
      #cover-btn { margin-bottom:10px; padding:8px 14px; font-size:15px; cursor:pointer; }`;
    document.head.appendChild(css);
    const wrap = document.createElement('div'); wrap.id = 'cover-wrap';
    wrap.innerHTML = '<button id="cover-btn" disabled>Loading map…</button><div id="cover-map"></div>';
    document.body.appendChild(wrap);
    mapboxgl.accessToken = C.MAPBOX_TOKEN;
    const m = new mapboxgl.Map(Object.assign({ container: 'cover-map', style: C.STYLE_URL,
      preserveDrawingBuffer: true, pixelRatio: 2, interactive: Q.has('debug') }, C.VIEWS[view]));
    m.on('style.load', () => {
      if (m.getStyle().imports) Object.entries(C.BASEMAP_CONFIG || {}).forEach(([k, v]) => { try { m.setConfigProperty('basemap', k, v); } catch (e) {} });
      if (!Q.has('nodots')) {
        const sz = C.SQUARE_PX * 2, c = document.createElement('canvas'); c.width = c.height = sz;
        const g = c.getContext('2d'); g.fillStyle = C.COLORS.memorialFill; g.fillRect(0, 0, sz, sz);
        g.strokeStyle = C.COLORS.memorialStroke; g.lineWidth = 2; g.strokeRect(1, 1, sz - 2, sz - 2);
        m.addImage('cover-sq', g.getImageData(0, 0, sz, sz), { pixelRatio: 2 });
        m.addSource('memorials', { type: 'geojson', data: memorials });
        const def = { id: 'memorials', type: 'symbol', source: 'memorials',
          layout: { 'icon-image': 'cover-sq', 'icon-allow-overlap': true, 'icon-ignore-placement': true } };
        if (m.getStyle().imports) def.slot = 'top';
        m.addLayer(def);
      }
    });
    m.once('idle', () => {
      const btn = document.getElementById('cover-btn');
      btn.disabled = false; btn.textContent = 'Download PNG';
      btn.onclick = () => {
        const src = m.getCanvas(), out = document.createElement('canvas');
        out.width = src.width; out.height = src.height;
        const g = out.getContext('2d'); g.drawImage(src, 0, 0);
        // Mapbox 規定要標示出處：畫在右下角
        const txt = '© Mapbox © OpenStreetMap', fs = Math.round(11 * src.width / W);
        g.font = `${fs}px Arial`; const tw = g.measureText(txt).width, pad = fs * 0.5;
        g.fillStyle = 'rgba(255,255,255,0.75)';
        g.fillRect(out.width - tw - pad * 2, out.height - fs - pad * 2, tw + pad * 2, fs + pad * 2);
        g.fillStyle = '#333'; g.textBaseline = 'top';
        g.fillText(txt, out.width - tw - pad, out.height - fs - pad * 1.3);
        const a = document.createElement('a'); a.download = 'cover_dc.png'; a.href = out.toDataURL('image/png'); a.click();
      };
    });
  }

  // ---------- 文字卡 ----------
  d3.select('#steps').selectAll('.step').data(steps).join('div')
    .attr('class', 'step').attr('data-step', d => d.step)
    .append('div').attr('class', 'ms-card').text(d => d.text);

  // ---------- tooltip ----------
  const tip = document.getElementById('tooltip');
  const showTip = (html, x, y) => {
    tip.innerHTML = html; tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.left = Math.min(x + 12, window.innerWidth - r.width - 8) + 'px';
    tip.style.top = Math.max(y - r.height - 10, 8) + 'px';
  };
  const hideTip = () => { tip.hidden = true; };

  // ---------- 地圖 ----------
  const viewFor = name => Object.assign({}, C.VIEWS[name], isMobile() ? (C.VIEWS_MOBILE || {})[name] : {});
  let map, mapReady = false, styleLoaded = false;
  function showFallback() {
    const img = document.getElementById('fallback');
    img.onerror = () => { img.hidden = true; }; img.src = C.FALLBACK_IMAGE; img.hidden = false;
    document.getElementById('map').style.display = 'none';
  }
  try {
    mapboxgl.accessToken = C.MAPBOX_TOKEN;
    map = new mapboxgl.Map(Object.assign({ container: 'map', style: C.STYLE_URL }, viewFor('mall')));
  } catch (e) { console.error(e); showFallback(); }

  if (map) {
    if (!DEBUG) {   // 鎖住：關掉拖動／縮放，但保留滑鼠事件給 hover
      ['scrollZoom', 'boxZoom', 'dragRotate', 'dragPan', 'keyboard', 'doubleClickZoom', 'touchZoomRotate', 'touchPitch']
        .forEach(h => map[h] && map[h].disable());
    } else {
      const dbg = document.getElementById('debug'); dbg.hidden = false;
      const show = () => { const c = map.getCenter();
        dbg.textContent = `center: [${c.lng.toFixed(4)}, ${c.lat.toFixed(4)}]\nzoom: ${map.getZoom().toFixed(2)}\nbearing: ${map.getBearing().toFixed(1)}`; };
      map.on('move', show); show();
    }
    map.on('error', e => { console.error(e.error || e); if (!styleLoaded) showFallback(); });   // 只有底圖本身載不到才換靜態圖
    map.on('styleimagemissing', e => makeImage(e.id));
    map.on('moveend', () => updateLabelVisibility());
    map.on('style.load', () => { styleLoaded = true; applyBasemapConfig(); addImages(); addLayers(); mapReady = true; addPersistentLabels(); render(); });
  }

  // 保險：直接在程式裡關掉 Mapbox Standard 底圖的興趣點、地標、交通標示與 3D。
  // 就算 Studio 的設定沒有生效，這裡也會再關一次。不是 Standard 的 style 會略過。
  function applyBasemapConfig() {
    Object.entries(C.BASEMAP_CONFIG || {}).forEach(([k, v]) => {
      try { map.setConfigProperty('basemap', k, v); } catch (e) { /* 這個 style 沒有這個設定 */ }
    });
  }

  // 方塊圖示。名稱規則：sq-base（mockup 橘）、sq-inactive（灰）、sq-s-war-statesmen（多個主題時直條分色）
  function squareImage(fills, stroke) {
    const r = 2, s = C.SQUARE_PX * r, c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    fills.forEach((f, i) => { g.fillStyle = f; g.fillRect(Math.floor(i * s / fills.length), 0, Math.ceil(s / fills.length), s); });
    g.lineWidth = 1.5 * r; g.strokeStyle = stroke;
    g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, s - g.lineWidth, s - g.lineWidth);
    return { width: s, height: s, data: g.getImageData(0, 0, s, s).data };
  }
  function makeImage(id) {
    if (!map || map.hasImage(id)) return;
    let img;
    if (id === 'sq-base') img = squareImage([C.COLORS.memorialFill], C.COLORS.memorialStroke);
    else if (id === 'sq-s' || id === 'sq-inactive') img = squareImage([C.COLORS.inactive], '#ffffff');
    else if (id.startsWith('sq-s-')) img = squareImage(id.slice(5).split('-').map(k => C.COLORS.subject[k]), '#ffffff');
    if (img) map.addImage(id, img, { pixelRatio: 2 });
  }
  function addImages() { ['sq-base', 'sq-s'].forEach(makeImage); }

  function addLayer(def) {   // Mapbox Standard 要 slot；舊式 style 沒有 slot
    try { map.addLayer(Object.assign({ slot: 'top' }, def)); } catch (e) { map.addLayer(def); }
  }
  function addLayers() {
    map.addSource('zones', { type: 'geojson', data: zones });
    map.addSource('memorials', { type: 'geojson', data: memorials });
    map.addSource('area2', { type: 'geojson', data: { type: 'Feature', properties: {},
      geometry: { type: 'Polygon', coordinates: [[[-77.6, 38.6], [-76.6, 38.6], [-76.6, 39.2], [-77.6, 39.2], [-77.6, 38.6]]] } } });
    addLayer({ id: 'area2-fill', type: 'fill', source: 'area2', layout: { visibility: 'none' },
      paint: { 'fill-color': C.COLORS.zoneFill['Area II'], 'fill-opacity': 0.55 } });
    addLayer({ id: 'zone-fill', type: 'fill', source: 'zones', layout: { visibility: 'none' },
      paint: { 'fill-color': ['match', ['get', 'zone'], 'Reserve', C.COLORS.zoneFill['Reserve'], C.COLORS.zoneFill['Area I']], 'fill-opacity': 0.55 } });
    addLayer({ id: 'zone-line', type: 'line', source: 'zones', layout: { visibility: 'none' },
      paint: { 'line-color': ['match', ['get', 'zone'], 'Reserve', C.COLORS.reserveLine || C.COLORS.zoneLine, C.COLORS.zoneLine],
               'line-width': ['match', ['get', 'zone'], 'Reserve', C.COLORS.reserveLineWidth || 3, 1.5] } });
    addLayer({ id: 'memorials', type: 'symbol', source: 'memorials',
      layout: { 'icon-image': 'sq-base', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      filter: ['==', ['get', 'in_mall'], true] });

    const hover = e => {
      const p = e.features[0].properties;
      map.getCanvas().style.cursor = 'pointer';
      const yr = p.year && p.year !== 'null' ? 'Dedicated ' + p.year : 'Dedication year not listed';
      const subj = list(state.step && state.step.categories).length && p.subjects ? `<br>Related to: ${p.subjects}` : '';
      showTip(`<b>${p.title}</b>${yr}${subj}`, e.originalEvent.clientX, e.originalEvent.clientY);
    };
    map.on('mousemove', 'memorials', hover);
    map.on('click', 'memorials', hover);
    map.on('mouseleave', 'memorials', () => { map.getCanvas().style.cursor = ''; hideTip(); });
    map.on('click', e => { if (!map.queryRenderedFeatures(e.point, { layers: ['memorials'] }).length) hideTip(); });
  }

  // ---------- 狀態 ----------
  const state = { step: null, index: 0, year: 1883, view: 'mall' };
  let markers = [];

  const PERSIST = new Set(C.PERSISTENT_LABELS || []);
  let pmarkers = [];
  function addPersistentLabels() {
    pmarkers.forEach(mk => mk.remove());
    pmarkers = [...PERSIST].map(id => {
      const f = byId.get(id);
      if (!f) { console.warn('PERSISTENT_LABELS 裡的 id 找不到：', id); return null; }
      const el = document.createElement('div'); el.className = 'mmarker label';
      el.innerHTML = `<span class="mlabel">${f.title}</span>`;
      const mk = new mapboxgl.Marker({ element: el, anchor: 'left' }).setLngLat(f.coords).addTo(map);
      mk._year = +f.year || null;
      return mk;
    }).filter(Boolean);
    updateLabelVisibility();
  }

  // 有年份的名稱標籤：時間軸跑到那一年、方塊出現時才顯示
  function updateLabelVisibility() {
    const s = state.step;
    pmarkers.forEach(mk => {
      const show = s && s.view === 'mall' && (!mk._year || mk._year <= state.year);
      mk.getElement().style.visibility = show ? 'visible' : 'hidden';
    });
    markers.forEach(mk => {
      const show = !mk._year || !s || s.view !== 'mall' || mk._year <= state.year;
      mk.getElement().style.visibility = show ? 'visible' : 'hidden';
    });
    hideOverlaps();
  }

  // 這一步的新標籤優先；會跟它們重疊的常駐名稱先藏起來，沒重疊了再出現
  function hideOverlaps() {
    const visible = mk => mk.getElement().style.visibility !== 'hidden';
    const box = mk => mk.getElement().querySelector('.mlabel').getBoundingClientRect();
    const hit = (a, b) => a.left < b.right + 4 && b.left < a.right + 4 && a.top < b.bottom + 2 && b.top < a.bottom + 2;
    const taken = markers.filter(visible).map(box);
    pmarkers.forEach(mk => {
      if (!visible(mk)) return;
      const r = box(mk);
      if (taken.some(b => hit(r, b))) mk.getElement().style.visibility = 'hidden';
      else taken.push(r);
    });
  }

  function render() {
    const s = state.step; if (!s) return;
    drawChart(); drawLegend(); updateLabelVisibility();
    if (!map || !mapReady) return;

    if (s.view !== state.view) { map.easeTo(Object.assign({ duration: 1800 }, viewFor(s.view))); state.view = s.view; }

    map.setFilter('memorials', s.view === 'mall'
      ? ['all', ['==', ['get', 'in_mall'], true], ['<=', ['to-number', ['get', 'year']], state.year]] : null);

    const cats = list(s.categories);
    map.setLayoutProperty('memorials', 'icon-image', cats.length
      ? ['concat', 'sq-s', ...cats.map(k => ['case', ['get', 'rel_' + k], '-' + k, ''])]
      : 'sq-base');

    const zl = list(s.zones), fill = zl.includes('fill');
    const zoneNames = fill ? ['Reserve', 'Area I'] : zl;
    map.setFilter('zone-line', ['in', ['get', 'zone'], ['literal', zoneNames]]);
    map.setLayoutProperty('zone-line', 'visibility', zoneNames.length ? 'visible' : 'none');
    map.setLayoutProperty('zone-fill', 'visibility', fill ? 'visible' : 'none');
    map.setLayoutProperty('area2-fill', 'visibility', fill ? 'visible' : 'none');
  }

  // 標籤與「尚未揭幕／尚未興建」的位置（HTML，用 Arial）
  function placeMarkers(s) {
    markers.forEach(m => m.remove()); markers = [];
    if (!map) return;
    const add = (id, cls) => {
      if (cls === 'label' && PERSIST.has(id)) return;   // 常駐名稱另外處理
      const f = byId.get(id);
      if (!f) { console.warn(missingSite.has(id) ? `sites.csv 裡 ${id} 還沒有座標` : `找不到 id：${id}`); return; }
      const el = document.createElement('div'); el.className = 'mmarker ' + cls;
      el.innerHTML = (cls === 'site' ? '<span class="hollow"></span>' : '') + `<span class="mlabel">${f.title}</span>`;
      const mk = new mapboxgl.Marker({ element: el, anchor: 'left', offset: cls === 'site' ? [-C.SQUARE_PX / 2, 0] : [0, 0] })
        .setLngLat(f.coords).addTo(map);
      mk._year = cls === 'label' ? +f.year || null : null;   // 名稱等方塊出現時才出現
      markers.push(mk);
    };
    list(s.labels).forEach(id => add(id, 'label'));
    list(s.sites).forEach(id => add(id, 'site'));
    updateLabelVisibility();
  }

  // 時間軸「跑」：年份從目前值補間到這一步的 year
  let anim = null;
  function runYearTo(target) {
    if (anim) { cancelAnimationFrame(anim); anim = null; }
    const from = state.year;
    if (!target || target <= from) { state.year = target || from; render(); return; }
    const dur = Math.max(500, Math.min(3500, (target - from) * C.MS_PER_YEAR)), t0 = performance.now();
    let last = null;
    const tick = now => {
      const k = Math.min(1, (now - t0) / dur), y = Math.round(from + (target - from) * k);
      if (y !== last) { state.year = y; render(); last = y; }
      anim = k < 1 ? requestAnimationFrame(tick) : null;
    };
    anim = requestAnimationFrame(tick);
  }

  function enter(index) {
    const s = steps[index];
    state.step = s; state.index = index;
    d3.selectAll('.step').classed('is-active', (d, i) => i === index);
    placeMarkers(s);
    if (s.view === 'mall' && s.year) runYearTo(+s.year); else render();
  }

  function drawLegend() {
    const s = state.step, L = d3.select('#legend').html('');
    const row = (sw, text) => L.append('div').html(`<span class="sw" style="${sw}"></span>${text}`);
    if (list(s.zones).includes('fill')) ZONES.forEach(z => row(`background:${C.COLORS.zoneFill[z]}`, C.ZONE_LABELS[z]));
    else if (list(s.categories).length) {
      list(s.categories).forEach(k => row(`background:${C.COLORS.subject[k]}`, C.SUBJECT_LABELS[k]));
      if (list(s.categories).length > 1) L.append('div').attr('class', 'note').text('Split squares relate to more than one');
    }
    if (list(s.sites).length) row(`border:1.5px solid ${C.COLORS.memorialStroke};background:#fff`, 'Not yet dedicated');
  }

  // ---------- 底部圖表 ----------
  const svg = d3.select('#chart').append('svg');
  function drawChart() {
    svg.selectAll('*').remove();
    const { width: W, height: H } = document.getElementById('chart').getBoundingClientRect();
    const fn = { cumulative, zones: zoneBars, subjects: subjectBars, share_by_zone: shareBars }[state.step.chart];
    if (fn) fn(svg.append('g'), W - 48, H - 14, state.step);
  }

  function cumulative(g, W, H) {
    const m = { t: 22, r: 70, b: 20, l: 30 }, w = W - m.l - m.r, h = H - m.t - m.b;
    const data = d3.range(1883, 2027).map(y => ({ y, n: d3.bisectRight(mallYears, y) }));
    const upto = data.filter(d => d.y <= state.year);
    const x = d3.scaleLinear([1883, 2026], [0, w]), yS = d3.scaleLinear([0, 45], [h, 0]);
    const p = g.attr('transform', `translate(${m.l},${m.t})`);
    p.append('text').attr('class', 'title').attr('y', -8).text('Memorials on the Mall');
    p.append('g').attr('class', 'grid').call(d3.axisLeft(yS).tickValues([10, 20, 30, 40]).tickSize(-w).tickFormat(''))
      .call(a => a.select('.domain').remove());
    p.append('g').call(d3.axisLeft(yS).tickValues([0, 20, 40]).tickSize(0)).call(a => a.select('.domain').remove());
    p.append('g').attr('transform', `translate(0,${h})`)
      .call(d3.axisBottom(x).tickValues([1900, 1925, 1950, 1975, 2000, 2025]).tickFormat(d3.format('d')).tickSize(3));
    p.append('path').datum(upto).attr('fill', C.COLORS.memorialFill).attr('fill-opacity', C.COLORS.areaOpacity ?? 1)
      .attr('d', d3.area().x(d => x(d.y)).y0(h).y1(d => yS(d.n)).curve(d3.curveStepAfter));
    p.append('path').datum(upto).attr('fill', 'none').attr('stroke', C.COLORS.memorialStroke).attr('stroke-width', 2)
      .attr('d', d3.line().x(d => x(d.y)).y(d => yS(d.n)).curve(d3.curveStepAfter));
    const last = upto[upto.length - 1];
    if (last) {
      p.append('circle').attr('cx', x(last.y)).attr('cy', yS(last.n)).attr('r', 4).attr('fill', C.COLORS.memorialStroke);
      p.append('text').attr('class', 'value').attr('x', x(last.y) + 7).attr('y', yS(last.n) + 4).text(`${last.n} by ${last.y}`);
    }
    const focus = p.append('g').style('display', 'none');
    focus.append('line').attr('y1', 0).attr('y2', h).attr('stroke', '#999').attr('stroke-dasharray', '2,2');
    p.append('rect').attr('width', Math.max(x(state.year), 0)).attr('height', h).attr('fill', 'transparent')
      .on('mousemove', ev => {
        const yr = Math.round(x.invert(d3.pointer(ev)[0])), d = data.find(e => e.y === yr);
        if (!d || yr > state.year) return;
        focus.style('display', null).attr('transform', `translate(${x(yr)},0)`);
        showTip(`<b>${yr}</b>${d.n} memorial${d.n === 1 ? '' : 's'}`, ev.clientX, ev.clientY);
      })
      .on('mouseleave', () => { focus.style('display', 'none'); hideTip(); });
  }

  // 橫式長條圖。rows: {key,label,groups:[{v,color,text,show}]}
  // 把長註解依寬度斷成多行
  function wrapLines(g, text, maxW) {
    const t = g.append('text'), lines = []; let cur = '';
    text.split(' ').forEach(word => {
      const test = cur ? cur + ' ' + word : word;
      t.text(test);
      if (t.node().getComputedTextLength() > maxW && cur) { lines.push(cur); cur = word; } else cur = test;
    });
    if (cur) lines.push(cur);
    t.remove(); return lines;
  }

  // 主題註解：列出目前已出現的主題各包含哪些 NCPC 標籤
  function subjectNote(keys) {
    if (isMobile()) return "Subjects are based on NCPC's themes. A memorial can relate to more than one subject.";
    const T = C.SUBJECT_THEMES || {};
    const defs = keys.filter(k => T[k]).map(k => `${C.SUBJECT_LABELS[k]} includes ${T[k]}.`);
    return ["Based on NCPC's themes.", ...defs, 'A memorial can relate to more than one subject.'].join(' ');
  }

  function hbars(g, W, H, rows, title, note) {
    const noteLines = note ? wrapLines(g, note, W - 24) : [];
    const m = { t: 22, r: isMobile() ? 96 : 110, b: noteLines.length ? 4 + 14 * noteLines.length : 4, l: isMobile() ? 130 : 170 };
    const w = Math.max(W - m.l - m.r, 50), h = H - m.t - m.b;
    const yS = d3.scaleBand(rows.map(r => r.key), [0, h]).padding(0.2);
    const max = d3.max(rows, r => d3.max(r.groups, q => q.max ?? q.v));
    const x = d3.scaleLinear([0, max], [0, w]);
    const p = g.attr('transform', `translate(${m.l},${m.t})`);
    p.append('text').attr('class', 'title').attr('x', -m.l + 24).attr('y', -8).text(title);
    noteLines.forEach((line, i) => p.append('text').attr('x', -m.l + 24).attr('y', h + 13 + 14 * i).text(line));
    rows.forEach(r => {
      const n = r.groups.length, gap = 2, bh = Math.min((yS.bandwidth() - gap * (n - 1)) / n, 16);
      const y0 = yS(r.key) + (yS.bandwidth() - (bh * n + gap * (n - 1))) / 2;
      const row = p.append('g');
      row.append('text').attr('x', -8).attr('y', y0 + (bh * n + gap * (n - 1)) / 2 + 4).attr('text-anchor', 'end').text(r.label);
      r.groups.forEach((q, i) => {
        const yy = y0 + i * (bh + gap);
        row.append('rect').attr('y', yy).attr('height', bh).attr('rx', 2).attr('fill', q.color).attr('width', Math.max(x(q.v), 2));
        if (q.show !== false) row.append('text').attr('class', 'value').attr('y', yy + bh / 2 + 4).attr('x', x(q.v) + 6).text(q.text);
        row.append('rect').attr('x', -m.l + 24).attr('y', yy).attr('width', w + m.l - 24).attr('height', bh).attr('fill', 'transparent')
          .on('mousemove', ev => q.show !== false && showTip(`<b>${r.label}</b>${q.tip || q.text}`, ev.clientX, ev.clientY))
          .on('mouseleave', hideTip);
      });
    });
  }

  function zoneBars(g, W, H) {
    const n = d3.rollup(feats, v => v.length, p => p.zone);
    hbars(g, W, H, ZONES.map(z => ({ key: z, label: C.ZONE_LABELS[z],
      groups: [{ v: n.get(z) || 0, color: C.COLORS.zoneFill[z], text: String(n.get(z) || 0) }] })),
      `Memorials across Washington, by zone (${feats.length} in all)`);
  }

  // 已經講過的主題才顯示數字（從第一個 subjects 圖開始累計）
  function revealedSubjects() {
    const first = steps.findIndex(s => s.chart === 'subjects');
    return new Set(steps.slice(first, state.index + 1).flatMap(s => list(s.categories)));
  }
  function subjectBars(g, W, H, s) {
    const now = list(s.categories), seen = revealedSubjects();
    hbars(g, W, H, SUBJ.map(k => {
      const v = feats.filter(p => p['rel_' + k]).length;
      return { key: k, label: C.SUBJECT_LABELS[k], groups: [{ v, show: seen.has(k),
        color: now.includes(k) ? C.COLORS.subject[k] : C.COLORS.inactive,
        text: `${v} (${Math.round(v / feats.length * 100)}%)`, tip: `${v} of ${feats.length} memorials` }] };
    }), 'Memorials across Washington related to each subject', subjectNote(SUBJ.filter(k => seen.has(k))));
  }

  function shareBars(g, W, H, s) {
    const cats = list(s.categories);
    hbars(g, W, H, ZONES.map(z => {
      const all = feats.filter(p => p.zone === z);
      return { key: z, label: C.ZONE_LABELS[z], groups: cats.map(k => {
        const c = all.filter(p => p['rel_' + k]).length;
        return { v: c / all.length, max: 0.6, color: C.COLORS.subject[k],
          text: `${Math.round(c / all.length * 100)}%`, tip: `${C.SUBJECT_LABELS[k]}: ${c} of ${all.length}` };
      }) };
    }), 'Share of memorials related to ' + cats.map(k => C.SUBJECT_LABELS[k].toLowerCase()).join(' / ') + ', by zone', subjectNote(cats));
  }

  // ---------- 捲動 ----------
  const scroller = scrollama();
  scroller.setup({ step: '.step', offset: 0.6 }).onStepEnter(({ index }) => enter(index));
  enter(0);
  window.addEventListener('resize', () => { scroller.resize(); drawChart(); });
})();
