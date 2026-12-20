(function () {
  const CFG = window.ZH_CFG || {};
  const KEY = CFG.key || 'chinese_learned_words';   /* общий ключ: прогресс у двух страниц единый и совпадает со старой страницей */
  const SKEY = 'zh_stroke_order';
  const JKEY = 'zh_jp_kanji';
  const GROUPS = window.ZH_WORDS || [];
  const ALL = GROUPS.flatMap(g => g.words.map(w => ({ h: w[0], p: w[1], r: w[2], g: g.id, gt: g.title, k: w[0] })));
  const $ = s => document.querySelector(s);
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- цвет тонов по слогам ---------- */
  const TM = {};
  [['āēīōūǖ', 1], ['áéíóúǘ', 2], ['ǎěǐǒǔǚ', 3], ['àèìòùǜ', 4]].forEach(([s, n]) => [...s].forEach(c => TM[c] = n));
  const V = 'aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ';
  const SYL = new RegExp('[bcdfghjklmnpqrstwxyz]*[' + V + ']+(?:ng|n|r)?(?![' + V + '])', 'gi');
  const col = s => String(s).replace(SYL, m => {
    let t = 0; for (const c of m.toLowerCase()) if (TM[c]) { t = TM[c]; break; }
    return t ? '<span class="t' + t + '">' + m + '</span>' : m;
  });
  document.querySelectorAll('[data-p]').forEach(e => { e.innerHTML = col(e.getAttribute('data-p')); });

  let learned = new Set(), fGroup = 'all', fStatus = 'all', fQuery = '', dir = 'zh';
  let queue = [], hist = [], busy = false, strokeOn = false, sKey = '', jpOn = false, jKey = '';
  try { strokeOn = localStorage.getItem(SKEY) === '1'; } catch (e) {}
  try { jpOn = localStorage.getItem(JKEY) === '1'; } catch (e) {}

  const uniq = a => { const s = new Set(); return a.filter(x => s.has(x.k) ? false : (s.add(x.k), true)); };
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const inGroup = x => fGroup === 'all' || x.g === fGroup;

  /* ---------- сохранение ---------- */
  function saveLocal() { try { localStorage.setItem(KEY, JSON.stringify([...learned])); } catch (e) {} }
  let saveTimer;
  function saveCloud() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        if (window.userData && window.currentUser) { await window.userData.set(KEY, [...learned]); $('#note').textContent = '☁️ Сохранено в профиле'; }
        else $('#note').textContent = 'Войдите в аккаунт, чтобы прогресс сохранялся в профиле';
      } catch (e) { console.error(e); $('#note').textContent = '❌ Не удалось сохранить в облако'; }
      setTimeout(() => { $('#note').textContent = ''; }, 2500);
    }, 400);
  }
  function loadLocal() { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); if (Array.isArray(a)) learned = new Set(a); } catch (e) {} }
  async function loadCloud() {
    try { if (window.userData && window.currentUser) { const s = await window.userData.get(KEY); if (Array.isArray(s)) learned = new Set(s); } }
    catch (e) { console.error(e); }
    start(); renderList();
    if (tView === 'setup') tSetup();
  }
  const persist = () => { saveLocal(); saveCloud(); };

  /* ---------- шапка ---------- */
  function header() {
    const scope = uniq(ALL.filter(inGroup));
    const done = scope.filter(x => learned.has(x.k)).length, total = scope.length;
    const pct = total ? Math.round(done / total * 100) : 0;
    $('#st1').textContent = 'Выучено ' + done + ' из ' + total;
    $('#st2').textContent = pct + '%';
    $('#prog').style.width = pct + '%';
    $('#grChips').innerHTML = [`<button class="chip${fGroup === 'all' ? ' on' : ''}" data-g="all">Все</button>`]
      .concat(GROUPS.map(g => `<button class="chip${fGroup === g.id ? ' on' : ''}" data-g="${g.id}">${esc(g.short)}</button>`)).join('');
    $('#dirChips').innerHTML = [['zh', '汉字 → RU'], ['ru', 'RU → 汉字']]
      .map(([k, t]) => `<button class="chip${dir === k ? ' on' : ''}" data-d="${k}">${t}</button>`).join('')
      + `<button class="chip${strokeOn ? ' on' : ''}" data-o="stroke">✍️ Порядок черт</button>`
      + `<button class="chip${jpOn ? ' on' : ''}" data-o="jp">🇯🇵 Японский</button>`;
  }

  /* ---------- карточки ---------- */
  function start() { queue = shuffle(uniq(ALL.filter(x => inGroup(x) && !learned.has(x.k)))); hist = []; renderDeck(); }
  function mk(x, cls) {
    const c = document.createElement('div'); c.className = 'card ' + cls;
    const front = dir === 'zh'
      ? `<div class="big zh">${esc(x.h)}</div><div class="tip">тап — пиньинь и перевод</div>`
      : `<div class="big ru">${esc(x.r)}</div><div class="tip">тап — иероглифы</div>`;
    const back = `<div class="big zh sm">${esc(x.h)}</div><div class="py">${col(x.p)}</div><div class="def">${esc(x.r)}</div>`;
    c.innerHTML = `<div class="stampR">ЗНАЮ</div><div class="stampL">ЕЩЁ РАЗ</div><div class="inner">
      <div class="face"><span class="tag">${esc(x.gt)}</span>${front}</div>
      <div class="face back"><span class="tag">${esc(x.gt)}</span>${back}</div></div>`;
    return c;
  }
  function resetInput() { const i = $('#pyIn'); i.value = ''; i.className = ''; $('#pyRes').textContent = ''; $('#pyRes').className = 'pyres'; busy = false; }
  function renderDeck() {
    header(); resetInput(); sKey = ''; jKey = '';
    const d = $('#deck'); d.innerHTML = '';
    const total = uniq(ALL.filter(inGroup)).length;
    $('#pyForm').style.display = queue.length ? 'flex' : 'none';
    d.classList.toggle('empty', !queue.length);
    if (!queue.length) {
      strokes(); renderJp();
      d.innerHTML = `<div class="done"><h3>${total ? 'Все слова выучены 🎉' : 'Здесь пока нет слов'}</h3><div class="tip">${total ? total + ' карточек пройдено' : ''}</div>${total ? '<button id="again">Начать заново</button>' : ''}</div>`;
      const b = $('#again');
      if (b) b.onclick = () => { ALL.filter(inGroup).forEach(x => learned.delete(x.k)); persist(); start(); renderList(); };
      return;
    }
    [2, 1, 0].forEach(n => { if (queue[n]) d.appendChild(mk(queue[n], n === 0 ? 'top' : n === 1 ? 'under' : 'under2')); });
    bind(d.querySelector('.top'));
    strokes(); renderJp();
  }
  function bind(c) {
    let x0 = 0, dx = 0, drag = false, moved = false;
    const sR = c.querySelector('.stampR'), sL = c.querySelector('.stampL');
    c.onpointerdown = e => { drag = true; moved = false; dx = 0; x0 = e.clientX; c.setPointerCapture(e.pointerId); c.style.transition = 'none'; };
    c.onpointermove = e => { if (!drag) return; dx = e.clientX - x0; if (Math.abs(dx) > 6) moved = true;
      c.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
      sR.style.opacity = Math.max(0, Math.min(1, dx / 90)); sL.style.opacity = Math.max(0, Math.min(1, -dx / 90)); };
    c.onpointerup = () => { if (!drag) return; drag = false;
      if (!moved) { c.classList.toggle('flip'); c.style.transform = ''; strokes(); renderJp(); return; }
      if (Math.abs(dx) > 90) go(dx > 0, c);
      else { c.style.transition = 'transform .25s'; c.style.transform = ''; sR.style.opacity = sL.style.opacity = 0; }
      dx = 0; };
    c.onpointercancel = () => { drag = false; c.style.transform = ''; };
  }
  function go(ok, c) {
    c = c || $('.card.top'); if (!c || !queue.length) return;
    c.style.transition = 'transform .3s,opacity .3s';
    c.style.transform = `translateX(${ok ? 600 : -600}px) rotate(${ok ? 30 : -30}deg)`; c.style.opacity = 0;
    const x = queue.shift(); hist.push({ x, ok });
    if (ok) { learned.add(x.k); persist(); } else queue.push(x);
    busy = true;
    setTimeout(() => { renderDeck(); renderList(); }, 260);
  }
  $('#bOk').onclick = () => { if (!busy) go(true); };
  $('#bNo').onclick = () => { if (!busy) go(false); };
  $('#bUndo').onclick = () => {
    const h = hist.pop(); if (!h) return;
    if (h.ok) { learned.delete(h.x.k); persist(); } else { const i = queue.lastIndexOf(h.x); if (i > -1) queue.splice(i, 1); }
    queue.unshift(h.x); renderDeck(); renderList();
  };
  document.addEventListener('keydown', e => {
    if ($('#c').classList.contains('on') && !/INPUT/.test(document.activeElement.tagName)) {
      if (e.key === 'ArrowRight') go(true);
      else if (e.key === 'ArrowLeft') go(false);
      else if (e.key === ' ') { e.preventDefault(); const c = $('.card.top'); if (c) { c.classList.toggle('flip'); strokes(); renderJp(); } }
    }
  });

  /* ---------- порядок написания (Hanzi Writer) ---------- */
  function strokes() {
    const box = $('#stroke');
    const hide = () => { box.style.display = 'none'; box.innerHTML = ''; };
    if (!strokeOn || !queue.length) { sKey = ''; hide(); return; }
    const top = $('.card.top'), x = queue[0];
    const vis = dir === 'zh' || (top && top.classList.contains('flip'));
    const key = x.h + '|' + dir + '|' + vis;
    if (key === sKey) return;
    sKey = key;
    if (!vis) { hide(); return; }
    const chars = [];
    Array.from(x.h).forEach(c => { if (/[\u4e00-\u9fff]/.test(c) && chars.indexOf(c) < 0) chars.push(c); });
    if (!chars.length) { hide(); return; }
    box.style.display = 'block';
    if (!window.HanziWriter) { box.innerHTML = '<div class="sgerr">Не удалось загрузить библиотеку порядка черт (нужен интернет)</div>'; return; }
    box.innerHTML = '<div class="st">✍️ Порядок написания · тап — повторить</div><div class="sgrid"></div>';
    const grid = box.querySelector('.sgrid'), cs = getComputedStyle(document.documentElement);
    const ink = cs.getPropertyValue('--ink').trim() || '#fff', soft = cs.getPropertyValue('--soft').trim() || '#999', blue = cs.getPropertyValue('--blue').trim() || '#7aa2ff';
    chars.forEach(ch => {
      const el = document.createElement('div'); el.className = 'sg'; grid.appendChild(el);
      try {
        const wr = HanziWriter.create(el, ch, { width: 88, height: 88, padding: 5, strokeColor: ink, outlineColor: soft, radicalColor: blue, strokeAnimationSpeed: 1, delayBetweenStrokes: 250, showCharacter: false, showOutline: true,
          onLoadCharDataSuccess: () => wr.animateCharacter(),
          onLoadCharDataError: () => { el.innerHTML = '<div class="sgerr">' + esc(ch) + '<br>нет данных</div>'; } });
        el.onclick = () => wr.animateCharacter();
      } catch (e) { console.error(e); el.innerHTML = '<div class="sgerr">' + esc(ch) + '</div>'; }
    });
  }

  /* ---------- японские чтения (кандзи + романдзи) ---------- */
  const KANA2 = {
    きゃ:'kya',きゅ:'kyu',きょ:'kyo',しゃ:'sha',しゅ:'shu',しょ:'sho',ちゃ:'cha',ちゅ:'chu',ちょ:'cho',
    にゃ:'nya',にゅ:'nyu',にょ:'nyo',ひゃ:'hya',ひゅ:'hyu',ひょ:'hyo',みゃ:'mya',みゅ:'myu',みょ:'myo',
    りゃ:'rya',りゅ:'ryu',りょ:'ryo',ぎゃ:'gya',ぎゅ:'gyu',ぎょ:'gyo',じゃ:'ja',じゅ:'ju',じょ:'jo',
    びゃ:'bya',びゅ:'byu',びょ:'byo',ぴゃ:'pya',ぴゅ:'pyu',ぴょ:'pyo',
    ふぁ:'fa',ふぃ:'fi',ふぇ:'fe',ふぉ:'fo',てぃ:'ti',でぃ:'di',うぃ:'wi',うぇ:'we',うぉ:'wo',
    ゔぁ:'va',ゔぃ:'vi',ゔぇ:'ve',ゔぉ:'vo'
  };
  const KANA1 = {
    あ:'a',い:'i',う:'u',え:'e',お:'o',か:'ka',き:'ki',く:'ku',け:'ke',こ:'ko',
    さ:'sa',し:'shi',す:'su',せ:'se',そ:'so',た:'ta',ち:'chi',つ:'tsu',て:'te',と:'to',
    な:'na',に:'ni',ぬ:'nu',ね:'ne',の:'no',は:'ha',ひ:'hi',ふ:'fu',へ:'he',ほ:'ho',
    ま:'ma',み:'mi',む:'mu',め:'me',も:'mo',や:'ya',ゆ:'yu',よ:'yo',
    ら:'ra',り:'ri',る:'ru',れ:'re',ろ:'ro',わ:'wa',を:'o',ん:'n',
    が:'ga',ぎ:'gi',ぐ:'gu',げ:'ge',ご:'go',ざ:'za',じ:'ji',ず:'zu',ぜ:'ze',ぞ:'zo',
    だ:'da',ぢ:'ji',づ:'zu',で:'de',ど:'do',ば:'ba',び:'bi',ぶ:'bu',べ:'be',ぼ:'bo',
    ぱ:'pa',ぴ:'pi',ぷ:'pu',ぺ:'pe',ぽ:'po',ゔ:'vu',
    ぁ:'a',ぃ:'i',ぅ:'u',ぇ:'e',ぉ:'o',ゃ:'ya',ゅ:'yu',ょ:'yo'
  };
  const LONG_V = { a:'ā', i:'ī', u:'ū', e:'ē', o:'ō' };
  function kanaToRomaji(str) {
    if (!str) return '';
    if (str === 'または') return 'matawa';
    const s = String(str).replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
    let out = '', i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (ch === 'っ') {
        const nxt = KANA2[s.slice(i + 1, i + 3)] || KANA1[s[i + 1]] || '';
        if (nxt && /^[bcdfghjklmnpqrstvwxyz]/.test(nxt)) out += nxt[0] === 'c' ? 't' : nxt[0];
        i++; continue;
      }
      if (ch === 'ー') {
        const last = out.slice(-1);
        if (LONG_V[last]) out = out.slice(0, -1) + LONG_V[last];
        i++; continue;
      }
      const d = KANA2[s.slice(i, i + 2)];
      if (d) { out += d; i += 2; continue; }
      if (KANA1[ch]) {
        if (ch === 'ん') {
          const nxt = KANA2[s.slice(i + 1, i + 3)] || KANA1[s[i + 1]] || '';
          out += /^[aiueoy]/.test(nxt) ? "n'" : 'n';
        } else out += KANA1[ch];
        i++; continue;
      }
      out += ch === '・' ? ' · ' : ch;
      i++;
    }
    return out.replace(/ou/g, 'ō').replace(/uu/g, 'ū').replace(/oo/g, 'ō');
  }

  function jpChars(h) {
    const map = window.ZH_JP || {}, out = [];
    Array.from(h).forEach(c => {
      if (map[c] && out.indexOf(c) < 0) out.push(c);
    });
    return out;
  }
  function jpItemsHtml(chars) {
    const map = window.ZH_JP || {};
    return chars.map(ch => {
      const [on, kun, ru, ex, alt] = map[ch];
      const rd = (on ? `<span><b>он</b>${esc(on)}<span class="jp-rom">${esc(kanaToRomaji(on))}</span></span>` : '')
        + (kun ? `<span><b>кун</b>${esc(kun)}<span class="jp-rom">${esc(kanaToRomaji(kun))}</span></span>` : '');
      const hasEx = Array.isArray(ex) && ex.length > 0;
      const exHtml = hasEx
        ? `<div class="jp-ex">${ex.map(([w, r, t]) =>
            `<div class="jp-ex-row"><span class="jp-ex-w">${esc(w)}</span><span class="jp-ex-r">${esc(r)}</span><span class="jp-ex-rom">(${esc(kanaToRomaji(r))})</span><span class="jp-ex-t">— ${esc(t)}</span></div>`
          ).join('')}</div>`
        : '';
      return `<div class="jp-item"><div class="jp-row">` +
        `<div class="jp-k">${esc(ch)}${alt ? `<small>→${esc(alt)}</small>` : ''}</div>` +
        `<div class="jp-info"><div class="jp-rd">${rd}</div><div class="jp-ru">${esc(ru)}</div></div>` +
        (hasEx ? `<button type="button" class="jp-arr" aria-expanded="false" title="Другие чтения в сочетаниях">▸</button>` : '') +
        `</div>${exHtml}</div>`;
    }).join('');
  }
  function renderJp() {
    const box = $('#jpBox'); if (!box) return;
    const hide = () => { box.style.display = 'none'; box.innerHTML = ''; };
    if (!jpOn || !queue.length) { jKey = ''; hide(); return; }
    const top = $('.card.top'), x = queue[0];
    const vis = dir === 'zh' || (top && top.classList.contains('flip'));
    const key = x.h + '|' + dir + '|' + vis;
    if (key === jKey) return;
    jKey = key;
    if (!vis) { hide(); return; }
    const chars = jpChars(x.h);
    if (!chars.length) { hide(); return; }
    box.style.display = 'block';
    box.innerHTML = `<div class="jp-head">🇯🇵 В японском · ▸ другие чтения</div>` + jpItemsHtml(chars);
  }
  function toggleJp() {
    jpOn = !jpOn;
    try { localStorage.setItem(JKEY, jpOn ? '1' : '0'); } catch (x) {}
    jKey = ''; header(); renderJp(); renderList();
  }
  function onJpClick(e) {
    const btn = e.target.closest('.jp-arr');
    if (!btn) return false;
    const item = btn.closest('.jp-item');
    const open = item.classList.toggle('open');
    btn.setAttribute('aria-expanded', open);
    return true;
  }
  const jpBoxEl = $('#jpBox');
  if (jpBoxEl) jpBoxEl.addEventListener('click', onJpClick);

  new MutationObserver(() => { strokes(); renderJp(); })
    .observe($('#deck'), { attributes: true, attributeFilter: ['class'], subtree: true });

  /* ---------- проверка пиньиня ---------- */
  const plain = s => String(s).toLowerCase().replace(/u:/g, 'u').replace(/[ǖǘǚǜüv]/g, 'u').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  function toneSeq(s) {
    s = String(s).toLowerCase();
    const digits = s.replace(/[^1-5]/g, '');
    if (digits) return digits.replace(/5/g, '');
    let out = '', any = false;
    s.normalize('NFC').split('').forEach(c => { if (TM[c]) { out += TM[c]; any = true; } });
    return any ? out : null;
  }
  const pyVars = p => [p, p.replace(/\([^)]*\)/g, '')].concat(p.split('/'));
  /* null — пусто; {ok, tones, unchecked} */
  function checkPy(input, p, strict) {
    const u = plain(input); if (!u) return null;
    const vs = pyVars(p); let hit = null;
    for (const v of vs) if (plain(v) === u) { hit = v; break; }
    if (!hit) return { ok: false };
    const ts = toneSeq(input), good = toneSeq(hit);
    if (strict && ts === null && good !== null) return { ok: false, tones: true };
    if (ts !== null && good !== null && ts !== good) return { ok: false, tones: true };
    return { ok: true, unchecked: ts === null };
  }
  function submitPy(e) {
    e.preventDefault();
    if (busy || !queue.length) return;
    const inp = $('#pyIn'), res = $('#pyRes'), x = queue[0], top = $('.card.top');
    const r = checkPy(inp.value, x.p, false); if (!r) return;
    if (top) top.classList.add('flip');
    if (r.ok) {
      busy = true; inp.className = 'good'; res.className = 'pyres good';
      res.innerHTML = '✓ Верно: ' + col(x.p) + (r.unchecked ? ' <span style="font-weight:400;opacity:.8">(тоны не проверялись)</span>' : '');
      setTimeout(() => go(true), 1100);
    } else {
      inp.className = ''; void inp.offsetWidth; inp.className = 'bad'; res.className = 'pyres bad';
      res.innerHTML = (r.tones ? 'Слоги верные, но тоны другие: ' : 'Неверно. Правильно: ') + col(x.p);
    }
  }
  $('#pyForm').addEventListener('submit', submitPy);
  $('#pyIn').addEventListener('input', function () { this.className = ''; if (!busy) $('#pyRes').textContent = ''; });
  $('#dirChips').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.d) { dir = b.dataset.d; start(); }
    else if (b.dataset.o === 'stroke') { strokeOn = !strokeOn; try { localStorage.setItem(SKEY, strokeOn ? '1' : '0'); } catch (x) {} sKey = ''; header(); strokes(); }
    else if (b.dataset.o === 'jp') toggleJp();
  });

  /* ---------- список ---------- */
  function renderList() {
    header();
    $('#stChips').innerHTML = [['all', 'Все'], ['new', '⏳ Не выучено'], ['done', '✅ Выучено']]
      .map(([k, t]) => `<button class="chip${fStatus === k ? ' on' : ''}" data-s="${k}">${t}</button>`).join('')
      + `<button class="chip${jpOn ? ' on' : ''}" data-o="jp">🇯🇵 Японский</button>`;
    const q = fQuery.trim().toLowerCase(); let out = '';
    GROUPS.forEach(g => {
      if (fGroup !== 'all' && g.id !== fGroup) return;
      const list = ALL.filter(x => x.g === g.id).filter(x => {
        const d = learned.has(x.k);
        if (fStatus === 'new' && d) return false;
        if (fStatus === 'done' && !d) return false;
        return !q || (x.h + ' ' + x.p + ' ' + x.r).toLowerCase().includes(q) || plain(x.p).includes(plain(q) || '\u0000');
      });
      if (!list.length) return;
      const n = g.words.filter(w => learned.has(w[0])).length;
      out += `<div class="group"><div class="gh"><h2>${esc(g.title)}</h2><small>${n} / ${g.words.length}</small></div>` +
        list.map(x => {
          const jpBlock = jpOn ? (() => { const cs = jpChars(x.h); return cs.length ? `<div class="jp-mini">${jpItemsHtml(cs)}</div>` : ''; })() : '';
          return `<div class="w${learned.has(x.k) ? ' ok' : ''}" data-w="${esc(x.k)}" role="button" tabindex="0">
            <div class="chk">✓</div><div class="hz">${esc(x.h)}</div><div><div class="py">${col(x.p)}</div><div class="ru2">${esc(x.r)}</div></div>${jpBlock}</div>`;
        }).join('') + '</div>';
    });
    $('#list').innerHTML = out || '<div class="empty">Ничего не найдено</div>';
  }
  function toggle(k) { learned.has(k) ? learned.delete(k) : learned.add(k); persist(); renderList(); start(); }
  $('#list').addEventListener('click', e => {
    if (e.target.closest('.jp-mini')) { onJpClick(e); return; }
    const w = e.target.closest('.w'); if (w) toggle(w.dataset.w);
  });
  $('#list').addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest('.jp-mini')) return;
    const w = e.target.closest('.w'); if (w) { e.preventDefault(); toggle(w.dataset.w); }
  });
  $('#stChips').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.s) { fStatus = b.dataset.s; renderList(); }
    else if (b.dataset.o === 'jp') toggleJp();
  });
  $('#q').addEventListener('input', e => { fQuery = e.target.value; renderList(); });
  $('#grChips').addEventListener('click', e => { const k = e.target.dataset.g; if (k) { fGroup = k; start(); renderList(); } });

  /* =====================================================================
     ТЕСТ
     режимы: tr — иероглиф → русский, py — иероглиф → пиньинь, zh — русский → иероглиф
     ===================================================================== */
  const ID = CFG.id || 'zh';
  const T_CFG = 'zh_test_cfg_' + ID, T_ERR = 'zh_test_mistakes_' + ID;
  const T_DEF = { modes: ['tr', 'py'], input: 'type', groups: [], status: 'all', n: 20, check: 'now',
    strictTones: false, allVals: false, showPy: false, showTr: false, kbd: true, shuffle: true, autoLearn: false, autoUnlearn: false };
  let T = Object.assign({}, T_DEF, { modes: ['tr', 'py'], groups: [] });
  let tErr = new Set(), tq = [], ti = 0, tView = 'setup', tBad = [];
  try { const c = JSON.parse(localStorage.getItem(T_CFG) || 'null'); if (c && typeof c === 'object') T = Object.assign(T, c); } catch (e) {}
  try { const a = JSON.parse(localStorage.getItem(T_ERR) || '[]'); if (Array.isArray(a)) tErr = new Set(a); } catch (e) {}
  if (!Array.isArray(T.modes) || !T.modes.length) T.modes = ['tr', 'py'];
  if (!Array.isArray(T.groups)) T.groups = [];
  T.groups = T.groups.filter(g => GROUPS.some(x => x.id === g));
  const tSave = () => { try { localStorage.setItem(T_CFG, JSON.stringify(T)); } catch (e) {} };
  const tSaveErr = () => { try { localStorage.setItem(T_ERR, JSON.stringify([...tErr])); } catch (e) {} };

  const nr = s => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9\s\-]/g, ' ').replace(/\s+/g, ' ').trim();
  const rtoks = r => String(r).replace(/\([^)]*\)/g, ' ').split(/[;,]/).map(nr).filter(Boolean);
  const hz = s => String(s).replace(/[\s,，、]/g, '');
  const hzVars = h => [h, h.replace(/\([^)]*\)/g, ''), h.replace(/[()]/g, '')].concat(h.split('/')).map(hz).filter(Boolean);
  const tExp = q => q.mode === 'tr' ? q.x.r : q.mode === 'py' ? q.x.p : q.x.h;

  function tCheck(q, text) {
    const x = q.x;
    if (q.mode === 'tr') {
      const e = rtoks(x.r), u = rtoks(text);
      if (!e.length) return nr(text) === nr(x.r);
      return T.allVals ? e.every(t => u.includes(t)) : u.some(t => e.includes(t)) || nr(text) === nr(x.r);
    }
    if (q.mode === 'py') { const r = checkPy(text, x.p, T.strictTones); return !!(r && r.ok); }
    const u = hz(text); return hzVars(x.h).includes(u);
  }

  const tDisp = (y, m) => m === 'tr' ? y.r : m === 'py' ? y.p : y.h;
  function tOpts(q) {
    const x = q.x, m = q.mode, ans = tDisp(x, m), seen = new Set([ans.toLowerCase()]);
    const inSel = y => !T.groups.length || T.groups.includes(y.g);
    const okY = y => y.k !== x.k && !(m === 'tr' && nr(y.r) === nr(x.r));
    const un = arr => arr.filter(y => { const k = tDisp(y, m).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
    const len = s => hz(s).length;
    const near = (a, b) => Math.abs(len(tDisp(a, m)) - len(ans)) - Math.abs(len(tDisp(b, m)) - len(ans));
    let c = un(shuffle(ALL.filter(y => okY(y) && inSel(y)))).sort(near);
    if (c.length < 3) c = c.concat(un(shuffle(ALL.filter(y => okY(y) && !inSel(y)))).sort(near));
    const o = c.slice(0, 3).map(y => ({ t: tDisp(y, m), ok: false }));
    o.push({ t: ans, ok: true });
    return shuffle(o);
  }

  function tPool() {
    let p = ALL.filter(x => !T.groups.length || T.groups.includes(x.g));
    if (T.status === 'new') p = p.filter(x => !learned.has(x.k));
    else if (T.status === 'done') p = p.filter(x => learned.has(x.k));
    else if (T.status === 'err') p = p.filter(x => tErr.has(x.k));
    return uniq(p);
  }
  function mkQ(x, mode) {
    const q = { x, mode, mc: T.input === 'mc', ans: '', ok: false, done: false, hint: 0, pick: null, opts: null };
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
  function tSetup() {
    const avail = tPool().length, cnt = T.n > 0 ? Math.min(T.n, avail) : avail;
    const ch = (a, v, l, on) => `<button type="button" class="chip${on ? ' on' : ''}" data-${a}="${v}">${l}</button>`;
    const opt = (k, l) => ch('to', k, (T[k] ? '✓ ' : '') + l, T[k]);
    $('#tSetup').innerHTML = `<div class="box t-box">
      <div class="t-lab">Что спрашивать (можно несколько сразу)</div>
      <div class="t-chips">${ch('tm', 'tr', '汉字 → Русский', T.modes.includes('tr'))}${ch('tm', 'py', '汉字 → Пиньинь', T.modes.includes('py'))}${ch('tm', 'zh', 'Русский → 汉字', T.modes.includes('zh'))}</div>
      <div class="t-help">«Русский → 汉字» удобнее с выбором из 4: иероглифы с клавиатуры набирать неудобно.</div>

      <div class="t-lab">Как отвечать</div>
      <div class="t-chips">${ch('tp', 'type', '⌨️ Печатать', T.input === 'type')}${ch('tp', 'mc', '🔘 Выбор из 4', T.input === 'mc')}</div>

      <div class="t-lab">Какие слова</div>
      <div class="t-chips">${ch('tg', 'all', 'Все', !T.groups.length)}${GROUPS.map(g => ch('tg', g.id, esc(g.short), T.groups.includes(g.id))).join('')}</div>
      <div class="t-chips" style="margin-top:8px">${[['all', 'Любые'], ['new', '⏳ Не выучено'], ['done', '✅ Выучено'], ['err', '❌ Мои ошибки (' + tErr.size + ')']].map(([v, l]) => ch('ts', v, l, T.status === v)).join('')}</div>

      <div class="t-lab">Сколько вопросов</div>
      <div class="t-chips">${[10, 20, 30, 50].map(n => ch('tn', n, n, T.n === n)).join('')}${ch('tn', 0, 'Все', T.n === 0)}<input class="t-n" id="tN" type="number" min="0" max="999" inputmode="numeric" placeholder="своё" value="${[10, 20, 30, 50, 0].includes(T.n) ? '' : T.n}"></div>

      <div class="t-lab">Проверка</div>
      <div class="t-chips">${ch('tc', 'now', 'После каждого ответа', T.check === 'now')}${ch('tc', 'end', 'Только в конце', T.check === 'end')}</div>

      <div class="t-lab">Дополнительно</div>
      <div class="t-chips">
        ${opt('strictTones', 'Тоны обязательны')}${opt('allVals', 'Перевод: нужны все значения')}${opt('showPy', 'Пиньинь в вопросе')}${opt('showTr', 'Перевод в вопросе (пиньинь)')}
        ${opt('kbd', 'Клавиатура тонов')}${opt('shuffle', 'Перемешивать')}${opt('autoLearn', 'Верно → «выучено»')}${opt('autoUnlearn', 'Ошибка → снять «выучено»')}
      </div>
      <div class="t-help">Пиньинь можно писать с тонами (nǐ hǎo), цифрами (ni3 hao3) или без тонов — тогда проверяются только слоги. ü = v = u.</div>

      <div class="t-help">Подходит слов: ${avail}${T.status === 'err' && !avail ? ' — ошибок пока нет' : ''}</div>
      <button type="button" class="t-btn full" id="tStart"${avail ? '' : ' disabled'}>▶ Начать · ${cnt} вопр.</button>
      <button type="button" class="t-btn ghost full" data-tdef="1" style="margin-top:8px">Сбросить настройки</button>
    </div>`;
  }

  /* --- клавиатура тонов --- */
  function kbHtml() {
    return '<div class="t-kb">' + [...'āáǎàēéěèīíǐìōóǒòūúǔùüǖǘǚǜ'].map(c => `<button type="button" data-ins="${c}">${c}</button>`).join('') +
      '<button type="button" data-ins=" ">пробел</button><button type="button" data-bk="1">⌫</button></div>';
  }
  function tIns(s) {
    const el = $('#tIn'); if (!el || el.disabled) return;
    const a = el.selectionStart == null ? el.value.length : el.selectionStart, b = el.selectionEnd == null ? a : el.selectionEnd;
    const left = el.value.slice(0, a) + s;
    el.value = left + el.value.slice(b); el.focus(); el.setSelectionRange(left.length, left.length);
  }
  function tBk() {
    const el = $('#tIn'); if (!el || el.disabled) return;
    let a = el.selectionStart == null ? el.value.length : el.selectionStart; const b = el.selectionEnd == null ? a : el.selectionEnd;
    if (a !== b) el.value = el.value.slice(0, a) + el.value.slice(b);
    else if (a > 0) { const l = Array.from(el.value.slice(0, a)); l.pop(); const nw = l.join(''); el.value = nw + el.value.slice(a); a = nw.length; }
    el.focus(); el.setSelectionRange(a, a);
  }

  /* --- прохождение --- */
  function tStartTest(list) {
    if (list) tq = list; else { const p = tPool(); if (!p.length) return; tq = tBuild(p); }
    ti = 0; tSave(); tShow('run'); tRender();
  }
  function tHintText(q) {
    const s = q.mode === 'tr' ? (rtoks(q.x.r)[0] || '') : tExp(q);
    return s.slice(0, q.hint) + s.slice(q.hint).replace(/[^\s,\/\-]/g, '_');
  }
  function tRender() {
    const q = tq[ti], x = q.x, dn = tq.filter(z => z.done), okN = dn.filter(z => z.ok).length;
    let ask, big, sub = '', bigCls = '', subCls = '';
    if (q.mode === 'tr') { ask = 'Переведи на русский'; big = esc(x.h); if (T.showPy) sub = col(x.p); }
    else if (q.mode === 'py') { ask = 'Напиши пиньинь'; big = esc(x.h); if (T.showTr) { sub = esc(x.r); subCls = ' ru'; } }
    else { ask = 'Напиши иероглифы'; bigCls = ' ru'; big = esc(x.r); if (T.showPy) sub = col(x.p); }

    let body;
    if (q.mc) {
      body = q.opts.map((o, i) => {
        let c = 't-opt' + (q.mode === 'zh' ? ' zh' : ''); if (q.done) { if (o.ok) c += ' ok'; else if (q.pick === i) c += ' no'; }
        return `<button type="button" class="${c}" data-opt="${i}"${q.done ? ' disabled' : ''}>${i + 1}. ${q.mode === 'py' ? col(o.t) : esc(o.t)}</button>`;
      }).join('');
    } else {
      body = `<input id="tIn" class="t-in" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="${q.mode === 'tr' ? 'перевод по-русски…' : q.mode === 'py' ? 'nǐ hǎo / ni3 hao3…' : '汉字…'}" value="${esc(q.ans)}"${q.done ? ' disabled' : ''}>` +
        (T.kbd && q.mode === 'py' && !q.done ? kbHtml() : '');
    }
    body += `<div class="t-sub" id="tHintOut">${q.hint && !q.done ? 'Подсказка: ' + esc(tHintText(q)) : ''}</div>`;

    let fb = '';
    if (q.done && T.check === 'now') {
      fb = `<div class="t-fb ${q.ok ? 'ok' : 'no'}"><b>${q.ok ? '✓ Верно' : '✗ Неверно'}</b>${q.ok ? '' : `<div>Правильно: <b>${q.mode === 'py' ? col(tExp(q)) : esc(tExp(q))}</b></div>`}<div class="e">${esc(x.h)} · ${col(x.p)} — ${esc(x.r)}</div></div>`;
    }
    let act = '';
    if (q.done && T.check === 'now') act = `<button type="button" class="t-btn" id="tNext">${ti + 1 < tq.length ? 'Дальше →' : 'Результат'}</button>`;
    else if (!q.mc) act = `<button type="button" class="t-btn" id="tCheck">${T.check === 'now' ? 'Проверить' : 'Дальше →'}</button><button type="button" class="t-btn ghost" id="tHint">💡 Подсказка</button><button type="button" class="t-btn ghost" id="tSkip">Пропустить</button>`;
    else act = `<button type="button" class="t-btn ghost" id="tSkip">Пропустить</button>`;
    act += `<button type="button" class="t-btn ghost" id="tStop">Завершить</button>`;

    $('#tRun').innerHTML = `<div class="t-top"><span>Вопрос ${ti + 1} / ${tq.length}</span><span>✅ ${okN} · ❌ ${dn.length - okN}</span></div>
      <div class="bar"><i style="width:${Math.round(ti / tq.length * 100)}%"></i></div>
      <div class="t-q"><span class="tag">${esc(x.gt)}</span><div class="t-ask">${ask}</div><div class="t-big${bigCls}">${big}</div>${sub ? `<div class="t-sub${subCls}">${sub}</div>` : ''}</div>
      ${body}${fb}<div class="t-act">${act}</div>`;
    const el = $('#tIn'); if (el && !q.done) el.focus({ preventScroll: true });
  }
  function tAnswer(q, v, pick) {
    q.done = true;
    if (q.mc) { q.pick = pick; q.ans = pick != null ? q.opts[pick].t : ''; q.ok = pick != null && q.opts[pick].ok; }
    else { q.ans = v; q.ok = v ? tCheck(q, v) : false; }
    q.ok = !!q.ok;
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
    const dn = tq.filter(q => q.done);
    if (!dn.length) { tShow('setup'); return; }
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
      ${tBad.map(q => `<div class="t-wr"><div><b>${esc(q.mode === 'zh' ? q.x.r : q.x.h)}</b></div><div>Твой ответ: ${esc(q.ans) || '—'}</div><div>Верно: <b>${q.mode === 'py' ? col(tExp(q)) : esc(tExp(q))}</b></div><div class="e">${esc(q.x.h)} · ${col(q.x.p)} — ${esc(q.x.r)}</div></div>`).join('')}
      <div class="t-act">${tBad.length ? `<button type="button" class="t-btn" id="tRetry">🔁 Повторить ошибки (${tBad.length})</button>` : ''}<button type="button" class="t-btn${tBad.length ? ' ghost' : ''}" id="tAgain">Новый тест</button><button type="button" class="t-btn ghost" id="tBack">Настройки</button></div>
    </div>`;
    tShow('res');
  }

  $('#t').addEventListener('mousedown', e => { if (e.target.closest('.t-kb')) e.preventDefault(); });
  $('#t').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset, id = b.id;
    if (d.ins !== undefined) { tIns(d.ins); return; }
    if (d.bk !== undefined) { tBk(); return; }
    if (d.opt !== undefined) { const q = tq[ti]; if (q && !q.done) tAnswer(q, '', +d.opt); return; }
    if (d.tm !== undefined) { const i = T.modes.indexOf(d.tm); if (i > -1) { if (T.modes.length > 1) T.modes.splice(i, 1); } else T.modes.push(d.tm); tSave(); tSetup(); return; }
    if (d.tp !== undefined) { T.input = d.tp; tSave(); tSetup(); return; }
    if (d.tg !== undefined) {
      if (d.tg === 'all') T.groups = [];
      else { const i = T.groups.indexOf(d.tg); if (i > -1) T.groups.splice(i, 1); else T.groups.push(d.tg); }
      tSave(); tSetup(); return;
    }
    if (d.ts !== undefined) { T.status = d.ts; tSave(); tSetup(); return; }
    if (d.tn !== undefined) { T.n = +d.tn; tSave(); tSetup(); return; }
    if (d.tc !== undefined) { T.check = d.tc; tSave(); tSetup(); return; }
    if (d.to !== undefined) { T[d.to] = !T[d.to]; tSave(); tSetup(); return; }
    if (d.tdef !== undefined) { T = Object.assign({}, T_DEF, { modes: ['tr', 'py'], groups: [] }); tSave(); tSetup(); return; }
    if (id === 'tStart') tStartTest();
    else if (id === 'tCheck') tSubmit();
    else if (id === 'tNext') tNext();
    else if (id === 'tSkip') { const q = tq[ti]; if (q && !q.done) tAnswer(q, '', null); }
    else if (id === 'tStop') tFinish();
    else if (id === 'tHint') {
      const q = tq[ti]; if (!q || q.done) return;
      q.hint++; $('#tHintOut').textContent = 'Подсказка: ' + tHintText(q);
      const el = $('#tIn'); if (el) el.focus();
    }
    else if (id === 'tRetry') tStartTest(tBad.map(q => mkQ(q.x, q.mode)));
    else if (id === 'tAgain') tStartTest();
    else if (id === 'tBack') tShow('setup');
  });
  $('#t').addEventListener('input', e => {
    if (e.target.id !== 'tN') return;
    T.n = Math.max(0, Math.min(999, parseInt(e.target.value, 10) || 0)); tSave();
    const avail = tPool().length;
    $('#tStart').textContent = `▶ Начать · ${T.n > 0 ? Math.min(T.n, avail) : avail} вопр.`;
    $('#tSetup').querySelectorAll('[data-tn]').forEach(c => c.classList.toggle('on', +c.dataset.tn === T.n));
  });
  document.addEventListener('keydown', e => {
    if (tView !== 'run' || !$('#t').classList.contains('on')) return;
    const q = tq[ti]; if (!q) return;
    const ae = document.activeElement.tagName;
    if (e.key === 'Enter') {
      if (/BUTTON/.test(ae)) return;
      if (!q.done && !q.mc) { e.preventDefault(); tSubmit(); }
      else if (q.done && T.check === 'now') { e.preventDefault(); tNext(); }
      return;
    }
    if (q.mc && !q.done && /^[1-4]$/.test(e.key) && q.opts[e.key - 1]) tAnswer(q, '', e.key - 1);
  });

  /* ---------- вкладки ---------- */
  const notes = window.ZH_NOTES;
  if (notes) { $('#n').innerHTML = notes; $('#n').querySelectorAll('[data-p]').forEach(e => { e.innerHTML = col(e.getAttribute('data-p')); }); }
  else { const tb = document.querySelector('.tabs [data-t="n"]'); if (tb) tb.remove(); const s = $('#n'); if (s) s.remove(); }
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b));
    document.querySelectorAll('section.pane').forEach(s => s.classList.toggle('on', s.id === b.dataset.t));
    $('.panel').style.display = (b.dataset.t === 't' || b.dataset.t === 'n') ? 'none' : '';
    if (b.dataset.t === 't' && tView === 'setup') tSetup();
  });

  loadLocal(); start(); renderList(); tSetup();
  document.addEventListener('auth-ready', loadCloud);
  if (window.currentUser) loadCloud();
})();
