// Turns a plain sentence like "bad cramps, light flow, exhausted" into things Orbit can log.
// It is a word list that runs on the phone. Nothing is sent anywhere, and nothing is guessed by a model.
// Rules it follows: anything it does not understand is kept as a note, "no cramps" is not cramps,
// and when a phrase could mean something else the original words are kept as well.
(function (root) {
  const O = root.Orbit || require('./engine.js');
  const VERY = '(?:(?:really|very|so|super|a|bit|little|kinda|pretty|quite|extremely|all|still|just|absolutely) )*';
  const BE = `(?:(?:is|are|r|was|were|feel|feels|feeling|felt|been|has|have|keeps|looks|looked) )*${VERY}`;
  const BOOBS = '(?:breasts?|boobs?|boobies|tits|titties|nipples?)', SORE = '(?:sore|tender|achy|aching|painful|swollen|sensitive|hurts?|hurting|killing me)';
  const BELLY = '(?:stomach|belly|tummy|abdomen)', MUCUS = '(?:cervical )?(?:discharge|mucus|cm)', AND = '(?:(?:and )?(?:white|clear|thick|thin|wet|smooth) (?:and )?)*';
  const BLEED = '(?:flow|period|bleeding|bleed)', NOT_PAIN = '(?! (?:cramps?|cramping|pains?|symptoms|headache|poops?|mood|like|late))';

  // [field, value, pattern, keep]. The first match wins, so narrower phrases come first.
  // keep = also keep her words as a note, because the tag says less than she did.
  const RULES = [
    ['end', true, `(?:my )?period (?:is |has |just |finally )*(?:ended|over|finished|done|stopped)|(?:finished|ended) my period|(?:stopped bleeding|bleeding (?:has |finally )*stopped)`],
    ['sex', 'Unprotected', `(?:had )?unprotected sex|(?:had )?sex (?:without|with no) (?:a |any )?(?:condoms?|protection)|(?:no|without a|without|didnt use a|didnt use any|didnt use) (?:condoms?|protection)`],
    ['sex', 'Protected', `(?:had )?protected sex|(?:had )?sex (?:with|using) (?:a )?(?:condoms?|protection)|(?:used|wore) (?:a )?(?:condoms?|protection)`],
    ['discharge', 'Clear and stretchy', `(?:clear and stretchy|stretchy and clear|clear stretchy|stretchy|slippery|egg ?whites?(?: like)?) ${AND}${MUCUS}|${MUCUS} ${BE}(?:like )?(?:clear and stretchy|stretchy and clear|stretchy|slippery|egg ?whites?)`],
    ['discharge', 'Clear and stretchy', `(?:clear|watery) ${MUCUS}|${MUCUS} ${BE}(?:clear|watery)`, 1],
    ['discharge', 'Creamy', `(?:creamy|milky) ${AND}${MUCUS}|${MUCUS} ${BE}(?:creamy|milky)`],
    ['discharge', 'Sticky', `(?:sticky|tacky) ${AND}${MUCUS}|${MUCUS} ${BE}(?:sticky|tacky)`],
    ['discharge', 'Dry', `no ${MUCUS}|dry down there|${MUCUS} ${BE}dry`],
    ['symptoms', 'Poor sleep', `(?:poor|bad|terrible|awful|horrible|no|little|crap|crappy|shit|shitty|rough|broken|rubbish) (?:nights? )?sleep|(?:slept|sleeping|sleep) ${BE}(?:badly|bad|poorly|terribly|terrible|awful|horribly|like shit|like crap|rubbish)|(?:didnt|couldnt|cant|cannot|can not|could not|did not|barely|hardly|havent|not) (?:really |even |been )?(?:sleep|slept|sleeping|fall asleep|stay asleep)(?: (?:well|much|enough|at all|good|great|properly))?|trouble sleeping|insomnia|up all night|toss(?:ed|ing) and turn(?:ed|ing)|kept waking(?: up)?`],
    ['symptoms', 'Poor sleep', `rough night|bad night`, 1],
    ['symptoms', 'Tired', `(?:no|low|zero|little) energy|tired(?! of)|exhausted|exhaustion|fatigued?|sleepy|drained|wiped(?: out)?|worn out|knackered|lethargic|sluggish|shattered`],
    ['moods', 'Foggy', `foggy|brain ?fog|spac(?:e)?y|spaced out|(?:cant|couldnt|cannot|hard to) (?:focus|concentrate|think straight|think)|unfocused|scatterbrained|forgetful`],
    ['moods', 'Sad', `(?:cant|couldnt) stop crying|cried|crying`, 1],
    ['moods', 'Sad', `sad|unhappy|depressed|miserable|upset(?! stomach)|low mood|(?:feel|feeling|felt) ${VERY}(?:down|low|blue)`],
    ['symptoms', 'Cramps', `(?:period|menstrual) (?:cramps?|cramping|pains?)|(?<!(?:leg|foot|calf|hand|toe|arm|feet|neck|muscle) )(?:cramps?|crampy|cramping)(?: ${BE}(?:killing me))?`],
    ['symptoms', 'Cramps', `(?:pelvic|uterus|womb|ovary|lower ${BELLY}) (?:pains?|aches?|hurts|hurting)|${BELLY} ?(?:pains?|aches?|hurts|hurting|${BE}(?:hurting|sore|killing me))`, 1],
    ['symptoms', 'Headache', `migraines?`, 1],
    ['symptoms', 'Headache', `head ?aches?|head ${BE}(?:hurts?|hurting|pounding|killing me|throbbing|sore)|sore head`],
    ['symptoms', 'Backache', `(?:lower )?back ?(?:aches?|aching|pains?)|(?:lower )?back ${BE}(?:hurts?|hurting|sore|achy|aching|killing me)|(?:sore|achy|aching) (?:lower )?back`],
    ['symptoms', 'Tender breasts', `${SORE} ${BOOBS}|${BOOBS} ${BE}${SORE}|breast (?:pain|tenderness)`],
    ['symptoms', 'Bloating', `bloat(?:ed|ing|y)?|puffy`],
    ['symptoms', 'Breakouts', `break ?outs?|breaking out|broke(?:n)? out|acne|pimples?|zits?`],
    ['symptoms', 'Nausea', `nausea|nauseous|nauseated|queasy|sick to my stomach`],
    ['symptoms', 'Nausea', `(?:feel|feeling|felt) ${VERY}sick(?! of)|threw up|throwing up|thrown up|puked|puking|vomit(?:ed|ing)?`, 1],
    ['symptoms', 'Cravings', `crav(?:e|ed|ing|ings)|munchies`],
    ['moods', 'Irritable', `irritable|irritated|cranky|grumpy|angry|annoyed|pissed(?: off)?|bitchy|snappy|short tempered|mad|raging|agitated`],
    ['moods', 'Irritable', `moody`, 1],
    ['moods', 'Anxious', `anxious|anxiety|worried|nervous|stressed(?: out)?|panicky|overwhelmed|on edge`],
    ['moods', 'Sensitive', `sensitive(?! (?:skin|teeth|tooth|stomach))|emotional|weepy|teary|tearful`],
    ['moods', 'Sensitive', `mood swings?`, 1],
    ['moods', 'Energetic', `energetic|energi[sz]ed|(?:lots of|full of|high|so much|tons of|loads of|more) energy|pumped`],
    ['moods', 'Calm', `calm|relaxed|chill|chilled(?: out)?|peaceful|content`],
    ['moods', 'Happy', `happy|cheerful|joyful|(?:good|great|amazing) (?:mood|day)|(?:feel|feeling|felt) ${VERY}(?:good|great|amazing|awesome|wonderful|fantastic)`],
    ['flow', 'spotting', `spotting|(?:bit|spot|drop|little) of blood`],
    ['flow', 'heavy', `(?:heavy|heavier) ${BLEED}${NOT_PAIN}|(?:flow|period|bleeding) ${BE}(?:heavy|heavily|heavier|a lot|lots)|flooding|soaked through|soaking through`],
    ['flow', 'medium', `(?:medium|moderate|normal|average|regular) ${BLEED}${NOT_PAIN}|(?:flow|bleeding) ${BE}(?:medium|moderate|normal|average)`],
    ['flow', 'light', `(?:light|lighter) ${BLEED}${NOT_PAIN}|(?:flow|period|bleeding) ${BE}(?:light|lightly|lighter)`],
    ['flow', 'unsure', `(?:got|gotten|started|have|having|on|on day \\d+ of|day \\d+ of|last day of) (?:my|the) period${NOT_PAIN}|period (?:has |just |finally |has just )*(?:started|starting|came|arrived|begun|began|is here|here)|(?:im |started )?bleeding(?: started)?`]
  ].map(([key, v, p, keep]) => ({ key, v, keep: !!keep, re: new RegExp(`(?<![^ ])(?:${p})(?![^ ])`, 'g') }));

  const FILLER = new Set('i im ive id ill am is are was were be been being have has had having a an the my me mine some bit little of kind sort sorta kinda really very so super quite pretty too just feel feeling feels felt got get getting gotten today tonight now this morning afternoon evening day with and or but also then plus again still ugh omg lol haha like it its on in at to right currently all day been because cause bc and yay yes af tbh them have still'.split(' '));
  const SPLIT = new Set(['and', 'but', 'plus', 'then', 'also', 'or', 'though', 'because', 'so']);
  const NEG = new Set('no not never without zero stopped less dont didnt doesnt isnt wasnt arent werent havent hasnt hadnt cant couldnt wont nor neither'.split(' '));
  const GONE = /^(?: (?:is|are|was|were|has|have|finally|all|mostly|now|feel|feels|feeling|a|bit|lot|much|just|pretty))*? (?:gone|stopped|went away|gone away|better|over|finished|free|easing|eased)(?= |$)/;
  const MAYBE = /(?:^| )(?:might|maybe|about to|should|going to|gonna|will|think|waiting|wait|before|soon|expecting|expect|late|hope|hoping|if|when|missed|tomorrow|next|almost|due|supposed)(?= |$)/;
  const OTHERS = /(?:^| )(?:hes|shes|theyre|(?:he|she|they|boyfriend|girlfriend|husband|wife|partner|bf|mom|mum|dad|sister|brother|friend|roommate|boss|dog|cat|baby|kid) (?:is|was|are|were|feels|felt|has|had|got|gets|seems))(?= |$)/;
  // Close misspellings are fixed for these words only.
  const FIX = { tierd: 'tired', tird: 'tired', tyred: 'tired', craps: 'cramps', perod: 'period', peroid: 'period', heavey: 'heavy', hevy: 'heavy' };
  const SPELL = 'cramps cramping crampy headache headaches backache bloated bloating nausea nauseous exhausted fatigue cravings craving energetic irritable irritated anxious anxiety sensitive emotional spotting bleeding breakouts migraine stressed depressed discharge period yesterday overwhelmed'.split(' ');
  const REAL = new Set('camps clamps stamps champs tramps crams scramps shaving carving craved raving bleeding breeding feeding blending pleading sensitivity floating boating gloating bloating dressed pressed periods sporting sorting spitting shopping stopping dotting plotting swotting emotionally irritate headaches'.split(' '));

  function near(a, b, max) { // edit distance, counting a swap of neighbours as one
    if (Math.abs(a.length - b.length) > max) return false;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length] <= max;
  }
  const spell = w => Object.hasOwn(FIX, w) ? FIX[w] : w.length < 6 || SPELL.includes(w) || REAL.has(w) ? w : SPELL.find(s => s[0] === w[0] && near(w, s, w.length > 7 ? 2 : 1)) || w;

  const NUM = { a: 1, one: 1, two: 2, couple: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
  const WEEK = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  const WEEKDAY = '(sunday|monday|tuesday|tues|wednesday|weds|thursday|thurs|friday|saturday)', MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  function monthDay(m, d, today) {
    const y = new Date(today * 864e5).getUTCFullYear(), i = MONTHS.indexOf(m.slice(0, 3));
    for (const yy of [y, y - 1]) { const n = Date.UTC(yy, i, d) / 864e5; if (new Date(n * 864e5).getUTCDate() === d && n <= today) return n; }
    return null;
  }
  // Each gives a day number, or null when the time is too vague to put on one day.
  const WHEN = [
    [/(?:the )?day before yesterday/g, (m, t) => t - 2],
    [/yesterday(?: (?:morning|afternoon|evening|night))?/g, (m, t) => t - 1],
    [/last night/g, (m, t) => t - 1, 'night'],
    [/(?:about )?(a|one|two|a couple|couple|a couple of|three|four|five|six|seven|\d{1,2}) days? ago/g, (m, t) => t - (NUM[m[1].replace(/^a couple.*/, 'couple')] || +m[1])],
    [/(?:a |the )?(?:few|several|\w+)? ?(?:days|weeks?|months?) ago|last (?:week|month|time|year)|the other day/g, () => null],
    [/tomorrow|next (?:week|month|time|\w+day)/g, () => null],
    [new RegExp(`(?:on |last |this )?${WEEKDAY}(?: (?:morning|afternoon|evening|night))?`, 'g'), (m, t) => { const back = (new Date(t * 864e5).getUTCDay() - WEEK.indexOf(m[1].slice(0, 3)) + 7) % 7; return t - (back || (/^last/.test(m[0]) ? 7 : 0)); }],
    [new RegExp(`(?:on )?${MONTH} (\\d{1,2})(?:st|nd|rd|th)?`, 'g'), (m, t) => monthDay(m[1], +m[2], t)],
    [new RegExp(`(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${MONTH}`, 'g'), (m, t) => monthDay(m[2], +m[1], t)],
    [/today|tonight|this (?:morning|afternoon|evening)|right now/g, (m, t) => t]
  ].map(([re, at, night]) => ({ re: new RegExp(`(?<![^ ])(?:${re.source})(?![^ ])`, 'g'), at, night }));

  /* Returns the days it would change, newest first:
     [{ day, flow, symptoms, moods, discharge, sex, note, end }]. Changes nothing itself. */
  function read(text, { today, custom = [], period = null }) {
    text = String(text).slice(0, 1000);
    const toks = []; // words, plus '|' where she paused
    for (const m of text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’]*|[,;.!?\n&+]+/gu)) {
      const w = m[0], word = /^[\p{L}\p{N}]/u.test(w);
      toks.push({ w: word ? spell(w.toLowerCase().replace(/['’]/g, '')) : /^[&+]/.test(w) ? 'and' : '|', at: m.index, to: m.index + w.length });
    }
    let norm = ''; toks.forEach(t => { t.pos = norm.length; norm += t.w + ' '; }); norm = norm.trimEnd();
    const span = m => { const a = toks.findIndex(t => t.pos === m.index), end = m.index + m[0].length; let b = a; while (b + 1 < toks.length && toks[b + 1].pos < end) b++; return [a, b]; };
    const free = (a, b) => a >= 0 && toks.slice(a, b + 1).every(t => !t.used);

    const times = [], found = [];
    for (const { re, at, night } of WHEN) for (const m of norm.matchAll(re)) {
      const [a, b] = span(m); if (!free(a, b)) continue;
      if (['since', 'until', 'till', 'for', 'than'].includes(toks[a - 1]?.w)) { for (let i = a; i <= b; i++) toks[i].used = true; continue; }
      for (let i = a; i <= b; i++) toks[i].used = toks[i].known = true;
      times.push({ a, day: at(m, today), night });
    }
    // Her own tags come first, longest name first.
    const own = [...custom].sort((x, y) => y.length - x.length).map(v => ({ key: 'symptoms', v, words: v.toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{N}]+/gu) || [] })).filter(o => o.words.length)
      .map(o => ({ ...o, re: new RegExp(`(?<![^ ])${o.words.join(' ')}(?![^ ])`, 'g') }));
    for (const r of [...own, ...RULES]) for (const m of norm.matchAll(r.re)) {
      const [a, b] = span(m); if (!free(a, b)) continue;
      for (let i = a; i <= b; i++) { toks[i].used = true; toks[i].known = !r.keep; }
      found.push({ key: r.key, v: r.v, a, b });
    }

    // Clauses: split at pauses, and at "and"/"but" unless they sit inside a phrase.
    const clauses = []; let c = null;
    toks.forEach((t, i) => {
      if (t.w === '|' || !t.used && SPLIT.has(t.w)) { if (c) clauses.push(c); c = null; clauses.sep = t.w; return; }
      c ||= { a: i, sep: clauses.sep || '|' }; if (c.a === i) clauses.sep = null; c.b = i;
    });
    if (c) clauses.push(c);
    clauses.forEach(k => {
      k.text = toks.slice(k.a, k.b + 1).map(t => t.w).join(' ');
      k.hits = found.filter(f => f.a >= k.a && f.b <= k.b); k.times = times.filter(t => t.a >= k.a && t.a <= k.b);
      k.neg = toks.slice(k.a, k.b + 1).findIndex((t, i) => !t.used && NEG.has(t.w) && !['idea', 'clue', 'joke', 'doubt', 'wonder'].includes(toks[k.a + i + 1]?.w)); if (k.neg >= 0) k.neg += k.a;
    });
    // "no cramps, bloating or nausea": the "no" covers the whole list.
    clauses.forEach((k, i) => {
      if (k.neg < 0 || k.inherit) return;
      let end = i; for (let j = i + 1; j < clauses.length && ['|', 'or'].includes(clauses[j].sep) && clauses[j].neg < 0; j++) if (clauses[j].sep === 'or') end = j;
      for (let j = i + 1; j <= end; j++) clauses[j].inherit = true;
    });

    // Which day each clause is about. One day named anywhere covers everything she wrote.
    const named = [...new Set(times.map(t => t.day))];
    let now = named.length ? times.reduce((x, y) => y.a < x.a ? y : x).day : today;
    clauses.forEach((k, i) => {
      if (named.length > 1) {
        if (k.times.length) now = k.times[0].day;
        else if (k.sep !== '|') { // "cramps and a headache yesterday": look ahead within the same breath
          for (let j = i + 1; j < clauses.length && clauses[j].sep !== '|'; j++) if (clauses[j].times.length) { now = clauses[j].times[0].day; break; }
        } else for (let j = i + 1; j < clauses.length && clauses[j].sep !== '|'; j++) if (clauses[j].times.length) { now = clauses[j].times[0].day; break; }
      }
      k.day = now === null ? today : now; k.vague = now === null;
    });

    // "cramps today and yesterday": the second day gets the same things.
    clauses.forEach((k, i) => {
      const p = clauses[i - 1];
      if (p && k.sep === 'and' && k.times.length && !k.hits.length && toks.slice(k.a, k.b + 1).every(t => t.known)) { k.hits = p.hits; k.neg = p.neg; k.inherit = p.inherit; k.text = p.text; k.again = p; }
    });
    const out = new Map(), on = n => { if (!out.has(n)) out.set(n, { day: n, symptoms: [], moods: [], notes: [] }); return out.get(n); };
    const rank = ['unsure', 'spotting', 'light', 'medium', 'heavy'], drop = f => { for (let i = f.a; i <= f.b; i++) toks[i].known = false; };
    const brokeCondom = /condoms? .*(?:broke|broken|slipped|split|came off|ripped)/.test(norm);
    const night = times.length > 0 && times.every(t => t.night);
    for (const k of clauses) {
      if (!k.hits.length) { // a bare "heavy" or "light" on its own means flow
        const rest = toks.slice(k.a, k.b + 1).filter(t => !t.known && !FILLER.has(t.w));
        if (rest.length === 1 && ['light', 'medium', 'heavy'].includes(rest[0].w) && !k.inherit) { rest[0].known = true; k.hits = [{ key: 'flow', v: rest[0].w, a: toks.indexOf(rest[0]), b: toks.indexOf(rest[0]) }]; }
      }
      const others = OTHERS.test(k.text);
      for (const f of k.hits) {
        const after = ' ' + toks.slice(f.b + 1, (k.again || k).b + 1).map(t => t.w).join(' ');
        const no = k.inherit || k.neg >= 0 && k.neg < f.a || f.key !== 'end' && GONE.test(after) || others || k.vague
          || ['flow', 'end'].includes(f.key) && MAYBE.test(k.text) || f.key === 'sex' && brokeCondom;
        if (no) { drop(f); continue; }
        const day = f.v === 'Poor sleep' && night ? today : k.day, d = on(day);
        if (f.key === 'symptoms' || f.key === 'moods') { if (!d[f.key].includes(f.v)) d[f.key].push(f.v); }
        else if (f.key === 'end') {
          const last = times.length ? day : period?.end;
          if (period && last >= period.end && last - period.end <= 9 && (times.length || today - period.end <= 1)) d.end = last; else drop(f);
        } else if (f.key === 'flow') { if (!d.flow || rank.indexOf(f.v) > rank.indexOf(d.flow)) d.flow = f.v; }
        else d[f.key] = f.v;
      }
    }
    // Whatever is left over in a clause keeps that whole clause as a note.
    let prev = null;
    for (const k of clauses) {
      const d = on(k.day), sexy = !!d.sex;
      const left = toks.slice(k.a, k.b + 1).some(t => !t.known && !FILLER.has(t.w) && !(sexy && t.w === 'sex'));
      if (!left) { prev = null; continue; }
      const from = prev && prev.day === k.day ? prev.from : toks[k.a].at;
      if (prev && prev.day === k.day) d.notes.pop();
      d.notes.push(text.slice(from, toks[k.b].to).replace(/\s+/g, ' ').trim()); prev = { day: k.day, from };
    }
    return [...out.values()].map(({ notes, ...d }) => ({ ...d, note: notes.join('. ') }))
      .filter(d => d.flow || d.symptoms.length || d.moods.length || d.discharge || d.sex || d.note || d.end).sort((a, b) => b.day - a.day);
  }

  // Adds to what is logged. Never removes a tag, and never makes a known amount vaguer.
  function apply(data, list) {
    for (const x of list) {
      const iso = O.toISO(x.day), d = { ...data.days[iso] };
      for (const k of ['symptoms', 'moods']) if (x[k].length) d[k] = [...new Set([...(d[k] || []), ...x[k]])];
      if (x.flow && !(x.flow === 'unsure' && d.flow && d.flow !== 'spotting')) d.flow = x.flow;
      if (x.discharge) d.discharge = x.discharge;
      if (x.sex) d.sex = x.sex;
      if (x.note && !(d.note || '').split('\n').includes(x.note)) d.note = (d.note ? d.note + '\n' : '').concat(x.note).slice(0, 2000);
      if (Object.keys(d).length) data.days[iso] = d;
    }
    for (const x of list) if (x.end) {
      const p = O.periods(data, x.end).pop(); if (!p) continue;
      for (let n = p.end + 1; n <= x.end; n++) { const iso = O.toISO(n), d = data.days[iso] || {}; if (!d.flow || d.flow === 'spotting') data.days[iso] = { ...d, flow: 'unsure' }; }
      data.ended = O.toISO(p.start);
    }
    return data;
  }

  const api = { read, apply };
  if (typeof module !== 'undefined') module.exports = api; else root.Say = api;
})(globalThis);
