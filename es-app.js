(function () {
  const CFG = window.ES_CFG || {};
  const KEY = CFG.key || 'spanish_learned_words';
  const AKEY = 'es_auto_speak';
  const GKEY = 'es_show_gender';
  const GROUPS = window.ES_WORDS || [];
  const VERBS = window.ES_VERBS || [];
  const NAMES = window.ES_NAMES || [];
  const NOTES = window.ES_NOTES || [];

  const POS_LABEL = { m: 'el · м.р.', f: 'la · ж.р.', mf: 'el/la', v: 'глагол', a: 'прил.', x: 'выраж.' };
  const POS_CLS = { m: 'pm', f: 'pf', mf: 'pm', v: 'pv', a: 'pa', x: 'pa' };

  /* Ключ слова k = w[0] — совпадает с app.js (openProgress) и другими страницами сайта */
  const ALL = GROUPS.flatMap(g => g.words.map(w => ({
    es: w[0],
    pos: w[1] || 'x',
    ru: w[2],
    note: w[3] || '',
    l: g.lesson,
    g: g.id,
    gt: g.title,
    k: w[0]
  })));

  const LESSONS = [...new Set(GROUPS.map(g => g.lesson))];
  const $ = s => document.querySelector(s);
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let learned = new Set(), fLesson = 1, fGroup = 'all', fStatus = 'all', fQuery = '', dir = 'es';
  let queue = [], hist = [], busy = false, autoSpeak = false, showGender = true;
  let nIdx = 0, vIdx = 0, vQuiz = null, tShowParts = false;

  try { autoSpeak = localStorage.getItem(AKEY) === '1'; } catch (e) {}
  try { const g = localStorage.getItem(GKEY); if (g !== null) showGender = g === '1'; } catch (e) {}
  try {
    const savedL = localStorage.getItem('es_last_lesson');
    if (savedL === 'all') fLesson = 'all';
    else if (savedL && LESSONS.includes(+savedL)) fLesson = +savedL;
  } catch (e) {}

  const uniq = a => { const s = new Set(); return a.filter(x => s.has(x.k) ? false : (s.add(x.k), true)); };
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const inScope = x => (fLesson === 'all' || x.l === fLesson) && (fGroup === 'all' || x.g === fGroup);

  /* ---------- озвучка Web Speech API (es-ES) ---------- */
  let esVoice = null;
  function pickVoice() {
    if (!window.speechSynthesis) return;
    const vs = speechSynthesis.getVoices();
    esVoice = vs.find(v => /^es-ES/i.test(v.lang)) || vs.find(v => /^es/i.test(v.lang)) || null;
  }
  if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function speak(text, btn) {
    if (!window.speechSynthesis || !text) return;
    try {
      speechSynthesis.cancel();
      const clean = String(text).replace(/\([^)]*\)/g, '').replace(/\/.*/g, '').replace(/[:].*/, '').trim();
      if (!clean || clean === '—') return;
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = (esVoice && esVoice.lang) || 'es-ES';
      if (esVoice) u.voice = esVoice;
      u.rate = 0.92;
      if (btn) { btn.classList.add('play'); u.onend = u.onerror = () => btn.classList.remove('play'); }
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  /* ---------- форматирование испанского ---------- */
  function articleOf(x) {
    if (x.pos === 'm') return 'el';
    if (x.pos === 'f') return 'la';
    return '';
  }
  function fmtEs(x, withArt) {
    const cls = POS_CLS[x.pos] || 'pa';
    const art = withArt ? articleOf(x) : '';
    const already = /^(el|la|los|las|un|una|al|del|en|de|a|por|para|con|sin|¿|¡)\b/i.test(x.es);
    const hasComma = x.es.includes(',') || x.es.includes(':');
    const isPl = x.note && x.note.includes('мн. ч.');
    let finalArt = art;
    if (art && isPl) finalArt = art === 'el' ? 'los' : 'las';
    const artHtml = (finalArt && !already && !hasComma) ? `<span class="art">${finalArt}</span>` : '';
    return `<span class="${cls}">${artHtml}${esc(x.es)}</span>`;
  }

  /* ---------- сохранение (localStorage + Supabase через app.js) ---------- */
  function saveLocal() { try { localStorage.setItem(KEY, JSON.stringify([...learned])); } catch (e) {} }
  let saveTimer;
  function saveCloud() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        if (window.userData && window.currentUser) {
          await window.userData.set(KEY, [...learned]);
          $('#note').textContent = '☁️ Сохранено в профиле';
        } else if (window.isGuest && window.authUser) {
          $('#note').textContent = 'Гостевой режим: прогресс сохранён только в браузере';
        } else {
          $('#note').textContent = 'Войдите в аккаунт, чтобы прогресс сохранялся в профиле';
        }
      } catch (e) {
        console.error(e);
        $('#note').textContent = '❌ Не удалось сохранить в облако';
      }
      setTimeout(() => { $('#note').textContent = ''; }, 2500);
    }, 400);
  }
  function loadLocal() {
    try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); if (Array.isArray(a)) learned = new Set(a); } catch (e) {}
  }
  async function loadCloud() {
    try {
      if (window.userData && window.currentUser) {
        const s = await window.userData.get(KEY);
        if (Array.isArray(s)) { learned = new Set(s); saveLocal(); }
      }
    } catch (e) { console.error(e); }
    start(); renderList();
    if (tView === 'setup') tSetup();
  }
  const persist = () => { saveLocal(); saveCloud(); };

  /* ---------- шапка и 2-уровневый фильтр (Урок → Часть) ---------- */
  function header() {
    const scope = uniq(ALL.filter(inScope));
    const done = scope.filter(x => learned.has(x.k)).length, total = scope.length;
    const pct = total ? Math.round(done / total * 100) : 0;
    $('#st1').textContent = 'Выучено ' + done + ' из ' + total;
    $('#st2').textContent = pct + '%';
    $('#prog').style.width = pct + '%';

    $('#lesChips').innerHTML =
      `<button class="chip${fLesson === 'all' ? ' on' : ''}" data-l="all">Все (${uniq(ALL).length})</button>` +
      LESSONS.map(l => `<button class="chip${fLesson === l ? ' on' : ''}" data-l="${l}">Урок ${l}</button>`).join('');

    const subGroups = fLesson === 'all' ? [] : GROUPS.filter(g => g.lesson === fLesson);
    $('#grChips').innerHTML = subGroups.length
      ? `<button class="chip${fGroup === 'all' ? ' on' : ''}" data-g="all">Весь урок ${fLesson}</button>` +
        subGroups.map(g => `<button class="chip${fGroup === g.id ? ' on' : ''}" data-g="${g.id}">${esc(g.short)}</button>`).join('')
      : '';

    $('#dirChips').innerHTML =
      [['es', 'ES → RU'], ['ru', 'RU → ES']]
        .map(([k, t]) => `<button class="chip${dir === k ? ' on' : ''}" data-d="${k}">${t}</button>`).join('') +
      `<button class="chip${autoSpeak ? ' on' : ''}" data-o="speak">🔊 Авто</button>` +
      `<button class="chip${showGender ? ' on' : ''}" data-o="gender">🏷️ Род</button>`;
  }

  /* ---------- нормализация и проверка ввода ---------- */
  const normRu = s => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9\s\-]/g, ' ').replace(/\s+/g, ' ').trim();
  const ruToks = r => String(r).replace(/\([^)]*\)/g, ' ').split(/[;,]/).map(normRu).filter(Boolean);
  const stripArt = s => s.replace(/^(el|la|los|las|un|una)\s+/i, '');
  const cleanEs = s => String(s).toLowerCase().replace(/[¿¡?!.,]/g, '').replace(/\s+/g, ' ').trim();
  const plainEs = s => cleanEs(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const esVars = s => {
    const raw = [s, s.replace(/\([^)]*\)/g, '')].concat(s.split(/[,/:]/));
    const out = [];
    raw.forEach(v => {
      const c = cleanEs(v);
      if (c) { out.push(c); const sa = stripArt(c); if (sa && sa !== c) out.push(sa); }
    });
    return [...new Set(out)];
  };

  function checkEs(input, target, strictAccents) {
    const uClean = stripArt(cleanEs(input));
    const uPlain = stripArt(plainEs(input));
    if (!uPlain) return null;
    const vs = esVars(target);
    if (vs.includes(uClean)) return { ok: true, accentOk: true };
    if (vs.some(v => plainEs(v) === uPlain)) {
      if (strictAccents) return { ok: false, accentIssue: true };
      return { ok: true, accentOk: false };
    }
    return { ok: false };
  }
  function checkRu(input, target, allVals) {
    const e = ruToks(target), u = ruToks(input);
    if (!u.length) return null;
    if (!e.length) return { ok: normRu(input) === normRu(target) };
    const ok = allVals ? e.every(t => u.includes(t)) : u.some(t => e.includes(t)) || normRu(input) === normRu(target);
    return { ok };
  }

  /* ---------- клавиатура диакритики ---------- */
  const ES_KEYS = ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ', '¿', '¡'];
  function renderCardKb() {
    const kb = $('#esKb'); if (!kb) return;
    const show = queue.length && dir === 'ru';
    kb.style.display = show ? 'flex' : 'none';
    kb.innerHTML = show ? ES_KEYS.map(c => `<button type="button" data-ins="${c}">${c}</button>`).join('') : '';
  }
  function insertAt(el, ch) {
    if (!el || el.disabled) return;
    const a = el.selectionStart == null ? el.value.length : el.selectionStart;
    const b = el.selectionEnd == null ? a : el.selectionEnd;
    el.value = el.value.slice(0, a) + ch + el.value.slice(b);
    el.focus(); el.setSelectionRange(a + ch.length, a + ch.length);
  }
  $('#esKb').addEventListener('mousedown', e => e.preventDefault());
  $('#esKb').addEventListener('click', e => {
    const b = e.target.closest('button[data-ins]');
    if (b) insertAt($('#esIn'), b.dataset.ins);
  });

  /* ---------- карточки ---------- */
  function start() {
    queue = shuffle(uniq(ALL.filter(x => inScope(x) && !learned.has(x.k))));
    hist = [];
    renderDeck();
  }
  function mk(x, cls) {
    const c = document.createElement('div'); c.className = 'card ' + cls;
    const pCls = POS_CLS[x.pos] || 'pa', pLab = POS_LABEL[x.pos] || '';
    const front = dir === 'es'
      ? `<button type="button" class="spk" data-spk="${esc(x.es)}" title="Озвучить (S)">🔊</button>
         <div class="big es">${fmtEs(x, showGender)}</div>
         ${showGender && pLab ? `<div class="meta"><span class="pos-badge ${pCls}">${pLab}</span></div>` : ''}
         <div class="tip">тап — перевод и разбор</div>`
      : `<div class="big ru">${esc(x.ru)}</div>
         <div class="tip">тап — испанское слово</div>`;
    const back = `<button type="button" class="spk" data-spk="${esc(x.es)}" title="Озвучить (S)">🔊</button>
      <div class="big es sm">${fmtEs(x, true)}</div>
      ${pLab ? `<div class="meta"><span class="pos-badge ${pCls}">${pLab}</span></div>` : ''}
      <div class="def">${esc(x.ru)}</div>
      ${x.note ? `<div class="ex-card">${esc(x.note)}</div>` : ''}`;
    c.innerHTML = `<div class="stampR">ЗНАЮ</div><div class="stampL">ЕЩЁ РАЗ</div><div class="inner">
      <div class="face"><span class="tag">${esc(x.gt)}</span>${front}</div>
      <div class="face back"><span class="tag">${esc(x.gt)}</span>${back}</div></div>`;
    return c;
  }
  function resetInput() {
    const i = $('#esIn'); i.value = ''; i.className = '';
    i.placeholder = dir === 'es' ? 'Введите перевод по-русски…' : 'Введите слово по-испански (можно без артикля)…';
    $('#esRes').textContent = ''; $('#esRes').className = 'pyres'; busy = false;
  }
  function renderDeck() {
    header(); resetInput(); renderCardKb();
    const d = $('#deck'); d.innerHTML = '';
    const total = uniq(ALL.filter(inScope)).length;
    $('#esForm').style.display = queue.length ? 'flex' : 'none';
    d.classList.toggle('empty', !queue.length);
    if (!queue.length) {
      d.innerHTML = `<div class="done"><h3>${total ? 'Все слова раздела выучены 🎉' : 'Здесь пока нет слов'}</h3><div class="tip">${total ? total + ' карточек пройдено' : ''}</div>${total ? '<button id="again">Начать заново</button>' : ''}</div>`;
      const b = $('#again');
      if (b) b.onclick = () => { ALL.filter(inScope).forEach(x => learned.delete(x.k)); persist(); start(); renderList(); };
      return;
    }
    [2, 1, 0].forEach(n => { if (queue[n]) d.appendChild(mk(queue[n], n === 0 ? 'top' : n === 1 ? 'under' : 'under2')); });
    const top = d.querySelector('.top');
    bind(top);
    if (autoSpeak && dir === 'es') speak(queue[0].es, top.querySelector('.spk'));
  }
  function bind(c) {
    let x0 = 0, dx = 0, drag = false, moved = false;
    const sR = c.querySelector('.stampR'), sL = c.querySelector('.stampL');
    c.onpointerdown = e => {
      if (e.target.closest('.spk')) return;
      drag = true; moved = false; dx = 0; x0 = e.clientX;
      c.setPointerCapture(e.pointerId); c.style.transition = 'none';
    };
    c.onpointermove = e => {
      if (!drag) return;
      dx = e.clientX - x0; if (Math.abs(dx) > 6) moved = true;
      c.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
      sR.style.opacity = Math.max(0, Math.min(1, dx / 90));
      sL.style.opacity = Math.max(0, Math.min(1, -dx / 90));
    };
    c.onpointerup = () => {
      if (!drag) return; drag = false;
      if (!moved) {
        const fl = c.classList.toggle('flip'); c.style.transform = '';
        if (autoSpeak && fl && queue[0]) speak(queue[0].es);
        return;
      }
      if (Math.abs(dx) > 90) go(dx > 0, c);
      else { c.style.transition = 'transform .25s'; c.style.transform = ''; sR.style.opacity = sL.style.opacity = 0; }
      dx = 0;
    };
    c.onpointercancel = () => { drag = false; c.style.transform = ''; };
  }
  $('#deck').addEventListener('click', e => {
    const b = e.target.closest('.spk'); if (b) { e.stopPropagation(); speak(b.dataset.spk, b); }
  });
  function go(ok, c) {
    c = c || $('.card.top'); if (!c || !queue.length) return;
    c.style.transition = 'transform .3s,opacity .3s';
    c.style.transform = `translateX(${ok ? 600 : -600}px) rotate(${ok ? 30 : -30}deg)`; c.style.opacity = 0;
    const x = queue.shift(); hist.push({ x, ok });
    if (ok) { learned.add(x.k); persist(); }
    else {
      const pos = Math.min(queue.length, 3 + (Math.random() * 2 | 0));
      queue.splice(pos, 0, x);
    }
    busy = true;
    setTimeout(() => { renderDeck(); renderList(); }, 260);
  }
  $('#bOk').onclick = () => { if (!busy) go(true); };
  $('#bNo').onclick = () => { if (!busy) go(false); };
  $('#bUndo').onclick = () => {
    const h = hist.pop(); if (!h) return;
    if (h.ok) { learned.delete(h.x.k); persist(); }
    else { const i = queue.indexOf(h.x); if (i > -1) queue.splice(i, 1); }
    queue.unshift(h.x); renderDeck(); renderList();
  };
  document.addEventListener('keydown', e => {
    if ($('#c').classList.contains('on') && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
      if (e.key === 'ArrowRight') go(true);
      else if (e.key === 'ArrowLeft') go(false);
      else if (e.key === ' ') { e.preventDefault(); const c = $('.card.top'); if (c) { const fl = c.classList.toggle('flip'); if (autoSpeak && fl && queue[0]) speak(queue[0].es); } }
      else if (e.key.toLowerCase() === 's' && queue[0]) speak(queue[0].es);
    }
  });

  $('#esForm').addEventListener('submit', e => {
    e.preventDefault();
    if (busy || !queue.length) return;
    const inp = $('#esIn'), res = $('#esRes'), x = queue[0], top = $('.card.top');
    const r = dir === 'es' ? checkRu(inp.value, x.ru, false) : checkEs(inp.value, x.es, false);
    if (!r) return;
    if (top) top.classList.add('flip');
    if (r.ok) {
      busy = true; inp.className = 'good'; res.className = 'pyres good';
      res.innerHTML = '✓ Верно: ' + (dir === 'es' ? esc(x.ru) : fmtEs(x, true)) +
        (r.accentOk === false ? ' <span style="font-weight:400;opacity:.8">(проверь ударение)</span>' : '');
      if (autoSpeak) speak(x.es);
      setTimeout(() => go(true), 1050);
    } else {
      inp.className = ''; void inp.offsetWidth; inp.className = 'bad'; res.className = 'pyres bad';
      res.innerHTML = 'Правильно: ' + (dir === 'es' ? esc(x.ru) : fmtEs(x, true));
    }
  });
  $('#esIn').addEventListener('input', function () { this.className = ''; if (!busy) $('#esRes').textContent = ''; });

  $('#dirChips').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.d) { dir = b.dataset.d; start(); }
    else if (b.dataset.o === 'speak') { autoSpeak = !autoSpeak; try { localStorage.setItem(AKEY, autoSpeak ? '1' : '0'); } catch (x) {} header(); }
    else if (b.dataset.o === 'gender') { showGender = !showGender; try { localStorage.setItem(GKEY, showGender ? '1' : '0'); } catch (x) {} renderDeck(); }
  });
  $('#lesChips').addEventListener('click', e => {
    const l = e.target.dataset.l; if (!l) return;
    fLesson = l === 'all' ? 'all' : +l; fGroup = 'all';
    try { localStorage.setItem('es_last_lesson', String(fLesson)); } catch (x) {}
    start(); renderList();
  });
  $('#grChips').addEventListener('click', e => {
    const g = e.target.dataset.g; if (!g) return;
    fGroup = g; start(); renderList();
  });

  /* ---------- список ---------- */
  function renderList() {
    header();
    $('#stChips').innerHTML = [['all', 'Все'], ['new', '⏳ Не выучено'], ['done', '✅ Выучено'], ['nouns', '🏷️ Сущ.'], ['verbs', '⚡ Глаголы']]
      .map(([k, t]) => `<button class="chip${fStatus === k ? ' on' : ''}" data-s="${k}">${t}</button>`).join('');
    const q = fQuery.trim().toLowerCase(), qp = plainEs(q);
    let out = '';
    GROUPS.forEach(g => {
      if (fLesson !== 'all' && g.lesson !== fLesson) return;
      if (fGroup !== 'all' && g.id !== fGroup) return;
      const list = ALL.filter(x => x.g === g.id).filter(x => {
        const d = learned.has(x.k);
        if (fStatus === 'new' && d) return false;
        if (fStatus === 'done' && !d) return false;
        if (fStatus === 'nouns' && x.pos !== 'm' && x.pos !== 'f') return false;
        if (fStatus === 'verbs' && x.pos !== 'v') return false;
        return !q || (x.es + ' ' + x.ru + ' ' + x.note).toLowerCase().includes(q) || (qp && plainEs(x.es).includes(qp));
      });
      if (!list.length) return;
      const n = ALL.filter(x => x.g === g.id && learned.has(x.k)).length;
      out += `<div class="group"><div class="gh"><h2>${esc(g.title)}</h2><small>${n} / ${g.words.length}</small></div>` +
        list.map(x => {
          const pCls = POS_CLS[x.pos] || 'pa', pLab = POS_LABEL[x.pos] || '';
          return `<div class="w${learned.has(x.k) ? ' ok' : ''}" data-w="${esc(x.k)}" role="button" tabindex="0">
            <div class="chk">✓</div>
            <div class="w-main">
              <div class="w-es">${fmtEs(x, true)}${pLab ? `<span class="w-pos ${pCls}">${pLab}</span>` : ''}</div>
              <div class="w-ru">${esc(x.ru)}${x.note ? ' · <i>' + esc(x.note) + '</i>' : ''}</div>
            </div>
            <button type="button" class="w-spk" data-spk="${esc(x.es)}" title="Озвучить">🔊</button>
          </div>`;
        }).join('') + '</div>';
    });
    $('#list').innerHTML = out || '<div class="empty">Ничего не найдено</div>';
  }
  function toggle(k) { learned.has(k) ? learned.delete(k) : learned.add(k); persist(); renderList(); start(); }
  $('#list').addEventListener('click', e => {
    const sb = e.target.closest('.w-spk'); if (sb) { e.stopPropagation(); speak(sb.dataset.spk, sb); return; }
    const w = e.target.closest('.w'); if (w) toggle(w.dataset.w);
  });
  $('#list').addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const w = e.target.closest('.w'); if (w) { e.preventDefault(); toggle(w.dataset.w); }
  });
  $('#stChips').addEventListener('click', e => { const s = e.target.dataset.s; if (s) { fStatus = s; renderList(); } });
  $('#q').addEventListener('input', e => { fQuery = e.target.value; renderList(); });

  /* =====================================================================
     ТЕСТ (tr ES→RU, es RU→ES, gen Род el/la, aud На слух→RU)
     ===================================================================== */
  const ID = CFG.id || 'es';
  const T_CFG = 'es_test_cfg_' + ID, T_ERR = 'es_test_err_' + ID;
  const T_DEF = { modes: ['tr', 'es'], input: 'type', groups: [], status: 'all', n: 20, check: 'now',
    strictAccents: false, allVals: false, kbd: true, shuffle: true, autoLearn: false, autoUnlearn: false };
  let T = Object.assign({}, T_DEF, { modes: ['tr', 'es'], groups: [] });
  let tErr = new Set(), tq = [], ti = 0, tView = 'setup', tBad = [];
  try { const c = JSON.parse(localStorage.getItem(T_CFG) || 'null'); if (c && typeof c === 'object') T = Object.assign(T, c); } catch (e) {}
  try { const a = JSON.parse(localStorage.getItem(T_ERR) || '[]'); if (Array.isArray(a)) tErr = new Set(a); } catch (e) {}
  if (!Array.isArray(T.modes) || !T.modes.length) T.modes = ['tr', 'es'];
  if (!Array.isArray(T.groups)) T.groups = [];
  T.groups = T.groups.filter(g => GROUPS.some(x => x.id === g));
  const tSave = () => { try { localStorage.setItem(T_CFG, JSON.stringify(T)); } catch (e) {} };
  const tSaveErr = () => { try { localStorage.setItem(T_ERR, JSON.stringify([...tErr])); } catch (e) {} };

  const tExp = q => q.mode === 'es' ? q.x.es : q.mode === 'gen' ? (q.x.pos === 'm' ? 'el' : 'la') : q.x.ru;
  const tDisp = (y, m) => m === 'es' ? y.es : y.ru;

  function tPool() {
    let p = ALL.filter(x => !T.groups.length || T.groups.includes(x.g));
    if (T.status === 'new') p = p.filter(x => !learned.has(x.k));
    else if (T.status === 'done') p = p.filter(x => learned.has(x.k));
    else if (T.status === 'err') p = p.filter(x => tErr.has(x.k));
    if (T.modes.length === 1 && T.modes[0] === 'gen') p = p.filter(x => x.pos === 'm' || x.pos === 'f');
    return uniq(p);
  }
  function tOpts(q) {
    if (q.mode === 'gen') return [{ t: 'el (муж. род)', ok: q.x.pos === 'm' }, { t: 'la (жен. род)', ok: q.x.pos === 'f' }];
    const x = q.x, m = q.mode === 'aud' ? 'tr' : q.mode, ans = tDisp(x, m), seen = new Set([ans.toLowerCase()]);
    const okY = y => y.k !== x.k && !(m === 'tr' && normRu(y.ru) === normRu(x.ru));
    const un = arr => arr.filter(y => { const k = tDisp(y, m).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
    let c = un(shuffle(ALL.filter(y => okY(y) && (!T.groups.length || T.groups.includes(y.g)))));
    if (c.length < 3) c = c.concat(un(shuffle(ALL.filter(okY))));
    const o = c.slice(0, 3).map(y => ({ t: tDisp(y, m), ok: false }));
    o.push({ t: ans, ok: true });
    return shuffle(o);
  }
  function mkQ(x, mode) {
    if (mode === 'gen' && x.pos !== 'm' && x.pos !== 'f') mode = T.modes.find(m => m !== 'gen') || 'tr';
    const mc = mode === 'gen' ? true : T.input === 'mc';
    const q = { x, mode, mc, ans: '', ok: false, done: false, hint: 0, pick: null, opts: null };
    if (q.mc) q.opts = tOpts(q);
    return q;
  }
  function tBuild(pool) {
    let arr = T.shuffle ? shuffle(pool.slice()) : pool.slice();
    if (T.n > 0) arr = arr.slice(0, T.n);
    return arr.map(x => mkQ(x, T.modes[Math.random() * T.modes.length | 0]));
  }
  const tShow = v => {
    tView = v;
    $('#tSetup').hidden = v !== 'setup'; $('#tRun').hidden = v !== 'run'; $('#tRes').hidden = v !== 'res';
    if (v === 'setup') tSetup();
  };
  function lessonSelectedState(l) {
    const ids = GROUPS.filter(g => g.lesson === l).map(g => g.id);
    const n = ids.filter(id => T.groups.includes(id)).length;
    return n === 0 ? 0 : n === ids.length ? 2 : 1;
  }
  function tSetup() {
    const avail = tPool().length, cnt = T.n > 0 ? Math.min(T.n, avail) : avail;
    const ch = (a, v, l, on) => `<button type="button" class="chip${on ? ' on' : ''}" data-${a}="${v}">${l}</button>`;
    const opt = (k, l) => ch('to', k, (T[k] ? '✓ ' : '') + l, T[k]);
    $('#tSetup').innerHTML = `<div class="box t-box">
      <div class="t-lab">Что спрашивать</div>
      <div class="t-chips">
        ${ch('tm', 'tr', 'ES → Русский', T.modes.includes('tr'))}
        ${ch('tm', 'es', 'Русский → ES', T.modes.includes('es'))}
        ${ch('tm', 'gen', '🏷️ Род (el / la)', T.modes.includes('gen'))}
        ${ch('tm', 'aud', '🔊 На слух → RU', T.modes.includes('aud'))}
      </div>
      <div class="t-lab">Как отвечать</div>
      <div class="t-chips">${ch('tp', 'type', '⌨️ Печатать', T.input === 'type')}${ch('tp', 'mc', '🔘 Выбор из 4', T.input === 'mc')}</div>
      <div class="t-lab">Уроки и разделы</div>
      <div class="t-chips">
        ${ch('tl', 'all', 'Все уроки', !T.groups.length)}
        ${LESSONS.map(l => {
          const st = lessonSelectedState(l);
          return ch('tl', l, 'Урок ' + l + (st === 1 ? ' •' : ''), st > 0);
        }).join('')}
        <button type="button" class="chip${tShowParts ? ' on' : ''}" data-tparts="1">${tShowParts ? '▴ Скрыть части' : '▾ По частям'}</button>
      </div>
      ${tShowParts ? `<div class="t-chips t-subchips">${GROUPS.map(g => ch('tg', g.id, esc(g.short), T.groups.includes(g.id))).join('')}</div>` : ''}
      <div class="t-chips" style="margin-top:8px">${[['all', 'Любые'], ['new', '⏳ Не выучено'], ['done', '✅ Выучено'], ['err', '❌ Ошибки (' + tErr.size + ')']].map(([v, l]) => ch('ts', v, l, T.status === v)).join('')}</div>
      <div class="t-lab">Сколько вопросов</div>
      <div class="t-chips">${[10, 20, 30, 50].map(n => ch('tn', n, n, T.n === n)).join('')}${ch('tn', 0, 'Все', T.n === 0)}<input class="t-n" id="tN" type="number" min="0" max="999" inputmode="numeric" placeholder="своё" value="${[10, 20, 30, 50, 0].includes(T.n) ? '' : T.n}"></div>
      <div class="t-lab">Проверка</div>
      <div class="t-chips">${ch('tc', 'now', 'Сразу после ответа', T.check === 'now')}${ch('tc', 'end', 'Только в конце', T.check === 'end')}</div>
      <div class="t-lab">Дополнительно</div>
      <div class="t-chips">
        ${opt('strictAccents', 'Ударения обязательны')}${opt('allVals', 'Перевод: все значения')}
        ${opt('kbd', 'Клавиатура á é ñ')}${opt('shuffle', 'Перемешивать')}
        ${opt('autoLearn', 'Верно → «выучено»')}${opt('autoUnlearn', 'Ошибка → снять')}
      </div>
      <div class="t-help">Подходит слов: ${avail}</div>
      <button type="button" class="t-btn full" id="tStart"${avail ? '' : ' disabled'}>▶ Начать · ${cnt} вопр.</button>
      <button type="button" class="t-btn ghost full" data-tdef="1" style="margin-top:8px">Сбросить настройки</button>
    </div>`;
  }
  function tHintText(q) {
    const s = q.mode === 'es' ? q.x.es : (ruToks(q.x.ru)[0] || q.x.ru);
    return s.slice(0, q.hint) + s.slice(q.hint).replace(/[^\s,/-]/g, '_');
  }
  function tStartTest(list) {
    if (list) tq = list; else { const p = tPool(); if (!p.length) return; tq = tBuild(p); }
    ti = 0; tSave(); tShow('run'); tRender();
  }
  function tRender() {
    const q = tq[ti], x = q.x, dn = tq.filter(z => z.done), okN = dn.filter(z => z.ok).length;
    let ask, big, bigCls = '', spkBtn = '';
    if (q.mode === 'tr') { ask = 'Переведи на русский'; big = fmtEs(x, true); spkBtn = `<button type="button" class="spk" data-spk="${esc(x.es)}">🔊</button>`; }
    else if (q.mode === 'es') { ask = 'Напиши по-испански'; big = esc(x.ru); bigCls = ' ru'; }
    else if (q.mode === 'gen') { ask = 'Выбери артикль (род)'; big = esc(x.es); spkBtn = `<button type="button" class="spk" data-spk="${esc(x.es)}">🔊</button>`; }
    else { ask = 'Послушай и переведи на русский'; big = `<button type="button" class="t-btn" data-spk="${esc(x.es)}">🔊 Прослушать ещё раз</button>`; }

    let body = '';
    if (q.mc) {
      const wrap = q.mode === 'gen' ? 't-gen' : '';
      body = `<div class="${wrap}">` + q.opts.map((o, i) => {
        let c = 't-opt' + (q.mode === 'es' ? ' es' : '');
        if (q.done) { if (o.ok) c += ' ok'; else if (q.pick === i) c += ' no'; }
        return `<button type="button" class="${c}" data-opt="${i}"${q.done ? ' disabled' : ''}>${i + 1}. ${esc(o.t)}</button>`;
      }).join('') + `</div>`;
    } else {
      body = `<input id="tIn" class="t-in" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="${q.mode === 'es' ? 'по-испански…' : 'перевод по-русски…'}" value="${esc(q.ans)}"${q.done ? ' disabled' : ''}>` +
        (T.kbd && q.mode === 'es' && !q.done ? '<div class="t-kb">' + ES_KEYS.map(c => `<button type="button" data-tins="${c}">${c}</button>`).join('') + '</div>' : '');
    }
    body += `<div class="t-sub" id="tHintOut">${q.hint && !q.done ? 'Подсказка: ' + esc(tHintText(q)) : ''}</div>`;

    let fb = '';
    if (q.done && T.check === 'now') {
      fb = `<div class="t-fb ${q.ok ? 'ok' : 'no'}"><b>${q.ok ? '✓ Верно' : '✗ Неверно'}</b>${q.ok ? '' : `<div>Правильно: <b>${esc(tExp(q))}</b></div>`}<div class="e">${fmtEs(x, true)} — ${esc(x.ru)}</div></div>`;
    }
    let act = '';
    if (q.done && T.check === 'now') act = `<button type="button" class="t-btn" id="tNext">${ti + 1 < tq.length ? 'Дальше →' : 'Результат'}</button>`;
    else if (!q.mc) act = `<button type="button" class="t-btn" id="tCheck">${T.check === 'now' ? 'Проверить' : 'Дальше →'}</button><button type="button" class="t-btn ghost" id="tHint">💡 Подсказка</button><button type="button" class="t-btn ghost" id="tSkip">Пропустить</button>`;
    else act = `<button type="button" class="t-btn ghost" id="tSkip">Пропустить</button>`;
    act += `<button type="button" class="t-btn ghost" id="tStop">Завершить</button>`;

    $('#tRun').innerHTML = `<div class="t-top"><span>Вопрос ${ti + 1} / ${tq.length}</span><span>✅ ${okN} · ❌ ${dn.length - okN}</span></div>
      <div class="bar"><i style="width:${Math.round(ti / tq.length * 100)}%"></i></div>
      <div class="t-q">${spkBtn}<span class="tag">${esc(x.gt)}</span><div class="t-ask">${ask}</div><div class="t-big${bigCls}">${big}</div></div>
      ${body}${fb}<div class="t-act">${act}</div>`;
    const el = $('#tIn'); if (el && !q.done) el.focus({ preventScroll: true });
    if ((q.mode === 'aud' || (autoSpeak && q.mode === 'tr')) && !q.done) speak(x.es);
  }
  function tAnswer(q, v, pick) {
    q.done = true;
    if (q.mc) { q.pick = pick; q.ans = pick != null ? q.opts[pick].t : ''; q.ok = pick != null && q.opts[pick].ok; }
    else {
      q.ans = v;
      const r = q.mode === 'es' ? checkEs(v, q.x.es, T.strictAccents) : checkRu(v, q.x.ru, T.allVals);
      q.ok = !!(r && r.ok);
    }
    if (T.check === 'now') tRender(); else tNext();
  }
  function tSubmit() {
    const q = tq[ti]; if (!q || q.done) return;
    const el = $('#tIn'), v = el ? el.value.trim() : '';
    if (!v && T.check === 'now') { if (el) el.focus(); return; }
    tAnswer(q, v);
  }
  function tNext() { ti++; if (ti >= tq.length) tFinish(); else tRender(); }
  function tFinish() {
    const dn = tq.filter(q => q.done); if (!dn.length) { tShow('setup'); return; }
    let changed = false;
    dn.forEach(q => {
      if (q.ok) { tErr.delete(q.x.k); if (T.autoLearn && !learned.has(q.x.k)) { learned.add(q.x.k); changed = true; } }
      else { tErr.add(q.x.k); if (T.autoUnlearn && learned.has(q.x.k)) { learned.delete(q.x.k); changed = true; } }
    });
    tSaveErr();
    if (changed) { persist(); renderList(); start(); }
    const ok = dn.filter(q => q.ok).length, pct = Math.round(ok / dn.length * 100);
    tBad = dn.filter(q => !q.ok);
    const emo = pct >= 90 ? '🏆' : pct >= 70 ? '👍' : pct >= 50 ? '🙂' : '💪';
    $('#tRes').innerHTML = `<div class="box t-box">
      <div class="t-score">${pct}% ${emo}</div>
      <div class="stat"><span>Верно ${ok} из ${dn.length}</span><span>${tBad.length ? 'ошибок: ' + tBad.length : 'без ошибок!'}</span></div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      ${tBad.map(q => `<div class="t-wr"><div><b>${esc(q.mode === 'es' ? q.x.ru : q.x.es)}</b></div><div>Твой ответ: ${esc(q.ans) || '—'}</div><div>Верно: <b>${esc(tExp(q))}</b></div><div class="e">${fmtEs(q.x, true)} — ${esc(q.x.ru)}</div></div>`).join('')}
      <div class="t-act">${tBad.length ? `<button type="button" class="t-btn" id="tRetry">🔁 Повторить ошибки (${tBad.length})</button>` : ''}<button type="button" class="t-btn${tBad.length ? ' ghost' : ''}" id="tAgain">Новый тест</button><button type="button" class="t-btn ghost" id="tBack">Настройки</button></div>
    </div>`;
    tShow('res');
  }
  $('#t').addEventListener('mousedown', e => { if (e.target.closest('.t-kb')) e.preventDefault(); });
  $('#t').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset, id = b.id;
    if (d.spk !== undefined) { speak(d.spk, b); return; }
    if (d.tins !== undefined) { insertAt($('#tIn'), d.tins); return; }
    if (d.opt !== undefined) { const q = tq[ti]; if (q && !q.done) tAnswer(q, '', +d.opt); return; }
    if (d.tm !== undefined) { const i = T.modes.indexOf(d.tm); if (i > -1) { if (T.modes.length > 1) T.modes.splice(i, 1); } else T.modes.push(d.tm); tSave(); tSetup(); return; }
    if (d.tp !== undefined) { T.input = d.tp; tSave(); tSetup(); return; }
    if (d.tparts !== undefined) { tShowParts = !tShowParts; tSetup(); return; }
    if (d.tl !== undefined) {
      if (d.tl === 'all') T.groups = [];
      else {
        const l = +d.tl, ids = GROUPS.filter(g => g.lesson === l).map(g => g.id);
        const allOn = ids.every(x => T.groups.includes(x));
        if (allOn) T.groups = T.groups.filter(x => !ids.includes(x));
        else T.groups = [...new Set(T.groups.concat(ids))];
      }
      tSave(); tSetup(); return;
    }
    if (d.tg !== undefined) {
      const i = T.groups.indexOf(d.tg); if (i > -1) T.groups.splice(i, 1); else T.groups.push(d.tg);
      tSave(); tSetup(); return;
    }
    if (d.ts !== undefined) { T.status = d.ts; tSave(); tSetup(); return; }
    if (d.tn !== undefined) { T.n = +d.tn; tSave(); tSetup(); return; }
    if (d.tc !== undefined) { T.check = d.tc; tSave(); tSetup(); return; }
    if (d.to !== undefined) { T[d.to] = !T[d.to]; tSave(); tSetup(); return; }
    if (d.tdef !== undefined) { T = Object.assign({}, T_DEF, { modes: ['tr', 'es'], groups: [] }); tSave(); tSetup(); return; }
    if (id === 'tStart') tStartTest();
    else if (id === 'tCheck') tSubmit();
    else if (id === 'tNext') tNext();
    else if (id === 'tSkip') { const q = tq[ti]; if (q && !q.done) tAnswer(q, '', null); }
    else if (id === 'tStop') tFinish();
    else if (id === 'tHint') { const q = tq[ti]; if (!q || q.done) return; q.hint++; $('#tHintOut').textContent = 'Подсказка: ' + tHintText(q); const el = $('#tIn'); if (el) el.focus(); }
    else if (id === 'tRetry') tStartTest(tBad.map(q => mkQ(q.x, q.mode)));
    else if (id === 'tAgain') tStartTest();
    else if (id === 'tBack') tShow('setup');
  });
  $('#t').addEventListener('input', e => {
    if (e.target.id !== 'tN') return;
    T.n = Math.max(0, Math.min(999, parseInt(e.target.value, 10) || 0)); tSave();
    const avail = tPool().length;
    $('#tStart').textContent = `▶ Начать · ${T.n > 0 ? Math.min(T.n, avail) : avail} вопр.`;
  });
  document.addEventListener('keydown', e => {
    if (tView !== 'run' || !$('#t').classList.contains('on')) return;
    const q = tq[ti]; if (!q) return;
    if (e.key === 'Enter' && !/BUTTON/.test(document.activeElement.tagName)) {
      if (!q.done && !q.mc) { e.preventDefault(); tSubmit(); }
      else if (q.done && T.check === 'now') { e.preventDefault(); tNext(); }
    } else if (q.mc && !q.done && /^[1-4]$/.test(e.key) && q.opts[e.key - 1]) {
      tAnswer(q, '', e.key - 1);
    }
  });

  /* ---------- Конспект + 20 неправильных глаголов + 40 имён ---------- */
  const PERS = ['yo', 'tú', 'él / Ud.', 'nosotros', 'vosotros', 'ellos / Uds.'];
  const TENSES = [
    ['pres', 'Presente'],
    ['pret', 'Indefinido (Simple)'],
    ['fut',  'Futuro Simple'],
    ['subP', 'Subjuntivo Pres.'],
    ['subI', 'Subjuntivo Imp.'],
    ['impA', 'Imperativo (+)'],
    ['impN', 'Imperativo (−)']
  ];
  function nextVerbQuiz() {
    const v = VERBS[Math.random() * VERBS.length | 0];
    const ts = TENSES.slice(0, 5);
    const [tk, tn] = ts[Math.random() * ts.length | 0];
    let pi = Math.random() * 6 | 0;
    if (v.inf === 'haber' && tk === 'pres') pi = 2;
    vQuiz = { v, tk, tn, pi, ans: v[tk][pi].replace(/\s*\([^)]*\)/g, ''), done: false, ok: false, u: '' };
  }
  function renderVerbsTab() {
    const v = VERBS[vIdx] || VERBS[0];
    const pills = VERBS.map((x, i) => `<button type="button" class="chip${i === vIdx ? ' on' : ''}" data-vi="${i}">${esc(x.inf)}</button>`).join('');
    const cards = TENSES.map(([tk, tn]) => `<div class="v-card"><h4>${tn}</h4>` +
      v[tk].map((f, i) => `<div class="v-row" data-spk="${esc(f)}"><span>${PERS[i]}</span><b>${esc(f)}</b></div>`).join('') + `</div>`).join('');
    let qHtml = '';
    if (vQuiz) {
      qHtml = `<div class="v-quiz">
        <div class="t-ask">🎲 Тренажёр 20 глаголов · ${esc(vQuiz.tn)}</div>
        <div style="margin:6px 0 8px;font:800 20px var(--serif)">${esc(vQuiz.v.inf)} <span style="color:var(--soft);font:600 14px var(--sans)">(${esc(vQuiz.v.ru)})</span> → <span class="pm">${PERS[vQuiz.pi]}</span></div>
        <form id="vqForm" class="pyform" style="margin:0">
          <input id="vqIn" type="text" placeholder="введите форму…" value="${esc(vQuiz.u)}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"${vQuiz.done ? ' disabled' : ''}>
          <button type="submit">${vQuiz.done ? 'Дальше →' : 'OK'}</button>
        </form>
        ${vQuiz.done ? `<div class="pyres ${vQuiz.ok ? 'good' : 'bad'}" style="margin-top:6px">${vQuiz.ok ? '✓ Верно: ' : '✗ Правильно: '}<b>${esc(vQuiz.ans)}</b></div>` : ''}
      </div>`;
    }
    return `<div class="rule verb">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <h3 style="margin:0">${esc(v.inf)} — ${esc(v.ru)}</h3>
        <button type="button" class="chip${vQuiz ? ' on' : ''}" id="vqToggle">🎲 Мини-квиз</button>
      </div>
      <div class="v-pills">${pills}</div>
      <p style="font-size:13px;color:var(--soft)">Participio: <code>${esc(v.part)}</code> · Gerundio: <code>${esc(v.ger)}</code> · тап по любой форме — озвучить 🔊</p>
      ${qHtml}
      <div class="v-grid">${cards}</div>
    </div>`;
  }
  function renderNamesTab() {
    return `<div class="rule">
      <h3>Сокращения испанских имён</h3>
      <p>Часто встречаются в текстах и диалогах учебника (<i>Pepe, Paco, Pili, Lola, Nacho…</i>). Нажми на имя, чтобы услышать произношение 🔊</p>
      <div class="names-grid">` +
      NAMES.map(([sh, g, full]) => `<div class="nm-item" data-spk="${esc(sh)}"><div><b class="${g === 'm' ? 'pm' : 'pf'}">${esc(sh)}</b><small>${esc(full)}</small></div><span>🔊</span></div>`).join('') +
      `</div></div>`;
  }
  function renderNotes() {
    const tabs = NOTES.map(x => x.title).concat(['20 глаголов', 'Имена']);
    $('#nChips').innerHTML = tabs.map((t, i) => `<button class="chip${i === nIdx ? ' on' : ''}" data-ni="${i}">${esc(t)}</button>`).join('');
    if (nIdx < NOTES.length) $('#nBody').innerHTML = NOTES[nIdx].html;
    else if (nIdx === NOTES.length) $('#nBody').innerHTML = renderVerbsTab();
    else $('#nBody').innerHTML = renderNamesTab();
  }
  $('#nChips').addEventListener('click', e => {
    const i = e.target.dataset.ni; if (i === undefined) return;
    nIdx = +i; renderNotes();
  });
  $('#nBody').addEventListener('click', e => {
    const vi = e.target.closest('[data-vi]');
    if (vi) { vIdx = +vi.dataset.vi; renderNotes(); return; }
    if (e.target.closest('#vqToggle')) { if (vQuiz) vQuiz = null; else nextVerbQuiz(); renderNotes(); return; }
    const sp = e.target.closest('[data-spk]');
    if (sp) speak(sp.dataset.spk);
  });
  $('#nBody').addEventListener('submit', e => {
    if (e.target.id !== 'vqForm' || !vQuiz) return;
    e.preventDefault();
    if (vQuiz.done) { nextVerbQuiz(); renderNotes(); const el = $('#vqIn'); if (el) el.focus(); return; }
    const val = ($('#vqIn').value || '').trim();
    if (!val) return;
    vQuiz.u = val; vQuiz.done = true;
    const r = checkEs(val, vQuiz.ans, false);
    vQuiz.ok = !!(r && r.ok);
    if (autoSpeak) speak(vQuiz.ans);
    renderNotes();
  });

  /* ---------- вкладки ---------- */
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
    document.querySelectorAll('section.pane').forEach(s => s.classList.toggle('on', s.id === b.dataset.t));
    $('.panel').style.display = (b.dataset.t === 't' || b.dataset.t === 'n') ? 'none' : '';
    if (b.dataset.t === 't' && tView === 'setup') tSetup();
  });

  loadLocal(); start(); renderList(); tSetup(); renderNotes();
  document.addEventListener('auth-ready', loadCloud);
  if (window.currentUser) loadCloud();
})();
