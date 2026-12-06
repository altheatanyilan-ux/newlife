/* ============================================================
   SEASONS — the room (#/seasons, #/seasons/<id>)
   ============================================================ */
const snHue = s => `hsl(${s.hue} 38% 52%)`;
const snNl = t => esc(String(t || '')).replace(/\n/g, '<br>');
function snDayLabel(s, d){ const n = daysBetween(s.from, d) + 1; return `Day ${n} · ${esc(fmtDate(d, 'short'))}${typeof DOW !== 'undefined' ? ' · ' + DOW[parseDay(d).getDay()].slice(0, 3) : ''}`; }

routes.seasons = function(root, params = []){
  const s = params[0] ? seasonById(params[0]) : null;
  if(params[0] && !s){ navigate('#/seasons'); return; }
  if(s) return snSeasonPage(root, seasonFix(s), params[1]);
  registerPageEntry({pageName: 'Seasons', addLabel: 'Start a season', defaultEntryType: 'memory', prefilledFields: {}, options: [{label: 'Start a season', run: () => snEditModal()}]});
  const all = seasonsAll().map(seasonFix).sort((a, b) => b.from.localeCompare(a.from));
  root.innerHTML = `<div class="page-head"><div><span class="mono faint">the small seasons of a life</span><h1 class="serif">Seasons</h1>
      <p class="muted" style="margin:0;max-width:62ch">A fortnight in someone’s house. Nine days somewhere with someone. A stretch of a job you know will end. Not chapters — seasons: short, vivid, gone before you understand them. Write them while they happen.</p></div>
      <button class="btn primary" id="snNew">＋ Start a season</button></div>
    ${all.length ? `<div class="sn-grid">${all.map(snCardHTML).join('')}</div>` : `<div class="card sn-empty rv"><h3 class="serif">Nothing yet.</h3>
      <p class="muted" style="max-width:58ch">Start with the one you are in, or the one you have just come back from — dates, a name, and then a line or a photo at a time. A season does not need to be finished to be kept.</p>
      <button class="btn primary" id="snNew2">Start a season</button></div>`}`;
  root.querySelectorAll('#snNew, #snNew2').forEach(b => b.onclick = () => snEditModal());
  root.querySelectorAll('[data-sn]').forEach(c => c.onclick = () => navigate('#/seasons/' + c.dataset.sn));
};
function snCardHTML(s){
  const ph = seasonPhase(s), ms = seasonMoments(s), photos = seasonPhotos(s).length, days = seasonDays(s), writtenDays = new Set(ms.map(e => e.occurredAt)).size, cover = seasonCover(s);
  return `<article class="sn-card rv ${ph.k}" data-sn="${s.id}" style="--h:${snHue(s)}">
    <div class="sn-cover" ${cover ? `style="background-image:url('${cover.src}')"` : ''}>${cover ? '' : `<span class="serif">${esc(s.title.slice(0, 1))}</span>`}${ph.k === 'now' ? '<i class="sn-live">now</i>' : ''}</div>
    <div class="sn-card-b"><div class="mono faint">${esc(fmtDate(s.from, 'short'))} – ${esc(fmtDate(s.to, 'med'))} · ${days.length} day${days.length === 1 ? '' : 's'}</div>
      <h3 class="serif">${esc(s.title)}</h3>
      ${s.tagline ? `<p class="muted" style="margin:0 0 6px;font-size:.88rem">${esc(s.tagline)}</p>` : ''}
      <div class="mono faint" style="font-size:.7rem">${ms.length} moment${ms.length === 1 ? '' : 's'} · ${photos} photo${photos === 1 ? '' : 's'} · ${writtenDays}/${days.length} days written · ${esc(ph.say)}${s.closed ? ' · closed' : ''}</div></div></article>`;
}

/* ---------- make or change a season ---------- */
function snEditModal(s){
  const T = today(), st = s ? seasonFix(s) : {title: '', kind: 'other', from: T, to: addDays(T, 13), where: '', withWhom: '', tagline: ''};
  const m = openModal(`<span class="mono faint">${s ? 'change this season' : 'a new season'}</span><h2 class="serif" style="margin:2px 0 10px">${s ? esc(s.title) : 'What are you in the middle of?'}</h2>
    <div class="stack"><div class="field"><label>Its name</label><input class="inp serif-lg" id="snT" placeholder="e.g. Two weeks in the homestay" value="${esc(st.title)}"></div>
      <div class="field"><label>What kind of season</label><div class="deps" id="snK">${SN_KINDS.map(([k, n]) => `<span class="chip click ${st.kind === k ? 'on' : ''}" data-k="${k}">${n}</span>`).join('')}</div></div>
      <div class="grid c2" style="gap:8px"><div class="field"><label>From</label><input class="inp" type="date" id="snF" value="${esc(st.from)}"></div><div class="field"><label>To (it can be a guess)</label><input class="inp" type="date" id="snTo" value="${esc(st.to)}"></div></div>
      <div class="grid c2" style="gap:8px"><div class="field"><label>Where</label><input class="inp" id="snW" placeholder="city, house, country…" value="${esc(st.where)}"></div><div class="field"><label>With whom</label><input class="inp" id="snWh" placeholder="a host family, a person, a team…" value="${esc(st.withWhom)}"></div></div>
      <div class="field"><label>In a line — what is this, to you?</label><input class="inp" id="snTag" placeholder="the one that was supposed to be a work thing and wasn’t" value="${esc(st.tagline)}"></div></div>
    <div class="row" style="justify-content:space-between;margin-top:16px;gap:8px">${s ? '<button class="btn ghost" id="snDel">Delete this season…</button>' : '<span></span>'}<button class="btn primary" id="snOk">${s ? 'Save' : 'Begin'}</button></div>`, 'narrow');
  let kind = st.kind;
  m.querySelectorAll('#snK .chip').forEach(c => c.onclick = () => { kind = c.dataset.k; m.querySelectorAll('#snK .chip').forEach(x => x.classList.toggle('on', x === c)); });
  m.querySelector('#snOk').onclick = () => {
    const v = id => m.querySelector(id).value.trim(), from = m.querySelector('#snF').value, to = m.querySelector('#snTo').value || from;
    if(!v('#snT')){ toast('Give it a name.'); return; } if(!from){ toast('When did it start?'); return; } if(to < from){ toast('It ends before it starts.'); return; }
    const data = {title: v('#snT'), kind, from, to, where: v('#snW'), withWhom: v('#snWh'), tagline: v('#snTag')};
    if(s){ Object.assign(s, data); saveNow(); m.remove(); rerender(); }
    else { const n = seasonNew(data); saveNow(); m.remove(); sound('success'); navigate('#/seasons/' + n.id); }
  };
  const del = m.querySelector('#snDel');
  if(del) del.onclick = () => {
    const n = seasonMoments(s).length;
    m.querySelector('.modal').insertAdjacentHTML('beforeend', `<div class="card" style="margin-top:12px"><p style="margin:0 0 8px">Delete <b>${esc(s.title)}</b>? ${n ? `Its ${n} moment${n === 1 ? '' : 's'} stay in the Lived Record as memories — only the season around them goes.` : ''}</p>
      <div class="row" style="justify-content:flex-end;gap:8px"><button class="btn ghost" id="snNo">Keep it</button><button class="btn" id="snYes">Delete the season</button></div></div>`);
    m.querySelector('#snNo').onclick = () => m.remove();
    m.querySelector('#snYes').onclick = () => { const was = seasonsAll().indexOf(s); seasonsAll().splice(was, 1); seasonMoments(s).forEach(e => { delete e.seasonId; }); saveNow(); m.remove();
      toast('Season deleted. Its moments are still in the Lived Record.', 6000); navigate('#/seasons'); };
  };
}

/* ---------- the season ---------- */
function snSeasonPage(root, s, tab){
  tab = ['days', 'keepers', 'people', 'places', 'words', 'food', 'lessons', 'close'].includes(tab) ? tab : 'days';
  registerPageEntry({pageName: s.title, addLabel: 'Add a moment', defaultEntryType: 'memory', prefilledFields: {}, options: [{label: 'Add a moment', run: () => snComposeModal(s)}]});
  const ph = seasonPhase(s), ms = seasonMoments(s), days = seasonDays(s), photos = seasonPhotos(s);
  const written = new Set(ms.map(e => e.occurredAt)).size;
  const TABS = [['days', 'The days'], ['keepers', 'Keepers'], ...Object.entries(SN_LISTS).map(([k, v]) => [k, v.name]), ['close', s.closed ? 'Closed ✓' : 'Close the season']];
  root.innerHTML = `<div class="sn-page" style="--h:${snHue(s)}">
    <a class="mono faint sn-back" href="#/seasons">← Seasons</a>
    <header class="sn-head rv"><div><div class="mono faint">${esc(SN_KINDS.find(k => k[0] === s.kind)?.[1] || 'A season')} · ${esc(fmtDate(s.from, 'med'))} – ${esc(fmtDate(s.to, 'med'))}${s.where ? ' · ' + esc(s.where) : ''}${s.withWhom ? ' · with ' + esc(s.withWhom) : ''}</div>
        <h1 class="serif">${esc(s.title)}</h1>${s.tagline ? `<p class="muted sn-tag">${esc(s.tagline)}</p>` : ''}
        <div class="sn-meter"><b>${esc(ph.say)}</b><span class="mono faint">${ms.length} moment${ms.length === 1 ? '' : 's'} · ${photos.length} photo${photos.length === 1 ? '' : 's'} · ${written} of ${days.length} days written</span></div>
        <div class="sn-days-bar" aria-hidden="true">${days.map(d => `<i class="${ms.some(e => e.occurredAt === d) ? 'on' : ''} ${d === today() ? 'now' : ''}" title="${esc(fmtDate(d, 'short'))}"></i>`).join('')}</div></div>
      <div class="row" style="gap:6px;flex-wrap:wrap;align-items:flex-start"><button class="btn sm" id="snEdit">Change</button><button class="btn sm" id="snBook">Memory book…</button></div></header>
    <nav class="sn-tabs" role="tablist">${TABS.map(([k, n]) => `<button class="${tab === k ? 'on' : ''}" data-sntab="${k}">${esc(n)}${SN_LISTS[k] ? `<i>${s.lists[k].length || ''}</i>` : k === 'keepers' ? `<i>${ms.filter(e => e.extra && e.extra.highlight).length || ''}</i>` : ''}</button>`).join('')}</nav>
    <div id="snBody"></div></div>`;
  root.querySelector('#snEdit').onclick = () => snEditModal(s);
  root.querySelector('#snBook').onclick = () => snBookModal(s);
  root.querySelectorAll('[data-sntab]').forEach(b => b.onclick = () => navigate('#/seasons/' + s.id + (b.dataset.sntab === 'days' ? '' : '/' + b.dataset.sntab)));
  const body = root.querySelector('#snBody');
  if(tab === 'days') snDaysTab(body, s, ms, days);
  else if(tab === 'keepers') snKeepersTab(body, s, ms);
  else if(tab === 'close') snCloseTab(body, s);
  else snListTab(body, s, tab);
}

/* the composer is the invitation: it is always there, and it is the whole of what a day needs */
function snComposeHTML(s, day){
  const days = seasonDays(s), T = today();
  const pick = day || (days.includes(T) ? T : days[days.length - 1]);
  return `<div class="card sn-compose rv"><div class="row between" style="align-items:baseline;gap:8px;flex-wrap:wrap"><b class="serif" style="font-size:1.15rem">A moment</b>
      <select class="sel" id="snDay" style="width:auto">${days.map(d => `<option value="${d}" ${d === pick ? 'selected' : ''}>${snDayLabel(s, d).replace(/&amp;/g, '&')}</option>`).join('')}</select></div>
    <textarea class="ta" id="snTxt" rows="4" placeholder="What happened. What it smelled like. What somebody said. What you would otherwise forget by Thursday." style="margin:8px 0"></textarea>
    <div class="thumbs" id="snThumbs"></div>
    <div class="deps" id="snFeel" style="margin:6px 0">${SN_FEELINGS.map(f => `<span class="chip click" data-f="${f}">${f}</span>`).join('')}</div>
    <div class="grid c2" style="gap:8px"><input class="inp" id="snWho" placeholder="who was there (names, commas)"><input class="inp" id="snWhere" placeholder="where"></div>
    <div class="row between" style="margin-top:10px;gap:8px;flex-wrap:wrap"><span class="row" style="gap:8px"><button class="btn sm ghost" id="snPhoto">📷 photos</button><label class="sn-star"><input type="checkbox" id="snStar"> ★ one to keep</label><input type="file" id="snFile" accept="image/*" multiple hidden></span>
      <button class="btn primary" id="snSave">Put it down</button></div></div>`;
}
function snComposeBind(box, s, after){
  const media = [], feel = new Set(); const thumbs = box.querySelector('#snThumbs');
  const draw = () => { thumbs.innerHTML = media.map((m, i) => `<div class="sn-th"><img src="${m.src}" alt=""><button data-x="${i}" aria-label="remove">×</button></div>`).join('');
    thumbs.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { media.splice(+b.dataset.x, 1); draw(); }); };
  box.querySelector('#snPhoto').onclick = () => box.querySelector('#snFile').click();
  box.querySelector('#snFile').onchange = e => { const f = [...e.target.files]; e.target.value = ''; readImages(f, img => { media.push(img); draw(); }); };
  box.querySelectorAll('#snFeel .chip').forEach(c => c.onclick = () => { const f = c.dataset.f; feel.has(f) ? feel.delete(f) : feel.add(f); c.classList.toggle('on', feel.has(f)); });
  const save = () => {
    const txt = box.querySelector('#snTxt').value.trim(); if(!txt && !media.length){ toast('A line, or a photo.'); return; }
    const day = box.querySelector('#snDay').value, who = box.querySelector('#snWho').value.split(',').map(x => x.trim()).filter(Boolean), where = box.querySelector('#snWhere').value.trim();
    const links = typeof emptyLinks === 'function' ? emptyLinks() : {stages: [], substages: [], threads: [], values: [], skills: [], projects: [], people: []};
    S.entries.push({id: uid(), type: 'memory', title: '', body: txt, occurredAt: day, createdAt: new Date().toISOString(), media: media.slice(), links, people: who, places: where ? [where] : [], emotions: [...feel], tags: [], confidence: '',
      extra: {highlight: box.querySelector('#snStar').checked, season: true}, seasonId: s.id});
    if(where && !s.lists.places.some(p => p.a.toLowerCase() === where.toLowerCase())){ /* a place named is a place noted, once */ s.lists.places.push({id: uid(), a: where, b: ''}); }
    who.forEach(n => { if(!s.lists.people.some(p => p.a.toLowerCase() === n.toLowerCase())) s.lists.people.push({id: uid(), a: n, b: ''}); });
    saveNow(); sound('success'); toast('Down.', 1800); after();
  };
  box.querySelector('#snSave').onclick = save;
  box.querySelector('#snTxt').onkeydown = e => { if((e.metaKey || e.ctrlKey) && e.key === 'Enter'){ e.preventDefault(); save(); } };
}
function snComposeModal(s, day){
  const m = openModal(`<span class="mono faint">${esc(s.title)}</span><div id="snCm">${snComposeHTML(s, day)}</div>`, 'narrow');
  const box = m.querySelector('#snCm .sn-compose'); box.classList.remove('card'); snComposeBind(box, s, () => { m.remove(); rerender(); });
  setTimeout(() => { const t = m.querySelector('#snTxt'); if(t) t.focus(); }, 60);
}

function snMomentHTML(e){
  const pics = e.media || [], who = (e.people || []).filter(Boolean), where = (e.places || [])[0];
  return `<article class="sn-moment ${e.extra && e.extra.highlight ? 'star' : ''}" data-id="${e.id}">
    ${e.body ? `<p class="sn-text">${snNl(e.body)}</p>` : ''}
    ${pics.length ? `<div class="sn-photos n${Math.min(pics.length, 4)}">${pics.map((p, i) => `<img src="${p.src}" alt="${esc(p.caption || '')}" data-lb="${e.id}:${i}" loading="lazy">`).join('')}</div>` : ''}
    <div class="sn-meta mono"><span>${esc(typeof axHM === 'function' ? axHM(e.createdAt) : '')}</span>${where ? `<span>📍 ${esc(where)}</span>` : ''}${who.length ? `<span>with ${esc(who.join(', '))}</span>` : ''}${(e.emotions || []).map(f => `<span class="sn-f">${esc(f)}</span>`).join('')}
      <span class="sn-acts"><button data-star="${e.id}" title="one to keep">${e.extra && e.extra.highlight ? '★' : '☆'}</button><button data-edit="${e.id}">edit</button><button data-del="${e.id}">×</button></span></div></article>`;
}
function snMomentBind(root, s){
  root.querySelectorAll('[data-lb]').forEach(i => i.onclick = () => { const [id, k] = i.dataset.lb.split(':'), e = byId(S.entries, id); if(e && e.media[+k]) lightbox(e.media[+k].src, e.media[+k].caption || ''); });
  root.querySelectorAll('[data-star]').forEach(b => b.onclick = () => { const e = byId(S.entries, b.dataset.star); if(!e) return; e.extra = e.extra || {}; e.extra.highlight = !e.extra.highlight; saveNow(); rerender(); });
  root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openEntryModal({entryId: b.dataset.edit, after: () => rerender()}));
  root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { const e = byId(S.entries, b.dataset.del); if(!e) return; const restore = spliceOut(S.entries, x => x === e); saveNow(); rerender(); toast('Moment removed.', 7000, {label: 'undo', fn: () => { restore(); saveNow(); rerender(); }}); });
}
function snDaysTab(body, s, ms, days){
  const live = seasonNow(s), order = live ? days.slice().reverse() : days;
  body.innerHTML = snComposeHTML(s) + order.map(d => { const list = ms.filter(e => e.occurredAt === d), dd = s.days[d] || {};
    return `<section class="sn-day rv ${d === today() ? 'today' : ''} ${list.length ? '' : 'empty'}" data-day="${d}"><div class="row between" style="align-items:baseline;gap:8px"><h3 class="serif">${snDayLabel(s, d)}</h3><span class="mono faint">${list.length ? list.length + ' moment' + (list.length === 1 ? '' : 's') : 'nothing written'}</span></div>
      <input class="inp sn-line" data-line="${d}" placeholder="the day in a line" value="${esc(dd.line || '')}">
      ${list.map(snMomentHTML).join('')}${list.length ? '' : `<button class="btn sm ghost" data-add="${d}">＋ write something for this day</button>`}</section>`; }).join('');
  snComposeBind(body.querySelector('.sn-compose'), s, () => rerender());
  body.querySelectorAll('[data-line]').forEach(i => i.onchange = () => { const d = i.dataset.line; s.days[d] = Object.assign(s.days[d] || {}, {line: i.value.trim()}); saveNow(); });
  body.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { const sel = body.querySelector('#snDay'); sel.value = b.dataset.add; sel.scrollIntoView({behavior: 'smooth', block: 'center'}); body.querySelector('#snTxt').focus(); });
  snMomentBind(body, s);
}
function snKeepersTab(body, s, ms){
  const keep = ms.filter(e => e.extra && e.extra.highlight);
  body.innerHTML = keep.length ? `<p class="muted" style="margin:0 0 10px">The ones you marked ★ — the few you would tell someone about.</p>${keep.map(e => `<div class="sn-keeper"><div class="mono faint">${esc(fmtDate(e.occurredAt, 'med'))}</div>${snMomentHTML(e)}</div>`).join('')}`
    : '<div class="card"><p class="muted" style="margin:0">Nothing marked yet. Press ☆ on a moment — or tick “one to keep” as you write it — and it comes here.</p></div>';
  snMomentBind(body, s);
}
function snListTab(body, s, k){
  const L = SN_LISTS[k], items = s.lists[k];
  const heard = k === 'people' ? [...new Set(seasonMoments(s).flatMap(e => e.people || []).map(x => x.trim()).filter(Boolean))].filter(n => !items.some(i => i.a.toLowerCase() === n.toLowerCase())) : [];
  body.innerHTML = `<p class="muted" style="margin:0 0 10px">${esc(L.empty)}</p>
    <div class="card"><div class="grid c2" style="gap:8px"><input class="inp" id="snA" placeholder="${esc(L.a)}"><input class="inp" id="snB" placeholder="${esc(L.b)}"></div><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn primary sm" id="snAdd">Add</button></div></div>
    ${heard.length ? `<p class="mono faint" style="margin:10px 0 4px">named in your moments</p><div class="deps">${heard.map(n => `<span class="chip click" data-heard="${esc(n)}">＋ ${esc(n)}</span>`).join('')}</div>` : ''}
    <div class="sn-list">${items.map(i => `<div class="sn-item" data-it="${i.id}"><input class="inp sn-a" data-f="a" value="${esc(i.a)}"><input class="inp sn-b" data-f="b" value="${esc(i.b)}" placeholder="${esc(L.b)}"><button class="tbtn" data-rm="${i.id}" aria-label="remove">×</button></div>`).join('')}</div>`;
  const add = () => { const a = body.querySelector('#snA').value.trim(); if(!a){ toast('Say what it is.'); return; } items.push({id: uid(), a, b: body.querySelector('#snB').value.trim()}); saveNow(); rerender(); };
  body.querySelector('#snAdd').onclick = add; body.querySelector('#snB').onkeydown = e => { if(e.key === 'Enter') add(); };
  body.querySelectorAll('[data-heard]').forEach(c => c.onclick = () => { items.push({id: uid(), a: c.dataset.heard, b: ''}); saveNow(); rerender(); });
  body.querySelectorAll('.sn-item input').forEach(i => i.onchange = () => { const it = items.find(x => x.id === i.closest('.sn-item').dataset.it); if(it){ it[i.dataset.f] = i.value.trim(); saveNow(); } });
  body.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { const restore = spliceOut(items, x => x.id === b.dataset.rm); saveNow(); rerender(); toast('Removed.', 6000, {label: 'undo', fn: () => { restore(); saveNow(); rerender(); }}); });
}
function snCloseTab(body, s){
  const c = s.closed || {at: '', said: {}};
  body.innerHTML = `<p class="muted" style="margin:0 0 10px;max-width:62ch">A season is understood only afterwards, and then quickly forgotten. Answer these while it is still close — as many as you like, in any order. You can come back and change them.</p>
    <div class="card stack">${SN_CLOSE.map(([k, q]) => `<div class="field"><label>${esc(q)}</label><textarea class="ta" rows="2" data-cl="${k}">${esc((c.said || {})[k] || '')}</textarea></div>`).join('')}
      <div class="row between" style="gap:8px"><span class="mono faint">${s.closed ? 'closed ' + esc(fmtDate(s.closed.at.slice(0, 10), 'med')) : 'not closed yet'}</span><button class="btn primary" id="snClose">${s.closed ? 'Save changes' : 'Close the season'}</button></div></div>`;
  body.querySelector('#snClose').onclick = () => { const said = {}; body.querySelectorAll('[data-cl]').forEach(t => { if(t.value.trim()) said[t.dataset.cl] = t.value.trim(); });
    if(!Object.keys(said).length){ toast('Answer at least one.'); return; } s.closed = {at: (s.closed && s.closed.at) || new Date().toISOString(), said}; saveNow(); sound('success'); toast('Closed. It is kept.', 3500); rerender(); };
}

/* ---------- a memory book ---------- */
function snBookHTML(s, withPhotos = true){
  const ms = seasonMoments(s), days = seasonDays(s), z = x => esc(String(x || ''));
  const moment = e => `<div class="m">${e.body ? `<p>${z(e.body).replace(/\n/g, '<br>')}</p>` : ''}${withPhotos ? (e.media || []).map(p => `<img src="${p.src}" alt="">`).join('') : ''}<small>${[(e.places || [])[0] ? '📍 ' + z(e.places[0]) : '', (e.people || []).length ? 'with ' + z(e.people.join(', ')) : '', (e.emotions || []).join(', ')].filter(Boolean).join(' · ')}${e.extra && e.extra.highlight ? ' · ★' : ''}</small></div>`;
  const lists = Object.entries(SN_LISTS).filter(([k]) => s.lists[k].length).map(([k, L]) => `<h2>${L.name}</h2><ul>${s.lists[k].map(i => `<li><b>${z(i.a)}</b>${i.b ? ' — ' + z(i.b) : ''}</li>`).join('')}</ul>`).join('');
  const said = s.closed ? SN_CLOSE.filter(([k]) => (s.closed.said || {})[k]).map(([k, q]) => `<h3>${z(q)}</h3><p>${z(s.closed.said[k]).replace(/\n/g, '<br>')}</p>`).join('') : '';
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${z(s.title)}</title><style>body{font:17px/1.6 Georgia,serif;max-width:720px;margin:40px auto;padding:0 20px;color:#2b2622;background:#fbf8f3}h1{font-size:2.4rem;margin:.2em 0}h2{margin-top:2em;border-bottom:1px solid #d8cfc2}h3{margin:1.4em 0 .2em}.d{margin-top:2em}.m{margin:.8em 0}.m img{max-width:100%;border-radius:8px;margin:6px 0;display:block}small{color:#8a7e70}.s{color:#8a7e70}</style></head><body>
    <p class="s">${z(fmtDate(s.from, 'med'))} – ${z(fmtDate(s.to, 'med'))}${s.where ? ' · ' + z(s.where) : ''}${s.withWhom ? ' · with ' + z(s.withWhom) : ''}</p><h1>${z(s.title)}</h1>${s.tagline ? `<p><i>${z(s.tagline)}</i></p>` : ''}
    ${said ? `<h2>Looking back</h2>${said}` : ''}
    <h2>The days</h2>${days.map(d => { const list = ms.filter(e => e.occurredAt === d); if(!list.length && !(s.days[d] || {}).line) return ''; return `<div class="d"><h3>${z(snDayLabel(s, d).replace(/&amp;/g, '&'))}</h3>${(s.days[d] || {}).line ? `<p><i>${z(s.days[d].line)}</i></p>` : ''}${list.map(moment).join('')}</div>`; }).join('')}
    ${lists}</body></html>`;
}
function snBookText(s){
  const ms = seasonMoments(s), days = seasonDays(s), L = [`# ${s.title}`, '', `${fmtDate(s.from, 'med')} – ${fmtDate(s.to, 'med')}${s.where ? ' · ' + s.where : ''}${s.withWhom ? ' · with ' + s.withWhom : ''}`, ''];
  if(s.tagline) L.push(`*${s.tagline}*`, '');
  if(s.closed) { L.push('## Looking back', ''); SN_CLOSE.forEach(([k, q]) => { if((s.closed.said || {})[k]) L.push(`**${q}**`, s.closed.said[k], ''); }); }
  L.push('## The days', ''); days.forEach(d => { const list = ms.filter(e => e.occurredAt === d); if(!list.length && !(s.days[d] || {}).line) return; L.push(`### ${snDayLabel(s, d).replace(/&amp;/g, '&')}`, ''); if((s.days[d] || {}).line) L.push(`*${s.days[d].line}*`, '');
    list.forEach(e => { L.push(`- ${(e.body || '(photo)').replace(/\n/g, ' ')}${e.extra && e.extra.highlight ? ' ★' : ''}${(e.places || [])[0] ? ' — ' + e.places[0] : ''}${(e.people || []).length ? ' (with ' + e.people.join(', ') + ')' : ''}`); }); L.push(''); });
  Object.entries(SN_LISTS).forEach(([k, l]) => { if(s.lists[k].length){ L.push(`## ${l.name}`, ''); s.lists[k].forEach(i => L.push(`- **${i.a}**${i.b ? ' — ' + i.b : ''}`)); L.push(''); } });
  return L.join('\n');
}
function snBookModal(s){
  const m = openModal(`<h2 class="serif">A memory book</h2><p class="muted" style="margin:0 0 12px">${esc(s.title)} as one file you can keep, print or send — the days in order, your photos, the people, places and words, and what you said when you closed it.</p>
    <div class="rk-opts"><button class="btn primary" id="bkH">Download the book (.html, with photos)</button><button class="btn" id="bkM">Download the words only (.md)</button></div>`, 'narrow');
  const name = s.title.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'season';
  m.querySelector('#bkH').onclick = () => { axDownload(name + '.html', snBookHTML(s, true), 'text/html'); toast('Saved.'); };
  m.querySelector('#bkM').onclick = () => { axDownload(name + '.md', snBookText(s), 'text/markdown'); toast('Saved.'); };
}

/* ---------- Today, while one is being lived ---------- */
function seasonTodayMount(main){
  document.querySelectorAll('.sn-now').forEach(n => n.remove());
  if(!main || parseHash().name !== 'today') return;
  const s = seasonLiving(); if(!s) return;
  const head = main.querySelector('.today-head'); if(!head) return;
  const ph = seasonPhase(s), T = today(), ms = seasonMoments(s), todays = ms.filter(e => e.occurredAt === T).length;
  const el = document.createElement('div'); el.className = 'sn-now rv in'; el.style.setProperty('--h', snHue(s));
  el.innerHTML = `<button class="sn-now-b" data-sn-open><span class="mono faint">${ph.k === 'now' ? 'in a season' : 'a season just ended'}</span><b class="serif">${esc(s.title)}</b><span class="mono faint">${esc(ph.say)}${ph.k === 'now' ? ' · ' + (todays ? todays + ' written today' : 'nothing written today') : ' · not closed yet'}</span></button>
    <button class="btn sm primary" data-sn-add>${ph.k === 'now' ? 'Add a moment' : 'Close it'}</button>`;
  head.after(el);
  el.querySelector('[data-sn-open]').onclick = () => navigate('#/seasons/' + s.id);
  el.querySelector('[data-sn-add]').onclick = () => ph.k === 'now' ? snComposeModal(s) : navigate('#/seasons/' + s.id + '/close');
}
