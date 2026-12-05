/* smoke-recordkeeper — the record keeper: owed records, closed rooms, borrows, easing off */
const {chromium} = require('playwright');
const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, 'index.html');
let bad = 0;
const yes = (n, c, g='') => { if(c) console.log('  ok   ' + n); else { bad++; console.log('  FAIL ' + n + '  — ' + JSON.stringify(g)); } };
(async () => {
  const b = await chromium.launch({executablePath: '/opt/pw-browsers/chromium'});
  const errs = [];
  const ctx = await b.newContext({viewport: {width: 1300, height: 950}});
  await ctx.addInitScript(() => {
    const R = Date; let off = 0;
    class FD extends R { constructor(...a){ if(a.length) super(...a); else super(R.now() + off); } static now(){ return R.now() + off; } }
    window.Date = FD;
    window.__clock = (dayShift, hm) => { const n = new R(), [h, m] = hm.split(':').map(Number), t = new R(n.getFullYear(), n.getMonth(), n.getDate() + dayShift, h, m, 0); off = t.getTime() - R.now(); };
    window.__rkForce = true; window.__rkNoWait = true;
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(FILE); await p.waitForTimeout(1200);
  if(await p.$('#frGo')){ await p.click('#frGo'); await p.waitForTimeout(2200); }
  const q = (f, a) => p.evaluate(f, a);
  const clean = () => q(() => { document.querySelectorAll('.toast, #toasts > *').forEach(t => t.remove()); document.querySelectorAll('#modals .overlay').forEach(t => t.remove()); });
  const go = async h => { await q(x => { location.hash = '#/today'; }); await p.waitForTimeout(250); await q(x => { location.hash = x; }, h); await p.waitForTimeout(900); };
  await q(() => { S.settings.rescueGate = 'off'; S.settings.rescueCarry = false; S.settings.sleepTime = '23:00'; S.accountability = undefined; S.entries = S.entries.filter(e => e.occurredAt !== today()); saveNow(); __clock(0, '13:00'); });
  await go('#/songwriting');
  yes('off: nothing is owed and nothing is shut', !(await p.$('.rk-lock')) && !(await p.$('.rk-strip')));

  await q(() => { const a = rkState(); a.mode = 'strict'; a.since = today(); delete S.dailyRhythm[today()]; delete S.plans[today()]; saveNow(); });
  await go('#/songwriting');
  const g1 = await q(() => ({lock: !!document.querySelector('.rk-lock'), forms: document.querySelectorAll('.rk-q').length, owed: rkOwed().map(r => r.id)}));
  yes('strict at 13:00 with nothing written: the room is shut and says what is owed', g1.lock && g1.owed.includes('wake') && g1.owed.includes('plan') && g1.forms >= 2, g1);
  await go('#/today');
  yes('Today stays open, with the strip', !(await q(() => !!document.querySelector('.rk-lock'))) && !!(await p.$('.rk-strip')));
  yes('the sidebar door is marked shut', await q(() => !!document.querySelector('#sidebar a[data-page="songwriting"].rk-shut')));

  await go('#/songwriting');
  await q(() => { document.querySelector('.rk-q [data-rk=t]').value = '08:15'; document.querySelector('.rk-q [data-rk=ok]').click(); });
  await p.waitForTimeout(900);
  const w = await q(() => dayWakeHM(today()));
  yes('writing the wake time puts it on the day', w === '08:15', w);
  await q(() => { document.querySelector('.rk-q [data-rk=ok]').click(); }); await p.waitForTimeout(300);
  yes('an empty plan is refused', await q(() => !!document.querySelector('.rk-lock') && !rkPlanned(today())));
  await q(() => { const c = document.querySelector('.rk-q'); c.querySelector('[data-rk=i0]').value = 'Finish the bridge'; c.querySelector('[data-rk=i1]').value = 'Call the bank'; c.querySelector('[data-rk=fm]').value = 'open the lyrics'; c.querySelector('[data-rk=ok]').click(); });
  await p.waitForTimeout(1100);
  yes('once everything is written the room opens', !(await p.$('.rk-lock')) && await q(() => rkPlanned(today()) && dayPlan(today()).firstMove === 'open the lyrics'));

  await q(() => __clock(0, '20:30')); await go('#/songwriting');
  yes('at 20:30 one line about today is owed and shuts the room again', await q(() => !!document.querySelector('.rk-lock') && rkOwed().map(r => r.id).join() === 'trace'), await q(() => ({o: rkOwed().map(r => r.id), l: !!document.querySelector('.rk-lock'), t: today(), n: new Date().toString(), e: S.entries.filter(e => e.occurredAt === today()).length})));
  await q(() => { const c = document.querySelector('.rk-q'); c.querySelector('[data-rk=t]').value = 'Wrote two verses and sorted the bank thing'; c.querySelector('[data-rk=ok]').click(); });
  await p.waitForTimeout(1100);
  yes('writing it opens the room and leaves a reflection entry', !(await p.$('.rk-lock')) && await q(() => S.entries.some(e => e.title === 'Day so far' && e.occurredAt === today())));

  /* borrow */
  await q(() => { __clock(0, '13:00'); delete S.dailyRhythm[today()].wakeTime; const c = S.checkins && S.checkins[today()]; if(c) delete c.wakeAt; saveNow(); }); await go('#/songwriting');
  yes('with the wake time gone the room is shut again', await q(() => !!document.querySelector('.rk-lock')));
  await q(() => { document.querySelector('.rk-borrow').open = true; });
  yes('borrowing needs a real sentence', await q(() => document.querySelector('#rkLend').disabled));
  await p.fill('#rkWhy', 'The publisher needs the lyrics sheet by one o’clock'); await p.waitForTimeout(150);
  await q(() => document.querySelector('#rkLend').click()); await p.waitForTimeout(900);
  yes('a borrow opens the room, is counted and is on the record', !(await p.$('.rk-lock')) && await q(() => rkState().borrowLog.length === 1 && rkBorrowsLeft() === 2 && rkPassActive()));

  /* ledger and settings */
  await go('#/accountability');
  yes('the ledger shows the borrow and the days', await q(() => { const t = document.querySelector('#main').textContent; return /publisher needs the lyrics/.test(t) && document.querySelectorAll('.rk-day').length === 14; }));
  await go('#/settings');
  yes('Settings has the card with the dials and the rooms', await q(() => !!document.querySelector('#rkCard #sRkMode') && document.querySelectorAll('[data-rkroom]').length === RK_ROOMS.length));
  await q(() => { rkState().borrowLog = []; delete S.plans[today()]; __clock(0, '13:00'); saveNow(); });
  await q(() => { const m = document.querySelector('#sRkMode'); m.value = 'off'; m.onchange(); }); await p.waitForTimeout(400);
  yes('easing off with something owed asks why', await q(() => /Easing off/.test((document.querySelector('#modals .modal') || {textContent: ''}).textContent) && rkState().mode === 'strict'));
  console.log(errs.length ? 'PAGE ERRORS: ' + errs.join(' | ') : 'no page errors'); if(errs.length) bad++;
  await b.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
function RK_Q(t){ return !!t && /\?$/.test(t.trim()); }
