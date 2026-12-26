// The hedgehogs. All drawn here as SVG, so there are no image files to load.
(function (root) {
  const INK = '#1a0612', FACE = '#ffe8d4', QUILL = '#5d3a52', PINK = '#ff4fa3', LIME = '#c6f432', LILAC = '#b79bff', AQUA = '#5fe3e0';
  const line = `stroke="${INK}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"`;
  const at = (cx, cy, r, deg) => [cx + r * Math.cos(deg * Math.PI / 180), cy + r * Math.sin(deg * Math.PI / 180)].map(n => +n.toFixed(1)).join(' ');
  const burst = (cx, cy, out, inn, n, from = 0, to = 360) => { let d = ''; for (let i = 0; i <= n * 2; i++) d += (i ? 'L' : 'M') + at(cx, cy, i % 2 ? out : inn, from + (to - from) * i / (n * 2)); return d; };
  const star = (cx, cy, r, fill, w = 2.4) => `<path d="${burst(cx, cy, r, r * .45, 5, -126, 234)}Z" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round"/>`;
  const heart = (cx, cy, s, fill = PINK, w = 2.6) => `<path transform="translate(${cx} ${cy}) scale(${s})" d="M0 9C-14 0-11-10-5-10-2-10 0-7 0-5 0-7 2-10 5-10 11-10 14 0 0 9Z" fill="${fill}" stroke="${INK}" stroke-width="${w / s}" stroke-linejoin="round"/>`;
  const bolt = (x, y, s, fill = LIME) => `<path transform="translate(${x} ${y}) scale(${s})" d="M4-12-6 2H0L-4 12 7-3H1Z" fill="${fill}" stroke="${INK}" stroke-width="${2.4 / s}" stroke-linejoin="round"/>`;
  const wrap = (inner, box = '0 0 120 120', extra = '') => `<svg class="hog" viewBox="${box}" aria-hidden="true" focusable="false" ${extra}>${inner}</svg>`;

  const mohawk = c => [-126, -108, -90, -72, -54].map((a, i) => `<path d="M${at(60, 64, 30, a - 15)}L${at(60, 64, [54, 60, 62, 60, 54][i], a)}L${at(60, 64, 30, a + 15)}Z" fill="${c}" ${line}/>`).join('');
  const EYES = {
    open: `<ellipse cx="46" cy="68" rx="6" ry="7.6" fill="${INK}"/><ellipse cx="74" cy="68" rx="6" ry="7.6" fill="${INK}"/><circle cx="48.2" cy="65" r="2.3" fill="#fff"/><circle cx="76.2" cy="65" r="2.3" fill="#fff"/><circle cx="44" cy="71" r="1.2" fill="#fff"/><circle cx="72" cy="71" r="1.2" fill="#fff"/><path d="M40 63 35 59M80 63 85 59" ${line}/>`,
    shut: `<path d="M39 68q7 6 14 0M67 68q7 6 14 0M39 69l-4 2M81 69l4 2" fill="none" ${line}/>`,
    side: `<ellipse cx="46" cy="68" rx="6.5" ry="7.6" fill="#fff" ${line}/><ellipse cx="74" cy="68" rx="6.5" ry="7.6" fill="#fff" ${line}/><circle cx="48.5" cy="66" r="3.4" fill="${INK}"/><circle cx="76.500" cy="66" r="3.4" fill="${INK}"/><path d="M68 55q6-4 12-1" fill="none" ${line}/>`,
    love: heart(46, 68, .72, PINK, 2.2) + heart(74, 68, .72, PINK, 2.2)
  };
  const paws = `<ellipse cx="44" cy="96" rx="7" ry="5.5" fill="${FACE}" ${line}/><ellipse cx="76" cy="96" rx="7" ry="5.5" fill="${FACE}" ${line}/>`;
  const HOLD = {
    none: `<ellipse cx="47" cy="99" rx="6.5" ry="5" fill="${FACE}" ${line}/><ellipse cx="73" cy="99" rx="6.5" ry="5" fill="${FACE}" ${line}/>`,
    heart: heart(60, 102, 1.2) + paws,
    berry: `<g transform="translate(0 5)"><path d="M60 112C44 106 45 88 60 90 75 88 76 106 60 112Z" fill="#ff3d5a" ${line}/><path d="M50 90l10-5 10 5-10 4Z" fill="${LIME}" ${line}/><path d="M55 98v.1M65 98v.1M60 104v.1" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></g>${paws}`,
    guitar: `<g transform="rotate(-24 60 98)"><path d="M58 94H104v7H58Z" fill="#fff" ${line}/><path d="M104 91h11v13h-11Z" fill="${INK}"/><path d="M62 97 24 80 34 97 24 114Z" fill="${LIME}" ${line}/><path d="M44 97h60" stroke="${INK}" stroke-width="1.6"/></g>${paws}`
  };
  // One sitting hedgehog, facing front.
  function hog({ hair = PINK, eyes = 'open', hold = 'none', extra = '', bow = true, patch = false } = {}) {
    return wrap(`<ellipse cx="45" cy="111" rx="9" ry="5" fill="${FACE}" ${line}/><ellipse cx="75" cy="111" rx="9" ry="5" fill="${FACE}" ${line}/>
      <path d="${burst(60, 65, 51, 41, 19, 90, 450)}Z" fill="${QUILL}" ${line}/>${mohawk(hair)}
      <path d="M24 70l5-3M27 84l5-2M96 70l-5-3M93 84l-5-2" stroke="#a77d98" stroke-width="3" stroke-linecap="round"/>
      <circle cx="33" cy="46" r="8.500" fill="${FACE}" ${line}/><circle cx="87" cy="46" r="8.500" fill="${FACE}" ${line}/>
      <path d="M60 50C67 40 91 43 91 67 91 88 77 99 60 99 43 99 29 88 29 67 29 43 53 40 60 50Z" fill="${FACE}" ${line}/>
      ${patch ? star(74, 67, 14, PINK, 2) : ''}${EYES[eyes]}
      <ellipse cx="38" cy="80" rx="5.500" ry="3.600" fill="#ff9dc6"/><ellipse cx="82" cy="80" rx="5.500" ry="3.600" fill="#ff9dc6"/>
      <ellipse cx="60" cy="77" rx="5" ry="3.800" fill="${INK}"/><path d="M54 84q3 4 6 0 3 4 6 0" fill="none" ${line}/>
      <path d="M27 50v9" stroke="#fff" stroke-width="4.500" stroke-linecap="round"/><path d="M25 50v8a2.500 2.500 0 0 0 5 0v-8" fill="none" stroke="${INK}" stroke-width="2"/>
      ${bow ? `<path d="M88 38 76 30v15ZM88 38l12-8v15Z" fill="${hair === PINK ? LIME : PINK}" ${line}/><circle cx="88" cy="38" r="3.600" fill="#fff" ${line}/>` : ''}
      ${HOLD[hold]}${extra}`);
  }
  // A walking one, seen from the side.
  const walker = (x, hair, item = '') => `<g transform="translate(${x} 0)"><path d="M22 48v7M34 49v6M50 49v6M60 48v7" ${line} stroke-width="5"/><path d="${burst(42, 44, 35, 27, 10, 172, 352)}L70 48H15Z" fill="${QUILL}" ${line}/>${[-122, -98, -74].map((a, i) => `<path d="M${at(42, 44, 21, a - 16)}L${at(42, 44, [43, 46, 42][i], a)}L${at(42, 44, 21, a + 16)}Z" fill="${hair}" ${line}/>`).join('')}<path d="M54 27C66 24 74 33 83 41 86 45 82 49 76 49H57C50 44 49 31 54 27Z" fill="${FACE}" ${line}/><circle cx="83" cy="42" r="3.600" fill="${INK}"/><circle cx="68" cy="37" r="3" fill="${INK}"/><circle cx="69" cy="36" r="1" fill="#fff"/><circle cx="56" cy="29" r="5" fill="${FACE}" ${line}/><ellipse cx="66" cy="44" rx="3.500" ry="2" fill="#ff9dc6"/>${item}</g>`;
  const parade = () => wrap(walker(4, PINK) + star(104, 38, 8, LIME) + walker(112, LIME) + heart(214, 40, .8) + walker(222, LILAC) + bolt(322, 38, .9) , '0 -6 336 66', 'data-parade');
  const zzz = `<path d="M96 18h10l-10 11h10M110 4h7l-7 8h7" fill="none" ${line}/>`;
  const POSES = {
    hello: () => hog({ patch: true }),
    rock: () => hog({ hair: PINK, hold: 'guitar', patch: true, extra: bolt(12, 24, 1) }),
    cozy: () => hog({ hair: LILAC, eyes: 'shut', hold: 'heart' }),
    snack: () => hog({ hair: LIME, hold: 'berry' }),
    wait: () => hog({ hair: AQUA, eyes: 'side', extra: star(12, 24, 8, LIME) }),
    sleepy: () => hog({ hair: LILAC, eyes: 'shut', extra: zzz, bow: false }),
    love: () => hog({ eyes: 'love', hold: 'heart', extra: heart(14, 22, .9) + heart(106, 16, .7, LIME) })
  };
  // Hype on tap. Company and compliments only, never health advice.
  const HYPE = {
    any: ['You are the main character AND the soundtrack.', 'Tiny spikes. Massive attitude.', 'Too cute to be polite.', 'Loud hair, soft heart, zero apologies.', 'You could headline any stage.', 'Make some noise, gorgeous.', 'Sharp looks. Sharper brain.', 'Certified icon. I checked.', 'The mirror called. It said wow.', 'You are somebody’s favorite person.', 'Go on then, take over the world.', 'Hot. Smart. Slightly feral. Perfect.', 'I got this mohawk to be more like you.', 'Whatever it is, you’ve got it.', 'Rules? In this outfit?', 'You sparkle AND you bite.', 'Ten out of ten. Would curl up with.', 'Your vibe is a guitar solo.'],
    period: ['Blanket. Snacks. Loud music. You rule.', 'Still iconic in sweatpants.', 'Bleeding and still running the show? Punk.', 'Curl up. The world can wait.'],
    due: ['Hide the good snacks. You’ve earned them.', 'Prickly today? Same. We look amazing.'],
    late: ['Here with you, whatever happens.', 'Bodies keep their own time. You’re still a star.']
  };
  root.Hogs = { ...POSES, parade, HYPE };
})(globalThis);
