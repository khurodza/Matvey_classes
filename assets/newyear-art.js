/* ============================================================
   New Year detective lesson: drawings.
   Every drawing is a plain SVG string turned into an <img>, so
   the pictures never mix with each other's ids or the page CSS.
   ============================================================ */
const NYArt = (() => {
  const img = (svg, alt, cls) => `<img class="${cls || ''}" alt="${alt || ''}" src="data:image/svg+xml,${encodeURIComponent(svg)}">`;
  const WARM = '#FFB35C', INK = '#080D1A';

  /* ---------------- people: silhouettes against a lit window ---------------- */
  const BODY = 'M8 134C10 108 28 101 47 95L47 80H73L73 95C92 101 110 108 112 134Z';
  const WIDE = 'M0 134C2 104 20 97 45 91L45 78H75L75 91C100 97 118 104 120 134Z';
  const head = '<ellipse cx="60" cy="57" rx="19.500" ry="25"/>';
  const PEOPLE = {
    nina: { s: `<path d="${BODY}"/>${head}<path d="M37 74C31 40 44 25 60 25S89 40 83 74C79 80 75 78 75 70V52H45V70C45 78 41 80 37 74Z"/>`,
      d: '<path d="M37 55C36 20 84 20 83 55" fill="none" stroke="#6F8FC8" stroke-width="3.500"/><rect x="32" y="50" width="8" height="17" rx="4" fill="#6F8FC8"/><path d="M36 66C37 80 45 82 52 80" fill="none" stroke="#6F8FC8" stroke-width="2.500"/><circle cx="53" cy="80" r="3" fill="#6F8FC8"/>' },
    max: { s: `<path d="${BODY}"/>${head}<path d="M38 58C30 44 35 34 42 35C41 25 54 21 58 27C64 18 77 23 76 31C86 31 89 45 82 58L78 46H43Z"/>`,
      d: '<path d="M39 92C42 110 78 110 81 92" fill="none" stroke="#6F8FC8" stroke-width="5"/><rect x="33" y="84" width="11" height="17" rx="5" fill="#6F8FC8"/><rect x="76" y="84" width="11" height="17" rx="5" fill="#6F8FC8"/>' },
    zoe: { s: `<path d="${BODY}"/>${head}<path d="M39 56C36 34 46 27 60 27S84 34 81 56C78 46 70 42 60 42S42 46 39 56Z"/><path d="M74 33C99 29 106 62 95 92C91 78 91 60 78 48Z"/>`,
      d: '<path d="M44 97L52 113M76 97L68 113" stroke="#6F8FC8" stroke-width="2"/><rect x="43" y="110" width="34" height="21" rx="4" fill="#6F8FC8"/><rect x="53" y="106" width="13" height="6" rx="2" fill="#6F8FC8"/><circle cx="60" cy="121" r="7" fill="#0B1326"/><circle cx="60" cy="121" r="3.500" fill="#FFB35C"/>' },
    leo: { s: `<path d="${BODY}"/>${head}<circle cx="44" cy="42" r="9"/><circle cx="51" cy="33" r="9"/><circle cx="62" cy="30" r="10"/><circle cx="73" cy="35" r="9"/><circle cx="78" cy="44" r="8"/>`,
      d: '<path d="M43 97V134H77V97" fill="none" stroke="#6F8FC8" stroke-width="3.500"/><path d="M43 116H77" stroke="#6F8FC8" stroke-width="3"/>' },
    rosa: { s: `<path d="${BODY}"/>${head}<circle cx="60" cy="22" r="11"/><path d="M38 58C35 34 46 28 60 28S85 34 82 58C78 47 70 42 60 42S42 47 38 58Z"/>`,
      d: '<path d="M39 88C46 97 74 97 81 88L84 99C72 108 48 108 36 99Z" fill="#6F8FC8"/><path d="M68 103L74 128L85 124L78 100Z" fill="#5877B0"/>' },
    dan: { s: `<path d="${WIDE}"/>${head}<path d="M38 52C36 24 84 24 82 52Z"/>`,
      d: '<rect x="37" y="46" width="46" height="8" rx="3" fill="#6F8FC8"/><path d="M8 118L30 108M4 128L30 117M112 118L90 108M116 128L90 117" stroke="#6F8FC8" stroke-width="4"/>' }
  };
  const person = k => {
    const p = PEOPLE[k];
    return img(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 134"><defs><radialGradient id="g" cx=".28" cy=".34" r=".8"><stop offset="0" stop-color="#C97F3E"/><stop offset=".35" stop-color="#4B4152"/><stop offset="1" stop-color="#131D36"/></radialGradient></defs><rect width="120" height="134" fill="url(#g)"/><g fill="${WARM}" transform="translate(-1.900 -1)">${p.s}</g><g fill="${INK}">${p.s}</g>${p.d}</svg>`, '', 'ny-face');
  };

  /* ---------------- things ---------------- */
  const star = (x, y, r, f) => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .42 : r; d += (i ? 'L' : 'M') + (x + Math.cos(a) * q).toFixed(1) + ' ' + (y + Math.sin(a) * q).toFixed(1); } return `<path d="${d}Z" fill="${f || '#fff'}"/>`; };
  const bag = (x, y, k, st, c) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M16 4C16 -8 34 -8 34 4" fill="none" stroke="${c || '#0C0F16'}" stroke-width="4"/><rect x="2" y="2" width="46" height="60" rx="12" fill="${c || '#0C0F16'}"/><path d="M6 24H44" stroke="#3A4254" stroke-width="2"/><rect x="9" y="38" width="32" height="18" rx="5" fill="#171C28" stroke="#3A4254" stroke-width="1.500"/>${st ? star(25, 14, 8.5) : ''}</g>`;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* security camera: the side door of the ice rink */
  function camera(who, stamp) {
    seed = who === 'dan' ? 11 : 23;
    const flakes = Array.from({ length: 70 }, () => `<circle cx="${(rnd() * 640).toFixed(0)}" cy="${(rnd() * 330).toFixed(0)}" r="${(.8 + rnd() * 1.7).toFixed(1)}" fill="#fff" opacity="${(.35 + rnd() * .5).toFixed(2)}"/>`).join('');
    const bricks = Array.from({ length: 11 }, (_, r) => `<path d="M0 ${r * 24 + 12}H640" />` + Array.from({ length: 12 }, (_, c) => `<path d="M${c * 58 + (r % 2 ? 29 : 0)} ${r * 24 + 12}v24"/>`).join('')).join('');
    const dan = '<path d="M346 206L338 300H360L371 232L382 300H404L396 206Z" fill="#20242B"/><path d="M330 146C338 128 404 128 412 146L420 226H322Z" fill="#59616E"/><path d="M330 146L306 208L320 216L338 176ZM412 146L436 206L422 214L404 176Z" fill="#59616E"/><path d="M313 190L327 197M429 188L415 195" stroke="#D9DEE6" stroke-width="7"/><ellipse cx="371" cy="112" rx="18" ry="21" fill="#9AA1AB"/><path d="M352 112C350 82 392 82 390 112Z" fill="#23272F"/><rect x="351" y="106" width="40" height="8" rx="3" fill="#D9DEE6"/><text x="371" y="205" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="60" fill="#F3F5F8">9</text>';
    const max = '<path d="M349 212L340 300H361L372 236L386 300H407L395 212Z" fill="#2A2F38"/><path d="M336 152C344 136 400 136 408 152L412 228H332Z" fill="#A9B0BA"/><path d="M336 152L318 214L331 219L343 182ZM408 152L428 210L416 216L401 182Z" fill="#A9B0BA"/><ellipse cx="368" cy="121" rx="17" ry="20" fill="#9AA1AB"/><path d="M349 122C343 96 358 88 366 94C376 86 394 96 387 122Z" fill="#20242B"/><text x="372" y="190" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="24" fill="#20242B">CREW</text>';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><radialGradient id="l" cx=".33" cy=".28" r=".62"><stop offset="0" stop-color="#C3CAD3"/><stop offset=".5" stop-color="#7A828E"/><stop offset="1" stop-color="#343A44"/></radialGradient><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .16 0"/></filter><pattern id="s" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 0H4" stroke="#000" stroke-width="1.200" opacity=".28"/></pattern></defs>
<rect width="640" height="360" fill="url(#l)"/><g stroke="#2B3039" stroke-width="1.500" opacity=".4" fill="none">${bricks}</g>
<path d="M0 272H640V360H0Z" fill="#C9CFD8"/><path d="M0 272Q160 264 320 274T640 270V286Q480 292 320 284T0 288Z" fill="#E6EAF0"/>
<rect x="150" y="82" width="112" height="196" fill="#262B33"/><rect x="160" y="92" width="92" height="186" fill="#EEF2F7"/><path d="M160 278L120 360H330L252 278Z" fill="#fff" opacity=".6"/><path d="M252 92L290 104V292L252 278Z" fill="#4A515D"/>
<rect x="146" y="46" width="120" height="25" rx="2" fill="#1C2027"/><text x="206" y="64" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="15" letter-spacing="2" fill="#E8ECF2">SIDE DOOR</text>
<ellipse cx="372" cy="304" rx="62" ry="9" fill="#59616E" opacity=".55"/>${who === 'dan' ? dan + bag(398, 213, 1.32, true) : max + bag(391, 217, 1.32, false)}
${flakes}<rect width="640" height="360" filter="url(#n)"/><rect width="640" height="360" fill="url(#s)"/>
<rect x="0" y="0" width="640" height="32" fill="#000" opacity=".55"/><circle cx="20" cy="16" r="6" fill="#E5484D"/><text x="34" y="22" font-family="Menlo,Consolas,monospace" font-size="17" fill="#fff">CAM 2 · ICE RINK</text><text x="626" y="22" text-anchor="end" font-family="Menlo,Consolas,monospace" font-size="17" fill="#fff">${stamp}</text></svg>`;
    return img(svg, who === 'dan' ? 'Security camera picture: a person in a jacket with number 9 leaves with a black backpack' : 'Security camera picture: Max leaves with a black backpack', 'ny-pic');
  }

  /* the photo from the concert: everybody is on their feet, one man is asleep */
  function concert(stamp) {
    seed = 31;
    const crowd = (y, n, s, f) => Array.from({ length: n }, (_, i) => { const x = i * 640 / n + rnd() * 18, h = y + rnd() * 14, up = rnd() > .35;
      return `<g fill="${f}" transform="translate(${x.toFixed(0)} ${h.toFixed(0)}) scale(${s})"><circle cx="0" cy="0" r="13"/><path d="M-24 90C-24 28 -14 18 0 18S24 28 24 90Z"/>${up ? `<path d="M-20 34L-${26 + rnd() * 8 | 0} -34L-${18 + rnd() * 6 | 0} -36L-8 26ZM20 34L${24 + rnd() * 9 | 0} -38L${17 + rnd() * 6 | 0} -38L8 26Z"/>` : ''}</g>`; }).join('');
    const seat = x => `<rect x="${x}" y="212" width="108" height="150" rx="16" fill="#3A1624"/><rect x="${x + 8}" y="220" width="92" height="140" rx="12" fill="#54203A"/>`;
    const beams = [[90, -34, '#5AC8FF'], [210, -10, '#FFB35C'], [330, 6, '#FF5C8A'], [450, 16, '#5AC8FF'], [560, 38, '#FFB35C']].map(([x, a, c]) => `<path d="M${x} -10L${x - 60} 330H${x + 60}Z" fill="${c}" opacity=".2" transform="rotate(${a} ${x} 0)"/>`).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A1B4E"/><stop offset="1" stop-color="#0B0D1E"/></linearGradient><radialGradient id="f" cx=".5" cy="0" r=".9"><stop offset="0" stop-color="#FFE0B0" stop-opacity=".75"/><stop offset="1" stop-color="#FFE0B0" stop-opacity="0"/></radialGradient></defs><rect width="640" height="360" fill="url(#b)"/><rect width="640" height="220" fill="url(#f)"/>${beams}
${crowd(118, 17, .72, '#1D1838')}${crowd(150, 12, 1, '#110F26')}${seat(38)}${seat(266)}${seat(494)}
<g transform="translate(-3 -2)" fill="#FFB35C"><path d="M246 362C246 296 268 276 300 268L306 250L344 262L346 272C376 280 396 300 396 362Z"/><ellipse cx="342" cy="228" rx="25" ry="31" transform="rotate(38 342 228)"/><path d="M316 222C306 196 326 180 344 186C358 176 382 192 374 222C366 208 356 204 342 206C330 206 322 212 316 222Z" transform="rotate(38 342 228)"/></g>
<g fill="#0A0B1C"><path d="M246 362C246 296 268 276 300 268L306 250L344 262L346 272C376 280 396 300 396 362Z"/><ellipse cx="342" cy="228" rx="25" ry="31" transform="rotate(38 342 228)"/><path d="M316 222C306 196 326 180 344 186C358 176 382 192 374 222C366 208 356 204 342 206C330 206 322 212 316 222Z" transform="rotate(38 342 228)"/></g>
${bag(276, 282, 1.8, true, '#232A44')}<path d="M252 336C262 316 288 316 304 328L302 342C286 334 270 340 258 354ZM392 336C382 316 354 316 338 328L340 342C356 334 372 340 386 354Z" fill="#0A0B1C" stroke="#FFB35C" stroke-width="1.500"/>
<text x="622" y="346" text-anchor="end" font-family="Menlo,Consolas,monospace" font-weight="700" font-size="20" fill="#FFB35C">${stamp}</text></svg>`;
    return img(svg, 'Photo from the concert: the crowd is on its feet, one man is asleep in his seat with a black backpack on his knees', 'ny-pic');
  }

  /* locker 4, open */
  function locker() {
    const door = (x, n) => `<rect x="${x}" y="20" width="104" height="320" fill="#33476E" stroke="#1B2743" stroke-width="4"/><path d="M${x + 26} 58h52M${x + 26} 72h52M${x + 26} 86h52" stroke="#1B2743" stroke-width="5"/><text x="${x + 52}" y="146" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="40" fill="#C8D6F2">${n}</text><circle cx="${x + 88}" cy="190" r="6" fill="#C8D6F2"/>`;
    return img(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="#131D36"/>${door(24, 1)}${door(132, 2)}${door(240, 3)}<rect x="348" y="20" width="150" height="320" fill="#0A1020" stroke="#1B2743" stroke-width="4"/><path d="M498 20L590 44V326L498 340Z" fill="#40588A" stroke="#1B2743" stroke-width="4"/><text x="545" y="150" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="40" fill="#C8D6F2">4</text><radialGradient id="r"><stop offset="0" stop-color="#FFB35C" stop-opacity=".6"/><stop offset="1" stop-color="#FFB35C" stop-opacity="0"/></radialGradient><circle cx="423" cy="205" r="130" fill="url(#r)"/><g>${bag(362, 170, 2.45, true, '#141822')}</g></svg>`, 'Locker 4 is open. Inside there is a black backpack with a white star', 'ny-pic');
  }

  /* ---------------- the town at night (page background) ---------------- */
  function town() {
    seed = 97; const W = 1600, H = 420; let out = '';
    const row = (base, hMin, hMax, fill, win, chance) => {
      let x = -20;
      while (x < W) {
        const w = 60 + rnd() * 90 | 0, h = hMin + rnd() * (hMax - hMin) | 0, y = base - h, gable = rnd() > .6;
        out += gable ? `<path d="M${x} ${y}L${x + w / 2} ${y - 34}L${x + w} ${y}V${H}H${x}Z" fill="${fill}"/><path d="M${x - 3} ${y + 1}L${x + w / 2} ${y - 36}L${x + w + 3} ${y + 1}" fill="none" stroke="#C9D8F5" stroke-width="4" opacity=".5"/>` : `<path d="M${x} ${y}h${w}V${H}h-${w}Z" fill="${fill}"/><path d="M${x} ${y}h${w}" stroke="#C9D8F5" stroke-width="5" opacity=".5"/>`;
        for (let a = x + 12; a < x + w - 16; a += 20) for (let b = y + 18; b < H - 30; b += 28) if (rnd() < chance) out += `<rect x="${a}" y="${b}" width="10" height="14" fill="${win}" opacity="${(.45 + rnd() * .55).toFixed(2)}"/>`;
        x += w + (rnd() * 6 | 0);
      }
    };
    row(400, 160, 300, '#101A33', '#8A6A4A', .22);
    out += '<path d="M770 420V120L800 60L830 120V420Z" fill="#0C142A"/><path d="M766 122L800 54L834 122" fill="none" stroke="#C9D8F5" stroke-width="4" opacity=".6"/><circle cx="800" cy="150" r="17" fill="#FFD9A0"/><path d="M800 150V139M800 150L808 155" stroke="#0C142A" stroke-width="3"/>';
    row(430, 90, 190, '#0A1124', '#FFB35C', .34);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${out}</svg>`;
  }
  return { img, person, camera, concert, locker, town };
})();
