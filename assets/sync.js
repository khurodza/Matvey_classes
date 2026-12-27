/* ============================================================
   Live sync — sends the student's answers to Firebase so the
   teacher can watch them (teacher.html), brings answers from one
   device to another, and shows the teacher's marks and comments.

   Load it on every lesson page BEFORE the page's own scripts:
     <script src="../assets/sync.js"></script>

   It does not change any exercise code. Every page already saves
   its answers into one localStorage key (IS_ANSWERS below says
   which); this script copies those saves to Firebase. The same
   file runs on all four students' sites — only the settings
   block differs.

   Two modes:
   • normal — the student works. Answers are uploaded ~0.5 s after
     each change, with a progress count and the fields that changed.
     Teacher marks (✓ / ✗) and comments appear next to the answers,
     and a reset by the teacher reaches the open page straight away.
   Extras: blocks with data-extra="id" (a step, a card, a tab and its
   chip) are hidden from the student until the teacher opens them in
   teacher.html (students/<id>/extras/<page>/<id>). The student's open
   page shows them at once. ?extras=all shows every extra (teacher's
   own browser, screen sharing).
   Moved tasks: the teacher can move any step (section.step with an id)
   into the Homework tab and back (students/<id>/moved/<page>/<step id>).
   A Homework tab is made if the lesson has none; a moved extra is shown.
   Sent to another lesson: students/<id>/sent/<page>/<task> = { to, path, at }.
   The task leaves its page and is copied into the <to> page (ids get the
   prefix "<page>__", so its answers are saved there under their own names).
   • watch  — the page is opened inside teacher.html with
     ?watch=<student>. It shows that student's answers read-only,
     never touches the teacher's own saves, and lets the teacher
     mark, comment on and reset answers (through window.__watch).
   ============================================================ */
(function () {
  const SCRIPT_SRC = document.currentScript && document.currentScript.src;   // …/assets/sync.js → the site root is one folder up
  const PAGE = location.pathname.split('/').pop().replace('.html', '') || 'index';
  /* ---- settings: only this block differs between the students' sites ---- */
  const STUDENT = 'matvey';
  const IS_ANSWERS = k => k === 'answers-' + PAGE;     // which localStorage key holds this page's answers
  const NAME_KEY = 'studentName';                       // where the site keeps the student's name
  // moving tasks between lessons: 'domready' = the page starts its exercises on DOMContentLoaded;
  // a pattern = the inline script that starts them (the task is put in just before it runs); false = off
  const SEND_MODE = 'domready';
  /* ---- the same on every site ---- */
  const FIREBASE = {
    apiKey: 'AIzaSyAHX47UEkMuLtZS4LrxIKiFQtThG4beysQ',
    authDomain: 'english-classes-37405.firebaseapp.com',
    databaseURL: 'https://english-classes-37405-default-rtdb.europe-west1.firebasedatabase.app',
    projectId: 'english-classes-37405',
    appId: '1:229340805566:web:df26380fbf8de9f152a1ef'
  };
  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';

  const params = new URLSearchParams(location.search);
  const WATCH = params.get('watch');                    // student id when opened by teacher.html
  const store = window.localStorage;
  const rawGet = Storage.prototype.getItem, rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;
  const get = k => { try { return rawGet.call(store, k); } catch (e) { return null; } };
  const set = (k, v) => { try { rawSet.call(store, k, v); } catch (e) {} };

  /* ================= shared helpers ================= */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cssId = s => (window.CSS && CSS.escape ? CSS.escape(s) : s);

  // compare answers the way the sites do: case, punctuation, curly quotes and short/long forms don't matter
  function norm(str) {
    let t = String(str).toLowerCase().replace(/[’‘`]/g, "'").replace(/é/g, 'e');
    t = t.replace(/can't/g, 'cannot').replace(/won't/g, 'will not').replace(/n't/g, ' not')
      .replace(/'m\b/g, ' am').replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will');
    return t.replace(/[.,!?;:"“”()…]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function matches(val, answer, contains) {
    const v = norm(val); if (!v) return false;
    const list = String(answer).split('|').map(norm);
    return contains ? list.some(a => a && v.includes(a)) : list.includes(v);
  }

  // which saved answer an element belongs to (the same name the page saves it under)
  function anchorOf(el) {
    const radio = el.matches('input[type=radio]') ? el : el.querySelector && el.querySelector('input[type=radio]');
    const group = el.closest('.mc-options, .choice-group, .word-choice, .match-grid, [id^="ex-match"]');
    if (group && group.classList.contains('mc-options') && radio) return 'mc-' + radio.name;
    if (group && group.id) return group.id;
    if (el.id) return el.id;
    if (el.dataset && el.dataset.key) return el.dataset.key;
    const withId = el.closest('[id]');
    return withId ? withId.id : null;
  }
  function findAnchor(a) {
    if (!a) return null;
    let el = document.getElementById(a) || document.querySelector('[data-key="' + cssId(a) + '"]');
    if (!el && a.startsWith('mc-')) { const r = document.querySelector('input[name="' + cssId(a.slice(3)) + '"]'); el = r && r.closest('.mc-options'); }
    if (!el && /^match[-_]/.test(a)) el = document.getElementById(a.slice(6)) || document.querySelector('[data-match-id="' + cssId(a.slice(6)) + '"]');
    return el;
  }
  // the element a mark / comment / highlight is drawn on
  const visual = el => (el && el.matches('input[type=radio]') ? el.closest('.mc-options') : el);

  // progress: how many questions with a right answer the page has, how many are answered and right
  function stats() {
    let total = 0, answered = 0, right = 0;
    const count = (done, ok) => { total++; if (done) answered++; if (ok) right++; };
    const live = el => !el.closest('[data-extra]:not(.unlocked), .sent-away');
    document.querySelectorAll('input[data-answer]:not(.xw-blank), textarea[data-answer], select[data-answer]').forEach(el => live(el) &&
      count(!!el.value.trim(), matches(el.value, el.dataset.answer, el.dataset.check === 'contains')));
    document.querySelectorAll('.mc-options[data-correct]').forEach(g => { if (!live(g)) return; const c = g.querySelector('input:checked') || g.querySelector('.mc-option.selected input'); count(!!c, c && c.value === g.dataset.correct); });
    document.querySelectorAll('.choice-group[data-correct]').forEach(g => { const c = g.querySelector('.choice-btn.selected'); count(!!c, c && c.dataset.value === g.dataset.correct); });
    document.querySelectorAll('.word-choice[data-answer]').forEach(g => { if (!live(g)) return; const c = g.querySelector('.selected'); count(!!c, c && c.textContent.trim().toLowerCase() === g.dataset.answer.toLowerCase()); });
    return { total, answered, right };
  }

  // teacher marks and comments, drawn next to the answers (student page and teacher view)
  const NOTE_CSS =
    '.sync-note{display:block;margin:6px 0 4px;padding:8px 12px;border-radius:12px;background:#FFF6DB;border:1px solid #F2D58A;color:#4A3B12;font:600 14px/1.4 system-ui,sans-serif;max-width:560px;text-align:left}' +
    '.sync-note b{color:#8A6510}' +
    '.sync-right{outline:3px solid #2E9E6B!important;outline-offset:2px;border-radius:8px}' +
    '.sync-wrong{outline:3px solid #D9534F!important;outline-offset:2px;border-radius:8px}' +
    '.sync-badge{display:inline-grid;place-items:center;width:22px;height:22px;margin-left:6px;border-radius:50%;color:#fff;font:800 13px/1 system-ui;vertical-align:middle}' +
    '.sync-badge.r{background:#2E9E6B}.sync-badge.w{background:#D9534F}';
  function addCss(text) { const s = document.createElement('style'); s.textContent = text; document.head.appendChild(s); }
  function drawNotes(notes) {
    document.querySelectorAll('.sync-note, .sync-badge').forEach(n => n.remove());
    document.querySelectorAll('.sync-right, .sync-wrong').forEach(n => n.classList.remove('sync-right', 'sync-wrong'));
    Object.values(notes || {}).forEach(n => {
      const el = visual(findAnchor(n.anchor));
      if (!el) return;
      let after = el;
      if (n.mark === 'right' || n.mark === 'wrong') {
        el.classList.add(n.mark === 'right' ? 'sync-right' : 'sync-wrong');
        const b = document.createElement('span');
        b.className = 'sync-badge ' + (n.mark === 'right' ? 'r' : 'w'); b.textContent = n.mark === 'right' ? '✓' : '✗';
        el.insertAdjacentElement('afterend', b); after = b;
      }
      if (n.comment) {
        const c = document.createElement('span');
        c.className = 'sync-note'; c.innerHTML = '<b>💬 Teacher:</b> ' + esc(n.comment);
        after.insertAdjacentElement('afterend', c);
      }
    });
  }

  // extras the teacher has opened: { id: time } → .unlocked on every [data-extra="id"]
  function applyExtras(map) {
    map = map || {};
    const all = params.get('extras') === 'all';
    document.querySelectorAll('[data-extra]').forEach(el => el.classList.toggle('unlocked', all || !!map[el.dataset.extra]));
    document.querySelectorAll('.extra-toggle').forEach(t => {
      const on = all || !!map[t.dataset.for];
      t.classList.toggle('on', on);
      t.querySelector('span').textContent = on ? '🔓 Extra · open for the student' : '🔒 Extra · hidden from the student';
      t.querySelector('button').textContent = on ? 'Hide again' : 'Open for the student';
    });
    if (!WATCH) {                                         // the open tab was closed again → back to the first tab
      const open = document.querySelector('.lesson-part.active');
      if (open && open.matches('[data-extra]:not(.unlocked)') && typeof window.showPart === 'function') window.showPart(document.querySelector('.lesson-part').id);
    }
    if (typeof updateScoreBar === 'function') try { updateScoreBar(); } catch (e) {}
  }
  // tasks the teacher moved to homework: { task: time } → the task goes to the homework (and back).
  // The page layout is detected, so the same code works on every site:
  //   steps — section.step inside .lesson-part tabs, Homework = the .part-tab.hw tab (Timofey, Matvey)
  //   tabs  — .exercise inside .tab-content tabs, Homework = #tab-hw (Polina)
  //   plain — .section / section.step on one page; a "🏠 Homework" block is added at the end (Ksyusha, tab-less lessons)
  const LAYOUT = (root = document) => root.querySelector('.lesson-part') ? 'steps' : root.querySelector('.tab-content') ? 'tabs' : 'plain';
  const TASKS_SEL = { steps: 'section.step', tabs: '.tab-content > .exercise', plain: '.section, section.step' };
  let taskKeysDone = false;
  function taskKeys() {                                 // every task's name: its id, or its place on the page (fixed before anything moves)
    if (taskKeysDone) return; taskKeysDone = true;
    document.querySelectorAll(TASKS_SEL[LAYOUT()]).forEach((el, i) => { if (!el.parentElement.closest(TASKS_SEL[LAYOUT()])) el.dataset.task = el.id || 'task-' + (i + 1); });
  }
  const taskEl = k => document.querySelector('[data-task="' + cssId(k) + '"]');
  function homeworkBox(make) {                          // where moved tasks go (made if needed and make is true)
    const lay = LAYOUT();
    if (lay === 'steps') {
      const tab = document.querySelector('.part-tab.hw');
      let part = tab ? document.getElementById(tab.dataset.part) : document.getElementById('part-homework');
      if (!part && make) {
        const parts = document.querySelectorAll('.lesson-part'), bar = document.querySelector('nav.parts .wrap');
        part = document.createElement('div');
        part.id = 'part-homework'; part.className = 'lesson-part'; part.dataset.made = '1';
        part.innerHTML = '<nav class="chips"><div class="wrap"></div></nav><div class="wrap"></div>';
        parts[parts.length - 1].after(part);
        const b = document.createElement('button');
        b.className = 'part-tab hw'; b.dataset.part = 'part-homework'; b.dataset.made = '1'; b.textContent = 'Homework';
        b.addEventListener('click', () => window.showPart('part-homework'));
        if (bar) bar.appendChild(b);
      }
      return part && { root: part, box: part.querySelector(':scope > .wrap') || part, chips: part.querySelector('nav.chips .wrap') };
    }
    if (lay === 'tabs') {
      let part = document.getElementById('tab-hw');
      if (!part && make) {
        const tabs = document.querySelectorAll('.tab-content'), bar = document.querySelector('.tab-bar');
        part = document.createElement('div');
        part.id = 'tab-hw'; part.className = 'tab-content'; part.dataset.made = '1';
        tabs[tabs.length - 1].after(part);
        const b = document.createElement('button');
        b.className = 'tab-btn'; b.dataset.made = '1'; b.dataset.tab = 'hw'; b.textContent = '🏠 Homework';
        b.addEventListener('click', () => typeof window.switchTab === 'function' && window.switchTab('hw', b));
        if (bar) bar.appendChild(b);
      }
      return part && { root: part, box: part };
    }
    let part = document.getElementById('moved-homework');
    if (!part && make) {
      part = document.createElement('div');
      part.id = 'moved-homework'; part.className = 'hw-block'; part.dataset.made = '1';
      part.innerHTML = '<h2 class="hw-block-title">🏠 Homework</h2>';
      const tasks = [...document.querySelectorAll('[data-task]')], last = tasks[tasks.length - 1];
      (last ? last.parentElement : document.body).appendChild(part);
    }
    return part && { root: part, box: part };
  }
  let lastMoves = {};
  function applyMoves(map) {
    map = map || {};
    lastMoves = map;
    taskKeys();
    document.querySelectorAll('[data-task][data-moved]').forEach(el => {     // back to the lesson
      const k = el.dataset.task;
      if (map[k]) return;
      const home = document.querySelector('template[data-home="' + cssId(k) + '"]');
      if (home) home.replaceWith(el);
      if (el.id) {
        const chip = document.querySelector('a[data-moved][href="#' + cssId(el.id) + '"]'), chome = document.querySelector('template[data-chip-home="' + cssId(el.id) + '"]');
        if (chip && chome) { chome.replaceWith(chip); chip.removeAttribute('data-moved'); }
      }
      const num = el.querySelector('.step-num'); if (num && el.dataset.num != null) num.textContent = el.dataset.num;
      el.removeAttribute('data-moved'); el.classList.remove('has-moved');
    });
    const keys = Object.keys(map).filter(k => taskEl(k)).sort((a, b) => map[a] - map[b]);
    const hw = homeworkBox(keys.length > 0);
    keys.forEach(k => {
      const el = taskEl(k);
      if (el.dataset.moved || el.closest('#' + cssId(hw.root.id))) return;
      const t = document.createElement('template'); t.dataset.home = k; el.before(t);
      const finish = [...hw.box.querySelectorAll(':scope > *')].find(x => x.querySelector('.fun-check') && !x.dataset.moved);   // keep Итог last
      finish ? finish.before(el) : hw.box.appendChild(el);
      el.dataset.moved = '1'; el.classList.add('has-moved');
      const chip = el.id && document.querySelector('nav.chips a[href="#' + cssId(el.id) + '"]');
      if (chip && hw.chips) { const ct = document.createElement('template'); ct.dataset.chipHome = el.id; chip.before(ct); chip.dataset.moved = '1'; hw.chips.appendChild(chip); }
    });
    if (hw) {
      if (LAYOUT() === 'steps') {                         // renumber the homework steps 1, 2, 3 …
        let n = 0;
        hw.root.querySelectorAll('section.step').forEach(sec => {
          const num = sec.querySelector('.step-num'); if (!num || num.classList.contains('plus')) return;
          if (sec.dataset.num == null) sec.dataset.num = num.textContent;
          num.textContent = ++n;
        });
        hw.root.querySelectorAll('nav.chips a').forEach(a => {
          const sec = document.getElementById(a.getAttribute('href').slice(1)), num = sec && sec.querySelector('.step-num');
          if (num) a.textContent = num.textContent + ' · ' + a.textContent.replace(/^\s*[^·]*·\s*/, '');
        });
      }
      const any = !!hw.root.querySelector('[data-moved]');
      hw.root.classList.toggle('has-moved', any);
      const tab = document.querySelector('.part-tab[data-part="' + cssId(hw.root.id) + '"], .tab-btn[data-made]');
      if (tab) tab.classList.toggle('has-moved', any);
      if (hw.root.dataset.made && !any) {                 // a homework place we made, now empty again
        const wasOpen = hw.root.classList.contains('active');
        document.querySelectorAll('[data-made]').forEach(x => x !== hw.root && x.matches('.part-tab, .tab-btn') && x.remove());
        hw.root.remove();
        if (wasOpen && typeof window.showPart === 'function' && document.querySelector('.lesson-part')) window.showPart(document.querySelector('.lesson-part').id);
        if (wasOpen && typeof window.switchTab === 'function' && document.querySelector('.tab-content')) window.switchTab(document.querySelector('.tab-content').id.replace(/^tab-/, ''), document.querySelector('.tab-btn'));
      }
    }
    document.querySelectorAll('.move-btn').forEach(b => {
      const on = !!b.closest('[data-task]').dataset.moved;
      b.textContent = on ? '↩ Back to the lesson' : '📚 Move to homework';
      b.classList.toggle('on', on);
    });
    if (typeof updateScoreBar === 'function') try { updateScoreBar(); } catch (e) {}
  }
  // flashcard decks the teacher set as homework: students/<id>/hwcards/<page> = { deck id: time }
  // → a "🃏 Learn the new words" task at the top of the Homework, one button per deck (flashcards.html?deck=…)
  const ROOT = (() => { try { return new URL('..', SCRIPT_SRC || location.href).href; } catch (e) { return '../'; } })();
  let hwCards = {};
  function loadDecks(fn) {
    if (window.DECKS) return fn();
    let s = document.getElementById('decks-js');
    if (!s) { s = document.createElement('script'); s.id = 'decks-js'; s.src = ROOT + 'decks.js'; document.head.appendChild(s); }
    s.addEventListener('load', fn);
  }
  function applyHwCards(map) {
    hwCards = map || {};
    const ids = Object.keys(hwCards).sort((a, b) => hwCards[a] - hwCards[b]);
    if (!ids.length) {
      const old = document.getElementById('hw-flashcards');
      if (old) { old.remove(); applyMoves(lastMoves); }
      if (WATCH) hwSelect();
      return;
    }
    loadDecks(() => {
      const decks = ids.map(id => (window.DECKS || []).find(d => d.id === id)).filter(Boolean);
      const hw = homeworkBox(true);
      if (!hw) return;
      const lay = LAYOUT();
      let box = document.getElementById('hw-flashcards');
      if (!box) {
        box = document.createElement(lay === 'steps' ? 'section' : 'div');
        box.id = 'hw-flashcards'; box.dataset.moved = 'fc';
        box.className = (lay === 'steps' ? 'step' : lay === 'tabs' ? 'exercise' : 'section') + ' fc-hw has-moved';
        hw.box.prepend(box);
      }
      const known = d => { let k = {}; try { k = (JSON.parse(get('fc-' + d.id) || '{}') || {}).known || {}; } catch (e) {}
        return d.cards.filter(c => k[c.w] === true).length; };
      const deck = d => {
        const n = d.cards.length, k = WATCH ? 0 : known(d);
        return '<a class="fc-hw-deck" href="' + esc(ROOT + 'flashcards.html?deck=' + encodeURIComponent(d.id) + '#deckApp') + '">' +
          '<b>🃏 ' + esc(d.name) + '</b><span>' + n + ' words' + (WATCH ? '' : ' · ✓ ' + k + ' / ' + n) + '</span>' +
          (WATCH ? '' : '<div class="fc-hw-bar"><i style="width:' + Math.round(k / n * 100) + '%"></i></div>') +
          (WATCH ? '<button type="button" class="fc-hw-x watch-tools" data-deck="' + esc(d.id) + '" title="Take it off the homework">✕</button>' : '') + '</a>';
      };
      const body = '<h3>Learn the new words with the flashcards. Try <b>Flashcards</b>, then <b>Learn</b>, <b>Match</b> and <b>Test</b>.</h3>' +
        '<p class="ru-hint" lang="ru">Выучи новые слова с карточками. Начни с режима Flashcards, потом Learn, Match и Test.</p>' +
        '<div class="fc-hw-list">' + decks.map(deck).join('') + '</div>';
      box.innerHTML = lay === 'steps'
        ? '<div class="step-head"><div class="step-num">1</div><div><div class="step-meta">Vocabulary · Flashcards</div><h2>Learn the new words</h2></div></div><div class="card">' + body + '</div>'
        : '<h2>🃏 Learn the new words</h2>' + body;
      box.querySelectorAll('.fc-hw-x').forEach(b => b.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        let t = null; try { t = window.parent.__teacher; } catch (x) {}
        if (t && t.setHwCards) t.setHwCards(b.dataset.deck, false);
      }));
      applyMoves(lastMoves);                              // renumber the homework steps
      if (WATCH) hwSelect();
    });
  }
  // teacher's menu in the live view: pick a deck to set it as homework (pick it again to take it off)
  function hwSelect() {
    const sel = document.querySelector('.fc-hw-sel');
    if (!sel) return;
    loadDecks(() => {
      const units = [];
      (window.DECKS || []).forEach(d => {
        const u = d.course === 'early' ? 'Earlier lessons' : d.unit === 'Starter' ? 'Starter Unit' : 'Unit ' + d.unit;
        let g = units.find(x => x.u === u); if (!g) units.push(g = { u, decks: [] });
        g.decks.push(d);
      });
      sel.innerHTML = '<option value="">🃏 Flashcards for homework…</option>' + units.map(g => '<optgroup label="' + esc(g.u) + '">' +
        g.decks.map(d => '<option value="' + esc(d.id) + '">' + (hwCards[d.id] ? '✓ ' : '') + esc(d.name) + ' (' + d.cards.length + ')</option>').join('') + '</optgroup>').join('');
    });
  }
  // styles for extras and moved tasks (here, so every site has them whatever its stylesheet)
  addCss(
    'html:not(.watching) [data-extra]:not(.unlocked):not(.has-moved){display:none!important}' +
    'html.watching section[data-extra],html.watching div.card[data-extra]{outline:3px dashed #9B7BE6;outline-offset:8px;border-radius:18px}' +
    'html.watching section[data-extra].unlocked,html.watching div.card[data-extra].unlocked{outline-color:#12A374}' +
    'html.watching .part-tab[data-extra]{border-style:dashed;border-color:#9B7BE6}html.watching .part-tab[data-extra].unlocked{border-color:#12A374}' +
    'html.watching .chips a[data-extra]{opacity:.6;font-style:italic}html.watching .chips a[data-extra].unlocked{opacity:1;font-style:normal}' +
    '.extra-toggle{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 12px;padding:8px 12px;border-radius:12px;background:#F1ECFD;border:2px solid #9B7BE6;font:700 14px/1.3 system-ui,sans-serif;color:#4B3A8C}' +
    '.extra-toggle button{border:0;border-radius:99px;padding:6px 14px;background:#7B5CE6;color:#fff;font:800 13px/1 system-ui;cursor:pointer}' +
    '.extra-toggle.on{background:#E8F7EF;border-color:#12A374;color:#0D6B4C}.extra-toggle.on button{background:#fff;color:#0D6B4C;border:2px solid #12A374}' +
    '.w-movable{position:relative}' +
    '.move-btn{position:absolute;top:-14px;right:16px;z-index:21;border:2px solid #7B5CE6;border-radius:99px;padding:5px 12px;background:#fff;color:#5B44B8;font:800 12px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.12)}' +
    '.move-btn:hover{background:#7B5CE6;color:#fff}.move-btn.on{border-color:#12A374;color:#0D6B4C}.move-btn.on:hover{background:#12A374;color:#fff}' +
    '.move-bar{position:absolute;top:-14px;right:16px;z-index:21;display:flex;gap:6px;align-items:center}.move-bar .move-btn{position:static}' +
    '.send-sel{border:2px solid #E08A2E;border-radius:99px;padding:4px 8px;background:#fff;color:#9A5410;font:800 12px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.12);max-width:190px}' +
    'html:not(.watching) .sent-away{display:none!important}' +
    'html.watching section.sent-away,html.watching .sent-away.exercise,html.watching .sent-away.section{max-height:150px;overflow:hidden;outline:3px dashed #E08A2E;outline-offset:6px;border-radius:18px}' +
    'html.watching .sent-away > .extra-toggle{display:none}html.watching .sent-away > :not(.watch-tools){opacity:.35}html.watching .chips a.sent-away{opacity:.4;text-decoration:line-through}' +
    '.sent-bar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 12px;padding:8px 12px;border-radius:12px;background:#FDF0E1;border:2px solid #E08A2E;font:700 14px/1.3 system-ui,sans-serif;color:#7A4510}' +
    '.sent-bar button{border:0;border-radius:99px;padding:6px 14px;background:#E08A2E;color:#fff;font:800 13px/1 system-ui;cursor:pointer}' +
    '.sent-badge{display:inline-block;margin-left:10px;padding:3px 10px;border-radius:99px;background:#FDF0E1;color:#9A5410;font:800 12px/1.4 system-ui,sans-serif;vertical-align:middle}' +
    '.hw-block{margin:40px 0 20px;padding-top:12px;border-top:3px dashed #7B5CE6}.hw-block-title{color:#7B5CE6;margin:0 0 12px}' +
    '.fc-hw-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-top:14px}' +
    '.fc-hw-deck{position:relative;display:block;padding:14px 16px;border-radius:16px;background:#F1ECFD;border:2px solid #9B7BE6;color:#3B2A7C;text-decoration:none;transition:transform .15s}' +
    '.fc-hw-deck:hover{transform:translateY(-2px);background:#E9E1FC}.fc-hw-deck b{display:block;font-size:17px;margin:0 22px 4px 0}' +
    '.fc-hw-deck span{display:block;font-size:14px;font-weight:700;color:#6A5AA8}' +
    '.fc-hw-bar{height:8px;border-radius:99px;background:#fff;margin-top:10px;overflow:hidden}.fc-hw-bar i{display:block;height:100%;background:#12A374;border-radius:99px}' +
    '.fc-hw-x{position:absolute;top:10px;right:10px;display:grid;place-items:center;box-sizing:border-box;width:24px!important;height:24px!important;min-width:0!important;padding:0!important;margin:0!important;' +
    'border:1.5px solid #C9B8F2!important;border-radius:50%!important;background:#fff!important;color:#8A3B2A!important;font:800 12px/1 system-ui!important;box-shadow:none!important;transform:none!important;cursor:pointer}' +
    '.fc-hw-x:hover{background:#8A3B2A!important;border-color:#8A3B2A!important;color:#fff!important}' +
    '.fc-hw-sel{-webkit-appearance:none;appearance:none;vertical-align:middle;margin:-4px 0 -4px 12px;height:24px;border:1.5px solid #1E2C4D;border-radius:99px;padding:0 24px 0 10px;' +
    'background:rgba(255,255,255,.45) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2710%27 height=%276%27%3E%3Cpath d=%27M1 1l4 4 4-4%27 fill=%27none%27 stroke=%27%231E2C4D%27 stroke-width=%271.6%27/%3E%3C/svg%3E") no-repeat right 9px center;' +
    'color:#1E2C4D;font:700 13px/22px system-ui,sans-serif;cursor:pointer;max-width:230px;outline:none;box-shadow:none}' +
    '.fc-hw-sel:hover,.fc-hw-sel:focus{background-color:rgba(255,255,255,.8)}');
  const whenReady = fn => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn();

  /* ================= tasks sent to another lesson ================= */
  // The list comes from teacher.html (watch) or from this device's last copy (student; kept fresh in start()).
  const SENT_CACHE = 'sent-map';
  let sentMap = {};
  try { sentMap = JSON.parse(WATCH ? sessionStorage.getItem('watch-' + WATCH + '-sent') : get(SENT_CACHE)) || {}; } catch (e) {}
  const incoming = map => {
    const out = [];
    Object.entries(map || {}).forEach(([from, tasks]) => from !== PAGE && Object.entries(tasks || {}).forEach(([task, x]) => {
      if (x && x.to === PAGE && x.path) out.push({ from, task, path: x.path, at: x.at || 0 });
    }));
    return out.sort((a, b) => a.at - b.at);
  };
  const outgoing = map => (map || {})[PAGE] || {};
  const sentSig = map => JSON.stringify([incoming(map), Object.entries(outgoing(map)).map(([k, x]) => k + '>' + (x && x.to)).sort()]);
  const lessonName = (title, page) => (String(title || '').split(/\s[–—-]\s|:/)[0] || page).trim();

  // this page's own tasks that were sent away: hidden from the student (teacher view shows them faded)
  whenReady(() => {
    taskKeys();
    Object.entries(outgoing(sentMap)).forEach(([k, x]) => {
      const el = taskEl(k); if (!el || !x) return;
      el.classList.add('sent-away'); el.dataset.sentTo = x.to;
      const chip = el.id && document.querySelector('nav.chips a[href="#' + cssId(el.id) + '"]');
      if (chip) chip.classList.add('sent-away');
    });
  });

  // a task's element inside another page (same naming as taskKeys)
  function findTask(root, key) {
    const sel = TASKS_SEL[LAYOUT(root)], all = [...root.querySelectorAll(sel)];
    return all.find((el, i) => !el.parentElement.closest(sel) && (el.id || 'task-' + (i + 1)) === key) || null;
  }
  // give every id / radio name in the copy a prefix, and fix relative links (the source may sit in another folder)
  function prefixCopy(root, P, base) {
    const els = [root, ...root.querySelectorAll('*')];
    const ids = new Set(els.filter(x => x.id).map(x => x.id)), names = new Set(els.map(x => x.getAttribute('name')).filter(Boolean));
    const known = v => ids.has(v) || names.has(v);
    const KEEP = /^data-(answer|correct|pair|side|say|file|value|check|i)$/;
    els.forEach(x => [...x.attributes].forEach(({ name: n, value: v }) => {
      let nv = v;
      if (n === 'id' || (n === 'name' && names.has(v))) nv = P + v;
      else if (n === 'for' || n === 'list' || n === 'aria-labelledby' || n === 'aria-controls') nv = v.split(' ').map(t => ids.has(t) ? P + t : t).join(' ');
      else if (n === 'href' && v[0] === '#') nv = ids.has(v.slice(1)) ? '#' + P + v.slice(1) : v;
      else if (n.startsWith('on')) nv = v.replace(/(['"])([^'"\s]+)\1/g, (m, q, t) => known(t) ? q + P + t + q : m);
      else if ((n === 'src' || n === 'href' || n === 'poster') && v && !/^([a-z]+:|\/|#)/i.test(v)) nv = new URL(v, base).pathname;
      else if (n.startsWith('data-') && !KEEP.test(n) && known(v)) nv = P + v;
      if (nv !== v) x.setAttribute(n, nv);
    }));
  }
  // where a task from another lesson goes: the last normal tab (before its Итог), or the end of the page
  function placeHere(el) {
    const lay = LAYOUT();
    let box = null, part = null;
    if (lay === 'steps') {
      const hw = new Set([...document.querySelectorAll('.part-tab.hw')].map(t => t.dataset.part));
      const parts = [...document.querySelectorAll('.lesson-part')].filter(p => !hw.has(p.id) && !p.hasAttribute('data-extra'));
      part = parts[parts.length - 1] || document.querySelector('.lesson-part');
      box = part && (part.querySelector(':scope > .wrap') || part);
    } else if (lay === 'tabs') {
      const tabs = [...document.querySelectorAll('.tab-content')].filter(t => t.id !== 'tab-hw');
      box = tabs[tabs.length - 1];
    } else {
      const tasks = [...document.querySelectorAll('[data-task]')], last = tasks[tasks.length - 1];
      box = last ? last.parentElement : null;
    }
    if (!box) return false;
    if (lay === 'steps') {                                // next step number in that tab
      const nums = [...box.querySelectorAll('section.step .step-num')].map(n => +n.textContent.trim()).filter(n => n > 0);
      const num = el.querySelector('.step-num');
      if (num) { num.classList.remove('plus'); num.textContent = (nums.length ? Math.max(...nums) : 0) + 1; }
    }
    const finish = [...box.querySelectorAll(':scope > *')].find(x => x.matches('.fun-check, #moved-homework') || x.querySelector('.fun-check'));
    finish ? finish.before(el) : box.appendChild(el);
    const chips = part && part.querySelector('nav.chips .wrap'), h = el.querySelector('h2, h3'), num = el.querySelector('.step-num');
    if (chips && el.id && h) {
      const a = document.createElement('a');
      a.href = '#' + el.id; a.textContent = (num ? num.textContent + ' · ' : '') + h.firstChild.textContent.trim();
      chips.appendChild(a);
    }
    return true;
  }
  const parseDoc = html => new DOMParser().parseFromString(html, 'text/html');
  async function bringIn(list) {
    const docs = {};
    await Promise.all([...new Set(list.map(x => x.path))].map(async path => {
      try { const r = await fetch(path); docs[path] = r.ok ? parseDoc(await r.text()) : null; } catch (e) { docs[path] = null; }
    }));
    putIn(list, docs);
  }
  function fetchNow(list) {                             // a blocking fetch, for pages that start their exercises while loading
    const docs = {};
    [...new Set(list.map(x => x.path))].forEach(path => {
      try { const r = new XMLHttpRequest(); r.open('GET', path, false); r.send(); docs[path] = r.status === 200 ? parseDoc(r.responseText) : null; } catch (e) { docs[path] = null; }
    });
    return docs;
  }
  function putIn(list, docs) {
    taskKeys();                                         // this page's own task names first, before anything is added
    Object.values(docs).forEach(d => d && d.querySelectorAll('head style').forEach(st => document.head.appendChild(document.importNode(st, true))));
    list.forEach(x => {
      const d = docs[x.path], src = d && findTask(d, x.task);
      if (!src) return;
      const el = document.importNode(src, true);
      prefixCopy(el, x.from + '__', new URL(x.path, location.href));
      [el, ...el.querySelectorAll('[data-extra]')].forEach(e => e.removeAttribute('data-extra'));
      el.removeAttribute('data-task');
      el.classList.add('sent-here'); el.dataset.sentFrom = x.from; el.dataset.sentTask = x.task;
      const h = el.querySelector('h2, h3');
      if (h) { const b = document.createElement('span'); b.className = 'sent-badge'; b.textContent = '↪ from ' + lessonName(d.title, x.from); h.appendChild(b); }
      placeHere(el);
    });
  }
  // tasks arriving from other lessons: hold back the page scripts' start-up (DOMContentLoaded) until they're in,
  // so the page's own code restores, saves and scores them like any other task
  const arriving = SEND_MODE ? incoming(sentMap) : [];
  if (arriving.length && SEND_MODE instanceof RegExp) {
    // the page's own start-up script runs while the page loads: put the tasks in just before it runs
    const docs = fetchNow(arriving);
    const mo = new MutationObserver(() => {
      const start = [...document.querySelectorAll('script:not([src])')].find(sc => SEND_MODE.test(sc.textContent));
      if (!start) return;
      mo.disconnect();
      try { putIn(arriving, docs); } catch (e) { console.error(e); }
    });
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  } else if (arriving.length) {
    const held = [];
    document.addEventListener = function (type, fn, opt) {
      if (type === 'DOMContentLoaded') { held.push(fn); return; }
      return EventTarget.prototype.addEventListener.call(this, type, fn, opt);
    };
    EventTarget.prototype.addEventListener.call(document, 'DOMContentLoaded', () => {
      bringIn(arriving).catch(e => console.error(e)).then(() => {
        delete document.addEventListener;
        const ev = new Event('DOMContentLoaded');
        held.forEach(fn => { try { typeof fn === 'function' ? fn.call(document, ev) : fn.handleEvent(ev); } catch (e) { console.error(e); } });
      });
    });
  }

  /* ================= WATCH MODE (teacher) ================= */
  if (WATCH) {
    // answers come from teacher.html through sessionStorage (shared by the page and its frame)
    const name = params.get('name') || WATCH;
    let shown = null;                   // the answers currently on screen (to work out what changed)
    Storage.prototype.getItem = function (k) {
      if (this === store && IS_ANSWERS(k)) {
        const v = sessionStorage.getItem('watch-' + WATCH + '-' + k);
        if (shown === null) { try { shown = JSON.parse(v || '{}') || {}; } catch (e) { shown = {}; } }
        return v;
      }
      if (this === store && k === NAME_KEY) return name;
      if (this === store && k === 'studentNameEntered') return '1';
      return rawGet.call(this, k);
    };
    Storage.prototype.setItem = function (k, v) {
      if (this === store && (IS_ANSWERS(k) || k.startsWith('part-') || k === NAME_KEY || k === 'studentNameEntered')) return;   // read-only: keep the teacher's own saves clean
      return rawSet.call(this, k, v);
    };
    Storage.prototype.removeItem = function (k) { if (this === store && IS_ANSWERS(k)) return; return rawRemove.call(this, k); };
    // no pop-ups in the teacher's view; "Are you sure you want to clear…?" is always answered "no"
    window.alert = () => {}; window.confirm = () => false; window.prompt = () => null;
    const teacher = () => { try { return window.parent && window.parent.__teacher; } catch (e) { return null; } };

    // "Show right / wrong": use the page's own checking — checkAll() where the site has it,
    // otherwise press every visible Check / ✓ / "Show my score" button (never Clear, Reset or Send)
    function showRightWrong() {
      if (typeof checkAll === 'function') { checkAll(); return; }
      document.querySelectorAll('button').forEach(b => {
        const t = b.textContent.trim();
        if (b.offsetParent === null || b.closest('.watch-tools')) return;
        if (/^check\b/i.test(t) || t === '✓' || /^show my score/i.test(t)) { try { b.click(); } catch (e) {} }
      });
    }

    const ANSWERABLE = 'input:not([type=hidden]):not([type=checkbox]), textarea, select, .mc-options, .choice-group, .word-choice, .match-grid, [id^="ex-match"]';
    const TASKS = '.card, .exercise, .quiz, .section';
    function keysIn(box) {             // every name the page may have saved this task's answers under
      const keys = new Set();
      box.querySelectorAll('[id]').forEach(e => { keys.add(e.id); keys.add('match-' + e.id); });
      if (box.id) { keys.add(box.id); keys.add('match-' + box.id); }
      box.querySelectorAll('[data-key]').forEach(e => keys.add(e.dataset.key));
      box.querySelectorAll('input[type=radio][name]').forEach(e => keys.add('mc-' + e.name));
      box.querySelectorAll('[data-match-id]').forEach(e => keys.add('match_' + e.dataset.matchId));
      return [...keys];
    }

    // tasks without a field of their own (matching, underlining, word order, sorting …): draw the saved state
    // on the open page. true = done, false = this one needs a reload, undefined = not one of these tasks
    function applyTask(k, v) {
      const on = (el, cls, yes) => el.classList.toggle(cls, yes);
      let m = /^match-(.+)$/.exec(k), box = m && document.getElementById(m[1]);
      if (box && box.querySelector('.match-item[data-pair]')) {
        const pairs = new Set((Array.isArray(v) ? v : []).map(String));
        box.querySelectorAll('.match-item').forEach(i => { const yes = pairs.has(i.dataset.pair); on(i, 'matched', yes); on(i, 'locked', yes); i.classList.remove('selected', 'shake'); });
        const right = box.querySelector('.match-col[data-side="right"]');
        if (right && box._origRight) box._origRight.forEach(i => right.appendChild(i));
        if (typeof alignMatches === 'function') alignMatches(box);       // pairs side by side, where the site does that
        const grid = box.querySelector('.match-grid[data-align]');       // Polina, lessons 5 and 6: the same, another way
        if (grid && right && typeof alignPair === 'function') {
          [...right.children].sort((x, y) => x.dataset.orig - y.dataset.orig).forEach(i => right.appendChild(i));
          pairs.forEach(p => { const l = grid.querySelector('.match-col[data-side="left"] .match-item[data-pair="' + cssId(p) + '"]'), r = right.querySelector('.match-item[data-pair="' + cssId(p) + '"]'); if (l && r) alignPair(l, r); });
        }
        return true;
      }
      m = /^match_(.+)$/.exec(k); box = m && document.querySelector('.match-grid[data-match-id="' + cssId(m[1]) + '"]');
      if (box) {                                                         // Ksyusha: a pair moves to the list above the columns
        const wrap = box.parentElement, has = p => wrap.querySelector('.match-pair[data-match="' + cssId(p) + '"]') && !box.querySelector('.match-item[data-match="' + cssId(p) + '"]');
        const list = (Array.isArray(v) ? v : []).map(String), list0 = ((shown || {})[k] || []).map(String);
        if (list0.some(p => !list.includes(p)) || box.querySelector('.match-item.selected')) return false;
        return list.every(p => { if (!has(p)) box.querySelectorAll('.match-item[data-match="' + cssId(p) + '"]').forEach(i => i.click()); return has(p); });
      }
      m = /^tap-(.+)-(\d+)$/.exec(k); box = m && document.getElementById(m[1]);
      const tap = box && box.querySelectorAll('.tap')[+m[2]];
      if (tap) { on(tap, 'ul', !!v); tap.classList.remove('correct', 'wrong'); return true; }
      m = /^cross-.+-(\d+)-(\d+)$/.exec(k);
      const word = m && document.querySelectorAll('.word-row')[+m[1]] && document.querySelectorAll('.word-row')[+m[1]].querySelectorAll('.key')[+m[2]];
      if (word) { on(word, 'crossed', !!v); return true; }
      m = /^(.+)-cells$/.exec(k); box = m && document.getElementById(m[1]);
      if (box && box.matches('.ws-grid[data-rows]')) {
        const set = new Set(String(v == null ? '' : v).split(','));
        [...box.children].forEach((b, i) => on(b, 'on', set.has(String(i)))); return true;
      }
      box = document.getElementById(k);
      if (!box) return undefined;
      if (box.matches('.rate')) { box.querySelectorAll('.rate-btn').forEach(b => on(b, 'selected', b.dataset.v === String(v))); return true; }
      if (box.matches('.wo-q') && box._start) {
        const order = v ? String(v).split(',') : box._start.map((t, i) => i);
        order.forEach(i => box._start[i] && box.appendChild(box._start[i])); box.classList.remove('correct', 'wrong'); return true;
      }
      const card = box.matches('.sc-bank') && box.closest('.card');
      if (card && card._tiles) {
        card._tiles.forEach((t, i) => {
          const col = v && v[i] != null && card.querySelector('.sc-col[data-col="' + cssId(v[i]) + '"] .sc-drop'), to = col || box;
          if (t.parentElement !== to) to.appendChild(t);
          t.classList.remove('correct', 'wrong');
        });
        return true;
      }
      return undefined;
    }

    // set one saved answer on the page the way the site itself restores it; false = unknown kind of answer
    function applyKey(k, v) {
      const val = v == null ? '' : v;
      if (k === 'activeTab' || k.startsWith('chk-')) return true;   // only which tab is open / that Check was pressed: nothing to show
      const task = applyTask(k, v);
      if (task !== undefined) return task;
      const fire = el => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
      const el = document.getElementById(k);
      if (el) {
        if (el.matches('input[type=checkbox]')) { el.checked = !!v; return true; }
        if (el.matches('input[type=radio]')) return false;
        if (el.matches('input, textarea, select')) {
          el.value = val;
          el.classList.remove('correct', 'wrong', 'is-right', 'is-wrong');
          if (el.classList.contains('xw-blank')) { const g = el.closest('.xw-grid'); if (g) g.dispatchEvent(new Event('input', { bubbles: true })); }
          else fire(el);                  // word counters, word boxes etc. update themselves
          return true;
        }
        if (el.classList.contains('word-choice')) {
          el.querySelectorAll('.word-choice-btn').forEach(b => { b.classList.toggle('selected', (b.dataset.val ?? b.dataset.value ?? b.textContent.trim()) === val); b.classList.remove('correct', 'wrong'); });
          return true;
        }
        if (el.classList.contains('choice-group')) {
          el.querySelectorAll('.choice-btn').forEach(b => { b.classList.toggle('selected', b.dataset.value === val); b.classList.remove('is-right', 'is-wrong'); });
          return true;
        }
        return false;
      }
      if (k.startsWith('st-') && document.getElementById(k.slice(3))) {   // Polina: stressed syllable picked by number
        document.getElementById(k.slice(3)).querySelectorAll('.syl').forEach((x, i) => { x.classList.toggle('picked', i === v); x.classList.remove('ok', 'no'); });
        return true;
      }
      if (k.startsWith('mc-')) {
        const radios = document.querySelectorAll('input[name="' + cssId(k.slice(3)) + '"]');
        if (!radios.length) return false;
        radios.forEach(r => { r.checked = r.value === val; const l = r.closest('.mc-option'); if (l) { l.classList.toggle('selected', r.value === val); l.classList.remove('correct', 'wrong'); } });
        return true;
      }
      const dk = document.querySelector('[data-key="' + cssId(k) + '"]');
      if (dk && dk.matches('input, textarea, select')) { dk.value = val; fire(dk); return true; }
      return false;
    }

    let latest = [];
    window.__watch = {
      // new answers from the student → change only what changed, without reloading; false = please reload
      apply(json) {
        let next; try { next = JSON.parse(json || '{}') || {}; } catch (e) { return false; }
        const prev = shown || {};
        const diff = [...new Set([...Object.keys(prev), ...Object.keys(next)])].filter(k => JSON.stringify(prev[k]) !== JSON.stringify(next[k]));
        for (const k of diff) if (!applyKey(k, next[k])) return false;
        shown = next;
        try { if (typeof data === 'object' && data) { Object.keys(data).forEach(k => delete data[k]); Object.assign(data, next); } } catch (e) {}   // the page's own copy
        try { if (typeof updateScoreBar === 'function') updateScoreBar(); } catch (e) {}
        if (params.get('check') === '1') showRightWrong();
        return true;
      },
      ready: false,
      highlight(keys) {                 // outline the field(s) the student changed last
        document.querySelectorAll('.w-latest').forEach(e => e.classList.remove('w-latest'));
        latest = (keys || []).map(findAnchor).map(visual).filter(Boolean);
        latest.forEach(e => e.classList.add('w-latest'));
        return latest.length;
      },
      scrollToLatest() { if (latest[0]) latest[0].scrollIntoView({ behavior: 'smooth', block: 'center' }); },
      setNotes(notes) { drawNotes(notes); },
      setExtras(map) { applyExtras(map); },
      setMoved(map) { applyMoves(map); },
      setHwCards(map) { applyHwCards(map); },
      stats
    };

    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.classList.add('watching');
      window.toast = () => {};
      addCss(NOTE_CSS +
        '.watch-bar{position:sticky;top:0;z-index:9999;padding:7px 16px;background:#F2A3C2;color:#1E2C4D;border-bottom:2px solid #1E2C4D;font:700 14px/1.3 system-ui,sans-serif;text-align:center;letter-spacing:.02em}' +
        'html.watching .rec,html.watching .dict-fab{display:none}' +
        '.w-latest{box-shadow:0 0 0 4px #FFB547,0 0 18px 6px rgba(255,181,71,.55)!important;border-radius:8px;animation:wLatest 1.2s ease-in-out 3}' +
        '@keyframes wLatest{50%{box-shadow:0 0 0 7px #FFB547,0 0 26px 10px rgba(255,181,71,.35)}}' +
        '.w-pen{position:absolute;z-index:9998;display:none;border:0;border-radius:99px;padding:5px 11px;background:#2D5DA8;color:#fff;font:700 13px/1 system-ui;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.25)}' +
        '.w-pen:hover{background:#D9628F}' +
        '.w-task{position:relative}' +
        '.w-reset{position:absolute;top:8px;right:8px;z-index:20;border:1px solid #E5D9D3;border-radius:99px;padding:4px 10px;background:#fff;color:#8A3B2A;font:700 12px/1 system-ui;cursor:pointer;opacity:0;transition:opacity .15s}' +
        '.w-task:hover>.w-reset{opacity:1}');
      const bar = document.createElement('div');
      bar.className = 'watch-bar watch-tools';
      bar.textContent = '👀 ' + name + '’s answers — read-only · point at an answer and click ✎ to mark or comment';
      const fcSel = document.createElement('select');          // 🃏 set a flashcard deck as homework on this page
      fcSel.className = 'fc-hw-sel';
      fcSel.innerHTML = '<option value="">🃏 Flashcards for homework…</option>';
      fcSel.addEventListener('change', () => {
        const id = fcSel.value; fcSel.value = '';
        const t = teacher(); if (!id) return;
        if (t && t.setHwCards) t.setHwCards(id, !hwCards[id]); else fcSel.options[0].textContent = '⟳ Reload the teacher page first';
      });
      bar.appendChild(fcSel);
      document.body.prepend(bar);
      hwSelect();

      // ✎ button: appears on the answer under the mouse
      const pen = document.createElement('button');
      pen.className = 'w-pen watch-tools'; pen.type = 'button'; pen.textContent = '✎ Mark / comment';
      document.body.appendChild(pen);
      let target = null;
      document.addEventListener('mouseover', e => {
        if (e.target === pen) return;
        const el = e.target.closest && e.target.closest(ANSWERABLE);
        if (!el || el.closest('.watch-tools')) return;
        target = visual(el);
        const r = target.getBoundingClientRect();
        pen.style.left = (r.right + scrollX - 4) + 'px'; pen.style.top = (r.top + scrollY - 14) + 'px'; pen.style.display = 'block';
      });
      pen.addEventListener('click', () => {
        const t = teacher(); if (!t || !target) return;
        const anchor = anchorOf(target);
        if (!anchor) return;
        const label = (target.value || target.textContent || '').trim().slice(0, 140);
        t.annotate(anchor, label);
      });

      // Open / Hide switch on every extra block (not on its tab button or chip: those follow the block)
      document.querySelectorAll('[data-extra]:not(.part-tab):not(a)').forEach(box => {
        const bar = document.createElement('div');
        bar.className = 'extra-toggle watch-tools';
        bar.dataset.for = box.dataset.extra;
        bar.innerHTML = '<span></span><button type="button"></button>';
        bar.querySelector('button').addEventListener('click', () => {
          const t = teacher(); if (t && t.setExtra) t.setExtra(box.dataset.extra, !box.classList.contains('unlocked')); else bar.querySelector('button').textContent = '⟳ Reload the teacher page first';
        });
        (box.classList.contains('lesson-part') ? box.querySelector('.wrap:not(nav .wrap)') || box : box).prepend(bar);
      });
      applyExtras({});

      // 📚 Move to homework / ↩ Back to the lesson on every task (not on tasks that are homework already)
      taskKeys();
      const hwHome = homeworkBox(false);
      const lessons = (() => { try { return teacher().lessons() || []; } catch (e) { return []; } })();
      document.querySelectorAll('[data-task]').forEach(el => {
        el.classList.add('w-movable');
        const bar = document.createElement('div');
        bar.className = 'move-bar watch-tools';
        if (!(hwHome && hwHome.root.contains(el)) && !el.classList.contains('sent-away')) {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'move-btn watch-tools'; b.textContent = '📚 Move to homework';
          b.addEventListener('click', () => { const t = teacher(); if (t && t.moveTask) t.moveTask(el.dataset.task, !el.dataset.moved); else b.textContent = '⟳ Reload the teacher page first'; });
          bar.appendChild(b);
        }
        if (SEND_MODE && lessons.length && !el.classList.contains('sent-away')) {   // ➡ to another lesson
          const sel = document.createElement('select');
          sel.className = 'send-sel';
          sel.innerHTML = '<option value="">➡ To another lesson…</option>' + lessons.map(l => '<option value="' + esc(l.page) + '">' + esc(lessonName(l.title, l.page)) + '</option>').join('');
          sel.addEventListener('change', () => { const t = teacher(); if (sel.value && t && t.sendTask) t.sendTask(el.dataset.task, sel.value); });
          bar.appendChild(sel);
        }
        if (bar.children.length) el.prepend(bar);
        if (el.classList.contains('sent-away')) {          // sent away: say where, and offer to bring it back
          const to = lessons.find(l => l.page === el.dataset.sentTo);
          const sb = document.createElement('div');
          sb.className = 'sent-bar watch-tools';
          sb.innerHTML = '<span>➡ Moved to ' + esc(to ? lessonName(to.title, to.page) : el.dataset.sentTo) + ' · hidden here</span><button type="button">↩ Bring back</button>';
          sb.querySelector('button').addEventListener('click', () => { const t = teacher(); if (t && t.sendTask) t.sendTask(el.dataset.task, null); });
          el.prepend(sb);
        }
      });
      document.querySelectorAll('.sent-here').forEach(el => {   // came from another lesson: send it back from here
        const sb = document.createElement('div');
        sb.className = 'sent-bar watch-tools';
        const from = lessons.find(l => l.page === el.dataset.sentFrom);
        sb.innerHTML = '<span>↪ Moved here from ' + esc(from ? lessonName(from.title, from.page) : el.dataset.sentFrom) + '</span><button type="button">↩ Send back</button>';
        sb.querySelector('button').addEventListener('click', () => { const t = teacher(); if (t && t.sendTask) t.sendTask(el.dataset.sentTask, null, el.dataset.sentFrom); });
        el.prepend(sb);
      });
      applyMoves({});

      // "↺ Reset task" on every task box that holds answers
      document.querySelectorAll(TASKS).forEach(box => {
        if (!box.querySelector(ANSWERABLE) || box.querySelector(TASKS)) return;   // innermost boxes only
        box.classList.add('w-task');
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'w-reset watch-tools'; b.textContent = '↺ Reset task';
        b.addEventListener('click', () => {
          const t = teacher(); if (!t) return;
          const title = (box.querySelector('h2,h3,.instructions') || {}).textContent || '';
          t.resetTask(keysIn(box), title.trim().slice(0, 80));
        });
        box.prepend(b);
      });

      if (params.get('check') === '1') setTimeout(showRightWrong, 200);
      setTimeout(() => { window.__watch.ready = true; }, params.get('check') === '1' ? 350 : 120);
    });
    return;
  }

  /* ================= NORMAL MODE (student) ================= */
  // remember when this device last changed the answers, so two devices don't overwrite each other
  let KEY = null, changed = new Set();
  const metaKey = () => 'sync-at-' + KEY;
  function noteChange(oldJson, newJson) {
    let a = {}, b = {};
    try { a = JSON.parse(oldJson || '{}') || {}; } catch (e) {}
    try { b = JSON.parse(newJson || '{}') || {}; } catch (e) {}
    new Set([...Object.keys(a), ...Object.keys(b)]).forEach(x => { if (JSON.stringify(a[x]) !== JSON.stringify(b[x])) changed.add(x); });
  }
  Storage.prototype.setItem = function (k, v) {
    const old = this === store && IS_ANSWERS(k) ? rawGet.call(this, k) : null;
    const old2 = this === store && isFc(k) ? rawGet.call(this, k) : null;
    const r = rawSet.call(this, k, v);
    if (this === store && IS_ANSWERS(k)) { KEY = k; noteChange(old, v); set(metaKey(), String(Date.now())); queueUpload(); }
    else if (this === store && isFc(k) && fcCore(rawGet.call(this, k)) !== fcCore(old2)) { set(fcMeta(k), String(Date.now())); queueFc(k); }
    return r;
  };
  Storage.prototype.removeItem = function (k) {             // "clear my answers" buttons
    const old = this === store && IS_ANSWERS(k) ? rawGet.call(this, k) : null;
    const r = rawRemove.call(this, k);
    if (this === store && IS_ANSWERS(k)) { KEY = k; noteChange(old, '{}'); set(metaKey(), String(Date.now())); queueUpload(); }
    return r;
  };

  // flashcard progress (flashcards.js saves it as "fc-<deck>") → students/<id>/flashcards/<deck> for the teacher's dashboard
  const isFc = k => /^fc-[a-z0-9-]+$/i.test(k), fcMeta = k => 'sync-at-' + k, fcTimers = {};
  function fcCore(json) {               // only what the teacher sees: known / still learning, Learn stages, best Match time
    let st = {}; try { st = JSON.parse(json || '{}') || {}; } catch (e) {}
    return JSON.stringify({ known: st.known || {}, stage: st.stage || {}, best: st.best || null });
  }
  function queueFc(k) { clearTimeout(fcTimers[k]); fcTimers[k] = setTimeout(() => uploadFc(k), 800); }
  function uploadFc(k) {
    if (!fb) return;                    // not connected yet: start() uploads later
    fb.db.set(fb.db.ref(fb.d, `students/${STUDENT}/flashcards/${k.slice(3)}`),
      { json: fcCore(get(k)), at: +get(fcMeta(k)) || Date.now(), page: PAGE }).catch(() => {});
  }

  let fb = null, timer = null;
  function queueUpload() { clearTimeout(timer); timer = setTimeout(upload, 500); }
  function upload() {
    if (!fb || !KEY) return;                            // not connected yet: start() uploads later
    const json = get(KEY) || '{}';
    const at = +get(metaKey()) || Date.now();
    const rec = { json, key: KEY, at, path: location.pathname, title: document.title, dev: fb.uid, stats: stats() };
    if (changed.size) rec.changed = [...changed].slice(-5);
    changed = new Set();
    fb.db.set(fb.db.ref(fb.d, `students/${STUDENT}/pages/${PAGE}`), rec).catch(() => {});
  }

  let part = '';
  function presence(online) {
    if (!fb) return;
    fb.db.set(fb.db.ref(fb.d, `students/${STUDENT}/presence`),
      { page: PAGE, path: location.pathname, title: document.title, part, online, at: Date.now() }).catch(() => {});
  }
  document.addEventListener('DOMContentLoaded', () => {
    addCss(NOTE_CSS);
    if (typeof window.showPart === 'function') {        // tell the teacher which tab is open
      const orig = window.showPart;
      window.showPart = function (id) { orig(id); part = id; presence(true); };
      const open = document.querySelector('.lesson-part.active');
      if (open) part = open.id;
    }
    const y = sessionStorage.getItem('sync-scroll-' + PAGE);   // after a reload caused by the teacher / another device
    if (y) { sessionStorage.removeItem('sync-scroll-' + PAGE); setTimeout(() => scrollTo(0, +y), 50); }
  });
  document.addEventListener('visibilitychange', () => presence(document.visibilityState === 'visible'));

  // extras: last known state from this device first (works offline / on a local copy), then live from Firebase
  const EXTRAS_KEY = 'extras-' + PAGE;
  let extras = {}; try { extras = JSON.parse(get(EXTRAS_KEY) || '{}') || {}; } catch (e) {}
  whenReady(() => applyExtras(extras));
  const MOVED_KEY = 'moved-' + PAGE;
  let moved = {}; try { moved = JSON.parse(get(MOVED_KEY) || '{}') || {}; } catch (e) {}
  whenReady(() => applyMoves(moved));
  function movedChanged(map) {
    map = map || {};
    const fresh = Object.keys(map).filter(k => !moved[k]);
    moved = map; set(MOVED_KEY, JSON.stringify(map));
    whenReady(() => {
      applyMoves(map);
      if (fresh.length && typeof toast === 'function') toast('📚 New homework task!');
    });
  }
  const HWCARDS_KEY = 'hwcards-' + PAGE;
  let hwStart = {}; try { hwStart = JSON.parse(get(HWCARDS_KEY) || '{}') || {}; } catch (e) {}
  whenReady(() => applyHwCards(hwStart));
  addEventListener('pageshow', e => { if (e.persisted) applyHwCards(hwCards); });   // back from the flashcards: fresh progress
  function hwCardsChanged(map) {
    map = map || {};
    const fresh = Object.keys(map).filter(k => !hwCards[k]);
    set(HWCARDS_KEY, JSON.stringify(map));
    whenReady(() => {
      applyHwCards(map);
      if (fresh.length && typeof toast === 'function') toast('🃏 New flashcards for homework!');
    });
  }
  function extrasChanged(map) {
    map = map || {};
    const fresh = Object.keys(map).filter(k => !extras[k]);
    extras = map; set(EXTRAS_KEY, JSON.stringify(map));
    whenReady(() => {
      applyExtras(map);
      const el = fresh.length && document.querySelector('[data-extra="' + cssId(fresh[0]) + '"]:not(.part-tab):not(a)');
      const h = el && el.querySelector('h2, h3');
      if (el && typeof toast === 'function') toast('🔓 New task: ' + (h ? h.textContent.trim() : 'open!'));
    });
  }

  // before the first save on this device: find this page's answers key among the saved ones
  function guessKey() {
    for (let i = 0; i < store.length; i++) { const k = store.key(i); if (IS_ANSWERS(k) && k.includes(PAGE)) return k; }
    return null;
  }

  async function start() {
    if (location.hostname !== 'khurodza.github.io') return;   // local copy / preview: don't write to the students' live data
    const [app, auth, db] = await Promise.all([
      import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-database.js')]);
    const a = app.initializeApp(FIREBASE);
    const au = auth.getAuth(a);
    await au.authStateReady();
    if (au.currentUser && !au.currentUser.isAnonymous) return;   // the teacher is signed in here: don't sync her test answers
    if (!au.currentUser) await auth.signInAnonymously(au);
    const d = db.getDatabase(a), uid = au.currentUser.uid;
    fb = { db, d, uid };

    await db.set(db.ref(d, `devices/${uid}`), STUDENT);           // this device belongs to this student

    // "Start fresh" by the teacher: answers saved on this device before that moment are not counted again
    const resetAt = +((await db.get(db.ref(d, `students/${STUDENT}/resetAt`))).val() || 0);

    // answers changed somewhere else (another device, or a reset by the teacher) → use them
    let first = true;
    db.onValue(db.ref(d, `students/${STUDENT}/pages/${PAGE}`), snap => {
      const remote = snap.val();
      KEY = KEY || (remote && remote.key) || guessKey();
      const localAt = KEY ? (+get(metaKey()) || 0) : 0, local = KEY ? get(KEY) : null;
      if (KEY && remote && remote.dev !== uid && remote.at > localAt && remote.json !== local) {
        set(KEY, remote.json); set(metaKey(), String(remote.at));
        sessionStorage.setItem('sync-scroll-' + PAGE, String(scrollY));
        location.reload();
        return;
      }
      if (first && KEY && local && localAt > resetAt && (!remote || localAt > remote.at)) upload();   // changes made offline, or before syncing existed
      else if (first && KEY && remote && !remote.stats) setTimeout(upload, 800); // older record: add the progress count
      first = false;
    });

    // flashcard progress saved on this device that the teacher hasn't got yet (or older there)
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (!isFc(k)) continue;
      db.get(db.ref(d, `students/${STUDENT}/flashcards/${k.slice(3)}`)).then(s => {
        const r = s.val(), localAt = +get(fcMeta(k)) || 0;
        if (!r || localAt > (r.at || 0)) { if (!localAt) set(fcMeta(k), String(Date.now())); uploadFc(k); }
      }).catch(() => {});
    }

    db.onValue(db.ref(d, `students/${STUDENT}/extras/${PAGE}`), snap => extrasChanged(snap.val()));
    // tasks sent between lessons: if this page gains or loses one, reload with the new list
    db.onValue(db.ref(d, `students/${STUDENT}/sent`), snap => {
      const map = snap.val() || {}, changedHere = sentSig(map) !== sentSig(sentMap);
      set(SENT_CACHE, JSON.stringify(map));
      if (changedHere) { sentMap = map; sessionStorage.setItem('sync-scroll-' + PAGE, String(scrollY)); location.reload(); }
    });
    db.onValue(db.ref(d, `students/${STUDENT}/moved/${PAGE}`), snap => movedChanged(snap.val()));
    db.onValue(db.ref(d, `students/${STUDENT}/hwcards/${PAGE}`), snap => hwCardsChanged(snap.val()));

    // the teacher's marks and comments for this page
    db.onValue(db.ref(d, `students/${STUDENT}/notes/${PAGE}`), snap => {
      const notes = snap.val();
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => drawNotes(notes));
      else drawNotes(notes);
    });

    // active time for the teacher's dashboard: 15-second steps while the page is visible and the student
    // tapped, typed or scrolled in the last minute (or audio/video is playing) → students/<id>/time/<YYYY-MM-DD> (seconds)
    let lastAct = Date.now(), pend = 0;
    ['pointerdown', 'keydown', 'scroll', 'touchstart', 'input'].forEach(ev => addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true, capture: true }));
    const dayK = () => { const t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
    const flushTime = () => { if (!pend) return; const sec = pend; pend = 0;
      db.set(db.ref(d, `students/${STUDENT}/time/${dayK()}`), db.increment(sec)).catch(() => { pend += sec; }); };
    setInterval(() => {
      const playing = [...document.querySelectorAll('audio,video')].some(m => !m.paused);
      if (document.visibilityState === 'visible' && (playing || Date.now() - lastAct < 60000)) pend += 15;
      if (pend >= 60) flushTime();
    }, 15000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushTime(); });
    addEventListener('pagehide', flushTime);

    const pres = db.ref(d, `students/${STUDENT}/presence`);
    db.onDisconnect(pres).update({ online: false, at: db.serverTimestamp() });
    presence(document.visibilityState === 'visible');
  }
  start().catch(e => console.warn('sync off:', e && e.message));
})();
