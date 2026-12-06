/* ============================================================
   CORE — utilities, state, persistence, editing, router
   ============================================================ */
'use strict';
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const uid = () => Math.random().toString(36).slice(2,9) + Date.now().toString(36).slice(-3);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const sum = a => a.reduce((x,y)=>x+y,0);
const avg = a => a.length ? sum(a)/a.length : 0;
const byId = (arr,id) => (arr||[]).find(x => x.id === id);
const DAY = 86400000;
const pad = n => String(n).padStart(2,'0');
const isoDay = (d=new Date()) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
/* ---------- the personal day boundary ----------
   A day does not end at midnight. It ends when you go to sleep, and if that
   is at two in the morning then two in the morning still belongs to the day
   you have been living. Midnight as the cut-off had the site announce a fresh
   morning while you were plainly still in your evening: it asked for a
   wake-up time you had already given, filed the bedtime you were about to log
   under tomorrow, and put a 1:30am bedtime at the *start* of a day in the
   sleep chart rather than the end of the one before.

   So there is a boundary hour, four in the morning by default and settable
   from midnight to six. Before it, the site is still on yesterday.

   This is the definition of today() itself rather than a second function
   beside it, because "today" is asked 278 times across this house and every
   one of those answers has to agree. `clockDay()` is the calendar date for
   the few places that genuinely want the wall clock. */
const DAY_BOUNDARY_DEFAULT = 4;
const dayBoundaryHour = () => {
  const h = (typeof S !== 'undefined' && S && S.settings) ? S.settings.dayBoundaryHour : undefined;
  return h == null ? DAY_BOUNDARY_DEFAULT : clamp(+h || 0, 0, 6);
};
const clockDay = () => isoDay(new Date());
function effectiveDate(at = new Date()){
  const b = dayBoundaryHour();
  let late = at.getHours() < b;
  /* An all-nighter, or a day deliberately closed early: the person said their
     day was over, so it is. The mark is the calendar date it was said on, so
     it stops applying the moment the clock catches up. */
  if(late && typeof S !== 'undefined' && S?.settings?.dayStartedEarly === isoDay(at)) late = false;
  const d = late ? new Date(at.getTime() - DAY) : at;
  return {date: isoDay(d), isLateNight: late, clockDate: isoDay(at), boundaryHour: b};
}
const today = () => effectiveDate().date;
const isLateNight = () => effectiveDate().isLateNight;
const parseDay = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const addDays = (s, n) => isoDay(new Date(parseDay(s).getTime() + n*DAY));
const daysBetween = (a,b) => Math.round((parseDay(b) - parseDay(a))/DAY);
const daysSince = s => s ? daysBetween(s.slice(0,10), today()) : Infinity;
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DOW = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
function fmtDate(s, style='long'){
  if(!s) return '';
  if(!/^\d{4}-\d{2}-\d{2}/.test(s)) return s; // approximate text dates
  const d = parseDay(s.slice(0,10));
  if(style==='long') return `${DOW[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  if(style==='med') return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0,3)} ${d.getFullYear()}`;
  if(style==='short') return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0,3)}`;
  return s;
}
function relDays(n){ if(n===Infinity) return 'never'; if(n===0) return 'today'; if(n===1) return 'yesterday'; if(n<30) return `${n} days ago`; if(n<365) return `${Math.round(n/30)} months ago`; return `${(n/365).toFixed(1)} years ago`; }
/* The wrapper has to be a real function, not an arrow: nine handlers in
   Planning and Content are written as `debounce(function(){ … this.value … })`
   and an arrow wrapper gives them no receiver at all, so every one of them
   threw on the first keystroke and silently never saved. Keeping `this` is
   what those call sites were always written against. */
function debounce(fn, ms){ let t; return function(...a){ const self = this;
  clearTimeout(t); t = setTimeout(() => fn.apply(self, a), ms); }; }
function el(html){ const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
function hexA(hex, a){ const n = parseInt(hex.slice(1),16); return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`; }
function occurredSort(e){ if(e.occurredSort) return e.occurredSort; const s = e.occurredAt||''; if(/^\d{4}-\d{2}-\d{2}/.test(s)) return parseDay(s.slice(0,10)).getTime(); const y = (s.match(/\d{4}/)||[])[0]; if(y) return new Date(+y,5,1).getTime(); return new Date(e.createdAt||0).getTime(); }

/* ---------- an address is a door ----------
   A link written down anywhere in here used to be a string you had to select,
   copy and paste into a bar. It is a thing you press now, wherever it appears:
   in prose, in a field that holds nothing but an address, and beside a box you
   have just pasted one into.

   Everything opens in another tab with rel="noopener noreferrer": this page is
   somebody's whole instrument, and neither losing it to a navigation nor
   handing the opened page a handle on it is acceptable.

   The trailing characters are trimmed because a link at the end of a sentence
   ends with the sentence — "see https://example.com/x." is a full stop, not
   part of the path. A closing bracket goes the same way unless the path opened
   one, which is how Wikipedia addresses survive. */
const URL_RE = /((?:https?:\/\/|www\.)[^\s<>"'`]+)/gi;
const MAIL_RE = /\b([\w.+-]+@[\w-]+(?:\.[\w-]+)+)\b/g;
function linkTrim(s){
  let out = s;
  /* &amp; and friends end in a semicolon that belongs to them */
  while(out && /[.,:!?]$/.test(out)) out = out.slice(0, -1);
  while(/[)\]}]$/.test(out)){
    const open = {')':'(', ']':'[', '}':'{'}[out.slice(-1)];
    const closes = out.split(out.slice(-1)).length - 1;
    const opens = out.split(open).length - 1;
    if(opens >= closes) break;
    out = out.slice(0, -1);
  }
  return out;
}
/* what a written address actually points at, or '' if it does not point */
function linkHrefOf(raw){
  const s = String(raw ?? '').trim();
  if(!s) return '';
  if(/^(https?:\/\/|mailto:)/i.test(s)) return s;
  if(/^www\./i.test(s)) return 'https://' + s;
  if(MAIL_RE.test(s) && !/\s/.test(s)){ MAIL_RE.lastIndex = 0; return 'mailto:' + s; }
  MAIL_RE.lastIndex = 0;
  return '';
}
/* The address, shortened to the part that tells you where it goes. It is
   given text that has already been escaped, so it must not escape it again —
   and must not cut an entity in half while shortening, which is how a query
   string with an ampersand in it turns into gibberish. */
function linkLabel(s, max = 52){
  const bare = String(s).replace(/^https?:\/\//i, '').replace(/\/$/, '');
  if(bare.length <= max) return bare;
  let cut = bare.slice(0, max - 1);
  const amp = cut.lastIndexOf('&');
  if(amp > -1 && !cut.slice(amp).includes(';')) cut = cut.slice(0, amp);
  return cut + '…';
}
const linkTag = (href, label, cls = '') =>
  `<a class="autolink${cls ? ' ' + cls : ''}" href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
/* Walks already-escaped HTML and links the bare addresses in it, copying tags
   through untouched and leaving anything already inside an <a> alone — so a
   markdown link whose own label is an address does not end up nested. */
function autolink(html){
  const parts = String(html ?? '').split(/(<[^>]*>)/);
  let depth = 0;
  return parts.map(part => {
    if(part.startsWith('<')){
      if(/^<a\b/i.test(part)) depth++;
      else if(/^<\/a\s*>/i.test(part)) depth = Math.max(0, depth - 1);
      return part;
    }
    if(depth) return part;
    return part
      .replace(URL_RE, m => { const keep = linkTrim(m); const tail = m.slice(keep.length);
        const href = /^www\./i.test(keep) ? 'https://' + keep : keep;
        return linkTag(href, linkLabel(keep)) + tail; })
      .replace(MAIL_RE, m => linkTag('mailto:' + m, m));
  }).join('');
}
/* plain text in, text with its addresses pressable out */
function linkify(text){ return autolink(esc(String(text ?? ''))); }

/* Opens whatever is in the box beside it — what is in it now, not what was
   last saved, because you have usually just pasted it. */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-linkgo]'); if(!b) return;
  e.preventDefault(); e.stopPropagation();
  const box = b.closest('.linkbox');
  const inp = box && box.querySelector('input, textarea');
  const href = linkHrefOf(inp ? inp.value : '');
  if(!href){ if(typeof toast === 'function') toast('Nothing that looks like a link in there yet.'); return; }
  window.open(href, '_blank', 'noopener,noreferrer');
});
document.addEventListener('input', e => {
  const inp = e.target.closest('.linkbox input, .linkbox textarea'); if(!inp) return;
  inp.closest('.linkbox').classList.toggle('has-link', !!linkHrefOf(inp.value));
}, true);
/* a box that holds an address, with the way out of it beside the way in */
function linkBoxHTML(inner, value){
  return `<span class="linkbox${linkHrefOf(value) ? ' has-link' : ''}">${inner}<button type="button"
    class="linkgo" data-linkgo title="open it in a new tab" aria-label="open this link">↗</button></span>`;
}

/* ---------- markdown (small, safe) ---------- */
function md(src){
  if(!src) return '';
  let s = esc(src);
  s = s.replace(/^### (.*)$/gm,'<h3>$1</h3>').replace(/^## (.*)$/gm,'<h2>$1</h2>').replace(/^# (.*)$/gm,'<h1>$1</h1>');
  s = s.replace(/^&gt; ?(.*)$/gm,'<blockquote>$1</blockquote>').replace(/<\/blockquote>\n<blockquote>/g,'<br>');
  s = s.replace(/^[-*] (.*)$/gm,'<li>$1</li>').replace(/(<li>[\s\S]*?<\/li>)(?!\n<li>)/g,'<ul>$1</ul>').replace(/<\/li>\n<li>/g,'</li><li>');
  s = s.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*/g,'$1<em>$2</em>').replace(/_([^_\n]+)_/g,'<em>$1</em>');
  s = s.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  s = s.replace(TAG_RE, (m, pre, t) => `${pre}<a class="tag" href="#/tag/${encodeURIComponent(t.toLowerCase())}">#${t}</a>`);
  /* Last, and after the hashtags, so that it is looking at every anchor this
     function makes and stays out of all of them. This is the pass that catches
     a link written as itself, which is how anybody actually pastes one. */
  s = autolink(s);
  s = s.split(/\n{2,}/).map(p => /^<(h\d|ul|blockquote)/.test(p.trim()) ? p : `<p>${p.replace(/\n/g,'<br>')}</p>`).join('');
  return s;
}

/* ---------- hashtags: any substantive entry can carry them ---------- */
const TAG_RE = /(^|[\s(])#([\p{L}\p{N}][\p{L}\p{N}_-]{1,31})/gu;
const TAGGABLE = ['reflection','memory','lifeevent','media','writing','synchronicity','manifestation','gratitude','dream','question','quote','letter','artifact','progress','proof'];
function parseTags(text){ const out = []; if(!text) return out; for(const m of String(text).matchAll(TAG_RE)) out.push(m[2].toLowerCase()); return out; }
function normTags(list){ return [...new Set((list||[]).map(t => String(t).replace(/^#/,'').trim().toLowerCase()).filter(Boolean))]; }
function entryTags(e){ return normTags([...(e.tags||[]), ...parseTags(e.title), ...parseTags(e.body)]); }
function allTags(){ const c = {}; S.entries.forEach(e => entryTags(e).forEach(t => c[t] = (c[t]||0)+1)); return Object.entries(c).sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0])); }
function entriesWithTag(t){ const k = String(t).toLowerCase(); return S.entries.filter(e => entryTags(e).includes(k)); }
function tagChips(e, {link=true}={}){ const t = entryTags(e); return t.length ? `<span class="tagrow">${t.map(x => link ? `<a class="tag" href="#/tag/${encodeURIComponent(x)}">#${x}</a>` : `<span class="tag">#${x}</span>`).join('')}</span>` : ''; }

/* ---------- state ---------- */
const KEY = 'lifeinstrument.v1';
let S = null;
/* persistence lives in db.js (Dexie schema + load/save/backup) */
function migrate(){ if(S.settings && ['map','home','compass'].includes(S.settings.home)) S.settings.home = 'today'; wipeDemoData(); if(typeof treeEnsure === 'function') treeEnsure(); if(typeof migrateLS === 'function') migrateLS(); if(typeof migratePurpose === 'function') migratePurpose(); if(typeof migrateDD === 'function') migrateDD(); /* There was a clause here that read `if(S.rehearsal && !S.rehearsal){ S.rehearsal
   = S.rehearsal; } delete S.rehearsal;` — a rename migration whose two sides had
   been collapsed onto one name by some past search-and-replace. The condition could
   never be true, so all that survived of it was an unconditional delete, and it ran
   on every boot: the whole Morning Theatre — the self-image script, the winning
   feeling, the chief aim, the vision board, every scene, every scripting, the thanks,
   the 21-day tracker and the section order — was thrown away and reseeded empty every
   time the page was opened. Nothing else is needed in its place: seed() already fills
   `rehearsal` when it is genuinely absent, three lines below. */
  if(typeof migrateEras === 'function') migrateEras(); const d = seed(); for(const k of Object.keys(d)) if(S[k]===undefined) S[k] = d[k]; if(typeof migrateLifeline === 'function') migrateLifeline(); if(typeof migrateEntryLinks === 'function') migrateEntryLinks(); if(typeof migrateSkillLevels === 'function') migrateSkillLevels(); if(typeof migrateSkillAbilities === 'function') migrateSkillAbilities(); if(typeof migrateProjects === 'function') migrateProjects(); if(typeof migratePlanning === 'function' && typeof projectListsSync === 'function'){ try { planState(); projectListsSync(); } catch(e){ console.warn('project lists', e); } } if(typeof migrateStages === 'function') migrateStages(); if(typeof migrateTasks === 'function') migrateTasks(); if(typeof migrateIdeas === 'function') migrateIdeas(); if(typeof migrateMedia === 'function') migrateMedia(); if(typeof migrateSkillFocus === 'function') migrateSkillFocus(); if(typeof migrateSkillCats === 'function') migrateSkillCats(); if(typeof migratePeople === 'function') migratePeople(); if(typeof migrateValuePractices === 'function') migrateValuePractices(); if(typeof migrateFinance === 'function') migrateFinance(); if(typeof migrateRhythm === 'function') migrateRhythm(); if(typeof migrateTheatre === 'function') migrateTheatre(); if(typeof migrateStillness === 'function') migrateStillness(); if(typeof migrateReviews === 'function') migrateReviews(); if(typeof migrateJournalTypes === 'function') migrateJournalTypes(); S.boards = Array.isArray(S.boards) ? S.boards : []; if(typeof migrateBoards === 'function') migrateBoards(); }

/* One-time: the house used to open furnished with a demonstration life. If that
   demonstration is still here, clear it so the rooms start empty. */
function wipeDemoData(){
  if(S.settings?.demoWiped) return;
  const demo = (S.stages||[]).some(s => s.id === 's1') || (S.skills||[]).some(s => s.id === 'sk-jp-conv') || (S.projects||[]).some(p => p.id === 'p-bar');
  const keep = S.settings || {};
  const fresh = seed();
  for(const k of Object.keys(fresh)) if(demo || S[k] === undefined) S[k] = fresh[k];
  if(demo) S.settings = Object.assign(fresh.settings, {theme:keep.theme||'light', sound:keep.sound, feltTime:keep.feltTime, home:keep.home||'compass', nav:keep.nav, projectView:keep.projectView, firstOpen:keep.firstOpen||today()});
  S.settings.demoWiped = true;
}

/* path access: "stages.#id.narrative" or "rehearsal.script" */
function resolve(path){ const segs = path.split('.'); let o = S; for(let i=0;i<segs.length-1;i++){ o = step(o, segs[i]); if(o==null) return [null,null]; } return [o, segs[segs.length-1]]; }
function step(o, seg){ if(seg.startsWith('#')) return Array.isArray(o) ? o.find(x=>x.id===seg.slice(1)) : undefined; return o?.[seg]; }
function getPath(p){ const [o,k] = resolve(p); return o==null ? undefined : step(o,k); }
function setPath(p, v){ const [o,k] = resolve(p); if(o!=null){ o[k] = v; } }

/* ---------- inline editing ---------- */
const hooks = {};
/* date:true marks an inline field that holds a day. It stays free text — some
   of these hold "1997" or "the summer we moved" — but it wears a small
   calendar, and touching it opens the same one every date field in the house
   opens, so a day never has to be typed from memory. */
function edInner(val, ph, mdr, date){
  const raw = String(val).trim();
  const body = raw ? (mdr ? md(val) : linkify(val)) : `<span class="ph">${esc(ph)}</span>`;
  /* A field whose whole content is a link has nothing left to click on to
     edit, because the link takes the click — which is what you want nine
     times in ten. So it carries its own small way in, which is not an anchor
     and therefore starts an edit rather than opening anything. */
  const onlyLink = raw && /^<a\b[^>]*>[^<]*<\/a>$/i.test(body);
  return body + (onlyLink ? `<span class="ed-pen" title="rewrite this" aria-hidden="true">✎</span>` : '')
    + (date ? `<span class="dp-btn sm" aria-hidden="true">${DP_ICON}</span>` : '');
}
function ed(path, opts={}){
  const val = getPath(path) ?? '';
  const {multi=false, cls='', ph='', mdr=false, tag, hook='', date=false} = opts;
  const t = tag || (multi ? 'div' : 'span');
  return `<${t} class="ed ${multi?'ed-multi':''} ${date?'ed-date':''} ${cls}" data-path="${esc(path)}" data-multi="${multi?1:0}" data-md="${mdr?1:0}" data-ph="${esc(ph)}" data-hook="${esc(hook)}" data-date="${date?1:0}" tabindex="0">${edInner(val, ph, mdr, date)}</${t}>`;
}
/* Living View stamps lv-empty on anything blank and the stylesheet hides it
   outright. That is right for reading and fatal for writing: every "+ add"
   button in the app pushes a blank row and then asks to edit it, so the row
   was hidden the instant it existed — and focus() on a display:none input
   silently does nothing, which is why those buttons looked broken. A field
   being edited is the one thing on the page you are certainly looking at, so
   it and every wrapper above it come back into view for the duration. */
function unhideForEdit(node){
  for(let n = node; n && n !== document.body; n = n.parentElement) n.classList?.remove('lv-empty');
}
function beginEdit(node){
  if(node.classList.contains('editing')) return;
  const path = node.dataset.path, multi = node.dataset.multi==='1';
  const orig = getPath(path) ?? '';
  node.classList.add('editing');
  unhideForEdit(node);
  const inp = document.createElement(multi ? 'textarea' : 'input');
  inp.value = orig;
  node.innerHTML = ''; node.appendChild(inp);
  const autosize = () => { if(multi){ inp.style.height = 'auto'; inp.style.height = inp.scrollHeight + 'px'; } };
  autosize(); inp.focus();
  if(node.dataset.date === '1'){ inp.setAttribute('data-dp',''); inp.classList.add('mono'); openDatePicker(inp); }
  if(multi && typeof attachDictation === 'function') attachDictation(inp, {compact:true});
  /* The mid-typing save is debounced, but it must not outlive the blur: if it
     lands afterwards it writes the raw string back over whatever the field's
     hook normalised (a number, a split tag list, a captured revision). */
  let commitT = null;
  const commit = () => { clearTimeout(commitT); commitT = setTimeout(() => { setPath(path, inp.value); save(); }, 500); };
  inp.addEventListener('input', () => { autosize(); commit(); });
  inp.addEventListener('keydown', e => { if(e.key==='Enter' && !multi){ e.preventDefault(); inp.blur(); } if(e.key==='Escape'){ inp.blur(); } e.stopPropagation(); });
  inp.addEventListener('blur', () => {
    /* Clicking a day in the calendar takes the focus out of the field, and this
       field only exists while it has focus. The calendar hands the focus back
       when it closes; until then the edit is still open. */
    if(typeof dpOpen !== 'undefined' && dpOpen && dpOpen.input === inp) return;
    clearTimeout(commitT);
    const v = inp.value; setPath(path, v); saveNow();
    node.classList.remove('editing');
    node.innerHTML = edInner(v, node.dataset.ph, node.dataset.md==='1', node.dataset.date==='1');
    if(v !== orig){ const p = el('<span class="saved-pulse">saved</span>'); node.appendChild(p); setTimeout(()=>p.remove(), 1200); sound('save');
      /* the ring goes out from the field that was actually edited, not from
         some fixed corner of the page — it is that field saying it heard you */
      try { RewardFX.savedAt(node, 'var(--sage)'); RewardFX.check(); } catch(e){}
      const h = node.dataset.hook; if(h){ const [name, arg] = h.split(':'); hooks[name]?.(arg, orig, v, node); } }
    /* a field emptied or filled changes what Living View should be showing */
    const lv = node.closest('.lv-mode'); if(lv) applyLivingView(lv);
    if(v !== orig) refreshBehind(node);
  });
}
/* A value is almost never shown in only one place. Rename a skill in its panel
   and the inventory row behind it, the tree, the counts and every card that
   names it are all still saying the old thing — until a reload, which is how
   this was being noticed. The edited node repaints itself and nothing else
   did.

   So a committed change redraws the page. `rerender()` rebuilds `#main` only,
   which is what makes this safe: a side panel and any open modal are siblings
   of it and stay exactly as they were, and the page's scroll position is
   already preserved.

   Two things it must not interrupt. It waits a tick so the blur that triggered
   it finishes first; and if by then the pointer has landed in another field,
   it stands down rather than tearing that edit out from under the caret —
   clicking straight from one field to the next has to keep working. */
function refreshBehind(node){
  if(node.closest('#modals')) return;         // a form redraws itself when it saves
  setTimeout(() => {
    if(document.querySelector('.ed.editing')) return;
    if(typeof rerender === 'function') rerender();
  }, 0);
}
document.addEventListener('click', e => { const n = e.target.closest('.ed'); if(n && !e.target.closest('a')) beginEdit(n); });
document.addEventListener('keydown', e => { if(e.key==='Enter' && e.target.classList?.contains('ed')) { e.preventDefault(); beginEdit(e.target); } });

/* ---------- toast, ripple, tween ---------- */
function toast(msg, ms=3200, action=null){ const t = el(`<div class="toast">${msg}${action?` <button class="toast-act">${esc(action.label)}</button>`:''}</div>`); $('#toasts').appendChild(t); const kill = () => { t.style.opacity='0'; t.style.transition='opacity .4s'; setTimeout(()=>t.remove(),400); }; if(action) t.querySelector('.toast-act').onclick = () => { action.fn(); kill(); }; setTimeout(kill, ms); return t; }

/* ---------- universal delete: confirm → animate out → 5 s undo buffer → commit ---------- */
const pendingDeletes = new Map();
function confirmDelete(label, onConfirm){
  const m = openModal(`<h2>Delete this entry?</h2><p class="muted">This cannot be undone.${label?`<br><span class="mono">${esc(label)}</span>`:''}</p><div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn" data-x="no">Cancel</button><button class="btn destructive" data-x="yes">Delete</button></div>`,'narrow');
  m.querySelector('[data-x=no]').onclick = () => m.remove(); m.querySelector('[data-x=yes]').onclick = () => { m.remove(); onConfirm(); };
}
function animateOut(node, done){
  if(!node || !node.isConnected || reduced()){ done(); return; }
  const h = node.offsetHeight; node.style.height = h+'px'; node.style.overflow = 'hidden'; node.style.boxSizing = 'border-box';
  node.style.transition = 'opacity .2s var(--ease), height .2s var(--ease), margin .2s var(--ease), padding .2s var(--ease)';
  void node.offsetHeight;   // commit the start state so the transition runs without waiting for a frame
  node.style.opacity = '0'; node.style.height = '0px'; node.style.marginTop = '0'; node.style.marginBottom = '0'; node.style.paddingTop = '0'; node.style.paddingBottom = '0';
  setTimeout(done, 210);
}
/* remove(): mutate S and return a restore() closure. The object stays in memory for 5 s; Undo restores it before the store commits. */
const UNDO_MS = 8000;
function requestDelete({label='Entry', node=null, remove, after=null, skipConfirm=false}){
  const run = () => animateOut(node, () => {
    const restore = remove(); const id = uid();
    /* the buffer outlives the toast, so a click on the last visible frame of
       the toast can never land after the delete has already been committed */
    const timer = setTimeout(() => { pendingDeletes.delete(id); saveNow(); }, UNDO_MS + 1500);
    pendingDeletes.set(id, {restore, timer});
    (after || rerender)();
    toast(`${esc(label)} deleted`, UNDO_MS, {label:'Undo', fn: () => {
      const p = pendingDeletes.get(id);
      if(!p){ toast('That one has already been written away.'); return; }
      clearTimeout(p.timer); pendingDeletes.delete(id);
      p.restore(); saveNow(); rerender(); toast('Restored.'); }});
  });
  run(); // no confirmation step — the Undo in the toast is the safety net
}
function flushPendingDeletes(){ if(!pendingDeletes.size) return; pendingDeletes.forEach(p => clearTimeout(p.timer)); pendingDeletes.clear(); saveNow(); }
window.addEventListener('beforeunload', flushPendingDeletes);
/* A quiet, collapsed management section for persistent things (stages, visions, skills, projects, values). Delete lives here, not on hover. */
function moreSection(inner, label='More'){ return `<details class="more-section"><summary><span class="mono">${esc(label)}</span></summary><div class="body">${inner}</div></details>`; }
function spliceOut(arr, pred){ const i = arr.findIndex(pred); if(i < 0) return () => {}; const [item] = arr.splice(i, 1); return () => { arr.splice(Math.min(i, arr.length), 0, item); }; }
function snapshotLinks(list){ const saved = list.map(o => [o, JSON.stringify(o.links)]); return () => saved.forEach(([o, j]) => { o.links = JSON.parse(j); }); }
function ripple(x, y, color){ if(reduced()) return; const r = el(`<div class="ripple"></div>`); r.style.left = x+'px'; r.style.top = y+'px'; r.style.setProperty('--c', color||'var(--terra)'); document.body.appendChild(r); setTimeout(()=>r.remove(), 1000); }
function reduced(){ return matchMedia('(prefers-reduced-motion: reduce)').matches; }
function tween(node, to, {dur=700, dec=0, suffix=''}={}){
  const from = parseFloat(node.dataset.val ?? node.textContent) || 0; node.dataset.val = to;
  if(reduced()){ node.textContent = to.toFixed(dec)+suffix; return; }
  const t0 = performance.now();
  const tick = t => { const p = Math.min(1, (t-t0)/dur), e = 1-Math.pow(1-p,3); node.textContent = (from + (to-from)*e).toFixed(dec)+suffix; if(p<1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
function tweenAll(root=document){ $$('[data-tween]', root).forEach(n => { tween(n, parseFloat(n.dataset.tween), {dec: +(n.dataset.dec||0), suffix: n.dataset.suffix||''}); }); }

/* ---------- reveal on scroll ---------- */
const io = new IntersectionObserver(es => es.forEach(e => { if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } }), {threshold:.05});
function reveal(root=document){ let i=0; const sp = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--page-motion-speed')) || 1; $$('.rv:not(.in)', root).forEach(n => { n.style.transitionDelay = `${Math.round((i++%12)*60*sp)}ms`; io.observe(n); }); }

/* ---------- theme ---------- */
function applyTheme(){ document.documentElement.dataset.theme = S.settings.theme; $('#btnTheme').textContent = S.settings.theme==='dark' ? '☾' : '☀'; applySeason(); if(typeof applyPageTheme === 'function') applyPageTheme(); }
/* ---------- there is no decoration setting ----------
   There used to be one, and removing it is the result of the work rather than
   a retreat from it. It began as a switch because the house was slow and
   somebody on an old laptop needed a way out; then it was three settings, then
   two. What actually made the house slow turned out to be two lines writing a
   custom property onto the root element on every frame of a scroll, and a
   third writing one onto the page container on every frame of a pointer move.
   A write like that invalidates style for the whole document. Those are fixed,
   and measured: the heaviest room went from six seconds of renderer time in a
   pointer sweep to half of one.

   So there is one house and it looks like itself. Anybody who has asked their
   system for less motion still gets a still one — that is honoured in the
   stylesheet and in reduced(), where it belongs, rather than in a preference
   nobody should have to find. */
/* the season is a data attribute; the ink layer reads it for how heavy the mist
   hangs, and paints the margin sprig to match */
function applySeason(){ if(typeof season === 'function') document.documentElement.dataset.season = season(); }

/* ---------- router ---------- */
const routes = {};
let currentRoute = null;
function navigate(hash){ keepScroll(); location.hash = hash; }
/* A deep link is an instruction, not a place. Once a page has acted on the id
   in its address, the id has to leave the address — otherwise every re-render
   of that page acts on it again. replaceState does not fire hashchange, so the
   page is not re-entered; only the address is corrected. */
function consumeHashParam(bare){
  try { history.replaceState(history.state, '', location.pathname + location.search + bare); } catch(e){}
}
/* A hash may carry a query suffix — #/jazz/playalong?from=songwriting&ref=lab — which is
   read into query{} and kept out of the path, so a room's own params are what they always were. */
function parseHash(){
  let h = (location.hash||'').replace(/^#\/?/,''); const query = {};
  const qi = h.indexOf('?');
  if(qi >= 0){
    h.slice(qi + 1).split('&').forEach(p => { if(!p) return; const e = p.indexOf('='); const k = e < 0 ? p : p.slice(0, e), v = e < 0 ? '' : p.slice(e + 1);
      try { query[decodeURIComponent(k)] = decodeURIComponent(v); } catch(err){ query[k] = v; } });
    h = h.slice(0, qi);
  }
  const [name, ...rest] = h.split('/'); return {name: name || homeRoute(), params: rest.map(decodeURIComponent), query};
}
/* rooms that no longer exist, pointed at where their work went */
/* rooms that no longer exist, pointed at where their work went */
const ROUTE_ALIASES = {home:'today', rhythm:'today', lifetape:'today', calendar:'today', plan:'today',
  rituals:'today', reviews:'today', board:'today', vision:'today', needs:'today', spiral:'today'};
/* Rooms that became views of Today. The old address is rewritten in place —
   no second history entry, no page drawn and then replaced — and whatever it
   named (a list, a span, a view of the time tracker) is carried across. */
const ROUTE_MOVED = {
  planning: params => {
    if(typeof planApplyAddress === 'function') planApplyAddress(params);
    const r = typeof planRoom === 'function' ? planRoom() : 'tasks';
    return '#/today/' + (r === 'habits' ? 'habits' : r === 'stats' ? 'review' : 'tasks');
  },
  time: params => '#/today/time' + (params.length ? '/' + params.map(encodeURIComponent).join('/') : ''),
  journals: params => params[0] === 'review' ? '#/today/review' : null,
};
function routeMoved(){
  const {name, params} = parseHash();
  const to = ROUTE_MOVED[name] ? ROUTE_MOVED[name](params) : null;
  if(!to) return false;
  try { history.replaceState(history.state, '', location.pathname + location.search + to); } catch(e){ location.hash = to; }
  return true;
}
function renderRoute(){
  /* page-scoped atmosphere flags do not survive a navigation */
  routeMoved();
  let {name, params} = parseHash();
  /* An alias points a retired address at a room that still exists. The id in
     the old address belonged to the retired room, so it is dropped rather than
     handed to a page that would not know what to do with it. */
  if(ROUTE_ALIASES[name] && !routes[name]){ navigate('#/' + ROUTE_ALIASES[name]); return; }
  markActiveNav(); applyPageTheme();
  const main = $('#main');
  const fn = pageRouteFn(name);
  closePanel({keep:true});
  /* a modal belongs to the page that opened it — carrying one across a
     navigation leaves it stranded on top of a page it knows nothing about */
  if(typeof closeModals === 'function') closeModals({route: true});
  if(typeof stopSway === 'function') stopSway();
  main.innerHTML = '';
  main.style.animation = 'none'; void main.offsetWidth; main.style.animation = '';
  currentRoute = name; PageEntryConfig.clear();
  /* the room's name on the body, so CSS can answer "which page is this"
     without asking JavaScript — the bokeh on the contemplative pages is the
     first thing that needed it */
  document.body.dataset.route = name;
  try { fn(main, params); } catch(err){ console.error(err); routeFailure(err); }
  /* the decorations can throw too, and by then main has already been emptied —
     losing the trimmings is survivable, losing the page is not */
  /* The counters and the bars used to run the moment the page was written,
     which meant everything below the fold had finished animating before it
     was ever seen. They wait for the scroll now; tweenAll stays for the
     panels and modals, which have no scroll to wait for. */
  try { decoratePageHead(main); mountContextAdd(main); if(typeof focusStripMount === 'function') focusStripMount(main); if(typeof rkMount === 'function') rkMount(main); if(typeof seasonTodayMount === 'function') seasonTodayMount(main); reveal(main); ScrollFX.scan(main);
        Kinetic.scan(main); Kinetic.flourish(main); Kinetic.typed(main); backupBanner(); updateBackButton();
        if(typeof paintPfExit === 'function' && pageFocusOn()) paintPfExit();
        if(typeof paintRemindFloat === 'function') paintRemindFloat(); }
  catch(err){ console.error('page trimmings failed', err); }
  /* a review the user stepped out of to write an entry comes back, same step */
  if(typeof resumeReviewIfPending === 'function') resumeReviewIfPending();
  if(typeof attachDictationIn === 'function') attachDictationIn(main);
  restoreScroll(location.hash);
}
/* rerender empties #main before it draws, so anything that throws on the way
   used to leave the page blank — and because almost every edit ends in a
   rerender, one bad record could empty the room you were working in and keep
   it empty. It gets the same floor renderRoute has. */
/* Put the window back where it was, and keep putting it back.

   Almost every edit in this house ends in a redraw \u2014 tick a task, log a
   sitting, rename a list \u2014 and a redraw empties the page and writes it
   again. It did restore the scroll, once, the instant the new page was
   written. That is too early. Anything that changes the page's height after
   that moment \u2014 a font arriving, a chart tweening open, a reveal, an
   engraving, an image with no dimensions on it \u2014 lands after the restore,
   and if the page happened to be shorter at that instant the browser had
   already clamped the position and nothing corrected it. So you tick
   something near the bottom of a long day and find yourself at the top.

   Restoring several times over the third of a second it takes layout to
   settle costs nothing and fixes it. The same helper does the same job for
   arriving at a page, where it was always done this way. */
function holdScroll(y){
  const go = () => window.scrollTo({top: y, behavior: 'instant'});
  go();
  requestAnimationFrame(() => { go(); setTimeout(go, 60); setTimeout(go, 160); setTimeout(go, 340); });
}
/* What draws a room. In focus mode, Planning and Today's execution half are
   drawn as the desk instead — the stopwatch, today's tasks and the Focus
   section — which is the whole of what doing the plan needs (19-page-focus). */
function pageRouteFn(name){
  if(typeof rkGate === 'function'){ const g = rkGate(name); if(g) return g; }
  if(typeof focusDeskOn === 'function' && focusDeskOn(name)) return renderFocusDesk;
  return routes[name] || routes.today;
}
function rerender(){
  routeMoved();
  const y = window.scrollY; const main = $('#main'); const {name, params} = parseHash();
  main.innerHTML=''; PageEntryConfig.clear();
  try { pageRouteFn(name)(main, params); }
  catch(err){ console.error('rerender failed', err); routeFailure(err); holdScroll(y); return; }
  try { decoratePageHead(main); mountContextAdd(main); if(typeof focusStripMount === 'function') focusStripMount(main); if(typeof rkMount === 'function') rkMount(main); if(typeof seasonTodayMount === 'function') seasonTodayMount(main);
    if(typeof attachDictationIn === 'function') attachDictationIn(main);
    $$('.rv', main).forEach(n=>n.classList.add('in')); tweenAll(main); ScrollFX.scan(main);
    Kinetic.scan(main); Kinetic.flourish(main); Kinetic.typed(main);
    if(typeof paintPfExit === 'function' && pageFocusOn()) paintPfExit();
    if(typeof paintRemindFloat === 'function') paintRemindFloat(); }
  catch(err){ console.error('page trimmings failed', err); }
  holdScroll(y);
}
/* where you were on each page, so Back returns you to the spot and not the top */
try { history.scrollRestoration = 'manual'; } catch(e){}
const scrollMem = new Map(); let wentBack = false, navSeq = 0, navIdx = -1;
/* popstate is not a reliable "went back" signal for hash routes, so each history
   entry is stamped with an increasing index and the direction read from it. */
function markNavDirection(){
  const st = history.state || {};
  if(typeof st.liIdx === 'number'){ wentBack = st.liIdx < navIdx; navIdx = st.liIdx; }
  else { navIdx = ++navSeq; wentBack = false; try { history.replaceState({...st, liIdx:navIdx}, ''); } catch(e){} }
}
/* Coming back out of something should put you back where you were.

   This used to happen only for the browser's own back button, which meant
   every "\u2190 back" button in the house \u2014 out of an exercise, out of a
   piece, out of a card \u2014 dropped you at the top of a long page and left you
   to scroll down and find your place again. The page had remembered the
   position. It just would not hand it over unless you had arrived by the one
   route nobody uses.

   So the memory is given up for two arrivals rather than one: going back,
   and going OUT \u2014 where out means the address you have landed on is the
   one you were just inside. #/jazz from #/jazz/P0.1 is coming out of an
   exercise; #/jazz from #/today is a fresh visit and starts at the top,
   which is still right.

   The position is also written down at the moment you leave rather than
   only by the scroll listener, which is debounced and so is a tenth of a
   second behind somebody who scrolls and immediately clicks. */
let lastHash = location.hash;
const cameOutOf = (from, to) => !!(from && to && from !== to
  && from.indexOf(to.replace(/\/+$/, '') + '/') === 0);
function restoreScroll(hash){
  const out = cameOutOf(lastHash, hash);
  lastHash = hash;
  const y = (wentBack || out) ? (scrollMem.get(hash) || 0) : 0; wentBack = false;
  holdScroll(y);                                      // let late layout settle
}
/* where you were on the page you are leaving, taken now rather than up to a
   tenth of a second ago */
function keepScroll(){ if(lastHash) scrollMem.set(lastHash, window.scrollY || 0); }
/* Recorded against the page that is on the screen, which is not always the
   page the address bar says. A navigation changes the hash first and draws
   second, and the draw can wait on a view transition — so for a tenth of a
   second the old page is still showing under the new address. This listener
   is debounced by about that much, so it was writing the old page's scroll
   (usually zero, since the page you are leaving has just been emptied)
   against the address you are going TO, wiping the position it was about to
   be asked for. Which is why the browser's own Back sometimes landed at the
   top and sometimes did not. lastHash only changes when a page is actually
   drawn, so it names what is really on the screen. */
window.addEventListener('scroll', debounce(() => keepScroll(), 150), {passive:true});
/* The crossfade between pages is a nicety; arriving at the page you asked for
   is not. A view transition can fail to invoke its callback — repeated
   re-renders of a page seem to wedge it for one cycle — and the navigation is
   then silently swallowed. So: stop decorative animation loops first, skip any
   transition still in flight, and keep a timer that renders regardless if the
   callback has not fired. Navigation cannot be lost, only un-animated. */
let activeVT = null;
/* A machine too slow to take the snapshot before the timer below gives up is
   a machine where the crossfade only ever costs: the page arrives a quarter of
   a second late and unfaded. The first time that happens the crossfade is
   left off for the rest of the visit, so every page after it simply arrives. */
let _vtOff = false;
function navigateNow(){
  if(typeof stopSway === 'function') stopSway();
  if(_vtOff || !(document.startViewTransition && !reduced() && document.visibilityState === 'visible')){ renderRoute(); return; }
  if(activeVT){ try { activeVT.skipTransition(); } catch(e){} activeVT = null; }
  /* Once, whichever comes first. On a slow machine the transition's own
     callback often arrives after the timer below has already drawn the page —
     and it used to draw it again, so every room was built twice and a score
     engraved twice, one of them into a page already thrown away. */
  let ran = false;
  const run = () => { if(ran) return; ran = true; renderRoute(); };
  let vt;
  try { vt = document.startViewTransition(run); } catch(e){ run(); return; }
  activeVT = vt;
  /* a skipped transition rejects all three of its promises; only `finished` was being caught */
  vt.ready?.catch(() => {}); vt.updateCallbackDone?.catch(() => {});
  vt.finished?.catch(() => {}).finally?.(() => { if(activeVT === vt) activeVT = null; });
  setTimeout(() => { if(!ran){ _vtOff = true; try { vt.skipTransition(); } catch(e){} if(!ran) run(); } }, 260);
}
window.addEventListener('hashchange', () => { sound('page'); markNavDirection(); navigateNow(); });

/* ---------- side panel ---------- */
function openPanel(html, cls=''){ closePanel({keep:true}); sound('open'); try { SoundManager.play('uiWhoosh'); } catch(e){} if(!history.state?.liPanel){ try { history.pushState({liPanel:true, liIdx:navIdx}, '', location.href); } catch(e){} } const ov = el(`<div class="panel-overlay" id="panelOv"></div>`); const p = el(`<div class="side-panel ${cls}" id="panel"><div class="panel-grip" title="drag to resize · double-click to reset"></div><button class="panel-wide" title="widen / narrow (focus)">⤢</button><button class="close" title="close">×</button>${html}</div>`); document.body.appendChild(ov); document.body.appendChild(p); ov.onclick = closePanel; p.querySelector('.close').onclick = closePanel; bindPanelResize(p); tweenAll(p); if(typeof attachDictationIn === 'function') attachDictationIn(p); return p; }
/* panel width: drag the left edge, persisted; ⤢ toggles a wide "focus" width */
function panelWidthDefault(){ return 560; }
function applyPanelWidth(p){ const wide = lsGet('panelWide', false); const w = wide ? Math.min(1180, innerWidth*.94) : clamp(lsGet('panelWidth', panelWidthDefault()), 380, innerWidth*.94); p.style.setProperty('--panel-w', Math.round(w)+'px'); p.classList.toggle('wide', !!wide); }
function bindPanelResize(p){
  applyPanelWidth(p); const grip = p.querySelector('.panel-grip'); const wideBtn = p.querySelector('.panel-wide'); let drag = null;
  grip.addEventListener('pointerdown', e => { e.preventDefault(); drag = {x:e.clientX, w:p.getBoundingClientRect().width}; try { grip.setPointerCapture(e.pointerId); } catch(err){} document.body.classList.add('panel-resizing'); p.classList.add('resizing'); });
  grip.addEventListener('pointermove', e => { if(!drag) return; const w = clamp(drag.w + (drag.x - e.clientX), 380, innerWidth*.94); p.style.setProperty('--panel-w', Math.round(w)+'px'); });
  const end = () => { if(!drag) return; const w = Math.round(p.getBoundingClientRect().width); drag = null; document.body.classList.remove('panel-resizing'); p.classList.remove('resizing'); lsSet('panelWidth', w); lsSet('panelWide', false); p.classList.remove('wide'); };
  grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
  grip.addEventListener('dblclick', () => { lsSet('panelWidth', panelWidthDefault()); lsSet('panelWide', false); applyPanelWidth(p); });
  wideBtn.onclick = () => { lsSet('panelWide', !lsGet('panelWide', false)); applyPanelWidth(p); sound('click'); };
}
/* Many detail panels rebuild their whole innerHTML on every small edit (an added
   milestone, a ticked task) by closing and reopening themselves. That is simple
   and safe, but it also resets panel scroll to the top — so a click near the
   bottom of a long panel flings the user back up. This wraps that "reopen"
   pattern so the scroll position survives the rebuild. */
function reopenPanel(fn){ const p = $('#panel'); const y = p ? p.scrollTop : 0; fn(); const p2 = $('#panel'); if(p2) p2.scrollTop = y; }
/* Same idea for scrollable sub-panels on an ordinary page (not the side panel) —
   e.g. the Writing Studio's research drawer, which re-renders on every pin. */
function preserveScroll(selectors, fn){
  const before = selectors.map(sel => { const n = document.querySelector(sel); return [sel, n ? n.scrollTop : 0]; });
  fn();
  before.forEach(([sel,y]) => { const n = document.querySelector(sel); if(n) n.scrollTop = y; });
}
/* Closing a panel is also when the page underneath settles up. A name typed
   in the panel is written straight onto the rows rather than rebuilding the
   page for every few letters, so whatever that name could still move — a
   search filter, a sort by name — is owed until here. */
function closePanel({keep=false}={}){ const had = !!$('#panel'); $('#panelOv')?.remove(); $('#panel')?.remove(); const owed = had && typeof planPayRedraw === 'function' && planPayRedraw(); if(had && !keep && history.state?.liPanel){ history.back(); } else updateBackButton(); return owed; }
/* Leaving a panel for another page is not the same as closing it. closePanel
   pops the entry the panel pushed, and history.back() is asynchronous: a
   navigate() that follows it is undone a moment later, when the pop lands and
   restores the address the panel was opened over. So take the panel down
   without touching history, and spend its entry on the destination instead —
   which also makes the browser's Back button return to the page behind the
   panel rather than into the panel again. */
function closePanelTo(hash){
  const spend = !!$('#panel') && !!history.state?.liPanel;
  closePanel({keep:true});
  if(!spend) return navigate(hash);
  try { history.replaceState(null, '', location.pathname + location.search + hash); }
  catch(e){ return navigate(hash); }
  markNavDirection(); navigateNow();       // replaceState fires no hashchange
}

/* ============================================================
   LIVING VIEW / WORKSHOP VIEW
   ============================================================ */
function vmGet(key){ return lsGet('vm:'+key, 'lv'); }
function vmSet(key, mode){ lsSet('vm:'+key, mode); }
function vmToggleHTML(key){
  const m = vmGet(key);
  return `<div class="vm-toggle-row"><button class="btn sm ghost vm-btn ${m==='lv'?'lv-active':''}" data-vmkey="${esc(key)}" title="${m==='lv'?'Workshop View: shows every field with prompts (E)':'Living View: shows only what you\'ve filled (E)'}">
    ${m==='lv'?'◉ living':'⚙ workshop'}</button></div>`;
}
/* Living View means an unanswered field is not there at all — not its value,
   not its placeholder, and not its label. A thing with no start date should
   show no trace of the words "start date". */
const LV_WRAPPERS = '.field, .q, .vp-sec, .next-action, .evidence-item, [data-lv]';
function applyLivingView(container){
  const isEmpty = e => !!e.querySelector(':scope > .ph');
  const live = [...container.querySelectorAll('.ed')].filter(e => !e.closest('.editing'));
  /* A wrapper may hold more than its ed()s — a select, a chip that is on, a
     bar. Those carry real state, so the label stays even when the text is
     blank. Controls belonging to an ed() being edited do not count. */
  const hasOtherContent = w => [...w.querySelectorAll('select, input, textarea, .chip.on, .bar, svg, img, .status-pill, .tagrow')].some(n => !n.closest('.ed'));

  /* the field itself, so a bare ed() with no wrapper hides its placeholder */
  live.forEach(e => e.classList.toggle('lv-empty', isEmpty(e)));

  /* the wrapper, so the label goes with it — innermost first, so that a
     section whose fields have all just been hidden is judged on the result */
  const wrappers = [...container.querySelectorAll(LV_WRAPPERS)].reverse();
  wrappers.forEach(w => {
    const inner = [...w.querySelectorAll('.ed')].filter(e => !e.closest('.editing'));
    w.classList.toggle('lv-empty', inner.length > 0 && inner.every(isEmpty) && !hasOtherContent(w));
  });

  // completion count for workshop header
  const filled = live.filter(e => !isEmpty(e)).length;
  const badge = container.querySelector('.wv-badge');
  if(badge) badge.textContent = `${filled} / ${live.length} fields`;
}
function bindVmToggle(container, key){
  const btn = container.querySelector('[data-vmkey]');
  if(!btn) return;
  const apply = mode => {
    container.classList.toggle('lv-mode', mode === 'lv');
    container.classList.toggle('wv-mode', mode === 'wv');
    btn.classList.toggle('lv-active', mode === 'lv');
    btn.textContent = mode === 'lv' ? '◉ living' : '⚙ workshop';
    btn.title = mode === 'lv' ? 'Workshop View: shows every field with prompts (E)' : 'Living View: shows only what you\'ve filled (E)';
    if(mode === 'lv') applyLivingView(container);
    else container.querySelectorAll('.lv-empty').forEach(n => n.classList.remove('lv-empty'));
  };
  btn.onclick = () => { const newMode = container.classList.contains('lv-mode') ? 'wv' : 'lv'; vmSet(key, newMode); apply(newMode); };
  container.addEventListener('keydown', e => {
    if((e.key==='e'||e.key==='E') && !['INPUT','TEXTAREA'].includes(e.target.tagName) && !e.target.isContentEditable) btn.click();
  });
  apply(vmGet(key));
}
window.addEventListener('popstate', e => { if($('#panel') && !e.state?.liPanel) closePanel({keep:true}); updateBackButton(); });
/* ---------- persistent Back button: history.back() only, never a link ---------- */
function homeRoute(){ const h = S?.settings?.home; return (h && h !== 'map' && h !== 'compass' && routes[h]) ? h : 'today'; }
function updateBackButton(){
  const b = $('#backBtn'); if(!b) return;
  const {name} = parseHash();
  /* on every page, the home page included: Today is where most of the day is spent, and it is the page
     you most often want to step back from */
  const show = history.length > 1;
  if(show && b.hidden){ b.hidden = false; b.classList.remove('leaving'); b.classList.add('entering'); }
  else if(!show && !b.hidden){ if(reduced()){ b.hidden = true; return; } b.classList.add('leaving'); setTimeout(() => { if(b.classList.contains('leaving')){ b.hidden = true; b.classList.remove('leaving'); } }, 220); }
}
function goBack(){ if(history.length > 1) history.back(); else navigate('#/' + homeRoute()); }
document.addEventListener('click', e => { const b = e.target.closest('[data-back]'); if(b){ e.preventDefault(); goBack(); } });
function openModal(html, cls=''){ sound('open'); try { SoundManager.play('uiWhoosh'); } catch(e){} const ov = el(`<div class="overlay${document.body.classList.contains('pbd-open') ? ' above-board' : ''}"><div class="modal ${cls}"><button class="close">×</button>${html}</div></div>`); ov.addEventListener('mousedown', e => { if(e.target===ov) ov.remove(); }); ov.querySelector('.close').onclick = () => ov.remove(); $('#modals').appendChild(ov); if(typeof attachDictationIn === 'function') attachDictationIn(ov); return ov; }
/* A modal belongs to the page that opened it, so routing sweeps them — but a
   few belong to the session instead. The opening question is asked once, before
   any page exists, and init() sets location.hash a moment before showing it:
   the hashchange that follows would otherwise arrive and close the dialog on
   its way past. data-keep opts an overlay out of that sweep only; asking to
   close it — Escape, the ×, the backdrop — still closes it. */
function closeModals({route = false} = {}){
  $$('#modals .overlay').forEach(o => { if(route && o.dataset.keep) return; o.remove(); });
  $('.lightbox')?.remove(); closePanel();
}
/* the Escape key closes a panel through history so the stack stays true */
function lightbox(src, cap=''){ const lb = el(`<div class="lightbox"><img src="${src}"><div class="cap">${esc(cap)}</div></div>`); lb.onclick = ()=>lb.remove(); document.body.appendChild(lb); }
function confirmDlg(msg, onYes){ const m = openModal(`<h2>Are you sure?</h2><p class="muted">${msg}</p><div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn" data-x="no">Cancel</button><button class="btn danger" data-x="yes">Yes, do it</button></div>`, 'narrow'); m.querySelector('[data-x=no]').onclick = ()=>m.remove(); m.querySelector('[data-x=yes]').onclick = ()=>{ sound('error'); m.remove(); onYes(); }; }
/* Photos are resized on the way in: long edge capped (default 1600px) and re-encoded as JPEG.
   A 4 MB phone photo becomes ~250 KB with no visible loss at site sizes. */
function readImages(files, cb){
  const max = S?.settings?.photoMax || 1600, quality = .85;
  Array.from(files).filter(f=>f.type.startsWith('image/')).forEach(f => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, max / Math.max(img.width, img.height));
        const keepOriginal = sc === 1 && f.size < 300000 && f.type !== 'image/heic';
        if(keepOriginal){ cb({id:uid(), src:r.result, caption:'', date:'', people:[]}); return; }
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width*sc)); c.height = Math.max(1, Math.round(img.height*sc));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        cb({id:uid(), src:c.toDataURL('image/jpeg', quality), caption:'', date:'', people:[]});
      };
      img.onerror = () => cb({id:uid(), src:r.result, caption:'', date:'', people:[]});
      img.src = r.result;
    };
    r.readAsDataURL(f);
  });
}

/* ---------- shared cross-tagging editor: values (±) / threads / skills / projects ----------
   Any object with a `.links` shape like an entry's can use this — the same chip
   grammar as "Connect this entry" in the universal Add modal, factored out so
   other rooms (the Library, the Writing Studio) can offer the same mutual
   tagging without re-deriving it. */
/* 'visions' is deliberately absent: the room is gone, so nothing new can be
   tagged to one. normLinks only ever adds missing arrays, so a links object
   written before this still carries its visions list untouched. */
const LINK_KINDS = ['stages','substages','threads','values','skills','projects','people'];
function emptyLinks(){ const o = {}; LINK_KINDS.forEach(k => o[k] = []); return o; }
/* Makes any object safe for linksEditorHTML, whatever shape it arrived in. */
function normLinks(links){ const o = links && typeof links === 'object' ? links : {}; LINK_KINDS.forEach(k => { if(!Array.isArray(o[k])) o[k] = []; }); return o; }
/* The chips a linked object shows when it is not being edited — Living View
   reads these, so an object with nothing linked renders nothing at all. */
function linkedChipsHTML(links){
  const L = normLinks(links); const out = [];
  L.values.forEach(v => { const id = typeof v==='string'?v:v.id; const o = byId(S.values,id); if(o) out.push(`<span class="chip on" style="--c:${o.color}">${typeof v==='object'&&v.pol==='−'?'− ':''}${esc(o.name)}</span>`); });
  L.threads.forEach(id => { const o = byId(S.threads,id); if(o) out.push(`<span class="chip on" style="--c:${o.color}">${esc(o.name)}</span>`); });
  L.skills.forEach(id => { const o = byId(S.skills,id); if(o) out.push(`<span class="chip on" style="--c:var(--ment)">${esc(o.name)}</span>`); });
  L.projects.forEach(id => { const o = byId(S.projects,id); if(o) out.push(`<span class="chip on" style="--c:var(--terra)">🎨 ${esc(o.name)}</span>`); });
  L.people.forEach(id => { const o = byId(S.people,id); if(o) out.push(`<span class="chip on" style="--c:var(--rose)">${esc(o.name)}</span>`); });
  return out.join('');
}
/* projects:false leaves the Projects row out (the Projects page was taken out); what a
   record already links to is kept in links.projects, untouched, and callers that do not
   pass it draw exactly what they always drew */
function linksEditorHTML(links, {legend=true, stages=false, projects=true}={}){
  links.threads = links.threads||[]; links.values = links.values||[]; links.visions = links.visions||[]; links.skills = links.skills||[]; links.projects = links.projects||[]; links.stages = links.stages||[];
  return `
    ${stages ? `<div class="field"><label>Life stage ${legend?'— which chapter of the Timeline was this consumed during?':''}</label><div class="deps">${S.stages.filter(s=>!s.notyet).map(s=>`<span class="chip click" style="--c:${s.hue}" data-lk="stages" data-id="${s.id}">${s.char} ${esc(s.name)}</span>`).join('') || '<span class="faint">no stages yet</span>'}</div></div>` : ''}
    <div class="field"><label>Values ${legend?'— click to link, click again to flip polarity, third click to unlink':''}</label><div class="deps">${S.valueOrder.map(id=>{ const v=byId(S.values,id); return `<span class="chip click" style="--c:${v.color}" data-lk="values" data-id="${v.id}"><span class="pol"></span>${esc(v.name)}</span>`; }).join('') || '<span class="faint">no values yet</span>'}</div></div>
    <div class="field"><label>Threads</label><div class="deps">${S.threads.map(t=>`<span class="chip click" style="--c:${t.color}" data-lk="threads" data-id="${t.id}">${esc(t.name)}</span>`).join('') || '<span class="faint">no threads yet</span>'}</div></div>
    <div class="field"><label>Skills</label><div class="deps">${S.skills.map(s=>`<span class="chip click" style="--c:var(--ment)" data-lk="skills" data-id="${s.id}">${esc(s.name)}</span>`).join('') || '<span class="faint">no skills yet</span>'}</div></div>
    ${projects ? `<div class="field"><label>Projects</label><div class="deps">${S.projects.map(p=>`<span class="chip click" style="--c:var(--terra)" data-lk="projects" data-id="${p.id}">${esc(p.name)}</span>`).join('') || '<span class="faint">no projects yet</span>'}</div></div>` : ''}`;
}
function bindLinksEditor(container, links, onChange){
  const sync = () => { container.querySelectorAll('[data-lk]').forEach(c => { const k = c.dataset.lk, id = c.dataset.id; const arr = links[k]||(links[k]=[]); const hit = arr.find(v => (typeof v==='string'?v:v.id)===id); c.classList.toggle('on', !!hit); if(k==='values') c.querySelector('.pol').textContent = hit ? hit.pol : ''; }); };
  container.querySelectorAll('[data-lk]').forEach(c => c.onclick = () => { const k = c.dataset.lk, id = c.dataset.id; const arr = links[k]||(links[k]=[]);
    if(k==='values'){ const i = arr.findIndex(v=>v.id===id); if(i<0) arr.push({id,pol:'+'}); else if(arr[i].pol==='+') arr[i].pol='−'; else arr.splice(i,1); }
    else { const i = arr.indexOf(id); if(i<0) arr.push(id); else arr.splice(i,1); }
    saveNow(); sync(); onChange && onChange();
  });
  sync();
}

/* ---------- moon phase (calculated) ---------- */
function moonPhase(d=new Date()){
  const syn = 29.53058867; const ref = Date.UTC(2000,0,6,18,14); const days = (d - ref)/DAY; const age = ((days % syn)+syn)%syn; const p = age/syn;
  const names = ['New Moon','Waxing Crescent','First Quarter','Waxing Gibbous','Full Moon','Waning Gibbous','Last Quarter','Waning Crescent'];
  const idx = Math.round(p*8)%8; return {p, name:names[idx], age};
}
function moonSVG(p, size=22){
  // illuminated fraction drawn as a lit disc with a shadow ellipse
  const r = size/2, k = Math.cos(p*2*Math.PI); const waxing = p<.5;
  const light = 'var(--text)', dark = 'var(--surface-3)';
  const rx = Math.abs(k)*r;
  const half = waxing ? `M${r},0 A${r},${r} 0 0 1 ${r},${size}` : `M${r},0 A${r},${r} 0 0 0 ${r},${size}`;
  const bulge = (waxing ? k>0 : k>0) ? dark : light;
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><circle cx="${r}" cy="${r}" r="${r-.5}" fill="${dark}" stroke="var(--line-2)"/><path d="${half} Z" fill="${light}"/><ellipse cx="${r}" cy="${r}" rx="${rx}" ry="${r-.5}" fill="${bulge}"/></svg>`;
}

/* ---------- Hicks emotional guidance scale ---------- */
const HICKS = ['Fear / Grief / Depression / Despair / Powerlessness','Insecurity / Guilt / Unworthiness','Jealousy','Hatred / Rage','Revenge','Anger','Discouragement','Blame','Worry','Doubt','Disappointment','Overwhelment','Frustration / Irritation / Impatience','Pessimism','Boredom','Contentment','Hopefulness','Optimism','Positive Expectation / Belief','Enthusiasm / Eagerness / Happiness','Passion','Joy / Appreciation / Empowerment / Freedom / Love'];
const hicksName = n => HICKS[clamp(Math.round(n),1,22)-1];
const DIMS = [{id:'physical',name:'Physical',c:'var(--phys)'},{id:'emotional',name:'Emotional',c:'var(--emo)'},{id:'mental',name:'Mental',c:'var(--ment)'},{id:'spiritual',name:'Spiritual',c:'var(--spir)'}];
const CONF = ['hunch','exploring','plan','committed','in motion','lived'];
const ENTRY_TYPES = [['uncategorized','Uncategorized','▫'],['decision','Decision','⚖'],['lifeevent','Life event','◆'],['memory','Memory','◌'],['reflection','Reflection','✎'],['synchronicity','Synchronicity','∞'],['manifestation','Manifestation','✦'],['gratitude','Gratitude','♡'],['dream','Dream','☾'],['progress','Progress','↗'],['nod','Nod','·'],['artifact','Artifact','▣'],['letter','Letter','✉'],['quote','Quote','“'],['question','Question','?'],['visualization','Visualization','◉'],['divination','Divination','🔮'],['intuition','Intuition','⚡'],['drink','From the bar','🍸']];
const typeName = t => (ENTRY_TYPES.find(x=>x[0]===t)||[t,t])[1];
const typeIcon = t => (ENTRY_TYPES.find(x=>x[0]===t)||['','','·'])[2];
