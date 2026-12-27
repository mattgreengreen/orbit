{
const O = Orbit, KEY = 'orbit.v1';
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const view = $('#view'), sheet = $('#sheet'), nav = $('nav');
const CHEV = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const FLOW_LABEL = { spotting: 'Spotting', light: 'Light', medium: 'Medium', heavy: 'Heavy', unsure: 'Not sure' };
let data = null, today = O.todayNumber(), month = null, marking = null, span = 6, report = { months: 6, symptoms: true, moods: false, private: false }, openDay = null, saveFailed = false, unreadable = null;

/* Saving: everything lives on this phone, nowhere else. In the Android app that is the app's
   private file (window.OrbitAndroid, see MainActivity.java); in a browser it is localStorage. */
const native = window.OrbitAndroid;
const store = native ? {
  get: () => native.load() || null,
  set: text => { if (!native.store(text)) throw new Error('not saved'); },
  clear: () => native.clear()
} : {
  get: () => localStorage.getItem(KEY),
  set: text => localStorage.setItem(KEY, text),
  clear: () => { localStorage.removeItem(KEY); return localStorage.getItem(KEY) === null; }
};
function load() {
  try {
    const raw = store.get();
    if (!raw) return null;
    try { return O.clean(JSON.parse(raw)); } catch { unreadable = raw; return null; }
  } catch { saveFailed = true; return null; }
}
function save() {
  try { store.set(JSON.stringify(data)); saveFailed = false; } catch { saveFailed = true; }
  notice();
}
const hasLogs = () => data && Object.keys(data.days).length > 0;

/* Looks: classic, or punk hedgehogs. Decoration only; the words and dates stay the same. */
const punk = () => data?.look === 'hog';
const pal = (pose, up) => punk() ? `<button type="button" class="pal${up ? ' up' : ''}" data-pal aria-label="Tap the hedgehog for a boost">${Hogs[pose]()}</button>` : '';
const parade = () => punk() ? `<button type="button" class="parade" data-pal aria-label="Tap the hedgehogs for a boost">${Hogs.parade()}</button>` : '';
function applyLook() {
  const root = document.documentElement;
  if (punk()) root.dataset.look = 'hog'; else delete root.dataset.look;
  const top = getComputedStyle(root).getPropertyValue('--bar-top').trim();
  $$('meta[name=theme-color]').forEach(m => m.content = top);
  native?.colors?.(top, getComputedStyle(root).getPropertyValue('--bar-bottom').trim());
}
function setLook(look) { data.look = look; save(); render(); toast(punk() ? 'Punk hedgehogs are in' : 'Back to the classic look'); }
let taps = [], lastLine = '';
function hype(b) {
  const now = performance.now(); taps = [...taps.filter(t => now - t < 1000), now];
  const e = O.estimate(data, today), own = e.last?.ongoing ? 'period' : e.state;
  const lines = [...Hogs.HYPE.any, ...(Hogs.HYPE[own] || []), ...(Hogs.HYPE[own] || [])].filter(l => l !== lastLine);
  lastLine = lines[Math.floor(Math.random() * lines.length)];
  $('.bubble')?.remove();
  const at = b.getBoundingClientRect(), p = document.createElement('p');
  p.className = 'bubble'; p.setAttribute('role', 'status'); p.textContent = lastLine; document.body.append(p);
  const x = Math.min(Math.max(at.left + at.width / 2 - p.offsetWidth / 2, 12), innerWidth - p.offsetWidth - 12);
  p.style.left = `${x}px`; p.style.top = `${Math.max(at.top - p.offsetHeight - 8, 8) + scrollY}px`; p.style.setProperty('--tail', `${at.left + at.width / 2 - x}px`);
  clearTimeout(hype.t); hype.t = setTimeout(() => p.remove(), 3800);
  b.classList.remove('boing'); void b.offsetWidth; b.classList.add('boing');
  if (taps.length >= 3) { taps = []; rain(); }
}
function rain() {
  $('.rain')?.remove();
  const box = document.createElement('div'), poses = ['hello', 'rock', 'cozy', 'snack', 'wait', 'sleepy', 'love'], still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.className = 'rain'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({ length: still ? 14 : 42 }, (_, i) => {
    const size = 38 + Math.random() * 46;
    return `<span style="left:${(Math.random() * 100).toFixed(1)}%;width:${size.toFixed(0)}px;margin-left:${(-size / 2).toFixed(0)}px;--spin:${Math.round(Math.random() * 720 - 360)}deg;--wait:${(Math.random() * 1.8).toFixed(2)}s;--fall:${(1.9 + Math.random() * 1.5).toFixed(2)}s;--y:${Math.round(Math.random() * 85)}vh">${Hogs[poses[i % poses.length]]()}</span>`;
  }).join('');
  document.body.append(box); clearTimeout(rain.t); rain.t = setTimeout(() => box.remove(), still ? 2600 : 5400);
}

/* Dates and words */
const fmt = (n, o) => new Date(n * 864e5).toLocaleDateString(undefined, { timeZone: 'UTC', ...o });
const short = n => fmt(n, { day: 'numeric', month: 'short' }).replace(/ /g, '\u00a0'); // keeps a date on one line
const long = n => fmt(n, { weekday: 'long', day: 'numeric', month: 'long' });
const range = (a, b) => a === b ? short(a) : `${short(a)} to ${short(b)}`;
const days = n => `${n} day${n === 1 ? '' : 's'}`;
const cycleWord = n => `${n} cycle${n === 1 ? '' : 's'}`;

function toast(text, undo) {
  const t = $('#toast'); t.textContent = text; t.hidden = false;
  if (undo) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Undo';
    b.onclick = () => { data = undo; save(); render(); toast('Undone'); };
    t.append(b);
  }
  clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, undo ? 8000 : 3500);
}
const copyOf = () => structuredClone(data);
function notice() {
  const n = $('#notice'), b = $('button', n);
  let text = '', label = '', act = null;
  if (saveFailed) text = native ? 'Orbit could not save, so what you log will be lost when you close it. Check that this phone has free storage.' : 'This browser is not letting Orbit save, so what you log will be lost when you close it. Private browsing or full storage can cause this.';
  else if (data?.sample) { text = 'You are looking at sample data.'; label = 'Clear and start mine'; act = () => ask('Clear the sample?', 'This removes the sample data and anything you added to it.', 'Clear and start mine', () => { wipe(); data = null; month = null; history.replaceState(null, '', '#today'); render(); scrollTo(0, 0); }, true); }
  $('p', n).textContent = text; b.textContent = label; b.hidden = !label; b.onclick = act; n.hidden = !text;
}
function wipe() {
  try { return store.clear(); } catch { return false; }
}

/* What the estimate means, in words. Every prediction says it is one. */
function words(e) {
  const s = e.stats;
  const why = {
    history: `Estimated from your last ${cycleWord(s?.count)}, which ran ${s?.shortest === s?.longest ? days(s?.shortest) : `${s?.shortest} to ${s?.longest} days`}.`,
    early: `An early estimate from only ${cycleWord(s?.count)}. It gets better after ${O.RULES.enoughCycles}.`,
    entered: `A rough guess from the ${data.usualCycle}-day cycle you entered. Your own history will replace it.`,
    typical: 'There is no history to go on yet. This is just the usual range for adults, 24 to 38 days.'
  }[e.basis];
  if (e.state === 'none') return ['No period logged yet', 'Log the first day of your period and Orbit will start counting from there.'];
  if (e.state === 'stale') return ['No period logged for a while', `The last one started ${e.day - 1} days ago. If you forgot to log some, add them in History. If not, and you are not pregnant or breastfeeding, it is worth talking to a doctor.`];
  if (e.state === 'late') return [e.expected === null ? 'Later than most cycles' : `${days(e.lateBy)} later than estimated`, `${e.expected === null ? '' : `The estimate was around ${short(e.expected)}. `}Cycles often shift, and an estimate can simply be wrong. Log your period when it starts.`];
  const irregular = s.irregular ? ` They vary by ${s.longest - s.shortest} days, so treat this as a wide guess.` : '';
  if (e.state === 'due') return [`Period could start any day, up to ${short(e.latest)}`, why + irregular];
  return [`Next period likely ${range(e.earliest, e.latest)}`, why + irregular];
}

/* The orbit: one dot per day of the estimated cycle, nearer days drawn larger. */
function sky(e) {
  const known = e.length ?? null, N = Math.max(known ?? 28, e.day || 0), W = 360, cx = 180, cy = 128, rx = 158, ry = 92, tilt = -12 * Math.PI / 180;
  const at = i => {
    const a = -Math.PI / 2 + i / N * 2 * Math.PI, x = rx * Math.cos(a), y = ry * Math.sin(a);
    return [cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt), 1 + .42 * Math.sin(a)];
  };
  let dots = '', me = '';
  if (e.state !== 'none') for (let i = 0; i < N; i++) {
    const n = e.last.start + i, [x, y, z] = at(i), past = n <= today, p = `cx="${x.toFixed(1)}" cy="${y.toFixed(1)}"`;
    const flow = data.days[O.toISO(n)]?.flow, bleed = past && (flow && flow !== 'spotting' || n <= e.last.end);
    const guess = !past && (n >= e.earliest || e.last.ongoing && i < e.periodDays);
    const fert = e.fertile && n >= e.fertile.from && n <= e.fertile.to;
    if (known === null && !past) continue;
    if (n === today && punk()) { const w = Math.max(40, 50 * z); me = `${bleed ? `<circle ${p} r="${(w * .56).toFixed(1)}" fill="var(--beet)"/>` : ''}<svg x="${(x - w / 2).toFixed(1)}" y="${(y - w * .56).toFixed(1)}" width="${w.toFixed(1)}" height="${w.toFixed(1)}">${Hogs.hello()}</svg>`; continue; }
    if (n === today) { me = `<circle ${p} r="${(15 * z).toFixed(1)}" fill="${bleed ? 'var(--beet)' : 'var(--on-field)'}" stroke="var(--field)" stroke-width="4"/>${bleed ? `<circle ${p} r="${(15 * z + 3).toFixed(1)}" fill="none" stroke="var(--on-field)" stroke-width="2.5"/>` : ''}`; continue; }
    dots += bleed ? `<circle ${p} r="${(8 * z).toFixed(1)}" fill="var(--beet)"/>`
      : guess ? `<circle ${p} r="${Math.max(5.5, 6.5 * z).toFixed(1)}" fill="none" stroke="var(--beet)" stroke-width="2" stroke-dasharray="3 2.4"/>`
      : fert ? `<circle ${p} r="${(6 * z).toFixed(1)}" fill="var(--blue)"/>`
      : `<circle ${p} r="${(3 * z).toFixed(1)}" fill="var(--on-field)" opacity="${past ? 1 : .55}"/>`;
  }
  const label = e.state === 'none' ? 'No cycle started yet' : `Day ${e.day} of your cycle${known ? `, estimated length ${known} days` : ''}`;
  const mid = e.state === 'none' ? '' : `<text x="${cx}" y="${cy + 24}" font-size="84" font-weight="800" letter-spacing="-2">${e.day}</text><text x="${cx}" y="${cy - 46}" font-size="17" font-weight="600">Cycle day</text><text x="${cx}" y="${cy + 50}" font-size="16" font-weight="500">${e.last.ongoing ? `Period day ${today - e.last.start + 1}` : !known ? '' : e.day > known ? `estimate was ${known}` : `of about ${known}`}</text>`;
  return `<svg id="sky" viewBox="0 0 ${W} 256" role="img" aria-label="${label}"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(-12 ${cx} ${cy})" fill="none" stroke="var(--on-field)" stroke-opacity=".22" stroke-width="1.5"/>${dots}${me}${mid}</svg>`;
}

const orbitKey = e => e.state === 'none' ? '' : `<div class="key">${[['k1', 'Period', true], ['k2', 'Estimated', !!e.length && ['ahead', 'due'].includes(e.state)], ['k5', 'May be fertile', !!e.fertile]].filter(k => k[2]).map(k => `<div><b class="${k[0]}"></b>${k[1]}</div>`).join('')}</div>`;
const chips = (name, list, chosen, labels = {}) => list.map(v => `<button type="button" data-set="${name}" data-v="${v}" aria-pressed="${[].concat(chosen || []).includes(v)}">${labels[v] || v}</button>`).join('');
const flowChips = d => chips('flow', O.FLOWS, d?.flow, FLOW_LABEL);
const DISCLAIMER = 'Estimates only. Do not use Orbit as birth control, to rule out pregnancy, or in place of medical advice.';

/* Screens */
function bleedingCard(e, d) {
  const ask = O.askEnd(data, today);
  if (d.flow) return `<h2>How heavy is it today?</h2><div class="chips flow" data-day="${today}">${flowChips(d)}</div><p class="soft small">Saved. ${d.flow === 'spotting' ? 'Spotting does not start a period. ' : ''}Tap it again to undo.</p>`;
  if (ask?.gap === 1) return `<h2>Still on your period today?</h2><div class="btns"><button class="btn main" type="button" data-still>Yes, still going</button><button class="btn" type="button" data-ended="${ask.end}">It ended ${short(ask.end)}</button></div>`;
  if (ask) return `<h2>When did your period end?</h2><p>You logged ${ask.start === ask.end ? short(ask.start) : range(ask.start, ask.end)}. Pick the last day and Orbit fills in the days between.</p><div class="chips">${Array.from({ length: Math.min(ask.gap, 9) }, (_, i) => `<button type="button" data-ended="${ask.end + i}">${short(ask.end + i)}</button>`).join('')}<button type="button" data-still>Still going</button></div>`;
  return `<h2>${e.state === 'ahead' ? 'Log your period' : 'Has your period started?'}</h2><div class="btns"><button class="btn main" type="button" data-started>It started today</button><button class="btn" type="button" data-markdays>It started earlier</button></div>`;
}
/* Say it in words: say.js reads the sentence, and she sees what it understood before adding it. */
let draft = '';
const heard = () => Say.read(draft, { today, custom: data.custom, period: O.periods(data, today).at(-1) });
const heardTags = x => [x.flow && { spotting: 'Spotting', unsure: 'Period' }[x.flow] || x.flow && `${FLOW_LABEL[x.flow]} bleeding`, ...x.symptoms, ...x.moods, x.discharge && `${x.discharge} discharge`, x.sex && `${x.sex} sex`, x.end && `Period ended ${short(x.end)}`].filter(Boolean);
const dayName = n => n === today ? 'today' : n === today - 1 ? 'yesterday' : fmt(n, { weekday: 'short', day: 'numeric', month: 'short' });
function sayPreview() {
  const box = $('#say-preview'), list = draft.trim() ? heard() : [];
  box.replaceChildren(...list.map(x => {
    const row = document.createElement('div'), title = document.createElement('p'), tags = heardTags(x);
    title.className = 'small'; title.textContent = `Adds to ${dayName(x.day)}:`; row.append(title);
    if (tags.length) { const ul = document.createElement('ul'); tags.forEach(t => { const li = document.createElement('li'); li.textContent = t; ul.append(li); }); row.append(ul); }
    if (x.note) { const p = document.createElement('p'); p.className = 'small'; p.textContent = `Note: “${x.note}”`; row.append(p); }
    return row;
  }));
  if (list.some(x => x.flow && x.flow !== 'spotting') && O.periods(Say.apply(copyOf(), list), today).length > O.periods(data, today).length) {
    const p = document.createElement('p'); p.className = 'small'; p.textContent = 'This starts a new period.'; box.append(p);
  }
  $('#say-add').hidden = !list.length;
}
function todayView() {
  const e = O.estimate(data, today), [head, sub] = words(e), d = data.days[O.toISO(today)] || {}, near = O.expect(data, today);
  const more = [d.flow === 'spotting' && 'spotting', d.discharge && `${d.discharge.toLowerCase()} discharge`, d.sex && `${d.sex.toLowerCase()} sex`, d.note && 'a note'].filter(Boolean);
  const on = [...(d.symptoms || []), ...(d.moods || [])];
  let fert = '';
  if (data.showFertile && ['ahead', 'due'].includes(e.state)) {
    if (e.stats.irregular) fert = 'Your cycles vary too much to estimate fertile days in a useful way.';
    else if (!e.fertile) fert = 'Fertile days need at least one full cycle, or your usual cycle length.';
    else if (today > e.fertile.to) fert = `Estimated fertile days have probably passed for this cycle (${range(e.fertile.from, e.fertile.to)}).`;
    else fert = `${today >= e.fertile.from ? 'You may be in your fertile days now. ' : ''}Estimated from ${range(e.fertile.from, e.fertile.to)}. Pregnancy is possible outside these dates too.`;
  }
  view.innerHTML = `<div class="field"><div class="wrap"><div class="split top"><p class="date">${long(today)}</p><button type="button" class="look" data-look aria-pressed="${punk()}" aria-label="Punk hedgehog look">${Hogs.hello()}</button></div>${sky(e)}${orbitKey(e)}<h1>${head}</h1><p>${sub}</p></div>${pal(e.last?.ongoing ? 'cozy' : { ahead: 'rock', due: 'snack', late: 'wait' }[e.state] || 'hello')}</div>
  <form class="band wrap stack" id="say" novalidate><label for="say-text"><h2>What’s going on today?</h2><small>Type it in your own words, or use the microphone on your keyboard.</small></label><textarea id="say-text" rows="2" maxlength="1000" enterkeyhint="done" autocapitalize="sentences" placeholder="bad cramps, light flow, exhausted"></textarea><div id="say-preview" role="status"></div><button class="btn main" id="say-add" hidden>Add</button></form>
  <section class="wrap stack" style="padding-bottom:28px">${bleedingCard(e, d)}</section>
  <section class="wrap stack" style="padding-bottom:28px"><h2>Or tap how you feel</h2><div class="chips" data-day="${today}">${O.quick(data, today).map(t => `<button type="button" data-set="${O.MOODS.includes(t) ? 'moods' : 'symptoms'}" data-v="${t}" aria-pressed="${on.includes(t)}">${t}</button>`).join('')}<button type="button" class="more" data-open="${today}">More…</button></div>${more.length ? `<p class="soft small">Also logged today: ${more.join(', ')}.</p>` : ''}</section>
  ${near.tags.length ? `<section class="wrap stack" style="padding-bottom:28px"><h2>Often around now for you</h2><div class="list">${near.tags.map(t => `<div class="split"><b>${t.name}</b><span class="soft">${t.n} of your last ${near.of} cycles</span></div>`).join('')}</div><p class="soft small">What you logged at this point in past cycles, looking 3 days ahead. This time may be different.</p></section>` : ''}
  ${fert ? `<section class="wrap stack" style="padding-bottom:28px"><h2>Fertile days</h2><p>${fert}</p><div><button class="btn" type="button" data-go="conception">Best timing for conception</button></div></section>` : ''}
  ${backupDue() ? `<section class="wrap stack" style="padding-bottom:28px"><h2>Keep your history safe</h2><p>${data.backupAt ? `Your last backup was ${short(O.toDay(data.backupAt))}.` : 'You have not saved a backup yet.'} If this phone is lost, a backup is the only way to get your logs back.</p><div class="btns"><button class="btn" type="button" data-export>Save a backup</button><button class="btn plain" type="button" data-later>Not now</button></div></section>` : ''}
  <p class="wrap soft small">${DISCLAIMER}</p>${parade()}`;
  $('#say-text').value = draft; sayPreview();
}
// Once there is something worth losing, and at most every 30 days.
function backupDue() {
  const last = Math.max(...[data.backupAt, data.nudgedAt].filter(Boolean).map(O.toDay), 0);
  return !data.sample && Object.keys(data.days).length >= 10 && today - last >= 30;
}

const firstWeekday = (() => { try { const l = new Intl.Locale(navigator.language); return (l.getWeekInfo?.() || l.weekInfo).firstDay % 7; } catch { return 0; } })();
function calendarView() {
  month ??= O.toISO(today).slice(0, 7);
  const [y, m] = month.split('-').map(Number), first = Date.UTC(y, m - 1, 1) / 864e5, count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const e = O.estimate(data, today), lead = (new Date(first * 864e5).getUTCDay() - firstWeekday + 7) % 7;
  const names = Array.from({ length: 7 }, (_, i) => `<span>${fmt(3 + firstWeekday + i, { weekday: 'narrow' })}</span>`).join('');
  let cells = '<span></span>'.repeat(lead);
  for (let n = first; n < first + count; n++) {
    if (marking) {
      const on = marking.has(O.toISO(n));
      cells += `<button type="button" class="mark ${on ? 'bleed' : ''} ${n === today ? 'today' : ''}" data-mark="${n}" aria-pressed="${on}" ${n > today ? 'disabled' : ''} aria-label="${long(n)}"><i></i>${n - first + 1}</button>`;
      continue;
    }
    const d = data.days[O.toISO(n)] || {}, cls = [], say = [], isFert = x => e.upcoming?.some(u => u.fertile && x >= u.fertile.from && x <= u.fertile.to);
    const bleed = d.flow && d.flow !== 'spotting';
    if (bleed) { cls.push('bleed'); say.push(d.flow === 'unsure' ? 'bleeding, amount not set' : `${FLOW_LABEL[d.flow]} bleeding`); }
    else if (n >= today && (e.upcoming?.some(u => n >= u.start && n <= u.end) || e.last?.ongoing && n > today && n < e.last.start + e.periodDays)) { cls.push('guess'); say.push('estimated period'); }
    if (isFert(n)) { cls.push('fert', ...(isFert(n - 1) ? [] : ['from']), ...(isFert(n + 1) ? [] : ['to'])); say.push('estimated fertile day'); }
    if (d.flow === 'spotting') { cls.push('dot', 'spot'); say.push('spotting'); }
    else if (Object.keys(d).some(k => k !== 'flow')) { cls.push('dot'); say.push('notes logged'); }
    if (n === today) { cls.push('today'); say.push('today'); }
    cells += `<button type="button" class="${cls.join(' ')}" data-open="${n}" ${n > today ? 'disabled' : ''} aria-label="${long(n)}${say.length ? ', ' + say.join(', ') : ''}"><i></i>${n - first + 1}</button>`;
  }
  const none = e.state === 'late' || e.state === 'stale' ? 'Estimates start again once you log your next period.' : !e.upcoming?.length ? 'Estimated days appear here once there is a cycle length to work from.' : 'Months further ahead are less certain.';
  view.innerHTML = `<section class="band wrap"><div class="split"><button class="arrow" type="button" data-month="-1" aria-label="Previous month">${CHEV('M15 5l-7 7 7 7')}</button><h1 style="font-size:28px" aria-live="polite">${fmt(first, { month: 'long', year: 'numeric' })}</h1><button class="arrow" type="button" data-month="1" aria-label="Next month">${CHEV('M9 5l7 7-7 7')}</button></div>
  <div class="cal">${names}${cells}</div>
  ${marking ? `<div class="stack" style="margin-top:18px"><h2>Mark your period</h2><p>Tap every day you bled. Use the arrows for other months. Amounts you already logged are kept.</p></div><div class="bar-actions"><div><button class="btn" type="button" data-unmark>Cancel</button><button class="btn main" type="button" data-savemarks>Save period days</button></div></div></section>` : `
  <div class="key"><div><b class="k1"></b>Period</div><div><b class="k2"></b>Estimated period</div>${data.showFertile ? '<div><b class="k3"></b>Estimated fertile</div>' : ''}<div><b class="k4"></b>Other logs</div></div>
  <div class="stack" style="margin-top:22px"><div class="btns"><button class="btn main" type="button" data-markdays>Mark period days</button>${month !== O.toISO(today).slice(0, 7) ? '<button class="btn" type="button" data-month="0">Back to this month</button>' : ''}</div><p>Tap a day to log how you felt or how heavy it was. ${none}</p><p class="soft small">${DISCLAIMER}</p></div></section>${parade()}`}`;
}

function historyView() {
  const s = O.stats(data, today), all = O.cycles(data, today).reverse(), last = O.periods(data, today).at(-1), R = O.RULES;
  const scale = Math.max(38, ...all.map(c => Math.min(c.length, 60)));
  const bar = c => `<button type="button" class="${c.used ? '' : 'off'}" data-cycle="${c.start}" aria-label="Cycle from ${short(c.start)}, ${days(c.length)}, period ${days(c.period)}${c.used ? '' : ', left out of averages'}"><span class="small">${short(c.start)}</span><span class="bar" style="width:${Math.min(100, c.length / scale * 100)}%"><em style="width:${Math.min(100, c.period / c.length * 100)}%"></em><u>${c.length}</u></span></button>`;
  const heads = [];
  if (s.count >= R.enoughCycles) {
    if (s.cycle < R.typicalMin || s.cycle > R.typicalMax) heads.push(`Your average cycle is outside the usual ${R.typicalMin} to ${R.typicalMax} days.`);
    if (s.irregular) heads.push(`Your recent cycles differ by ${s.longest - s.shortest} days. A difference of up to about 9 is typical.`);
  }
  if (s.period > 8) heads.push('Your periods average more than 8 days.');
  view.innerHTML = `<div class="field"><div class="wrap stack" style="gap:20px"><h1>${s.count ? `Your cycles average ${days(s.cycle)}` : 'Your history starts with two periods'}</h1>
  ${s.count ? `<div class="figs"><div><b>${s.shortest}</b><span>shortest cycle, in days</span></div><div><b>${s.longest}</b><span>longest cycle, in days</span></div><div><b>${s.period ?? '–'}</b><span>average period, in days</span></div></div><p>From your latest ${cycleWord(s.count)}${s.count < R.enoughCycles ? ', so these numbers will move' : ''}.</p>` : '<p>A cycle runs from the first day of one period to the day before the next. Add past periods you remember to get estimates sooner.</p>'}<div class="btns"><button class="btn" type="button" data-go="trends">See trends</button><button class="btn" type="button" data-go="summary">Doctor summary</button></div></div>${pal('snack', true)}</div>
  <section class="band wrap stack"><h2>Cycles</h2>
  ${last ? `<p>${last.ongoing ? 'Current period' : 'Latest period'} started ${short(last.start)}, ${days(last.length)}${last.ongoing ? ' so far' : ''}.</p>` : ''}
  ${all.length ? `<div class="bars">${all.map(bar).join('')}</div><p class="soft small">The darker part is the period, the number is the cycle length in days. Tap a cycle to leave it out of your averages, or put it back. Faded cycles are left out. Cycles under ${R.minCycle} or over ${R.maxCycle} days always are, because a period was probably missed or it was bleeding between periods.</p>` : ''}
  <div><button class="btn main" type="button" data-add>Add a past period</button></div></section>
  ${heads.length ? `<section class="wrap stack" style="padding-bottom:26px"><h2>Worth knowing</h2>${heads.map(h => `<p>${h}</p>`).join('')}<p>This can be normal for you, and it is also a fair thing to mention to a doctor or nurse.</p></section>` : ''}
  <p class="wrap soft small">${DISCLAIMER}</p>${parade()}`;
}

/* Trends */
const back = (title, to = 'history', label = 'Back to History') => `<div class="split" style="justify-content:flex-start;margin-inline-start:-12px"><button class="arrow" type="button" data-go="${to}" aria-label="${label}">${CHEV('M15 5l-7 7 7 7')}</button><h1 style="font-size:28px">${title}</h1></div>`;
const pickOne = (name, list, now) => `<div class="chips">${list.map(([v, label]) => `<button type="button" data-${name}="${v}" aria-pressed="${v === now}">${label}</button>`).join('')}</div>`;
function lengthChart(cs) {
  const W = 340, H = 170, x0 = 30, x1 = 326, y0 = 142, y1 = 16, ls = cs.map(c => c.length);
  const lo = Math.min(22, ...ls) - 1, hi = Math.max(40, ...ls) + 1, y = v => y0 - (v - lo) / (hi - lo) * (y0 - y1), x = i => cs.length === 1 ? (x0 + x1) / 2 : x0 + 14 + i / (cs.length - 1) * (x1 - x0 - 28);
  const pts = cs.map((c, i) => [x(i), y(c.length)]), all = cs.length <= 8, max = ls.indexOf(Math.max(...ls)), min = ls.indexOf(Math.min(...ls));
  const dates = cs.length < 3 ? cs.map((_, i) => i) : [0, cs.length - 1];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cycle lengths, oldest first: ${ls.join(', ')} days"><rect x="${x0}" y="${y(38)}" width="${x1 - x0}" height="${y(24) - y(38)}" rx="4" fill="var(--sky)"/><text x="${x0 - 6}" y="${y(38) + 5}" text-anchor="end">38</text><text x="${x0 - 6}" y="${y(24) + 5}" text-anchor="end">24</text>
  <polyline points="${pts.map(p => p.map(n => n.toFixed(1)).join()).join(' ')}" fill="none" stroke="var(--beet)" stroke-width="2" stroke-linejoin="round"/>${pts.map(([a, b], i) => `<circle cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="5" fill="var(--beet)" stroke="var(--bg)" stroke-width="2"/>${all || i === max || i === min || i === cs.length - 1 ? `<text x="${a.toFixed(1)}" y="${(b - 11).toFixed(1)}" text-anchor="middle" class="v">${ls[i]}</text>` : ''}`).join('')}
  ${dates.map(i => `<text x="${x(i)}" y="${H - 6}" text-anchor="${cs.length > 2 ? i ? 'end' : 'start' : 'middle'}">${short(cs[i].start)}</text>`).join('')}</svg>`;
}
function strip(f, t) {
  const top = Math.max(...Object.values(f.byDay));
  const when = f.before > f.total / 2 ? 'mostly in the week before your next period' : f.focus ? f.focus.from === f.focus.to ? `mostly on cycle day ${f.focus.from}` : `mostly on cycle days ${f.focus.from} to ${f.focus.to}` : 'spread through the cycle';
  return `<div class="tag"><h3>${f.name}</h3><p class="small">In ${f.inCycles} of ${cycleWord(t.cycles.length)}, ${when}.</p><div class="strip" aria-hidden="true">${Array.from({ length: t.days }, (_, i) => { const v = f.byDay[i + 1] || 0; return `<i${v ? ` style="background:color-mix(in srgb,var(--beet) ${Math.round(35 + 65 * v / top)}%,var(--bg))"` : ''}></i>`; }).join('')}</div></div>`;
}
function trendsView() {
  const t = O.trends(data, today, span), n = t.cycles.length, all = O.trends(data, today).cycles.length;
  const say = !n ? '' : t.change ? { steady: `Your cycle length has been steady. ${t.change.recent === t.change.earlier ? `Both the latest 3 and the ones before averaged ${t.change.recent} days.` : `The latest 3 averaged ${t.change.recent} days, and the ones before averaged ${t.change.earlier}.`}`, longer: `Your latest 3 cycles were longer, averaging ${t.change.recent} days against ${t.change.earlier} before.`, shorter: `Your latest 3 cycles were shorter, averaging ${t.change.recent} days against ${t.change.earlier} before.` }[t.change.direction] : `Orbit compares recent cycles with earlier ones once you have 6. You have ${all}.`;
  const row = (title, list) => list.length ? `<section class="wrap stack" style="padding-bottom:28px;gap:18px"><h2>${title}</h2>${list.map(f => strip(f, t)).join('')}<div class="ends small soft"><span>Day 1</span><span>Day ${t.days}</span></div></section>` : '';
  view.innerHTML = `<section class="band wrap stack">${back('Trends')}${n ? `${all > 3 ? pickOne('span', [[3, 'Last 3 cycles'], [6, 'Last 6'], [12, 'Last 12'], [0, 'All']].filter(([v]) => !v || v < all), span && span >= all ? 0 : span) : ''}
  <h2 style="margin-top:12px">Cycle length</h2><p>${say}</p>${lengthChart(t.cycles)}<p class="soft small">Days per cycle. The blue band is the usual range for adults, 24 to 38 days. Cycles you left out of your averages are not shown.</p>` : '<p>Trends need at least one full cycle, which means two periods. Add past periods you remember to get there sooner.</p><div><button class="btn main" type="button" data-add>Add a past period</button></div>'}</section>
  ${n ? row('Symptoms by cycle day', t.tags.filter(f => !f.mood)) + row('Moods by cycle day', t.tags.filter(f => f.mood)) : ''}
  ${n ? `<p class="wrap soft small">${t.tags.length ? 'Each strip runs from the first day of your period to the end of your cycle. Stronger color means you logged it on that day in more cycles. ' : 'Log a symptom or mood on at least three days and its timing shows up here. '}Orbit can only show what you logged, so a gap may just be a day you skipped.</p>` : ''}${parade()}`;
}

/* Best timing for conception. Every figure here comes from SOURCES; checked December 2026. */
const SOURCES = [
  ['American Society for Reproductive Medicine: optimizing natural fertility', 'https://www.asrm.org/practice-guidance/practice-committee-documents/optimizing-natural-fertility-a-committee-opinion-2021/'],
  ['Wilcox and others, 1995: timing of intercourse and conception', 'https://carta.anthropogeny.org/libraries/bibliography/timing-sexual-intercourse-relation-ovulation-effects-probability-conception'],
  ['Wilcox and others, 2000: how much the fertile window varies', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC27529'],
  ['US Office on Women’s Health: trying to conceive', 'https://www.womenshealth.gov/pregnancy/you-get-pregnant/trying-conceive'],
  ['Government of Canada: folic acid', 'https://www.canada.ca/en/public-health/services/pregnancy/folic-acid.html'],
  ['SOGC, Canada: before you conceive', 'https://www.pregnancyinfo.ca/before-you-conceive'],
  ['NHS: doing a pregnancy test', 'https://www.nhs.uk/pregnancy/trying-for-a-baby/doing-a-pregnancy-test/']
];
// Chance of conception from sex on one day of the window (Wilcox 1995, table 1).
const CHANCE = [['5 days before', 10], ['4 days before', 16], ['3 days before', 14], ['2 days before', 27], ['1 day before', 31], ['Ovulation day', 33]];
function conceptionView() {
  const c = O.conceive(data, today), when = c.best && range(c.best.from, c.best.to);
  const [head, sub] = {
    now: [`Your best days may be now, up to ${c.best && short(c.best.to)}`, `Orbit estimates ${when}. Sex every 1 to 2 days across those dates gives you the best chance.`],
    soon: [`Your best days are likely ${when}`, 'Sex every 1 to 2 days across those dates gives you the best chance.'],
    next: [`Next best days are likely ${when}`, 'This cycle’s best days have probably passed. These dates are less certain, and will update when your next period starts.'],
    irregular: ['Your cycles vary too much for useful dates', 'Your body’s own signs and ovulation tests, described below, will tell you more than a calendar can.'],
    late: ['Your period is later than estimated', 'If you have had sex this cycle, a pregnancy test can give you an answer. Orbit will estimate new dates once your next period starts.'],
    stale: ['No recent period to work from', 'Log your latest period and Orbit will estimate your best days.'],
    unknown: ['Orbit needs a cycle length first', 'Log two periods, or enter your usual cycle length under Data, to see your own dates.']
  }[c.state];
  const link = ([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a></li>`;
  view.innerHTML = `<div class="field"><div class="wrap stack">${back('Conception', 'today', 'Back to Today')}<h2 class="lead">${head}</h2><p>${sub}</p>${c.window ? `<p>The wider fertile window is about ${range(c.window.from, c.window.to)}.</p>` : ''}${c.sign ? `<p><b>You logged clear, stretchy discharge ${c.sign === today ? 'today' : `on ${short(c.sign)}`}.</b> That is often a sign that ovulation is close.</p>` : ''}</div>${pal('love')}</div>
  <section class="band wrap stack"><h2>The days before ovulation matter most</h2><p>Pregnancy can happen from sex in the 5 days before ovulation and on the day itself. Sperm can wait for the egg, but the egg lasts only 12 to 24 hours.</p>
  <div class="chance">${CHANCE.map(([d, p]) => `<div><span>${d}</span><div><i style="width:${p / 33 * 100}%"></i></div><b>${p}%</b></div>`).join('')}</div>
  <p class="soft small">Estimated chance of conceiving from sex on that one day, from a study of 217 women trying to conceive. Not every pregnancy continues, and your own chances depend on age and health.</p></section>
  <section class="wrap stack part"><h2>How often</h2><p>Every 1 to 2 days during the fertile window is the usual advice. In the same study, daily and every other day gave similar chances, so do what suits you both. There is no need to save up, and no position or lying down afterwards is known to help.</p></section>
  <section class="wrap stack part"><h2>Signs that say more than a date</h2><div class="list">
  <div><b>Discharge</b><p>It often turns clear, wet and stretchy, like raw egg white, as ovulation gets close. You can log this under Discharge.</p></div>
  <div><b>Ovulation tests</b><p>These urine tests pick up a hormone surge. After a positive test, ovulation usually comes within 2 days, so that day and the next two are good ones. About 7% of cycles give a false positive.</p></div>
  <div><b>Morning temperature</b><p>It rises slightly after ovulation. That confirms it happened, but it is too late to time sex for that cycle.</p></div></div></section>
  <section class="wrap stack part"><h2>How far to trust Orbit’s dates</h2><p>Orbit works from your period dates and assumes ovulation about 14 days before the next one. In one study, calendar apps picked the exact ovulation day at most 21% of the time, and the fertile window moves around even in regular cycles. That is why you see a range.</p></section>
  <section class="wrap stack part"><h2>Before and while you try</h2><div class="list">
  <div><b>Folic acid</b><p>Take a daily multivitamin with 0.4 mg, ideally from at least 3 months before pregnancy. If you have not started, start now. Some people need more, so ask a doctor or pharmacist.</p></div>
  <div><b>Smoking and alcohol</b><p>Smoking lowers fertility. Heavy drinking is best avoided while trying, and alcohol should stop completely in pregnancy.</p></div>
  <div><b>Medicines and conditions</b><p>Check them with a doctor before trying. Do not stop a prescribed medicine on your own.</p></div></div></section>
  <section class="wrap stack part"><h2>When to take a test</h2><p>Most pregnancy tests work from the first day of a missed period. If you are not sure when your period is due, test at least 21 days after you last had unprotected sex.</p></section>
  <section class="wrap stack part"><h2>When to get help</h2><p>Talk to a doctor after 12 months of trying, or after 6 months if you are 35 or older. Go sooner if your cycles are very irregular or absent, or if either of you has a condition that could affect fertility.</p></section>
  <section class="wrap stack part"><h2>Sources</h2><ul class="sources">${SOURCES.map(link).join('')}</ul><p class="soft small">Checked December 2026.${native ? ' Links open in your browser.' : ''} ${DISCLAIMER}</p></section>`;
}

/* Doctor summary: plain facts, black on white, made to be printed or shown. */
const full = n => fmt(n, { day: 'numeric', month: 'short', year: 'numeric' });
const spread = o => o.shortest === o.longest ? '' : ` (${o.shortest} to ${o.longest})`;
const timing = f => {
  const parts = [[f.during, 'during period'], [f.before, 'in the week before a period'], [f.other, 'at other times']].filter(x => x[0]);
  return days(f.count) + (parts.length === 1 ? `, ${f.count > 1 ? 'all ' : ''}${parts[0][1]}` : `: ${parts.map(x => x.join(' ')).join(', ')}`);
};
function summaryRows(s) {
  const c = s.cycle, rows = [
    ['Last period started', s.last ? `${full(s.last.start)}${s.last.ongoing ? ', still going' : ''}` : 'None logged'],
    ['Cycle length', c ? `Average ${days(c.average)}${spread(c)}, from ${cycleWord(s.counted)}` : 'Not enough history'],
    ...(c ? [['Outside 24 to 38 days', `${c.outside} of ${cycleWord(s.counted)}`]] : []),
    ['Period length', s.period ? `Average ${days(s.period.average)}${spread(s.period)}` : 'Not enough history'],
    ['Heavy days', `${s.periods.reduce((a, p) => a + p.heavy, 0)} across ${s.periods.length} period${s.periods.length === 1 ? '' : 's'}, self-rated`],
    ['Spotting outside periods', s.spotting.length ? `${days(s.spotting.length)}: ${s.spotting.slice(-12).map(short).join(', ')}${s.spotting.length > 12 ? ' (latest 12 dates)' : ''}` : 'None logged']
  ];
  const tags = s.tags.filter(f => f.mood ? report.moods : report.symptoms);
  const counts = o => Object.entries(o).map(([k, v]) => `${k}, ${days(v)}`).join('; ') || 'None logged';
  return { rows, tags, extra: report.private ? [['Discharge', counts(s.discharge)], ['Sex', counts(s.sex)]] : [], notes: report.private ? s.notes : [] };
}
const cycleNote = p => p.cycle === null ? 'Current' : `${p.cycle}${p.odd || p.excluded ? '*' : ''}`;
const LIMITS = 'Self-recorded in Orbit, a personal tracking app. Days without an entry were not necessarily symptom-free. Predictions are not included.';
const STAR = '* Left out of the averages: chosen by the user, or under 15 or over 90 days, which can mean a period was not logged.';
function summaryView() {
  const s = O.summary(data, today, report.months), { rows, tags, extra, notes } = summaryRows(s), star = s.periods.some(p => p.odd || p.excluded);
  const dl = list => `<dl>${list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  view.innerHTML = `<section class="band wrap stack noprint">${back('Doctor summary')}<p>A short record to show at an appointment, print, or save as a PDF. It stays on this phone unless you share it.</p>
  ${pickOne('months', [[3, 'Last 3 months'], [6, 'Last 6'], [12, 'Last 12']], report.months)}
  <div>${[['symptoms', 'Include symptoms'], ['moods', 'Include moods'], ['private', 'Include sex, discharge and notes']].map(([k, l]) => `<label class="check" for="inc-${k}"><span>${l}</span><input type="checkbox" id="inc-${k}" data-inc="${k}" ${report[k] ? 'checked' : ''}></label>`).join('')}</div>
  <div class="btns">${window.claude ? '' : '<button class="btn main" type="button" data-print>Print or save as PDF</button>'}<button class="btn" type="button" data-text>Copy as text</button></div></section>
  <article class="paper"><div class="wrap"><h2>Menstrual cycle summary</h2><p>${full(s.from)} to ${full(s.to)}${data.sample ? '. <b>Sample data, not a real person.</b>' : ''}</p>
  ${dl(rows)}
  ${s.periods.length ? `<h3>Periods</h3><table><thead><tr><th>Started</th><th>Lasted</th><th>Heavy days</th><th>Cycle, days</th></tr></thead><tbody>${[...s.periods].reverse().map(p => `<tr><td>${full(p.start)}</td><td>${days(p.length)}${p.ongoing ? ' so far' : ''}</td><td>${p.heavy}</td><td>${cycleNote(p)}</td></tr>`).join('')}</tbody></table>${star ? `<p class="small">${STAR}</p>` : ''}` : ''}
  ${tags.length ? `<h3>${report.symptoms && report.moods ? 'Symptoms and moods' : report.moods ? 'Moods' : 'Symptoms'}</h3>${dl(tags.map(f => [f.name, timing(f)]))}` : ''}
  ${extra.length ? `<h3>Other logs</h3>${dl(extra)}` : ''}${notes.length ? '<h3>Notes</h3><dl id="notes"></dl>' : ''}
  <p class="small">${LIMITS} Entries on ${days(s.daysLogged)} of ${s.to - s.from + 1}.</p></div></article>`;
  // Notes are her own words, so they go in as text, never as markup.
  notes.forEach(n => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = full(n.day); b.textContent = n.text; d.append(a, b); $('#notes').append(d); });
}
function summaryText() {
  const s = O.summary(data, today, report.months), { rows, tags, extra, notes } = summaryRows(s), line = ([k, v]) => `${k}: ${v}`;
  return [`Menstrual cycle summary, ${full(s.from)} to ${full(s.to)}`, ...(data.sample ? ['Sample data, not a real person.'] : []), '', ...rows.map(line),
    ...(s.periods.length ? ['', 'Periods', ...[...s.periods].reverse().map(p => `${full(p.start)}: ${days(p.length)}${p.ongoing ? ' so far' : ''}, ${days(p.heavy)} heavy, ${p.cycle === null ? 'current cycle' : `cycle ${cycleNote(p)} days`}`), ...(s.periods.some(p => p.odd || p.excluded) ? [STAR] : [])] : []),
    ...(tags.length ? ['', report.symptoms && report.moods ? 'Symptoms and moods' : report.moods ? 'Moods' : 'Symptoms', ...tags.map(f => `${f.name}: ${timing(f)}`)] : []),
    ...(extra.length ? ['', 'Other logs', ...extra.map(line)] : []), ...(notes.length ? ['', 'Notes', ...notes.map(n => `${full(n.day)}: ${n.text}`)] : []),
    '', `${LIMITS} Entries on ${days(s.daysLogged)} of ${s.to - s.from + 1}.`].join('\n');
}

function dataView() {
  view.innerHTML = `<section class="band wrap stack" style="gap:30px"><div class="stack"><h1>Your data stays on this phone</h1><p>There is no account and Orbit sends nothing anywhere. That also means nobody can recover it for you: ${native ? 'uninstalling Orbit, clearing its storage' : "clearing this browser's data"}, or losing the phone, loses your history. Save a backup now and then.</p><p>Orbit reads what you type on this phone, with a word list. If you use your keyboard’s microphone, your keyboard app turns the speech into text, and its own privacy settings apply.</p><p>Anyone who can unlock this phone can open Orbit.</p></div>
  <div class="stack"><h2>Look</h2><div class="looks">${[['', 'Classic', '<svg viewBox="0 0 120 120" aria-hidden="true"><ellipse cx="60" cy="60" rx="48" ry="27" transform="rotate(-20 60 60)" fill="none" stroke="#3b0a1e" stroke-width="5"/><circle cx="60" cy="60" r="15" fill="#3b0a1e"/><circle cx="101" cy="38" r="10" fill="#b8123f"/></svg>'], ['hog', 'Punk hedgehogs', Hogs.rock()]].map(([v, l, art]) => `<button type="button" data-setlook="${v}" aria-pressed="${(data.look || '') === v}"><span class="art ${v || 'classic'}">${art}</span>${l}</button>`).join('')}</div>${punk() ? '<p class="soft small">Tap any hedgehog for a boost. Tap one three times, fast.</p>' : ''}</div>
  <div class="stack"><h2>Backup</h2><div class="btns"><button class="btn main" type="button" data-export>Save a backup</button><button class="btn" type="button" data-pick>Restore a backup</button></div><input type="file" id="restore-file" accept=".json,application/json" hidden aria-label="Backup file"><p class="soft small">The backup is an ordinary file that anyone can read, so keep it somewhere private.</p></div>
  <div class="stack"><h2>Estimates</h2><label class="check" for="show-fertile"><span>Show estimated fertile days<br><small>Turn this off if you use hormonal birth control, since the estimate does not fit then.</small></span><input type="checkbox" id="show-fertile" ${data.showFertile ? 'checked' : ''}></label>
  <div><button class="btn" type="button" data-go="conception">Best timing for conception</button></div>
  <label for="usual-cycle">Usual cycle length in days<small>Only used until you have logged a full cycle. Leave empty if you are not sure.</small><input id="usual-cycle" type="number" inputmode="numeric" min="15" max="90" value="${data.usualCycle ?? ''}"></label></div>
  ${data.custom.length ? `<div class="stack"><h2>Your own tags</h2><div class="list">${data.custom.map(x => `<div class="split"><span>${x}</span><button class="btn plain" type="button" data-untag="${x}" aria-label="Remove ${x}">Remove</button></div>`).join('')}</div><p class="soft small">Removing a tag takes it off the list. Days where you used it keep it.</p></div>` : ''}
  <div class="stack"><h2>How estimates work</h2><p>Orbit averages your latest 6 cycles. The dates it gives cover your shortest to longest recent cycle, and at least 2 days either side.</p><p>Fertile days assume ovulation about 14 days before the next period. In real life that gap varies from about 7 to 19 days, so the fertile dates are much less certain than the period dates.</p><p>${DISCLAIMER}</p></div>
  <div class="stack"><h2>Delete</h2><p>Removes everything you have logged in Orbit from this phone. Backups you saved are separate files and stay where you put them.</p><div><button class="btn danger" type="button" data-wipe>Delete everything</button></div></div></section>${parade()}`;
}

function setupView() {
  view.innerHTML = `<div class="field setup"><div class="wrap">${sky({ state: 'none' }).replace('</svg>', '<circle cx="306" cy="58" r="11" fill="var(--beet)"/><circle cx="180" cy="124" r="40" fill="var(--on-field)"/></svg>')}<h1>Orbit keeps track of your cycle, on this phone only</h1><p>Free, with no account and no ads.</p></div></div>
  <form class="band wrap stack" id="setup" style="gap:18px;padding-block:22px" novalidate>
  ${unreadable ? '<div class="stack"><p><b>Orbit found saved data it could not read.</b> It is still on this phone until you start again. Copy it first if you want to keep it.</p><div><button class="btn" type="button" data-raw>Show saved data</button></div></div>' : ''}
  <label for="setup-start">First day of your last period<small>You can skip this and log it later.</small><input type="date" id="setup-start" max="${O.toISO(today)}"></label>
  <div class="pair"><label for="setup-length">Days it lasted<input id="setup-length" type="number" inputmode="numeric" min="1" max="14" placeholder="5"></label><label for="setup-cycle">Usual cycle length<input id="setup-cycle" type="number" inputmode="numeric" min="15" max="90" placeholder="Not sure"></label></div>
  <p id="setup-error" role="alert" hidden></p>
  <button class="btn main">Start tracking</button>
  <p class="soft small">Cycle length runs from the start of one period to the start of the next. ${DISCLAIMER}</p>
  <div class="btns"><button class="btn" type="button" data-sample>Look around with sample data</button><button class="btn" type="button" data-pick>Restore a backup</button></div><input type="file" id="restore-file" accept=".json,application/json" hidden aria-label="Backup file"></form>`;
}

function render() {
  applyLook();
  const views = { today: todayView, calendar: calendarView, history: historyView, trends: trendsView, summary: summaryView, conception: conceptionView, data: dataView };
  const tab = Object.hasOwn(views, location.hash.slice(1)) ? location.hash.slice(1) : 'today', section = ['trends', 'summary'].includes(tab) ? 'history' : tab === 'conception' ? 'today' : tab;
  nav.hidden = !data; notice();
  if (!data) return setupView();
  $$('a', nav).forEach(a => a.hash === '#' + section ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  views[tab]();
}

/* Changing a day */
function setDay(n, key, v) {
  const iso = O.toISO(n), d = { ...data.days[iso] };
  if (key === 'symptoms' || key === 'moods') {
    const list = d[key] || []; d[key] = list.includes(v) ? list.filter(x => x !== v) : [...list, v];
    if (!d[key].length) delete d[key];
  } else if (key === 'note') { if (v.trim()) d.note = v.slice(0, 2000); else delete d.note; }
  else if (d[key] === v) delete d[key]; else d[key] = v;
  if (Object.keys(d).length) data.days[iso] = d; else delete data.days[iso];
  save();
}
function open() { if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
function daySheet(n) {
  openDay = n; const d = data.days[O.toISO(n)] || {};
  sheet.setAttribute('aria-label', long(n));
  sheet.innerHTML = `<div class="sheet" data-day="${n}"><header><button class="arrow" type="button" data-open="${n - 1}" aria-label="Previous day">${CHEV('M15 5l-7 7 7 7')}</button><h2>${n === today ? 'Today, ' + short(n) : fmt(n, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</h2><button class="arrow" type="button" data-open="${n + 1}" aria-label="Next day" ${n >= today ? 'disabled style="visibility:hidden"' : ''}>${CHEV('M9 5l7 7-7 7')}</button></header>
  <div class="group"><h3>Bleeding</h3><div class="chips flow">${flowChips(d)}</div></div>
  <div class="group"><h3>Body</h3><div class="chips">${chips('symptoms', [...new Set([...O.SYMPTOMS, ...data.custom, ...(d.symptoms || [])])], d.symptoms)}${data.custom.length < 20 ? '<button type="button" class="more" data-newtag>Add your own</button>' : ''}</div>
  <form id="tag-form" hidden novalidate><label for="tag-name">Your own tag<small>Anything you want to follow, like a medicine or a workout.</small></label><div class="pair" style="grid-template-columns:1fr auto;margin-top:8px"><input id="tag-name" maxlength="24" autocomplete="off" autocapitalize="sentences"><button class="btn">Add</button></div><p id="tag-error" class="small" style="margin-top:8px" role="alert" hidden></p></form></div>
  <div class="group"><h3>Mood</h3><div class="chips">${chips('moods', O.MOODS, d.moods)}</div></div>
  <div class="group"><h3>Discharge</h3><div class="chips">${chips('discharge', O.DISCHARGE, d.discharge)}</div></div>
  <div class="group"><h3>Sex</h3><div class="chips">${chips('sex', O.SEX, d.sex)}</div></div>
  <label for="day-note">Note<textarea id="day-note" maxlength="2000"></textarea></label>
  <div class="split foot"><p class="soft small">Saved as you tap.</p><button class="btn main" type="button" data-close>Done</button></div></div>`;
  $('#day-note').value = d.note || '';
  open();
}
function ask(title, text, yes, act, danger) {
  sheet.setAttribute('aria-label', title);
  sheet.innerHTML = `<div class="sheet"><h2></h2><p></p><div class="btns"><button class="btn main ${danger ? 'danger' : ''}" type="button" id="yes"></button><button class="btn" type="button" data-close>Cancel</button></div></div>`;
  $('h2', sheet).textContent = title; $('p', sheet).textContent = text; $('#yes').textContent = yes;
  $('#yes').onclick = () => { sheet.close(); act(); };
  open();
}
function showText(title, text, hint = 'Copy this and keep it in a private place. Saved as a .json file, Orbit can restore it.') {
  sheet.innerHTML = `<div class="sheet"><h2></h2><p></p><textarea id="raw-text" readonly aria-label="Text to copy" style="min-height:200px"></textarea><div class="btns"><button class="btn main" type="button" data-copy>Copy</button><button class="btn" type="button" data-close>Close</button></div></div>`;
  $('h2', sheet).textContent = title; $('p', sheet).textContent = hint; $('textarea', sheet).value = text; open();
}
function addSheet() {
  sheet.setAttribute('aria-label', 'Add a past period');
  sheet.innerHTML = `<form class="sheet" id="add" novalidate><h2>Add a past period</h2><div class="pair"><label for="add-start">First day<input type="date" id="add-start" max="${O.toISO(today)}"></label><label for="add-end">Last day<input type="date" id="add-end" max="${O.toISO(today)}"></label></div><p id="add-error" role="alert" hidden></p><p class="soft small">Days you have already logged are kept as they are. You can set the amount for each day in the calendar.</p><div class="btns"><button class="btn main">Add period</button><button class="btn" type="button" data-close>Cancel</button></div></form>`;
  open();
}
function fill(start, end) {
  for (let n = start; n <= end; n++) {
    const iso = O.toISO(n), d = data.days[iso] || {};
    if (!d.flow || d.flow === 'spotting') data.days[iso] = { ...d, flow: 'unsure' };
  }
}
const fail = (id, text) => { const p = $(id); p.textContent = text; p.hidden = false; p.scrollIntoView({ block: 'center' }); };

/* Backup */
function backedUp() { data.backupAt = O.toISO(today); save(); if (!sheet.open) keep(); }
async function exportData() {
  const text = JSON.stringify({ app: 'Orbit', exported: O.toISO(today), ...data }, null, 1), name = `orbit-backup-${O.toISO(today)}.json`;
  if (native) return native.saveBackup(name, text); // Android asks where to put it, then calls orbitSaved
  if (window.claude?.use) {
    try {
      const dl = await Promise.race([claude.use('downloads'), new Promise(r => setTimeout(r, 4000, null))]);
      if (!dl) return showText('Your backup', text);
      await dl.save({ filename: name, data: text }); backedUp(); toast('Backup saved');
    } catch { showText('Your backup', text); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  backedUp(); toast(`Backup sent to your downloads: ${name}`);
}
async function restore(file) {
  let next;
  try { next = O.clean(JSON.parse(await file.text())); } catch { return toast('That file is not an Orbit backup. Nothing was changed.'); }
  const count = Object.keys(next.days).length;
  const go = () => { data = next; unreadable = null; save(); render(); toast(`Restored ${count} logged days`); };
  if (hasLogs()) ask('Replace what is here?', `The backup has ${count} logged days. Restoring it removes the ${Object.keys(data.days).length} logged days in Orbit now.`, 'Replace with backup', go, true); else go();
}

function keep(focus) { const y = scrollY; render(); scrollTo(0, y); focus && $(focus)?.focus({ preventScroll: true }); }

/* Taps */
document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  const t = b.dataset;
  if (t.set) {
    const n = +b.closest('[data-day]').dataset.day; setDay(n, t.set, t.v);
    const d = data.days[O.toISO(n)] || {};
    $$('button', b.parentNode).forEach(x => x.setAttribute('aria-pressed', [].concat(d[t.set] || []).includes(x.dataset.v)));
    if (!sheet.open) { const y = scrollY; render(); scrollTo(0, y); $(`[data-set="${t.set}"][data-v="${t.v}"]`)?.focus({ preventScroll: true }); }
  } else if (t.open) daySheet(+t.open);
  else if ('close' in t) sheet.close();
  else if (t.month) {
    if (t.month === '0') month = null; else { const [y, m] = month.split('-').map(Number); month = new Date(Date.UTC(y, m - 1 + +t.month, 1)).toISOString().slice(0, 7); }
    render(); $(`[data-month="${t.month}"]`)?.focus();
  } else if ('pal' in t) hype(b);
  else if ('look' in t) { setLook(punk() ? null : 'hog'); $('[data-look]')?.focus({ preventScroll: true }); }
  else if ('setlook' in t) { const y = scrollY; setLook(t.setlook || null); scrollTo(0, y); $(`[data-setlook="${t.setlook}"]`)?.focus({ preventScroll: true }); }
  else if ('started' in t) { const undo = copyOf(); fill(today, today); save(); keep('.flow button'); toast('Period started today', undo); }
  else if ('still' in t) { const undo = copyOf(); fill(O.askEnd(data, today).end + 1, today); save(); keep('.flow button'); toast('Saved up to today', undo); }
  else if (t.ended) {
    const undo = copyOf(), p = O.askEnd(data, today), end = +t.ended;
    if (end > p.end) fill(p.end + 1, end);
    data.ended = O.toISO(p.start); save(); keep('[data-started]'); toast(`Period saved, ${days(end - p.start + 1)}`, undo);
  }
  else if ('later' in t) { data.nudgedAt = O.toISO(today); save(); keep(); }
  else if ('markdays' in t) {
    marking = new Set(Object.keys(data.days).filter(k => (data.days[k].flow || 'spotting') !== 'spotting')); month = null;
    if (location.hash === '#calendar') { render(); scrollTo(0, 0); $('[data-unmark]').focus({ preventScroll: true }); } else { startMarking = true; location.hash = 'calendar'; }
  }
  else if (t.mark) { const iso = O.toISO(+t.mark); marking.has(iso) ? marking.delete(iso) : marking.add(iso); keep(`[data-mark="${t.mark}"]`); }
  else if ('unmark' in t) { marking = null; keep('[data-markdays]'); }
  else if ('savemarks' in t) {
    const undo = copyOf();
    for (const iso of Object.keys(data.days)) {
      const d = data.days[iso];
      if (!d.flow || d.flow === 'spotting' || marking.has(iso)) continue;
      delete d.flow; if (!Object.keys(d).length) delete data.days[iso];
    }
    marking.forEach(iso => fill(O.toDay(iso), O.toDay(iso)));
    marking = null; save(); keep('[data-markdays]'); toast('Period days saved', undo);
  }
  else if ('newtag' in t) { b.hidden = true; $('#tag-form').hidden = false; $('#tag-name').focus(); }
  else if (t.untag) { const undo = copyOf(); data.custom = data.custom.filter(x => x !== t.untag); save(); keep(); toast(`${t.untag} removed from your tags`, undo); }
  else if ('add' in t) addSheet();
  else if (t.cycle) {
    const c = O.cycles(data, today).find(x => x.start === +t.cycle);
    if (c.odd) return toast(`${days(c.length)} is too ${c.odd} to count, so it stays out of your averages.`);
    const iso = O.toISO(c.start); data.excluded = c.excluded ? data.excluded.filter(x => x !== iso) : [...data.excluded, iso];
    save(); const y = scrollY; render(); scrollTo(0, y); toast(c.excluded ? 'Counted in your averages again' : 'Left out of your averages');
  } else if ('sample' in t) { data = O.sample(today); save(); render(); scrollTo(0, 0); }
  else if ('export' in t) exportData();
  else if ('pick' in t) $('#restore-file').click();
  else if (t.go) location.hash = t.go;
  else if (t.span) { span = +t.span; keep(`[data-span="${span}"]`); }
  else if (t.months) { report.months = +t.months; keep(`[data-months="${t.months}"]`); }
  else if ('print' in t) { if (native) native.print(`Cycle summary ${O.toISO(today)}`); else window.print(); }
  else if ('text' in t) showText('Doctor summary', summaryText(), 'Copy this to paste into a message or an appointment form.');
  else if ('raw' in t) showText('Saved data', unreadable);
  else if ('copy' in t) navigator.clipboard?.writeText($('#raw-text').value).then(() => toast('Copied'), () => { $('#raw-text').select(); toast('Select the text and copy it'); });
  else if ('wipe' in t) ask('Delete everything?', 'This removes all your logs from this phone and cannot be undone. Save a backup first if you might want them.', 'Delete everything', () => {
    if (!wipe()) return toast(native ? 'The data could not be deleted. Clear storage for Orbit in your phone settings.' : 'This browser refused to delete the data. Clear this site in your browser settings.');
    data = null; month = null; history.replaceState(null, '', '#today'); render(); scrollTo(0, 0); toast('Everything is deleted');
  }, true);
});
sheet.addEventListener('click', ev => { if (ev.target === sheet) sheet.close(); });
sheet.addEventListener('close', () => { openDay = null; const y = scrollY; if (data) render(); scrollTo(0, y); });
document.addEventListener('input', ev => { if (ev.target.id === 'day-note') setDay(openDay, 'note', ev.target.value); if (ev.target.id === 'say-text') { draft = ev.target.value; sayPreview(); } });
// Lift the box to the top once the keyboard is up, so what Orbit understood isn't hidden behind it.
document.addEventListener('focusin', ev => { if (ev.target.id === 'say-text') setTimeout(() => document.activeElement === ev.target && $('#say').scrollIntoView({ block: 'start' }), 300); });
document.addEventListener('keydown', ev => { if (ev.target.id === 'say-text' && ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); $('#say').requestSubmit(); } });
document.addEventListener('change', ev => {
  const el = ev.target;
  if (el.id === 'restore-file' && el.files[0]) { restore(el.files[0]); el.value = ''; }
  if (el.id === 'show-fertile') { data.showFertile = el.checked; save(); }
  if (el.dataset.inc) { report[el.dataset.inc] = el.checked; keep('#' + el.id); }
  if (el.id === 'usual-cycle') {
    const v = el.value === '' ? null : Number(el.value);
    if (v !== null && !(Number.isInteger(v) && v >= 15 && v <= 90)) { el.value = data.usualCycle ?? ''; return toast('Enter a whole number from 15 to 90, or leave it empty.'); }
    data.usualCycle = v; save(); toast('Saved');
  }
});
document.addEventListener('submit', ev => {
  ev.preventDefault();
  if (ev.target.id === 'setup') {
    const start = $('#setup-start').value, len = $('#setup-length').value, cyc = $('#setup-cycle').value, whole = (v, a, b) => v === '' || Number.isInteger(+v) && +v >= a && +v <= b;
    if (start && (!O.isDate(start) || O.toDay(start) > today)) return fail('#setup-error', 'The first day can’t be in the future.');
    if (!whole(len, 1, 14)) return fail('#setup-error', 'Days it lasted should be from 1 to 14.');
    if (!whole(cyc, 15, 90)) return fail('#setup-error', 'Usual cycle length should be from 15 to 90 days, or empty.');
    data = O.empty(); data.usualCycle = cyc ? +cyc : null; data.usualPeriod = len ? +len : null;
    if (start) { const s = O.toDay(start); fill(s, Math.min(today, s + (len ? +len : 1) - 1)); }
    unreadable = null; save(); navigator.storage?.persist?.().catch(() => {}); render(); scrollTo(0, 0);
  }
  if (ev.target.id === 'say') {
    const list = heard(); if (!list.length) return $('#say-text').focus();
    const undo = copyOf(); Say.apply(data, list); draft = ''; $('#say-text').blur(); save(); keep();
    const n = list.reduce((s, x) => s + heardTags(x).length, 0), where = list.length > 1 ? `${list.length} days` : dayName(list[0].day);
    toast(n ? `Added to ${where}` : `Note added to ${where}`, undo);
  }
  if (ev.target.id === 'tag-form') {
    const name = $('#tag-name').value.trim().replace(/\s+/g, ' '), known = [...O.SYMPTOMS, ...O.MOODS, ...data.custom].find(x => x.toLowerCase() === name.toLowerCase());
    if (!known && !O.isTag(name)) return fail('#tag-error', 'Use 1 to 24 letters or numbers.');
    if (!known) data.custom.push(name);
    const tag = known || name, key = O.MOODS.includes(tag) ? 'moods' : 'symptoms';
    if (!(data.days[O.toISO(openDay)]?.[key] || []).includes(tag)) setDay(openDay, key, tag); else save();
    const y = sheet.scrollTop; daySheet(openDay); sheet.scrollTop = y; $(`#sheet [data-v="${tag}"]`)?.focus({ preventScroll: true });
  }
  if (ev.target.id === 'add') {
    const a = $('#add-start').value, b = $('#add-end').value || a;
    if (!O.isDate(a)) return fail('#add-error', 'Choose the first day.');
    const s = O.toDay(a), n = O.toDay(b);
    if (n > today || s > today) return fail('#add-error', 'Both days need to be today or earlier.');
    if (n < s) return fail('#add-error', 'The last day is before the first day.');
    if (n - s > 20) return fail('#add-error', 'That is longer than 21 days. Check the dates.');
    const undo = copyOf(); fill(s, n); save(); sheet.close(); toast('Period added', undo);
  }
});
let startMarking = false; // set when Today sends her to the calendar to mark days
addEventListener('hashchange', () => { $('.bubble')?.remove(); if (!startMarking) marking = null; startMarking = false; render(); scrollTo(0, 0); });
addEventListener('storage', ev => { if (ev.key === KEY || ev.key === null) { data = load(); if (sheet.open) sheet.close(); render(); } });
function newDay() { const n = O.todayNumber(); if (n !== today) { today = n; if (!sheet.open && data) render(); } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) newDay(); });
setInterval(newDay, 60000);

/* Called by the Android app. Back closes a sheet first, then goes up a level, then leaves. */
window.orbitSaved = ok => { if (ok) backedUp(); toast(ok ? 'Backup saved' : 'The backup was not saved'); };
window.orbitBack = () => {
  if (sheet.open) { sheet.close(); return true; }
  if (marking) { marking = null; render(); return true; }
  if (data && !['', '#today'].includes(location.hash)) { location.replace(['#trends', '#summary'].includes(location.hash) ? '#history' : '#today'); return true; }
  return false;
};

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);
data = load(); render();
if ('serviceWorker' in navigator && $('link[rel=manifest]')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
