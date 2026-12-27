/* ============================================================
   New Year detective lesson: snow, story path, case file, tasks.
   Order on the page: sync.js, lessons.js, newyear-art.js, newyear.js,
   then the page's own NY.start({ … }) with the story.

   Each scene is a .lesson-part, so the teacher's live view, "Follow"
   and saved answers work like on every other lesson page. Choices are
   ordinary .word-choice spans, typed answers ordinary .blank inputs,
   pairs an ordinary ex-match box, so they count in the progress bar.

   ?teacher  shows the teacher notes and opens every scene
   ?snow=off starts without snow
   ============================================================ */
const NY = (() => {
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const A = NYArt;
  const Q = new URLSearchParams(location.search);
  const TEACHER = Q.has('teacher') || Q.has('watch');       // only then the notes are put into the page at all
  const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SOUND = new URL('../lessons/audio/newyear/', document.currentScript.src).href;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const mixed = a => { let r = shuffle(a), n = 0; while (a.length > 1 && r.join('|') === a.join('|') && n++ < 20) r = shuffle(a); return r; };
  const ru = (t, tag) => t ? `<${tag || 'p'} class="ny-ru" lang="ru">${t}</${tag || 'p'}>` : '';
  let S = null, scenes = [];

  /* ---------------- dates: one setting (day: 'YYYY-MM-DD'), everything else follows ---------------- */
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  let DAY = new Date();
  const day = (shift, form) => {
    const d = new Date(DAY); d.setDate(d.getDate() + shift);
    const p = n => String(n).padStart(2, '0');
    return form === 'dots' ? `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}` : form === 'cam' ? `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}` : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  };

  /* ---------------- sound: only after a tap ---------------- */
  const clips = new Map();                                   // file name → { who, t }
  const fileOf = (who, t) => who + '-' + t.toLowerCase().replace(/<[^>]+>/g, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 52).replace(/-+$/, '');
  const reg = (who, t) => { const f = fileOf(who, t); clips.set(f, { who, t }); return f; };
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9Z"/><path d="M16 8.500a5 5 0 0 1 0 7M18.500 6a8.500 8.500 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/></svg>';
  const say = (who, t) => `<button type="button" class="ny-say" data-clip="${reg(who, t)}" aria-label="Listen">${ICON}</button>`;
  let voice = null, voiceBtn = null;
  function hush() { if (voice) voice.pause(); if (voiceBtn) voiceBtn.classList.remove('on'); voice = voiceBtn = null; }
  function play(file, btn) {
    const same = btn && btn === voiceBtn; hush(); if (same) return;
    voice = new Audio(SOUND + file + '.m4a'); voiceBtn = btn || null;
    if (btn) btn.classList.add('on');
    voice.onended = hush;
    voice.play().catch(() => { hush(); });
  }
  document.addEventListener('click', e => { const b = e.target.closest('.ny-say'); if (b) { e.stopPropagation(); play(b.dataset.clip, b); } });
  let ac = null;
  function tone(notes, type, vol) {
    if (Q.has('watch')) return;                              // quiet in the teacher's live view
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      notes.forEach(([f, at, len]) => {
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
        o.type = type || 'sine'; o.frequency.value = f; o.connect(g); g.connect(ac.destination);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || .05, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len);
        o.start(t); o.stop(t + len);
      });
    } catch (e) {}
  }
  const no = () => tone([[150, 0, .18]], 'triangle', .07), key = () => tone([[620, 0, .06]], 'sine', .03), solved = () => tone([[392, 0, .5], [587, .16, .8]]);
  const shake = e => { e.classList.remove('ny-shake'); void e.offsetWidth; e.classList.add('ny-shake'); };

  /* ---------------- snow + fireworks: one canvas behind the text ---------------- */
  const sky = (() => {
    let cv, cx, w, h, flakes = [], sparks = [], raf = 0, last = 0, on = true, until = 0, shot = 0, dot;
    const make = any => { const z = Math.random(); return { x: Math.random() * w, y: any ? Math.random() * h : -8, z, r: .7 + z * z * 2.3, v: 14 + z * 34, a: Math.random() * 6.28, s: .25 + Math.random() * .5, o: .18 + z * .5 }; };
    function size() {
      const d = Math.min(devicePixelRatio || 1, 1.5); w = innerWidth; h = innerHeight; cv.width = w * d; cv.height = h * d; cx.setTransform(d, 0, 0, d, 0, 0);
      flakes = Array.from({ length: Math.min(230, Math.round(w * h / 6200)) }, () => make(true)); if (CALM) draw(0);
    }
    function draw(dt) {
      cx.clearRect(0, 0, w, h);
      if (on) flakes.forEach((f, i) => {
        f.a += f.s * dt; f.y += f.v * dt; f.x += (Math.sin(f.a) * 9 * f.z + 5) * dt;
        if (f.y > h + 8) flakes[i] = make(false); if (f.x > w + 8) f.x = -6;
        const R = f.r * 2.1; cx.globalAlpha = f.o; cx.drawImage(dot, f.x - R, f.y - R, R * 2, R * 2);
      });
      sparks = sparks.filter(p => (p.t -= dt) > 0);
      sparks.forEach(p => {
        p.vy += 52 * dt; p.vx *= .982; p.vy *= .982; const ox = p.x, oy = p.y; p.x += p.vx * dt; p.y += p.vy * dt;
        cx.globalAlpha = Math.min(1, p.t * .9); cx.strokeStyle = p.c; cx.lineWidth = 1.8; cx.beginPath(); cx.moveTo(ox - p.vx * .035, oy - p.vy * .035); cx.lineTo(p.x, p.y); cx.stroke();
      });
      cx.globalAlpha = 1;
    }
    function boom(x, y) {
      const c = ['#FFE03A', '#FFB35C', '#FFFFFF', '#9CC2FF'][Math.random() * 4 | 0], k = .7 + Math.random() * .7;
      for (let i = 0; i < 80; i++) { const a = Math.random() * 6.28, v = (60 + Math.random() * 190) * k; sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: .9 + Math.random() * 1.1, c }); }
    }
    function loop(now) {
      const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
      if (now < until && now > shot) { boom(w * (.1 + Math.random() * .8), h * (.1 + Math.random() * .42)); shot = now + 380 + Math.random() * 420; }
      draw(dt);
      if (now > until && !sparks.length) cv.classList.remove('front');
      raf = (on || now < until || sparks.length) && !document.hidden ? requestAnimationFrame(loop) : 0;
    }
    const wake = () => { if (!raf && !CALM) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    return {
      init() {
        dot = document.createElement('canvas'); dot.width = dot.height = 32; const c = dot.getContext('2d'), g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
        g.addColorStop(0, 'rgba(235,242,255,1)'); g.addColorStop(.35, 'rgba(225,235,255,.75)'); g.addColorStop(1, 'rgba(215,228,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 32, 32);
        cv = document.createElement('canvas'); cv.id = 'ny-snow'; cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(cv); cx = cv.getContext('2d');
        on = Q.get('snow') !== 'off' && localStorage.getItem('ny-snow') !== 'off';
        size(); addEventListener('resize', size); document.addEventListener('visibilitychange', wake); wake();
      },
      toggle() { on = !on; localStorage.setItem('ny-snow', on ? 'on' : 'off'); if (CALM) draw(0); wake(); return on; },
      get on() { return on; },
      fireworks(sec) { if (CALM) return; until = performance.now() + sec * 1000; shot = 0; cv.classList.add('front'); wake(); }
    };
  })();

  /* ---------------- saving ---------------- */
  const doneKey = k => 'ny-done-' + k;
  const isDone = k => !!data[doneKey(k)];
  const sceneDone = s => s.keys.length > 0 && s.keys.every(isDone);
  const passed = s => sceneDone(s) || !!data['ny-skip-' + s.id];
  const open = s => { const i = scenes.indexOf(s); return TEACHER || i === 0 || passed(s) || passed(scenes[i - 1]); };
  function finish(k) {
    if (isDone(k)) return;
    const had = found().map(e => e.id);
    save({ [doneKey(k)]: 1 });
    refresh();
    const s = scenes.find(x => x.keys.includes(k)), fresh = found().filter(e => !had.includes(e.id));
    if (fresh.length) { toast('Added to the case file: ' + fresh.map(e => e.name).join(', ')); flash(fresh); }
    if (s && sceneDone(s)) { solved(); if (s.clue) setTimeout(() => { const c = $('#' + s.id + ' .ny-clue'); if (c) c.scrollIntoView({ behavior: CALM ? 'auto' : 'smooth', block: 'nearest' }); }, 350); }
  }
  /* evidence: at = 's2:1' → found when scene s2 is open and its first task is done */
  function found() {
    return S.evidence.filter(e => { if (TEACHER) return true; const [id, n] = e.at.split(':'), s = scenes.find(x => x.id === id); return open(s) && (passed(s) || s.keys.slice(0, +n || 0).every(isDone)); });
  }
  const evid = id => S.evidence.find(e => e.id === id);

  /* ---------------- text helpers ----------------
     {a|b*|c} = buttons, * = the right one;  [[answer|also ok]] = typed;
     (decorate)[[decorated]] = typed, with the given word on a label above the box */
  function rich(text, k) {
    let n = 0;
    const box = o => { const all = [...new Set(o.split('|').flatMap(x => [x, x.replace(/’/g, "'")]))]; return `<input class="blank ny-in" id="${k}-${++n}" data-answer="${esc(all.join('|'))}" autocomplete="off" autocapitalize="off" spellcheck="false" style="width:${Math.max(6, o.split('|')[0].length + 4)}ch" aria-label="Type the answer">`; };
    return text.replace(/\{([^{}]+)\}/g, (_, o) => {
      const opts = o.split('|'), a = opts.find(x => x.endsWith('*')).slice(0, -1), id = `${k}-${++n}`;
      return `<span class="word-choice ny-wc" id="${id}" data-answer="${esc(a)}">` + opts.map(x => x.replace(/\*$/, '')).map(x => `<button type="button" class="word-choice-btn">${x}</button>`).join('') + '</span>';
    }).replace(/\(([a-z ]+)\)\[\[([^\]]+)\]\]/g, (_, w, o) => `<span class="cue-input"><span class="cue-lab">${w}</span>${box(o)}</span>`)
      .replace(/\[\[([^\]]+)\]\]/g, (_, o) => box(o));
  }
  const tidy = v => v.trim().toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
  function wireRich(el, done) {
    const wcs = $$('.ny-wc', el), ins = $$('.ny-in', el);
    const okIn = i => i.dataset.answer.toLowerCase().split('|').includes(tidy(i.value));
    const hint = (x, on) => { const t = $('.ny-hint', x.closest('.ny-q') || x); if (t) t.hidden = !on; };
    const mark = (w, b) => { w.classList.add('locked'); b.classList.add('selected', 'correct'); hint(w, false); };
    const check = () => { if (wcs.every(w => w.classList.contains('locked')) && ins.every(okIn)) done(); };
    wcs.forEach(w => {
      const saved = data[w.id], hit = $$('.word-choice-btn', w).find(b => b.textContent === saved);
      if (hit && saved === w.dataset.answer) mark(w, hit); else if (hit) hit.classList.add('selected', 'wrong');
      w.addEventListener('click', e => {
        const b = e.target.closest('.word-choice-btn'); if (!b || w.classList.contains('locked')) return;
        $$('.word-choice-btn', w).forEach(x => x.classList.remove('selected', 'wrong'));
        save({ [w.id]: b.textContent });
        if (b.textContent === w.dataset.answer) { mark(w, b); check(); } else { b.classList.add('selected', 'wrong'); no(); shake(b); hint(w, true); }
      });
    });
    ins.forEach(i => {
      const test = end => {
        i.classList.remove('correct', 'wrong'); if (!i.value.trim()) return;
        if (okIn(i)) { i.classList.add('correct'); hint(i, false); check(); } else if (end) { i.classList.add('wrong'); no(); hint(i, true); }
      };
      i.addEventListener('input', () => test(false));
      i.addEventListener('change', () => test(true));
      i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); });
      if (data[i.id]) i.value = data[i.id];
      if (i.value && okIn(i)) i.classList.add('correct');
    });
  }

  /* ============================================================
     TASKS: each returns { html, init(el, done, key), free }
     free = nothing to complete
     ============================================================ */
  const B = {};
  const paper = id => { const e = evid(id); return `<figure class="ny-ev" data-ev="${id}">${e.html()}<figcaption>${e.name}${e.when ? ' · ' + e.when : ''}</figcaption></figure>`; };
  const face = k => A.person(k);

  /* chat on a phone: msgs [{ who, t, ru, ev }], who 'you' = Matvey */
  B.chat = b => ({
    free: true,
    html: `<div class="ny-chat"><div class="ny-chathead">${b.who ? face(b.who) : ''}<div><b>${b.title}</b><small>${b.sub || ''}</small></div></div><div class="ny-msgs">${b.msgs.map((m, i) => m.time ? `<time>${m.time}</time>` : m.ev ? `<div class="ny-msg att">${paper(m.ev)}</div>` : `<div class="ny-msg ${m.who === 'you' ? 'me' : ''}">${b.group && m.who !== 'you' && (b.msgs[i - 1] || {}).who !== m.who ? `<b class="nm">${S.cast[m.who].name}</b>` : ''}<p>${m.t}</p>${ru(m.ru)}${m.who === 'you' ? '' : say(m.who, m.t)}</div>`).join('')}</div></div>`,
    init() {}
  });

  /* what a witness says */
  B.statement = b => ({
    free: true,
    html: `<div class="ny-witness">${face(b.who)}<div class="ny-id"><b>${S.cast[b.who].name}</b><small>${S.cast[b.who].job}</small></div><div class="ny-quote">${b.lines.map(l => `<div>${say(b.who, l.t)}<p>${l.t}</p>${ru(l.ru)}</div>`).join('')}</div></div>`,
    init() {}
  });

  /* evidence shown in the scene */
  B.show = b => ({ free: true, html: `<div class="ny-evs n${b.ids.length}">${b.ids.map(paper).join('')}</div>`, init() {} });

  /* words: tap a card → sound + Russian */
  B.words = b => ({
    // the picture and the word play the sound; the Russian stays behind its own small button (never saved, so it is hidden again next time)
    html: `<div class="ny-words">${b.items.map((x, i) => `<div class="ny-word" data-i="${i}"><button type="button" class="hear">${x.img ? `<img src="images/newyear/words/${x.img}.jpg" alt="" width="640" height="400">` : ''}<b>${x.w}</b><em>${x.d}</em></button><button type="button" class="ny-wru" lang="ru" aria-pressed="false">Перевод</button></div>`).join('')}</div><p class="ny-count"></p>`,
    init(el, done, k) {
      const seen = new Set(isDone(k) ? b.items.map((x, i) => i) : data[k + 'w'] || []), cnt = $('.ny-count', el);
      const paint = () => { $$('.ny-word', el).forEach((c, i) => c.classList.toggle('open', seen.has(i))); cnt.textContent = seen.size < b.items.length ? `${seen.size} of ${b.items.length}` : ''; };
      b.items.forEach(x => reg('word', x.w)); paint();
      $$('.ny-word', el).forEach((c, i) => {
        $('.hear', c).onclick = () => { play(fileOf('word', b.items[i].w)); seen.add(i); save({ [k + 'w']: [...seen] }); paint(); if (seen.size === b.items.length) done(); };
        const r = $('.ny-wru', c); r.onclick = () => { const on = r.getAttribute('aria-pressed') !== 'true'; r.setAttribute('aria-pressed', on); r.textContent = on ? b.items[i].ru : 'Перевод'; };
      });
    }
  });

  /* pairs: the site's own matching (lessons.js), so a found pair stands in one row */
  B.match = (b, k) => {
    const id = 'ex-match-' + k, L = b.pairs.map((p, i) => [p[0], i]), R = mixed(b.pairs.map((p, i) => i));
    const item = (t, i) => `<div class="match-item" role="button" tabindex="0" data-pair="${i + 1}" onclick="selectMatch(this,'${id}')">${t}</div>`;
    return {
      html: `<div id="${id}"><div class="match-grid"><div class="match-col" data-side="left">${L.map(([t, i]) => item(t, i)).join('')}</div><div class="match-col" data-side="right">${R.map(i => item(b.pairs[i][1], i)).join('')}</div></div></div>`,
      init(el, done) {
        const test = () => { if (new Set(data['match-' + id] || []).size === b.pairs.length) done(); };
        el.addEventListener('click', e => { if (e.target.closest('.match-item')) { if ($('.match-item.shake', el)) no(); test(); } });
        el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.match-item')) e.target.click(); });
      }
    };
  };

  /* sentences with {choices} or [[typed]]: item = text or { t, tip } (tip = help after a wrong answer) */
  B.lines = (b, k) => ({
    html: (b.read ? `<div class="ny-read">${b.read.map(p => `<p>${p}</p>`).join('')}</div>` : '') + `<div class="ny-lines">` +
      b.items.map((x, i) => { x = typeof x === 'string' ? { t: x } : x; return `<div class="ny-q"><span class="num">${i + 1}</span><div>${rich(x.t, k + 'q' + (i + 1))}${x.tip ? `<p class="ny-hint" hidden>${x.tip}</p>` : ''}</div></div>`; }).join('') + '</div>',
    init(el, done) { wireRich(el, done); }
  });

  /* voice messages: he presses play; the text opens only on request */
  B.voice = b => ({
    free: true,
    html: `<div class="ny-voice">${face(b.who)}<div class="ny-vlist">${b.parts.map((p, i) => `<div class="ny-vm" data-clip="${reg(b.who, p.t)}"><button type="button" class="ny-vplay" aria-label="Play message ${i + 1}"><svg viewBox="0 0 24 24"><path class="pl" d="M8 5v14l11-7z"/><path class="pa" d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg></button><span class="ny-wave">${Array.from({ length: 44 }, (_, j) => `<i style="height:${20 + Math.abs(Math.sin(j * 1.7 + i) * 52 + Math.sin(j * .6 + i * 2) * 28) | 0}%"></i>`).join('')}</span><time></time></div>`).join('')}<div class="ny-vtools"><button type="button" class="ny-slow">Slower</button><button type="button" class="ny-text">Show the text</button></div></div></div><div class="ny-script" hidden>${b.parts.map(p => `<p>${p.t}</p>${ru(p.ru)}`).join('')}</div>`,
    init(el) {
      let slow = false; const fmt = t => Math.floor(t / 60) + ':' + String(Math.round(t % 60)).padStart(2, '0'), all = [];
      $$('.ny-vm', el).forEach(v => {
        const a = new Audio(); a.preload = 'metadata'; a.src = SOUND + v.dataset.clip + '.m4a'; all.push(a);
        const t = $('time', v), bars = $$('.ny-wave i', v);
        a.onloadedmetadata = () => { t.textContent = fmt(a.duration); };
        a.ontimeupdate = () => { const n = a.currentTime / a.duration * bars.length; bars.forEach((x, i) => x.classList.toggle('on', i < n)); t.textContent = fmt(a.paused && !a.currentTime ? a.duration : a.currentTime); };
        a.onplay = () => v.classList.add('on'); a.onpause = () => v.classList.remove('on');
        a.onended = () => { v.classList.remove('on'); a.currentTime = 0; bars.forEach(x => x.classList.remove('on')); t.textContent = fmt(a.duration); };
        $('.ny-vplay', v).onclick = () => { hush(); all.forEach(x => { if (x !== a) x.pause(); }); a.playbackRate = slow ? .8 : 1; a.paused ? a.play().catch(() => {}) : a.pause(); };
        $('.ny-wave', v).onclick = e => { if (a.duration) { const r = e.currentTarget.getBoundingClientRect(); a.currentTime = (e.clientX - r.left) / r.width * a.duration; } };
      });
      el.nyStop = () => all.forEach(a => a.pause());
      $('.ny-slow', el).onclick = e => { slow = !slow; e.target.classList.toggle('on', slow); all.forEach(a => { a.playbackRate = slow ? .8 : 1; }); };
      $('.ny-text', el).onclick = e => { const s = $('.ny-script', el); s.hidden = !s.hidden; e.target.textContent = s.hidden ? 'Show the text' : 'Hide the text'; };
    }
  });

  /* questions to a witness: words in order → the witness answers */
  B.order = b => ({
    html: `<div class="ny-orders">${b.items.map((x, i) => `<div class="ny-ord" data-i="${i}"><span class="num">${i + 1}</span><div class="built" aria-live="polite"></div><div class="bank">${mixed(x.s.split(' ')).map(w => `<button type="button">${w}</button>`).join('')}</div><div class="reply" hidden></div></div>`).join('')}</div>`,
    init(el, done, k) {
      const nice = s => s.replace(/ \?/g, '?'); let ok = 0;
      b.items.forEach((x, i) => {
        const row = $(`.ny-ord[data-i="${i}"]`, el), built = $('.built', row), bank = $('.bank', row), rep = $('.reply', row), id = k + 'o' + (i + 1); reg(b.who, x.a);
        const win = () => { row.classList.add('ok'); bank.remove(); built.textContent = nice(x.s); rep.hidden = false; rep.innerHTML = say(b.who, x.a) + `<p>${x.a}</p>` + ru(x.ru); if (++ok === b.items.length) done(); };
        if (data[id] || isDone(k)) { win(); return; }
        row.addEventListener('click', e => {
          const t = e.target.closest('.built button, .bank button'); if (!t) return;
          (t.parentElement === bank ? built : bank).appendChild(t); row.classList.remove('bad');
          if (!bank.children.length) { if ($$('button', built).map(z => z.textContent).join(' ') === x.s) { save({ [id]: nice(x.s) }); win(); } else { no(); row.classList.add('bad'); shake(built); } }
        });
      });
    }
  });

  /* locked phone: code + the paper with the hint; after = what is on the phone */
  B.lock = b => ({
    html: `<div class="ny-lock"><div class="ny-napkin">${b.note}</div><div class="ny-phone"><div class="locked"><div class="clock">${b.clock}</div><p class="msg" aria-live="polite">Enter the code</p><div class="dots">${'<i></i>'.repeat(b.code.length)}</div><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(n => n === '' ? '<span></span>' : `<button type="button">${n}</button>`).join('')}</div></div><div class="home" hidden>${b.after}</div></div></div>`,
    init(el, done, k) {
      const box = $('.locked', el), home = $('.home', el), dots = $$('.dots i', el), msg = $('.msg', el); let v = '', tries = 0;
      const openUp = () => { box.hidden = true; home.hidden = false; };
      const paint = () => dots.forEach((d, i) => d.classList.toggle('on', i < v.length));
      if (isDone(k)) openUp();
      const press = n => {
        if (n === '⌫') v = v.slice(0, -1); else if (v.length < b.code.length) v += n; key(); paint();
        if (v.length === b.code.length) {
          if (v === b.code) { setTimeout(() => { openUp(); done(); }, 250); }
          else { tries++; no(); shake($('.dots', el)); msg.textContent = tries > 1 ? b.help : 'Wrong code'; setTimeout(() => { v = ''; paint(); }, 350); }
        }
      };
      $$('.pad button', el).forEach(x => x.onclick = () => press(x.textContent));
    }
  });

  /* interview: he builds a question from key words, the teacher answers, he writes the answer down */
  B.interview = (b, k) => ({
    html: `<div class="ny-witness">${face(b.who)}<div class="ny-id"><b>${S.cast[b.who].name}</b><small>${S.cast[b.who].job}</small></div><p class="ny-hintline">${b.intro}</p></div><div class="ny-inter">${b.items.map((x, i) => `<div class="ny-q"><span class="num">${i + 1}</span><div><div class="ask"><b>${x.p}</b><button type="button" class="ny-full">Help</button><span hidden>${x.full}</span></div><div class="note">${rich(x.n, k + 'q' + (i + 1))}<p class="ny-hint" hidden>Ask the witness again.</p></div></div></div>`).join('')}</div>`,
    init(el, done) { $$('.ny-full', el).forEach(x => x.onclick = () => { x.hidden = true; x.nextElementSibling.hidden = false; }); wireRich(el, done); }
  });

  /* one false sentence among several statements */
  B.lie = b => ({
    html: `<div class="ny-lie">${b.people.map((p, i) => `<div class="ny-state">${face(p.who)}<div><b class="nm">${S.cast[p.who].name}</b>${p.s.map((x, j) => `<div class="ln">${say(p.who, x.t)}<button type="button" data-p="${i}" data-s="${j}">${x.t}</button>${ru(x.ru)}</div>`).join('')}</div></div>`).join('')}</div><p class="ny-verdict" aria-live="polite"></p>`,
    init(el, done, k) {
      const out = $('.ny-verdict', el), get = x => b.people[x.dataset.p].s[x.dataset.s], bs = $$('.ln>button:not(.ny-say)', el);
      const win = x => { x.classList.add('got'); out.innerHTML = get(x).why; out.classList.add('ok'); };
      if (isDone(k)) win(bs.find(x => get(x).lie));
      bs.forEach(x => x.onclick = () => { if (isDone(k)) return; const s = get(x); if (s.lie) { win(x); done(); } else { no(); x.classList.add('true'); out.innerHTML = s.why; } });
    }
  });

  /* choose the piece of evidence */
  B.proof = b => ({
    html: `<div class="ny-proof">${b.ids.map(id => `<button type="button" data-id="${id}">${evid(id).mini()}<span>${evid(id).name}</span></button>`).join('')}</div><p class="ny-verdict" aria-live="polite"></p>`,
    init(el, done, k) {
      const out = $('.ny-verdict', el), win = () => { $(`[data-id="${b.a}"]`, el).classList.add('got'); out.innerHTML = b.win; out.classList.add('ok'); };
      if (isDone(k)) win();
      $$('.ny-proof button', el).forEach(x => x.onclick = () => { if (isDone(k)) return; if (x.dataset.id === b.a) { win(); done(); } else { no(); shake(x); out.textContent = b.no; } });
    }
  });

  /* speaking: cards are open, he ticks what he has said */
  B.talk = b => ({
    html: `<div class="ny-talk">${b.cards.map((c, i) => `<div class="ny-card">${c.tag ? `<small>${c.tag}</small>` : ''}<b>${c.q}</b>${ru(c.ru)}${c.s ? `<span>${c.s}</span>` : ''}<button type="button" data-i="${i}" aria-pressed="false">Done</button></div>`).join('')}</div>`,
    init(el, done, k) {
      const need = b.need || b.cards.length, on = new Set(data[k + 't'] || (isDone(k) ? b.cards.map((c, i) => i) : []));
      const paint = () => $$('.ny-card', el).forEach((c, i) => { c.classList.toggle('ok', on.has(i)); $('button[data-i]', c).setAttribute('aria-pressed', on.has(i)); }); paint();
      $$('button[data-i]', el).forEach(x => x.onclick = () => { const i = +x.dataset.i; on.has(i) ? on.delete(i) : on.add(i); save({ [k + 't']: [...on] }); paint(); if (on.size >= need) done(); });
    }
  });

  /* timeline: what happened at this time? */
  B.timeline = b => ({
    html: `<div class="ny-tl"><ol>${b.rows.map(r => `<li><time>${r.time}</time><span></span></li>`).join('')}</ol><div class="bank">${mixed(b.rows.map((r, i) => i)).map(i => `<button type="button" data-i="${i}">${b.rows[i].t}</button>`).join('')}</div></div><p class="ny-verdict" aria-live="polite"></p>`,
    init(el, done, k) {
      const li = $$('li', el), out = $('.ny-verdict', el); let at = isDone(k) ? b.rows.length : +(data[k + 'at'] || 0);
      const paint = () => { li.forEach((x, i) => { x.classList.toggle('now', i === at); x.classList.toggle('ok', i < at); $('span', x).textContent = i < at ? b.rows[i].t : i === at ? 'What happened?' : ''; }); $$('.bank button', el).forEach(x => { x.hidden = +x.dataset.i < at; }); };
      paint();
      $$('.bank button', el).forEach(x => x.onclick = () => { if (+x.dataset.i === at) { at++; save({ [k + 'at']: at }); out.textContent = ''; paint(); if (at === b.rows.length) done(); } else { no(); shake(x); out.textContent = 'Not at ' + b.rows[at].time + '. ' + (b.rows[at].tip || 'Check the case file.'); } });
    }
  });

  /* whose locker is it? choose names, check, then open the right door */
  B.lockers = b => ({
    html: `<ol class="ny-clues">${b.clues.map(c => `<li>${c}</li>`).join('')}</ol><div class="ny-doors">${b.a.map((x, i) => `<div class="ny-door"><i></i><b>${i + 1}</b><select aria-label="Locker ${i + 1}"><option value="">who?</option>${b.names.map(n => `<option>${n}</option>`).join('')}</select><button type="button" hidden>Open</button></div>`).join('')}</div><div class="btn-row"><button type="button" class="ny-btn ck">Check the list</button></div><p class="ny-verdict" aria-live="polite"></p>`,
    init(el, done, k) {
      const sel = $$('select', el), out = $('.ny-verdict', el), doors = $$('.ny-door', el), id = k + 'd';
      sel.forEach((s, i) => { s.value = isDone(k) || data[k + 'list'] ? b.a[i] : (data[id] || [])[i] || ''; s.onchange = () => save({ [id]: sel.map(z => z.value) }); });
      const ready = () => { sel.forEach(s => { s.disabled = true; }); $('.ck', el).hidden = true; doors.forEach(d => { $('button', d).hidden = false; }); out.textContent = b.next; };
      const win = () => { ready(); doors.forEach(d => { $('button', d).hidden = true; }); doors[b.open - 1].classList.add('open'); out.innerHTML = b.win; out.classList.add('ok'); };
      if (isDone(k)) win(); else if (data[k + 'list']) ready();
      $('.ck', el).onclick = () => {
        const v = sel.map(s => s.value);
        if (v.includes('')) { out.textContent = 'Write a name for every locker.'; return; }
        if (new Set(v).size < v.length) { no(); out.textContent = 'You used one name twice.'; return; }
        if (v.join() === b.a.join()) { save({ [k + 'list']: 1 }); ready(); } else { no(); out.textContent = 'One of the four facts doesn’t fit your list. Read them again.'; }
      };
      doors.forEach((d, i) => $('button', d).onclick = () => { if (i + 1 === b.open) { win(); done(); } else { no(); shake(d); out.textContent = b.inside[i]; } });
    }
  });

  /* tell the story: tick every verb you used */
  B.tell = b => ({
    html: `<div class="ny-starters">${b.starters.map(s => `<span>${s}</span>`).join('')}</div><div class="ny-verbs">${b.verbs.map((v, i) => `<button type="button" data-i="${i}" aria-pressed="false">${v}</button>`).join('')}</div><p class="ny-count"></p>`,
    init(el, done, k) {
      const on = new Set(data[k + 'v'] || (isDone(k) ? b.verbs.map((v, i) => i) : []));
      const paint = () => { $$('.ny-verbs button', el).forEach((x, i) => { x.classList.toggle('on', on.has(i)); x.setAttribute('aria-pressed', on.has(i)); }); $('.ny-count', el).textContent = `${on.size} verbs used (you need ${b.need})`; }; paint();
      $$('.ny-verbs button', el).forEach((x, i) => x.onclick = () => { on.has(i) ? on.delete(i) : on.add(i); save({ [k + 'v']: [...on] }); paint(); if (on.size >= b.need) done(); });
    }
  });

  /* writing */
  B.write = (b, k) => ({
    html: (b.starters ? `<div class="ny-starters">${b.starters.map(s => `<span>${s}</span>`).join('')}</div>` : '') + `<textarea class="free-write ny-paper" id="fw-${k}" rows="${b.rows || 5}" placeholder="${esc(b.ph)}"></textarea>`,
    init(el, done) { const t = $('textarea', el), test = () => { if (t.value.trim().split(/\s+/).length >= (b.min || 8)) done(); }; t.addEventListener('input', test); }
  });

  /* the countdown: the show begins */
  B.countdown = b => ({
    html: `<div class="ny-cd"><b aria-live="polite">10</b><button type="button" class="ny-btn">Start the countdown</button></div>`,
    init(el, done, k) {
      const big = $('.ny-cd b', el), btn = $('.ny-btn', el);
      const end = () => { big.textContent = b.end; big.classList.add('end'); btn.hidden = false; btn.textContent = 'Fireworks again'; document.body.classList.add('ny-lit'); };
      if (isDone(k)) end();
      btn.onclick = () => {
        if (isDone(k)) { sky.fireworks(7); return; }
        btn.hidden = true; let n = 10;
        const step = () => { if (!n) { end(); sky.fireworks(9); solved(); done(); return; } big.textContent = n; tone([[n === 1 ? 660 : 440, 0, .1]]); n--; setTimeout(step, CALM ? 300 : 800); }; step();
      };
    }
  });

  B.closed = b => ({ free: true, html: `<div class="ny-closed"><div class="stamp">Case closed</div><h3>${b.title}</h3><dl>${b.rows.map(([a, c]) => `<dt>${a}</dt><dd>${c}</dd>`).join('')}<dt>Detective</dt><dd>${esc(studentName() || 'Matvey')}</dd></dl></div>`, init() {} });

  /* ============================================================
     PAGE
     ============================================================ */
  let cur = null;
  const card = (b, k) => {
    b.key = k; b.o = B[b.b](b, k);
    return `<div class="card ny-c-${b.b}${b.wait ? ' can-wait' : ''}" id="ex-${k}">${b.ru || /class="ny-ru"/.test(b.o.html) ? '<button type="button" class="ny-tr" lang="ru" aria-pressed="false">Перевод</button>' : ''}${b.h ? `<h3>${b.h}</h3>` : ''}${ru(b.ru)}${b.o.html}${b.wait ? '<p class="ny-wait">Finish the task above first.</p>' : ''}</div>` + (TEACHER && b.role ? `<div class="teacher-only role"><div class="to-label">Secret role card · only you can see this</div>${b.role}</div>` : '');
  };
  function go(id) {
    const s = scenes.find(x => x.id === id);
    if (s && !open(s)) { no(); toast('Finish the scene before this one first.'); return; }
    window.showPart(id); scrollTo({ top: $('#ny-main').offsetTop - 60, behavior: 'auto' });
  }
  function flash(list) { list.forEach(e => { const x = $(`.ny-file [data-open="${e.id}"]`); if (x) x.classList.add('new'); }); const f = $('#ny-filebtn'); if (f) { f.classList.add('new'); } }
  function openEvidence(id) {
    const d = $('#ny-dialog'), e = evid(id); d.querySelector('.in').innerHTML = `<h2>${e.name}</h2>${e.html()}${e.note ? `<p>${e.note}</p>` : ''}`; if (!d.open) d.showModal();
    $$(`.ny-file [data-open="${id}"]`).forEach(x => x.classList.remove('new'));
  }
  function refresh() {
    const bt = $('.ny-path [data-part="bonus"]'); if (bt) bt.classList.toggle('active', cur === 'bonus');
    scenes.forEach(s => {
      const t = $(`.ny-path [data-part="${s.id}"]`), ok = sceneDone(s), sec = $('#' + s.id);
      t.classList.toggle('ok', ok); t.classList.toggle('lock', !open(s)); t.classList.toggle('active', s.id === cur); sec.classList.toggle('done', ok);
      let before = true;
      s.blocks.forEach(b => { if (b.wait) $('#ex-' + b.key).classList.toggle('waiting', !TEACHER && !before && !passed(s)); if (!b.o.free) { before = before && isDone(b.key); $('#ex-' + b.key).classList.toggle('fin', isDone(b.key)); } });
      const nx = $('.ny-next', sec); if (nx) { $('.go', nx).disabled = !passed(s); $('.ny-skip', nx).hidden = passed(s); }
    });
    const f = $('.ny-file'), got = found(), hrs = scenes.filter(sceneDone).flatMap(s => s.hours || []);
    $$('.ny-hours i', f).forEach(x => x.classList.toggle('on', hrs.includes(+x.dataset.h)));
    $('.ny-left', f).textContent = hrs.length >= 6 ? 'You know every hour of the night.' : hrs.length === 5 ? 'One hour is still missing.' : `${6 - hrs.length} of 6 hours are still missing.`;
    const news = $$('.new', f).map(x => x.dataset.open);
    $('.ny-evlist', f).innerHTML = got.map(e => `<button type="button" data-open="${e.id}" class="${news.includes(e.id) ? 'new' : ''}">${e.mini()}<span><b>${e.name}</b><small>${e.when || ''}</small></span></button>`).join('') || '<p>No evidence yet.</p>';
    $('.ny-cluelist', f).innerHTML = scenes.filter(s => s.clue && sceneDone(s)).map(s => `<li>${s.clue}</li>`).join('');
    $('.ny-cluehead', f).hidden = !$('.ny-cluelist li', f);
    const now = scenes.find(s => s.id === cur) || scenes[scenes.length - 1]; $('.ny-now', f).innerHTML = `<b>${now.time}</b><span>${now.left}</span>`;
    const u = $('#ny-filebtn'); if (u) u.querySelector('b').textContent = got.length;
  }

  function start(cfg) {
    S = cfg; scenes = cfg.scenes; DAY = new Date(cfg.day + 'T12:00:00');
    scenes.forEach(s => { s.keys = []; });
    document.body.classList.add('ny');
    if (TEACHER) document.documentElement.classList.add('ny-teacher');
    const last = scenes.length - 1, note = t => TEACHER && t ? t : '';
    const page = document.createElement('div');
    page.innerHTML = `<div class="ny-bg">${A.town()}</div>
<header class="ny-hero"><div class="wrap"><div class="ny-top"><a class="ny-tool" href="../index.html">← All lessons</a><span><button type="button" class="ny-tool" id="ny-snowbtn"></button><button type="button" class="ny-tool" id="ny-again">Start again</button></span></div>
<h1>${cfg.title}</h1><p>${cfg.sub}</p></div></header>
<nav class="parts ny-path" aria-label="Story path"><div class="wrap">${scenes.map((s, i) => `<button type="button" class="part-tab" data-part="${s.id}"><span>${i + 1}</span><b>${s.short}</b></button>`).join('')}${cfg.bonus ? '<button type="button" class="part-tab" data-part="bonus" hidden><span>+</span><b>Bonus</b></button>' : ''}</div></nav>
<main class="wrap" id="ny-main"><div class="ny-col">${note(cfg.teacher) && `<details class="teacher-only plan"><summary class="to-label">Lesson plan · 60 minutes · only you can see this (tap to open)</summary>${cfg.teacher}</details>`}${scenes.map((s, i) => `<div class="lesson-part" id="${s.id}"><section class="step" id="${s.id}-step"><div class="ny-place"${s.img ? ` style="--ph:url('${new URL('images/newyear/' + s.img, document.baseURI).href.replace(/'/g, '%27')}')"` : ''}><div class="step-meta">Scene ${i + 1} · ${s.place} · ${s.time}</div><h2>${s.title}</h2>${s.intro ? `<p>${s.intro}</p>` : ''}</div>
${note(s.teacher) && `<div class="teacher-only"><div class="to-label">Teacher · ${s.min} min</div>${s.teacher}</div>`}
${s.blocks.map((b, j) => { const k = s.id + '-' + (j + 1), h = card(b, k); if (!b.o.free) s.keys.push(k); return h; }).join('')}
${s.clue ? `<div class="ny-clue"><small>New in the case file</small><p>${s.clue}</p>${s.clueRu ? `<button type="button" class="ny-tr" lang="ru" aria-pressed="false">Перевод</button>${ru(s.clueRu)}` : ''}</div>` : ''}
${i < last ? `<div class="ny-next"><button type="button" class="ny-btn go">Next: ${scenes[i + 1].short}</button><button type="button" class="ny-skip">Skip this scene</button></div>` : ''}</section></div>`).join('')}
${cfg.bonus ? `<div class="lesson-part" id="bonus">${cfg.bonus.map((t, i) => `<section class="step" id="nyb${i + 1}" data-extra="x-ny-${i + 1}"><div class="ny-place"><div class="step-meta">Bonus task</div><h2>${t.title}</h2></div>${note(t.teacher) && `<div class="teacher-only"><div class="to-label">Teacher · ${t.min} min</div>${t.teacher}</div>`}${t.blocks.map((b, j) => card(b, `nyb${i + 1}-${j + 1}`)).join('')}</section>`).join('')}</div>` : ''}
${cfg.credits ? `<details class="ny-credits"><summary>Photo credits</summary><p>${cfg.credits}</p></details>` : ''}</div>
<aside class="ny-file" id="ny-file"><button type="button" class="ny-close" aria-label="Close the case file">×</button><h2>Case file</h2><div class="ny-now"></div><h3>Last night</h3><div class="ny-hours">${[18, 19, 20, 21, 22, 23].map(h => `<i data-h="${h}"><span>${h}</span></i>`).join('')}</div><p class="ny-left"></p><h3>Evidence</h3><div class="ny-evlist"></div><h3 class="ny-cluehead">What we know</h3><ul class="ny-cluelist"></ul></aside></main>
<button type="button" id="ny-filebtn">Case file <b>0</b></button>
<dialog id="ny-dialog"><button type="button" class="ny-close" aria-label="Close">×</button><div class="in"></div></dialog>`;
    document.body.prepend(...page.childNodes);

    const orig = window.showPart;                       // lessons.js opens parts with showPart(); add the path + case file
    window.showPart = id => {
      const s = scenes.find(x => x.id === id); if (s && !open(s)) id = [...scenes].reverse().find(open).id;
      hush(); $$('.card').forEach(c => c.nyStop && c.nyStop()); orig(id); cur = id; refresh();
      const t = $(`.ny-path [data-part="${id}"]`); if (t) t.parentElement.scrollLeft = t.offsetLeft - t.parentElement.clientWidth / 2 + 40;
    };
    const wire = b => b.o.init($('#ex-' + b.key), () => finish(b.key), b.key);
    scenes.forEach((s, i) => {
      s.blocks.forEach(wire);
      const nx = $('#' + s.id + ' .ny-next'); if (!nx) return;
      $('.go', nx).onclick = () => go(scenes[i + 1].id);
      $('.ny-skip', nx).onclick = () => { save({ ['ny-skip-' + s.id]: 1 }); refresh(); go(scenes[i + 1].id); };
    });
    if (cfg.bonus) {                                     // ordinary site extras: hidden until the teacher opens each one
      cfg.bonus.forEach(t => t.blocks.forEach(wire));
      const secs = $$('#bonus > [data-extra]'), tab = $('.ny-path [data-part="bonus"]');
      const show = () => { tab.hidden = !TEACHER && !secs.some(x => x.classList.contains('unlocked') || x.dataset.moved); };
      secs.forEach(x => new MutationObserver(show).observe(x, { attributes: true, attributeFilter: ['class'] })); show();
    }
    $$('.ny-path button').forEach(t => t.onclick = () => go(t.dataset.part));
    document.addEventListener('click', e => {
      const tr = e.target.closest('.ny-tr'), ev = e.target.closest('[data-open]'), fig = e.target.closest('.ny-ev');
      if (tr) { const on = tr.parentElement.classList.toggle('show-ru'); tr.setAttribute('aria-pressed', on); }
      else if (ev) openEvidence(ev.dataset.open);
      else if (fig && !e.target.closest('button')) openEvidence(fig.dataset.ev);
    });
    const dlg = $('#ny-dialog'); dlg.onclick = e => { if (e.target === dlg || e.target.closest('.ny-close')) dlg.close(); };
    const file = $('#ny-file'), fb = $('#ny-filebtn'); fb.onclick = () => { file.classList.toggle('up'); fb.classList.remove('new'); }; $('.ny-close', file).onclick = () => file.classList.remove('up');
    const sb = $('#ny-snowbtn'), lab = () => { sb.textContent = sky.on ? 'Snow: on' : 'Snow: off'; };
    sky.init(); lab(); sb.onclick = () => { sky.toggle(); lab(); };
    $('#ny-again').onclick = () => { if (confirm('Start the story again? All answers on this page will be deleted.\nНачать заново? Все ответы на этой странице удалятся.')) { localStorage.removeItem(LESSON_KEY); location.reload(); } };
    refresh();
  }
  return { start, clips, day, go, found, isDone, scenes: () => scenes, story: () => S };
})();
