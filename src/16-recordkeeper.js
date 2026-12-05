/* ============================================================
   THE RECORD KEEPER — a house that holds you to using it

   A house you do not write in is a house you are not using. This asks for the
   few things that make the rest of it true — when you woke, what today is for,
   when you went to sleep, that yesterday was closed, one line about today —
   and when they are not on the record the rooms that are for making things
   close until they are. Two ways of holding it:

     gentle  a strip at the top of every page says what is owed; nothing is shut
     strict  the rooms you chose close while anything is owed

   Nothing here traps you. Today, the Lived Record, Settings, the export and
   the rescue stay open at all times, and a closed room can be borrowed for
   twenty minutes by writing down — in your own words, where it is kept — why
   you cannot wait. You get a few borrows a week. The cost is meant to be the
   moment of having to say it.

   Stored in S.accountability:
     {mode, since, rooms[], wakeBy, planBy, traceBy, borrows, borrowLog[], pass,
      offered, traces{}, presence{}}
   ============================================================ */
const RK_ROOMS = [['content', 'Content & Writing'], ['score', 'Score'], ['jazz', 'Jazz'], ['songwriting', 'Songwriting'],
  ['japanese', 'Japanese'], ['identityRoom', 'Identity — people, values, skills'], ['tree', 'Tree'], ['studio', 'Studio'], ['study', 'Study']];
const RK_ROOM_OF = {people: 'identityRoom', values: 'identityRoom', value: 'identityRoom', skills: 'identityRoom', finance: 'identityRoom',
  identity: 'identityRoom', writing: 'content'};
const rkHuman = () => !!window.__rkForce || !navigator.webdriver;

function rkState(){
  if(!S.accountability || typeof S.accountability !== 'object') S.accountability = {};
  const a = S.accountability;
  if(!['off', 'gentle', 'strict'].includes(a.mode)) a.mode = 'off';
  if(!a.since) a.since = '';
  if(!Array.isArray(a.rooms)) a.rooms = RK_ROOMS.map(r => r[0]);
  if(!a.wakeBy) a.wakeBy = '10:00';
  if(!a.planBy) a.planBy = '12:00';
  if(!a.traceBy) a.traceBy = '20:00';
  if(a.borrows == null) a.borrows = 3;
  if(!Array.isArray(a.borrowLog)) a.borrowLog = [];
  if(!a.traces || typeof a.traces !== 'object') a.traces = {};
  if(!a.presence || typeof a.presence !== 'object') a.presence = {};
  if(a.pass === undefined) a.pass = 0;
  if(a.offered === undefined) a.offered = '';
  return a;
}
const rkOn = () => rkState().mode !== 'off';
const rkStrict = () => rkState().mode === 'strict';

/* ---------- the clock ---------- */
const rkMin = (d = new Date()) => d.getHours() * 60 + d.getMinutes();
/* where the day is said to end — the sleep time in Settings; the analysis export measures late use against it */
function rkCutoff(){
  const m = hm2min((S.settings && S.settings.sleepTime) || '23:00');
  return m == null || m < 1200 ? 1380 : m;
}
const rkCutoffHM = () => min2hm(rkCutoff());

/* ---------- what is owed ---------- */
function rkHere(d){   /* was the house used that day, i.e. was there a day to account for */
  const r = (S.dailyRhythm || {})[d];
  return !!(r && (r.lastSeenAt || r.wakeTime || r.sleepTime || (r.blocks || []).length)) || !!(S.checkins || {})[d];
}
function rkPlanned(d){
  const p = (S.plans || {})[d];
  return !!(p && (p.planned || (p.intentions || []).some(x => String(x || '').trim())));
}
const rkTraced = d => !!((S.entries || []).some(e => e.occurredAt === d) || ((S.reviewLog || {})[d] || {}).note || (rkState().traces[d]));
function rkRules(){
  const a = rkState(), now = new Date(), T = today(), y = addDays(T, -1), m = rkMin(now);
  const since = a.since || '0000-00-00', afterMorning = now.getHours() >= 6;
  const out = [];
  out.push({id: 'wake', label: 'When you woke up', day: T, due: a.wakeBy, hint: 'Write the time you actually got up, not the time you meant to.',
    open: afterMorning && m >= hm2min(a.wakeBy) && !dayWakeHM(T)});
  out.push({id: 'bed', label: 'When you went to sleep last night', day: y, due: '06:00', hint: 'The honest time. The house tells you the last minute it saw you.',
    open: afterMorning && y >= since && rkHere(y) && !dayBedHM(y) && (S.settings || {}).firstOpen !== T});
  out.push({id: 'plan', label: 'What today is for', day: T, due: a.planBy, hint: 'Three things that would make today good, and how it starts.',
    open: afterMorning && m >= hm2min(a.planBy) && !rkPlanned(T)});
  out.push({id: 'close', label: 'How yesterday ended', day: y, due: a.planBy, hint: 'One honest line, so the day is closed rather than left open.',
    open: afterMorning && m >= hm2min(a.planBy) && y >= since && rkHere(y) && !((S.reviewLog || {})[y] || {}).closedAt});
  out.push({id: 'trace', label: 'One line about today', day: T, due: a.traceBy, hint: 'What have you done or noticed so far? Two lines is plenty.',
    open: afterMorning && m >= hm2min(a.traceBy) && !rkTraced(T)});
  return out;
}
const rkOwed = () => rkOn() ? rkRules().filter(r => r.open) : [];

/* ---------- the pass, the borrows ---------- */
const rkPassActive = () => Date.now() < (+rkState().pass || 0);
function rkBorrowsLeft(){
  const a = rkState(), wk = weekStart(today());
  return Math.max(0, (+a.borrows || 0) - a.borrowLog.filter(b => b.week === wk && b.mins > 0).length);
}
function rkBorrow(reason, mins = 20){
  const a = rkState();
  a.borrowLog.push({at: new Date().toISOString(), week: weekStart(today()), reason: reason.trim(), mins, owed: rkOwed().map(r => r.id)});
  a.pass = Date.now() + mins * 60000; saveNow();
}

/* ---------- the gate ---------- */
const rkRoomKey = name => RK_ROOM_OF[name] || name;
function rkLockReasons(name){
  if(!rkStrict() || rkPassActive()) return null;
  const key = rkRoomKey(name);
  if(!rkState().rooms.includes(key)) return null;
  const owed = rkOwed();
  if(!owed.length) return null;
  return {key, owed};
}
function rkGate(name){
  const g = rkLockReasons(name); if(!g) return null;
  return root => rkGatePage(root, name, g);
}
function rkGatePage(root, name, g){
  const room = (RK_ROOMS.find(r => r[0] === g.key) || [0, name])[1], left = rkBorrowsLeft();
  root.innerHTML = `<div class="rk-lock">
    <span class="mono faint">${esc(room)} · closed</span>
    <h1 class="serif">This room is closed until what you owe is on the record.</h1>
    <p class="muted" style="max-width:60ch">You asked the house to hold you to this.${` ${g.owed.length === 1 ? 'One thing is' : g.owed.length + ' things are'} not written down — write ${g.owed.length === 1 ? 'it' : 'them'} here and the room opens.`}</p>
    <div id="rkForms"></div>
    <details class="rk-borrow"><summary class="mono">I need in anyway · ${left} borrow${left === 1 ? '' : 's'} left this week</summary>
      ${left ? `<p class="muted" style="font-size:.86rem;margin:8px 0">Twenty minutes. It is written down, with what you say here, and it shows in the ledger and the weekly review. Say what cannot wait — in a sentence someone else would believe.</p>
        <textarea class="inp" id="rkWhy" rows="3" placeholder="Why this cannot wait twenty minutes — or until the record is written"></textarea>
        <div class="row" style="justify-content:space-between;margin-top:8px"><span class="mono faint" id="rkWhyN">0 / 20</span><button class="btn" id="rkLend" disabled>Borrow 20 minutes</button></div>`
        : '<p class="muted" style="font-size:.86rem;margin:8px 0">No borrows left this week. Write the record — it takes a minute — or come back later.</p>'}
    </details>
    <p class="faint" style="font-size:.8rem;margin-top:18px">Always open: <a href="#/today">Today</a> · <a href="#/journals">the Lived Record</a> · <a href="#/rescue">Overwhelm rescue</a> · <a href="#/settings">Settings</a> · <a href="#/accountability">the ledger</a></p></div>`;
  const forms = root.querySelector('#rkForms');
  g.owed.forEach(r => { const box = document.createElement('div'); box.className = 'card rk-q'; forms.appendChild(box); rkQuick(r, box, () => { sound('success'); rerender(); }); });
  const why = root.querySelector('#rkWhy'), lend = root.querySelector('#rkLend');
  if(why && lend){
    let wait = rkHuman() && !window.__rkNoWait ? 8 : 0; const sync = () => { if(!root.contains(why)) return; const n = why.value.trim().length;
      root.querySelector('#rkWhyN').textContent = n + ' / 20'; lend.disabled = n < 20 || wait > 0;
      lend.textContent = wait > 0 ? `Borrow 20 minutes (in ${wait})` : 'Borrow 20 minutes'; };
    why.oninput = sync; sync();
    if(wait){ const t = setInterval(() => { wait--; sync(); if(wait <= 0 || !root.contains(why)) clearInterval(t); }, 1000); }
    lend.onclick = () => { if(lend.disabled) return; rkBorrow(why.value, 20); toast('Twenty minutes. It is on the record.', 4500); rerender(); };
  }
}

/* ---------- writing the records ---------- */
function rkQuick(r, box, after){
  const a = rkState(), T = today(), done = () => { saveNow(); after(); };
  const head = `<div class="row between" style="align-items:baseline"><b>${esc(r.label)}</b><span class="mono faint">due ${esc(r.due)}</span></div><p class="muted" style="font-size:.84rem;margin:2px 0 8px">${esc(r.hint)}</p>`;
  if(r.id === 'wake' || r.id === 'bed'){
    const rr = (S.dailyRhythm || {})[r.day] || {};
    const seen = r.id === 'bed' ? (rr.lastSeenAt && hm2min(rr.lastSeenAt) >= 1200 ? rr.lastSeenAt : '') : '';
    const def = r.id === 'wake' ? ((S.settings || {}).wakeTime || '') : (seen || (S.settings || {}).sleepTime || '');
    box.innerHTML = head + `<div class="row" style="gap:8px"><input class="inp mono" type="time" data-rk="t" value="${esc(def)}" style="width:8.5rem"><button class="btn primary" data-rk="ok">Write it</button></div>${seen ? `<p class="faint" style="font-size:.78rem;margin:6px 0 0">The house last saw you at ${esc(seen)}. Change it if that’s not when you slept.</p>` : ''}`;
    box.querySelector('[data-rk=ok]').onclick = () => { const v = box.querySelector('[data-rk=t]').value; if(!/^\d{2}:\d{2}$/.test(v)){ toast('Give it a time.'); return; }
      if(r.id === 'wake') daySetWake(r.day, v); else rhythmDay(r.day).sleepTime = v;
      rhythmCompute(rhythmDay(r.day)); done(); };
  } else if(r.id === 'plan'){
    const p = (S.plans || {})[r.day] || {}, ints = p.intentions || ['', '', ''];
    box.innerHTML = head + [0, 1, 2].map(i => `<input class="inp" data-rk="i${i}" placeholder="${['The one that matters most', 'Second', 'Third (optional)'][i]}" value="${esc(ints[i] || '')}" style="margin-bottom:6px">`).join('')
      + `<input class="inp" data-rk="fm" placeholder="How does it start — the very first move" value="${esc(p.firstMove || '')}"><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn primary" data-rk="ok">Write it</button></div>`;
    box.querySelector('[data-rk=ok]').onclick = () => { const v = [0, 1, 2].map(i => box.querySelector(`[data-rk=i${i}]`).value.trim());
      if(!v[0] || v[0].length < 3){ toast('Say at least the one that matters most.'); return; }
      const pl = dayPlan(r.day); pl.intentions = v; pl.firstMove = box.querySelector('[data-rk=fm]').value.trim(); pl.planned = true;
      if(typeof checkin === 'function' && !checkin(r.day).intention) checkin(r.day).intention = v[0];
      done(); };
  } else if(r.id === 'close'){
    box.innerHTML = head + `<input class="inp" data-rk="t" placeholder="How yesterday actually went, in a line"><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn primary" data-rk="ok">Close it</button></div>`;
    box.querySelector('[data-rk=ok]').onclick = () => { const v = box.querySelector('[data-rk=t]').value.trim();
      if(v.length < 6){ toast('A line — a few words at least.'); return; }
      const rv = dayReview(r.day); rv.note = rv.note ? rv.note + ' · ' + v : v; rv.closedAt = rv.closedAt || nowHM(); rv.closedLate = true; done(); };
  } else if(r.id === 'trace'){
    const moods = typeof MOOD_TAGS !== 'undefined' ? MOOD_TAGS : [];
    box.innerHTML = head + `<textarea class="inp" rows="3" data-rk="t" placeholder="What I did, how it went, what I felt — in my own words"></textarea>
      <div class="rk-radio" style="margin:8px 0"><span class="muted">How diligent was I?</span>${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="rkDil" value="${n}"> ${n}</label>`).join('')}<span class="faint" style="font-size:.76rem">1 drifted · 5 did what I said</span></div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><select class="sel" data-rk="mood" style="width:auto"><option value="">mostly feeling…</option>${moods.map(m => `<option>${esc(m)}</option>`).join('')}</select>
        <input class="inp" data-rk="avoid" placeholder="what I put off or avoided (optional)" style="flex:1;min-width:12rem"></div>
      <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn primary" data-rk="ok">Write it</button></div>`;
    box.querySelector('[data-rk=ok]').onclick = () => { const v = box.querySelector('[data-rk=t]').value.trim();
      if(v.length < 8){ toast('A sentence or two.'); return; }
      const dil = +((box.querySelector('input[name=rkDil]:checked') || {}).value || 0), mood = box.querySelector('[data-rk=mood]').value, avoid = box.querySelector('[data-rk=avoid]').value.trim();
      S.entries.push({id: uid(), type: 'reflection', title: 'Day so far', body: v, occurredAt: r.day, createdAt: new Date().toISOString(), media: [], links: {stages: [], substages: [], threads: [], values: [], visions: [], skills: [], projects: [], people: []}, people: [], places: [], emotions: mood ? [mood] : [], tags: ['record-keeper', 'daily-statement'], confidence: '', extra: {diligence: dil || null, avoided: avoid, statement: true}});
      a.traces[r.day] = true; done(); };
  }
}
/* the day's line, any time — the same form the record asks for, without waiting to be owed */
function rkSayToday(after){
  const m = openModal('<h2>Say something about today</h2><div id="rkSay"></div>', 'narrow');
  rkQuick({id: 'trace', label: 'Today, in my own words', day: today(), due: rkState().traceBy, hint: 'What you did, how diligent you were, what you felt, what you avoided. It is kept as a Reflection, and goes in the analysis export.'}, m.querySelector('#rkSay'), () => { m.remove(); sound('success'); toast('Written.'); if(after) after(); });
}
function rkOwedModal(){
  const owed = rkOwed(); if(!owed.length){ toast('Nothing owed. The record is up to date.'); return; }
  const m = openModal(`<h2>On the record</h2><p class="muted" style="margin:0 0 10px">${owed.length} thing${owed.length === 1 ? '' : 's'} not written down yet.</p><div id="rkMods"></div>`, 'narrow');
  const refill = () => { const o = rkOwed(), box = m.querySelector('#rkMods'); box.innerHTML = '';
    if(!o.length){ m.remove(); toast('The record is up to date.'); rerender(); return; }
    o.forEach(r => { const c = document.createElement('div'); c.className = 'card rk-q'; box.appendChild(c); rkQuick(r, c, () => { sound('success'); refill(); }); }); };
  refill();
}

/* ---------- the strip, the marks on the doors ---------- */
function rkMount(main){
  document.querySelectorAll('.rk-strip').forEach(n => n.remove());
  document.querySelectorAll('[data-page].rk-shut').forEach(n => n.classList.remove('rk-shut'));
  if(!rkOn() || !main) return;
  if(rkStrict()) document.querySelectorAll('#sidebar a[data-page], #mobileNav a[data-page]').forEach(a => { if(rkLockReasons(a.dataset.page)) a.classList.add('rk-shut'); });
  if(main.querySelector('.rk-lock')) return;
  const owed = rkOwed(), pass = rkPassActive();
  if(!owed.length && !pass) return;
  const el = document.createElement('div'); el.className = 'rk-strip'; el.setAttribute('role', 'status');
  el.innerHTML = pass && !owed.length ? `<span class="mono">borrowed · ends ${esc(min2hm(rkMin(new Date(+rkState().pass))))}</span>`
    : `<button class="rk-strip-b" data-rk="open"><span class="mono rk-k">on the record</span><b>${owed.length} owed</b><span class="rk-n">${esc(owed.slice(0, 3).map(r => r.label.toLowerCase()).join(' · '))}${owed.length > 3 ? ' …' : ''}</span>${rkStrict() ? '<span class="mono rk-k">rooms closed</span>' : ''}</button>${pass ? `<span class="mono rk-k">borrowed till ${esc(min2hm(rkMin(new Date(+rkState().pass))))}</span>` : ''}`;
  main.prepend(el); el.onclick = ev => { if(ev.target.closest('[data-rk=open]')) rkOwedModal(); };
}

/* ---------- first time ---------- */
function rkOffer(){
  const a = rkState(); if(a.mode !== 'off' || !rkHuman()) return;
  if(a.offered && daysBetween(a.offered, today()) < 7) return;
  if(!(S.settings || {}).firstOpen && !(S.entries || []).length) return;
  if(document.querySelector('#modals .overlay')) return;
  a.offered = today(); saveNow();
  const m = openModal(`<span class="mono faint">the record keeper</span><h2 class="serif" style="margin:4px 0 6px">A house you don’t write in is a house you’re not using.</h2>
    <p class="muted" style="margin:0 0 10px">It asks for a few things each day — when you woke, what today is for, when you slept, one line about it. If they’re missing it tells you; in strict mode the making-rooms stay shut until you write them.</p>
    <div class="rk-opts"><button class="btn primary" data-m="strict">Strict — close the rooms</button><button class="btn" data-m="gentle">Gentle — remind me</button><button class="btn ghost" data-m="">Not yet</button></div>`, 'narrow');
  m.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const v = b.dataset.m; m.remove(); if(v){ a.mode = v; a.since = today(); saveNow(); toast(v === 'strict' ? 'Strict. Settings has the dials.' : 'Gentle. Settings has the dials.', 4500); rerender(); } });
}
setTimeout(rkOffer, 5000);

/* ---------- the ledger ---------- */
function rkDayClean(d){ return !!(dayWakeHM(d) && rkPlanned(d) && ((S.reviewLog || {})[d] || {}).closedAt && dayBedHM(d)); }
routes.accountability = function(root){
  const a = rkState(), T = today(), days = Array.from({length: 14}, (_, i) => addDays(T, -i)).reverse();
  let streak = 0; for(let i = 1; i < 60 && rkDayClean(addDays(T, -i)); i++) streak++;
  const wk = weekStart(T), used = a.borrowLog.filter(b => b.week === wk);
  const rules = rkRules();
  root.innerHTML = `<div class="page-head"><div><span class="mono faint">the record keeper</span><h1 class="serif">The ledger</h1>
      <p class="muted" style="margin:0;max-width:62ch">Mode: <b>${esc(a.mode)}</b>${a.mode === 'off' ? '' : ` · ${rkBorrowsLeft()} borrow${rkBorrowsLeft() === 1 ? '' : 's'} left this week`}. <a href="#/settings">Change it in Settings.</a></p></div></div>
    <div class="row" style="gap:8px;margin:0 0 12px;flex-wrap:wrap"><button class="btn primary" id="rkSay">Say something about today</button><button class="btn" id="rkAx">Download my record for an AI…</button></div>
    <div class="card rv"><h3>Today</h3>${rules.map(r => { const st = r.open ? 'owed' : (r.id === 'wake' ? dayWakeHM(r.day) : r.id === 'bed' ? dayBedHM(r.day) : r.id === 'plan' ? rkPlanned(r.day) : r.id === 'close' ? ((S.reviewLog || {})[r.day] || {}).closedAt : rkTraced(r.day)) ? 'done' : 'not due';
      return `<div class="rk-row ${st.replace(' ', '')}"><span>${esc(r.label)}</span><span class="mono">${st === 'done' ? '✓' : st === 'owed' ? 'owed' : 'by ' + esc(r.due)}</span></div>`; }).join('')}
      <div style="margin-top:10px"><button class="btn sm" id="rkWrite">${rkOwed().length ? 'Write what’s owed' : 'All on the record'}</button></div></div>
    <div class="card rv"><h3>Last 14 days <span class="mono faint" style="font-weight:400">· ${streak} clean day${streak === 1 ? '' : 's'} running</span></h3>
      <div class="rk-grid">${days.map(d => { const f = [['woke', dayWakeHM(d)], ['plan', rkPlanned(d)], ['closed', ((S.reviewLog || {})[d] || {}).closedAt], ['slept', dayBedHM(d)]];
        return `<div class="rk-day ${d === T ? 'now' : ''}" title="${esc(fmtDate(d, 'med'))}"><span class="mono faint">${esc(d.slice(8))}</span>${f.map(([k, v]) => `<i class="${v ? 'on' : ''}" title="${k}"></i>`).join('')}</div>`; }).join('')}</div>
      <p class="faint" style="font-size:.78rem;margin:8px 0 0">Four marks a day: woke · planned · closed · slept.</p></div>
    <div class="card rv"><h3>Borrowed time</h3>${a.borrowLog.length ? a.borrowLog.slice().reverse().slice(0, 12).map(b => `<div class="rk-night"><span class="mono faint">${esc(b.at.slice(0, 16).replace('T', ' '))} · ${b.mins}m</span><div style="font-size:.88rem">${esc(b.reason)}</div></div>`).join('') : '<p class="muted" style="margin:0">None. ' + (used.length ? '' : 'A clean ledger.') + '</p>'}</div>`;
  const w = root.querySelector('#rkWrite'); if(w) w.onclick = () => rkOwedModal();
  root.querySelector('#rkSay').onclick = () => rkSayToday(() => rerender());
  root.querySelector('#rkAx').onclick = () => analysisOpen();
};

/* ---------- settings ---------- */
const rkSettingsHTML = () => { const a = rkState();
  return `<div class="card rv" id="rkCard"><h3>The record keeper — holding myself to it</h3>
    <p class="muted" style="font-size:.85rem;margin:0 0 6px">If the day’s few records aren’t written, the rooms for making things close (strict) or a strip says so (gentle). <a href="#/accountability">The ledger</a></p>
    <div class="opt"><div><b>Say something about today · download my record</b><div class="d">The day’s line (how diligent, what I felt, what I avoided), and one file — the days, sleep, when I was in the house, what I wrote, what I never touched — to give an AI.</div></div><span class="row" style="gap:6px"><button class="btn sm" id="sRkSay">Say it</button><button class="btn sm primary" id="sRkAx">Download…</button></span></div>
    <div class="opt"><div><b>How hard it holds</b><div class="d">Off · gentle: a strip of what’s owed · strict: the chosen rooms close while anything is owed.</div></div>
      <select class="sel" style="width:auto" id="sRkMode">${[['off', 'off'], ['gentle', 'gentle'], ['strict', 'strict']].map(([v, t]) => `<option value="${v}" ${a.mode === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="opt"><div><b>Wake time is owed by</b></div><input class="inp" type="time" id="sRkWake" value="${esc(a.wakeBy)}" style="width:110px"></div>
    <div class="opt"><div><b>Today’s plan, and yesterday’s close, owed by</b></div><input class="inp" type="time" id="sRkPlan" value="${esc(a.planBy)}" style="width:110px"></div>
    <div class="opt"><div><b>One line about today owed by</b></div><input class="inp" type="time" id="sRkTrace" value="${esc(a.traceBy)}" style="width:110px"></div>
    <div class="opt"><div><b>Borrows a week</b><div class="d">Twenty minutes into a closed room, by writing down why. Fewer is stricter.</div></div>
      <select class="sel" style="width:auto" id="sRkBor">${[0, 1, 2, 3, 5, 7].map(v => `<option value="${v}" ${+a.borrows === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div class="opt" style="display:block"><div><b>Rooms that close (strict)</b><div class="d">Today, the Lived Record, Settings, the rescue and the export never close.</div></div>
      <div class="rk-rooms">${RK_ROOMS.map(([k, t]) => `<label><input type="checkbox" data-rkroom="${k}" ${a.rooms.includes(k) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</div></div></div>`; };
function bindRkSettings(root){
  const r = root || document, a = rkState();
  const mode = r.querySelector('#sRkMode');
  if(mode) mode.onchange = () => {
    const to = mode.value, rank = {off: 0, gentle: 1, strict: 2};
    const apply = () => { a.mode = to; if(to !== 'off' && !a.since) a.since = today(); saveNow(); rerender(); };
    if(rank[to] >= rank[a.mode] || !rkOwed().length){ apply(); return; }
    /* loosening the hold while something is owed is the one move that gets asked about */
    const m = openModal(`<h2>Easing off with ${rkOwed().length} owed?</h2><p class="muted" style="margin:0 0 8px">Say why. It goes in the ledger.</p>
      <textarea class="inp" id="rkEW" rows="3"></textarea><div class="row" style="justify-content:flex-end;margin-top:10px;gap:8px"><button class="btn ghost" id="rkEN">Keep it</button><button class="btn" id="rkEY">Ease off</button></div>`, 'narrow');
    m.querySelector('#rkEN').onclick = () => { mode.value = a.mode; m.remove(); };
    m.querySelector('#rkEY').onclick = () => { const v = m.querySelector('#rkEW').value.trim(); if(v.length < 15){ toast('A real reason — a sentence.'); return; }
      a.borrowLog.push({at: new Date().toISOString(), week: weekStart(today()), reason: `eased ${a.mode} → ${to}: ${v}`, mins: 0, owed: rkOwed().map(x => x.id)}); m.remove(); apply(); };
  };
  [['#sRkWake', 'wakeBy'], ['#sRkPlan', 'planBy'], ['#sRkTrace', 'traceBy']].forEach(([sel, k]) => { const i = r.querySelector(sel); if(i) i.onchange = () => { a[k] = i.value || a[k]; saveNow(); }; });
  const sy = r.querySelector('#sRkSay'); if(sy) sy.onclick = () => rkSayToday();
  const ax = r.querySelector('#sRkAx'); if(ax) ax.onclick = () => analysisOpen();
  const b = r.querySelector('#sRkBor'); if(b) b.onchange = () => { a.borrows = +b.value; saveNow(); };
  r.querySelectorAll('[data-rkroom]').forEach(c => c.onchange = () => { const k = c.dataset.rkroom; a.rooms = a.rooms.filter(x => x !== k); if(c.checked) a.rooms.push(k); saveNow(); });
}
