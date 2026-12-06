/* smoke-seasons — the small seasons of a life: made, written day by day, collected, closed, kept */
const {chromium} = require('playwright');
const path = require('path'), fs = require('fs');
let bad = 0;
const yes = (n, c, g='') => { if(c) console.log('  ok   ' + n); else { bad++; console.log('  FAIL ' + n + '  — ' + JSON.stringify(g)); } };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
(async () => {
  const b = await chromium.launch({executablePath: '/opt/pw-browsers/chromium'});
  const errs = []; const ctx = await b.newContext({viewport: {width: 1300, height: 950}, acceptDownloads: true}); const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, 'index.html')); await p.waitForTimeout(1200);
  if(await p.$('#frGo')){ await p.click('#frGo'); await p.waitForTimeout(2200); }
  const q = (f, a) => p.evaluate(f, a);
  const clean = () => q(() => document.querySelectorAll('.toast, #toasts > *').forEach(t => t.remove()));
  await q(() => { S.settings.rescueGate = 'off'; S.seasons = []; saveNow(); location.hash = '#/seasons'; }); await p.waitForTimeout(1000); await clean();
  yes('Seasons is in the sidebar and the room invites a first one', await q(() => !!document.querySelector('#sidebar a[data-page="seasons"]') && !!document.querySelector('#snNew2')));
  await q(() => document.querySelector('#snNew2').click()); await p.waitForTimeout(300);
  await p.fill('#snT', 'Two weeks in the homestay'); await q(() => { document.querySelector('#snK [data-k="stay"]').click(); const T = today(); document.querySelector('#snF').value = addDays(T, -5); document.querySelector('#snTo').value = addDays(T, 8); });
  await p.fill('#snW', 'Chengdu'); await p.fill('#snWh', 'the Li family'); await p.fill('#snTag', 'supposed to be an internship');
  await q(() => document.querySelector('#snOk').click()); await p.waitForTimeout(900); await clean();
  const s1 = await q(() => ({n: S.seasons.length, hash: location.hash, kind: S.seasons[0].kind, head: document.querySelector('.sn-head h1').textContent, meter: document.querySelector('.sn-meter').textContent, days: document.querySelectorAll('.sn-days-bar i').length, daySecs: document.querySelectorAll('.sn-day').length}));
  yes('a season is made and opens, 14 days, day 6 of 14', s1.n === 1 && /#\/seasons\//.test(s1.hash) && s1.kind === 'stay' && /homestay/.test(s1.head) && /day 6 of 14/.test(s1.meter) && s1.days === 14 && s1.daySecs === 14, s1);
  yes('the composer is already open, on today', await q(() => document.querySelector('#snDay').value === today()));
  /* a moment with a photo */
  await q(() => { window.__png = '%PNG%'; });
  await p.fill('#snTxt', 'Mrs Li taught me to fold jiaozi. Mine looked like small disasters.');
  await q(() => { document.querySelector('#snFeel [data-f="Grateful"]').click(); document.querySelector('#snFeel [data-f="Awkward"]').click(); document.querySelector('#snWho').value = 'Mrs Li, Wei'; document.querySelector('#snWhere').value = 'the kitchen'; document.querySelector('#snStar').checked = true; });
  await q(png => { const bind = document.querySelector('#snThumbs'); }, PNG);
  await p.setInputFiles('#snFile', {name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(PNG.split(',')[1], 'base64')}); await p.waitForTimeout(500);
  yes('a photo shows as a thumbnail before saving', await q(() => document.querySelectorAll('#snThumbs .sn-th').length === 1));
  await q(() => document.querySelector('#snSave').click()); await p.waitForTimeout(900); await clean();
  const m1 = await q(() => { const e = S.entries.find(x => x.seasonId); const s = S.seasons[0]; return {e: !!e && {type: e.type, day: e.occurredAt === today(), media: e.media.length, emo: e.emotions, who: e.people, where: e.places, hl: e.extra.highlight}, places: s.lists.places.map(x => x.a), people: s.lists.people.map(x => x.a)}; });
  yes('it is a real Lived Record memory, with photo, feelings, people, place and ★', m1.e && m1.e.type === 'memory' && m1.e.day && m1.e.media === 1 && m1.e.emo.length === 2 && m1.e.who.length === 2 && m1.e.where[0] === 'the kitchen' && m1.e.hl === true, m1);
  yes('the people and the place were noted for the season, once', m1.places.includes('the kitchen') && m1.people.includes('Mrs Li') && m1.people.includes('Wei'));
  yes('the day shows it, and the day bar fills in', await q(() => !!document.querySelector('.sn-day.today .sn-moment.star img') && document.querySelectorAll('.sn-days-bar i.on').length === 1 && /1 of 14 days written/.test(document.querySelector('.sn-meter').textContent)));
  yes('empty days say so', await q(() => document.querySelectorAll('.sn-day.empty').length === 13 && /nothing written/.test(document.querySelector('.sn-day.empty').textContent)));
  await q(() => { const i = document.querySelector('.sn-day.today [data-line]'); i.value = 'jiaozi day'; i.dispatchEvent(new Event('change')); });
  yes('a line for the day is kept', await q(() => S.seasons[0].days[today()].line === 'jiaozi day'));
  yes('Today shows the season being lived, with a way to add', await (async () => { await q(() => { location.hash = '#/today'; }); await p.waitForTimeout(1200); return q(() => { const n = document.querySelector('.sn-now'); return !!n && /homestay/.test(n.textContent) && /day 6 of 14/.test(n.textContent) && !!n.querySelector('[data-sn-add]'); }); })());
  await q(() => document.querySelector('.sn-now [data-sn-add]').click()); await p.waitForTimeout(400);
  yes('…which opens the composer right there', await q(() => !!document.querySelector('#modals #snTxt')));
  await q(() => document.querySelectorAll('#modals .overlay').forEach(o => o.remove()));
  /* keepers, lists, close */
  const id = await q(() => S.seasons[0].id);
  await q(i => { location.hash = '#/seasons/' + i + '/keepers'; }, id); await p.waitForTimeout(800);
  yes('★ moments gather under Keepers', await q(() => document.querySelectorAll('.sn-keeper').length === 1));
  await q(i => { location.hash = '#/seasons/' + i + '/words'; }, id); await p.waitForTimeout(800);
  await p.fill('#snA', '加油'); await p.fill('#snB', 'jiayou — keep going; Wei said it at the end of every call'); await q(() => document.querySelector('#snAdd').click()); await p.waitForTimeout(500);
  yes('words are collected', await q(() => S.seasons[0].lists.words.length === 1 && /加油/.test(document.querySelector('.sn-list').innerHTML)));
  await q(i => { location.hash = '#/seasons/' + i + '/people'; }, id); await p.waitForTimeout(800);
  await q(() => { const it = document.querySelector('.sn-item .sn-b'); it.value = 'my host mother'; it.dispatchEvent(new Event('change')); });
  yes('a person gets a note', await q(() => S.seasons[0].lists.people.some(x => x.b === 'my host mother')));
  await q(i => { location.hash = '#/seasons/' + i + '/close'; }, id); await p.waitForTimeout(800);
  await q(() => document.querySelector('#snClose').click());
  yes('closing needs an answer', await q(() => !S.seasons[0].closed));
  await q(() => { document.querySelector('[data-cl="what"]').value = 'the fortnight I learned to be a guest'; document.querySelector('[data-cl="keep"]').value = 'slowness at the table'; document.querySelector('#snClose').click(); }); await p.waitForTimeout(700);
  yes('the season closes with what you said', await q(() => !!S.seasons[0].closed && S.seasons[0].closed.said.what === 'the fortnight I learned to be a guest' && /Closed/.test(document.querySelector('.sn-tabs .on, .sn-tabs').textContent)));
  /* memory book */
  await q(() => document.querySelector('#snBook').click()); await p.waitForTimeout(300);
  const [dl] = await Promise.all([p.waitForEvent('download'), q(() => document.querySelector('#bkH').click())]);
  const html = fs.readFileSync(await dl.path(), 'utf8');
  yes('the memory book is one file with the days, the photo, the words and the closing', /\.html$/.test(dl.suggestedFilename()) && /jiaozi/.test(html) && /data:image\/png/.test(html) && /加油/.test(html) && /learned to be a guest/.test(html) && /Mrs Li/.test(html), dl.suggestedFilename());
  await q(() => document.querySelectorAll('#modals .overlay').forEach(o => o.remove()));
  /* list page */
  await q(() => { location.hash = '#/seasons'; }); await p.waitForTimeout(900);
  yes('the list shows it as live, with its numbers and a cover from the photo', await q(() => { const c = document.querySelector('.sn-card'); return !!c && c.classList.contains('now') && /1 moment/.test(c.textContent) && /1 photo/.test(c.textContent) && /closed/.test(c.textContent) && /url\(/.test(c.querySelector('.sn-cover').getAttribute('style') || ''); }));
  /* delete keeps moments */
  await q(() => document.querySelector('.sn-card').click()); await p.waitForTimeout(700); await q(() => document.querySelector('#snEdit').click()); await p.waitForTimeout(300);
  await q(() => document.querySelector('#snDel').click()); await q(() => document.querySelector('#snYes').click()); await p.waitForTimeout(700);
  yes('deleting the season keeps its moments in the Lived Record', await q(() => S.seasons.length === 0 && S.entries.some(e => /jiaozi/.test(e.body || '') && !e.seasonId)));
  console.log(errs.length ? 'PAGE ERRORS: ' + errs.join(' | ') : 'no page errors'); if(errs.length) bad++;
  await b.close(); console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
