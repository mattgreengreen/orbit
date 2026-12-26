// Orbit's cycle maths. No page code in here, so it can be tested on its own.
// Dates are whole-day numbers (days since 1970-01-01), so clock changes can't shift them.
(function (root) {
  const FLOWS = ['spotting', 'light', 'medium', 'heavy', 'unsure'];
  const SYMPTOMS = ['Cramps', 'Headache', 'Backache', 'Bloating', 'Tender breasts', 'Breakouts', 'Nausea', 'Tired', 'Cravings', 'Poor sleep'];
  const MOODS = ['Happy', 'Calm', 'Energetic', 'Sensitive', 'Irritable', 'Anxious', 'Sad', 'Foggy'];
  const DISCHARGE = ['Dry', 'Sticky', 'Creamy', 'Clear and stretchy'];
  const SEX = ['Protected', 'Unprotected'];

  // Assumptions, kept together so they are easy to review.
  const RULES = {
    gapDays: 2,          // up to 2 days without bleeding still count as the same period
    minCycle: 15,        // shorter or longer cycles are left out of averages:
    maxCycle: 90,        //   probably mid-cycle bleeding, or a period nobody logged
    recentCycles: 6,     // averages follow the latest 6 usable cycles
    enoughCycles: 3,     // fewer than this is an "early" estimate
    earlyMargin: 4,      // days either side while history is short
    margin: 2,           // days either side at best
    irregularSpread: 9,  // shortest to longest differing by more than this = irregular
    lutealDays: 14,      // assumed days from ovulation to the next period (really varies, about 7 to 19)
    typicalMin: 24, typicalMax: 38, // usual range of adult cycle lengths
    defaultPeriod: 5
  };

  const toDay = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const toISO = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(toDay(s)) && toISO(toDay(s)) === s;
  const todayNumber = (d = new Date()) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const empty = () => ({ version: 1, days: {}, excluded: [], usualCycle: null, usualPeriod: null, showFertile: true, custom: [], ended: null, backupAt: null, nudgedAt: null, look: null });
  // Her own tags. No characters that mean anything in HTML.
  const isTag = s => typeof s === 'string' && /^[\p{L}\p{N}][\p{L}\p{N} '’,.+\-/()]{0,23}$/u.test(s) && s === s.trim();

  // Spotting alone never starts or extends a period.
  function periods(data, today) {
    const bleed = Object.keys(data.days)
      .filter(k => data.days[k].flow && data.days[k].flow !== 'spotting')
      .map(toDay).filter(n => n <= today).sort((a, b) => a - b);
    const out = [];
    for (const n of bleed) {
      const p = out[out.length - 1];
      if (p && n - p.end <= RULES.gapDays + 1) p.end = n;
      else out.push({ start: n, end: n });
    }
    out.forEach((p, i) => {
      p.length = p.end - p.start + 1;
      p.ongoing = i === out.length - 1 && today - p.end <= 1 && !(p.end < today && data.ended === toISO(p.start));
    });
    return out;
  }

  function cycles(data, today) {
    const ps = periods(data, today);
    return ps.slice(0, -1).map((p, i) => {
      const length = ps[i + 1].start - p.start;
      const excluded = data.excluded.includes(toISO(p.start));
      const odd = length < RULES.minCycle ? 'short' : length > RULES.maxCycle ? 'long' : null;
      return { start: p.start, length, period: p.length, excluded, odd, used: !excluded && !odd };
    });
  }

  function stats(data, today) {
    const recent = cycles(data, today).filter(c => c.used).slice(-RULES.recentCycles);
    const done = periods(data, today).filter(p => !p.ongoing).slice(-RULES.recentCycles);
    const lengths = recent.map(c => c.length);
    return {
      count: lengths.length,
      cycle: lengths.length ? Math.round(mean(lengths)) : null,
      shortest: lengths.length ? Math.min(...lengths) : null,
      longest: lengths.length ? Math.max(...lengths) : null,
      irregular: lengths.length >= 2 && Math.max(...lengths) - Math.min(...lengths) > RULES.irregularSpread,
      period: done.length ? Math.round(mean(done.map(p => p.length))) : null
    };
  }

  function estimate(data, today) {
    const ps = periods(data, today), last = ps[ps.length - 1];
    if (!last) return { state: 'none' };
    const s = stats(data, today), since = today - last.start;
    const out = { day: since + 1, last, stats: s, periodDays: s.period || data.usualPeriod || RULES.defaultPeriod, upcoming: [], fertile: null };
    let min, max, mid;
    if (s.count) {
      const m = s.count < RULES.enoughCycles ? RULES.earlyMargin : RULES.margin;
      out.basis = s.count < RULES.enoughCycles ? 'early' : 'history';
      mid = s.cycle; min = Math.min(s.shortest, mid - m); max = Math.max(s.longest, mid + m);
    } else if (data.usualCycle) {
      out.basis = 'entered';
      mid = data.usualCycle; min = mid - RULES.earlyMargin; max = mid + RULES.earlyMargin;
    } else {
      out.basis = 'typical';
      mid = null; min = RULES.typicalMin; max = RULES.typicalMax;
    }
    out.length = mid;
    out.earliest = last.start + min;
    out.latest = last.start + max;
    out.expected = mid === null ? null : last.start + mid;
    out.state = since >= RULES.maxCycle ? 'stale' : today > out.latest ? 'late' : today >= out.earliest ? 'due' : 'ahead';
    if (out.state === 'late') out.lateBy = today - (out.expected ?? out.latest);
    if (mid === null || out.state === 'stale' || out.state === 'late') return out;

    const first = Math.max(out.expected, today);
    const fertileOk = data.showFertile && !s.irregular;
    for (let k = 0; k < 3; k++) {
      const start = first + k * mid;
      const u = { start, end: start + out.periodDays - 1 };
      if (fertileOk) {
        // Ovulation guess, 5 days before and 1 day after, widened by how unsure the period date is.
        const early = k ? start - (mid - min) : out.earliest, late = k ? start + (max - mid) : out.latest;
        const from = Math.max(early - RULES.lutealDays - 5, k ? out.upcoming[k - 1].end + 1 : last.start);
        u.fertile = { from, to: late - RULES.lutealDays + 1 };
      }
      out.upcoming.push(u);
    }
    out.fertile = out.upcoming[0].fertile || null;
    return out;
  }

  // When in the cycle does each thing tend to be logged?
  function patterns(data, today) {
    const ps = periods(data, today), found = {};
    for (const [iso, d] of Object.entries(data.days)) {
      const n = toDay(iso);
      if (n > today) continue;
      const when = ps.some(p => n >= p.start && n <= p.end) ? 'during'
        : ps.some(p => p.start > n && p.start - n <= 7) ? 'before' : 'other';
      for (const name of [...(d.symptoms || []), ...(d.moods || [])]) {
        const f = found[name] ||= { name, count: 0, during: 0, before: 0, other: 0 };
        f.count++; f[when]++;
      }
    }
    return Object.values(found).filter(f => f.count >= 3).sort((a, b) => b.count - a.count);
  }

  // Best days for conception: the 2 days before ovulation and the day itself, widened by how
  // unsure the period date is. Moves to the next cycle once this one's have passed.
  function conceive(data, today) {
    const e = estimate({ ...data, showFertile: true }, today);
    if (e.state === 'none' || e.length === null) return { state: 'unknown' };
    if (e.state === 'late' || e.state === 'stale') return { state: e.state };
    if (e.stats.irregular) return { state: 'irregular' };
    const before = e.expected - e.earliest, after = e.latest - e.expected;
    const pick = (early, late) => ({ from: Math.max(early - RULES.lutealDays - 2, e.last.start), to: late - RULES.lutealDays });
    const now = pick(e.earliest, e.latest), next = e.upcoming[1];
    const passed = now.to < today, best = passed ? pick(next.start - before, next.start + after) : now;
    let sign = null;
    for (let n = today; n > today - 3 && sign === null; n--) if (data.days[toISO(n)]?.discharge === 'Clear and stretchy') sign = n;
    return { state: passed ? 'next' : today >= best.from ? 'now' : 'soon', best, window: passed ? next.fertile : e.upcoming[0].fertile, sign, basis: e.basis, due: today >= e.expected };
  }

  // Is it worth asking whether the latest period went on? Returns the days she may have missed, or null.
  function askEnd(data, today) {
    const p = periods(data, today).pop();
    if (!p || p.end >= today || data.ended === toISO(p.start) || today - p.start > 14) return null;
    const gap = today - p.end, usual = stats({ ...data, days: Object.fromEntries(Object.entries(data.days).filter(([k]) => toDay(k) < p.start)) }, today).period || data.usualPeriod || RULES.defaultPeriod;
    if (gap > 1 && p.length > 2 && p.length >= usual - 1) return null; // already looks complete
    return { start: p.start, end: p.end, gap };
  }

  // What she tends to log in the next 3 days of the cycle, from her own latest cycles.
  function expect(data, today) {
    const e = estimate(data, today), cs = cycles(data, today).filter(c => c.used).slice(-RULES.recentCycles);
    if (cs.length < 2 || !['ahead', 'due'].includes(e.state)) return { of: cs.length, tags: [] };
    const hits = {}, tagsOn = n => { const d = data.days[toISO(n)]; return d ? [...(d.symptoms || []), ...(d.moods || [])] : []; };
    for (const c of cs) {
      // Match both ways: days since this period began, and days until the next one.
      const near = new Set(), end = c.start + c.length;
      for (let o = 0; o < 3; o++) {
        if (e.day + o <= c.length) tagsOn(c.start + e.day - 1 + o).forEach(t => near.add(t));
        if (e.expected >= today) tagsOn(end - (e.expected - today) + o).forEach(t => near.add(t));
      }
      near.forEach(t => { hits[t] = (hits[t] || 0) + 1; });
    }
    return { of: cs.length, tags: Object.entries(hits).filter(([, n]) => n >= 2 && n >= cs.length / 2).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 4) };
  }

  // Tags worth offering first: likely now, then most used, then common ones. Today's own taps don't reorder them.
  function quick(data, today, size = 6) {
    const count = {};
    for (const [k, d] of Object.entries(data.days)) {
      const n = toDay(k); if (n >= today || today - n > 120) continue;
      for (const t of [...(d.symptoms || []), ...(d.moods || [])]) count[t] = (count[t] || 0) + 1;
    }
    const used = Object.entries(count).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const list = [...new Set([...expect(data, today).tags.map(t => t.name), ...used, 'Cramps', 'Tired', 'Headache', 'Bloating', 'Happy', 'Calm'])].slice(0, size);
    const d = data.days[toISO(today)] || {};
    return [...new Set([...list, ...(d.symptoms || []), ...(d.moods || [])])];
  }

  // Trends over the latest `limit` cycles that count toward averages (all of them if 0).
  function trends(data, today, limit = 0) {
    const used = cycles(data, today).filter(c => c.used), shown = limit ? used.slice(-limit) : used;
    const out = { cycles: shown, days: shown.length ? Math.min(Math.max(...shown.map(c => c.length)), 60) : 0, change: null, tags: [] };
    // Compare the latest 3 with the ones before them. Under 6 cycles that would be noise.
    if (shown.length >= 6) {
      const recent = mean(shown.slice(-3).map(c => c.length)), earlier = mean(shown.slice(0, -3).map(c => c.length));
      out.change = { recent: Math.round(recent), earlier: Math.round(earlier), direction: Math.abs(recent - earlier) < 3 ? 'steady' : recent > earlier ? 'longer' : 'shorter' };
    }
    const found = {};
    shown.forEach((c, i) => {
      for (let n = c.start; n < c.start + c.length; n++) {
        const d = data.days[toISO(n)]; if (!d) continue;
        for (const name of [...(d.symptoms || []), ...(d.moods || [])]) {
          const f = found[name] ||= { name, mood: MOODS.includes(name), total: 0, before: 0, byDay: {}, seen: new Set() };
          const day = n - c.start + 1;
          f.total++; f.byDay[day] = (f.byDay[day] || 0) + 1; f.seen.add(i);
          if (c.start + c.length - n <= 7) f.before++;
        }
      }
    });
    out.tags = Object.values(found).filter(f => f.total >= 3)
      .map(({ seen, ...f }) => ({ ...f, inCycles: seen.size, focus: focus(f) }))
      .sort((a, b) => b.inCycles - a.inCycles || b.total - a.total);
    return out;
  }

  // The shortest run of cycle days holding at least 60% of the logs, if it is a week or less.
  function focus(f) {
    const ds = Object.keys(f.byDay).map(Number).sort((a, b) => a - b);
    let best = null;
    for (const from of ds) {
      let sum = 0;
      for (const to of ds.filter(d => d >= from)) {
        sum += f.byDay[to];
        if (sum >= f.total * .6) { if (!best || to - from < best.to - best.from) best = { from, to }; break; }
      }
    }
    return best && best.to - best.from < 7 ? best : null;
  }

  // Facts for a doctor's visit. Counts what was logged and draws no conclusions.
  function summary(data, today, months) {
    const t = new Date(today * 864e5), y = t.getUTCFullYear(), m = t.getUTCMonth() - months;
    const from = Date.UTC(y, m, Math.min(t.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate())) / 864e5;
    const all = cycles(data, today), allPeriods = periods(data, today);
    const ps = allPeriods.filter(p => p.start >= from).map(p => {
      const c = all.find(x => x.start === p.start), flows = [];
      for (let n = p.start; n <= p.end; n++) flows.push(data.days[toISO(n)]?.flow);
      return { start: p.start, end: p.end, length: p.length, ongoing: p.ongoing, heavy: flows.filter(f => f === 'heavy').length, cycle: c ? c.length : null, odd: c?.odd || null, excluded: !!c?.excluded };
    });
    const counted = ps.filter(p => p.cycle && !p.odd && !p.excluded).map(p => p.cycle), done = ps.filter(p => !p.ongoing).map(p => p.length);
    const out = {
      from, to: today, periods: ps, last: allPeriods[allPeriods.length - 1] || null, counted: counted.length,
      cycle: counted.length ? { average: Math.round(mean(counted)), shortest: Math.min(...counted), longest: Math.max(...counted), outside: counted.filter(c => c < RULES.typicalMin || c > RULES.typicalMax).length } : null,
      period: done.length ? { average: Math.round(mean(done)), shortest: Math.min(...done), longest: Math.max(...done) } : null,
      spotting: [], daysLogged: 0, tags: [], discharge: {}, sex: {}, notes: []
    };
    const only = { ...data, days: {} };
    for (const iso of Object.keys(data.days).sort()) {
      const n = toDay(iso), d = data.days[iso];
      if (n < from || n > today) continue;
      out.daysLogged++; only.days[iso] = d;
      if (d.flow === 'spotting' && !allPeriods.some(p => n >= p.start && n <= p.end)) out.spotting.push(n);
      if (d.discharge) out.discharge[d.discharge] = (out.discharge[d.discharge] || 0) + 1;
      if (d.sex) out.sex[d.sex] = (out.sex[d.sex] || 0) + 1;
      if (d.note) out.notes.push({ day: n, text: d.note });
    }
    const found = {};
    for (const [iso, d] of Object.entries(only.days)) {
      const n = toDay(iso), when = allPeriods.some(p => n >= p.start && n <= p.end) ? 'during' : allPeriods.some(p => p.start > n && p.start - n <= 7) ? 'before' : 'other';
      for (const name of [...(d.symptoms || []), ...(d.moods || [])]) {
        const f = found[name] ||= { name, mood: MOODS.includes(name), count: 0, during: 0, before: 0, other: 0 };
        f.count++; f[when]++;
      }
    }
    out.tags = Object.values(found).sort((a, b) => b.count - a.count);
    return out;
  }

  // Accepts only what Orbit itself writes. Anything unknown is dropped; a wrong file throws.
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || raw.version !== 1 || !raw.days || typeof raw.days !== 'object' || Array.isArray(raw.days))
      throw new Error('not an Orbit backup');
    const out = empty();
    const pick = (list, allowed) => Array.isArray(list) ? allowed.filter(x => list.includes(x)) : [];
    const num = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi ? v : null;
    for (const [k, d] of Object.entries(raw.days)) {
      if (!isDate(k) || !d || typeof d !== 'object') continue;
      const day = {};
      if (FLOWS.includes(d.flow)) day.flow = d.flow;
      const sy = [...pick(d.symptoms, SYMPTOMS), ...new Set(Array.isArray(d.symptoms) ? d.symptoms.filter(x => isTag(x) && !SYMPTOMS.includes(x) && !MOODS.includes(x)).slice(0, 30) : [])], mo = pick(d.moods, MOODS);
      if (sy.length) day.symptoms = sy;
      if (mo.length) day.moods = mo;
      if (DISCHARGE.includes(d.discharge)) day.discharge = d.discharge;
      if (SEX.includes(d.sex)) day.sex = d.sex;
      if (typeof d.note === 'string' && d.note.trim()) day.note = d.note.slice(0, 2000);
      if (Object.keys(day).length) out.days[k] = day;
    }
    out.excluded = Array.isArray(raw.excluded) ? raw.excluded.filter(isDate) : [];
    out.usualCycle = num(raw.usualCycle, RULES.minCycle, RULES.maxCycle);
    out.usualPeriod = num(raw.usualPeriod, 1, 14);
    out.showFertile = raw.showFertile !== false;
    out.custom = Array.isArray(raw.custom) ? [...new Set(raw.custom.filter(x => isTag(x) && !SYMPTOMS.includes(x) && !MOODS.includes(x)))].slice(0, 20) : [];
    for (const k of ['ended', 'backupAt', 'nudgedAt']) if (isDate(raw[k])) out[k] = raw[k];
    if (raw.look === 'hog') out.look = 'hog';
    if (raw.sample === true) out.sample = true;
    return out;
  }

  function sample(today) {
    const data = empty(); data.sample = true;
    const lengths = [28, 30, 27, 29, 28, 31, 28];
    let start = today - 11 - lengths.reduce((a, b) => a + b, 0);
    const set = (n, o) => { if (n <= today) data.days[toISO(n)] = { ...data.days[toISO(n)], ...o }; };
    [...lengths, 0].forEach((len, i) => {
      ['medium', 'heavy', 'medium', 'light', 'light'].slice(0, i % 3 === 1 ? 4 : 5).forEach((flow, d) => set(start + d, { flow }));
      set(start, { flow: 'medium', symptoms: ['Cramps', 'Tired'], moods: ['Sensitive'] });
      set(start + 1, { flow: 'heavy', symptoms: i % 2 ? ['Cramps'] : ['Cramps', 'Backache'] });
      set(start + 12, { moods: ['Happy', 'Energetic'] });
      if (len) { set(start + len - 3, { symptoms: ['Bloating', 'Cravings'], moods: ['Irritable'] }); set(start + 13, { discharge: 'Clear and stretchy' }); }
      start += len;
    });
    return data;
  }

  const api = { FLOWS, SYMPTOMS, MOODS, DISCHARGE, SEX, RULES, toDay, toISO, isDate, todayNumber, empty, periods, cycles, stats, estimate, patterns, trends, summary, askEnd, conceive, expect, quick, isTag, clean, sample };
  if (typeof module !== 'undefined') module.exports = api; else root.Orbit = api;
})(globalThis);
