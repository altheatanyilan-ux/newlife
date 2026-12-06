/* ============================================================
   SEASONS — the small seasons of a life, written down while they are happening

   The Timeline holds the long chapters: a school, a decade, a city. A fortnight
   in someone else's house, nine days with someone you love in a country you had
   not seen, a stretch of a job that you know is about to end — those are not
   chapters, and they are not nothing. They are seasons: short, bounded,
   intense, and gone before they have been understood. This is the room that
   keeps them.

   A season has dates, a name and a kind, and then it is lived day by day:
   each moment written in it is a real Lived Record entry (a memory, with its
   photos, feelings, people and place), tagged with the season's id, so it also
   turns up in the Lived Record, the Timeline and in search. What the season
   owns is the shape around those entries — one line per day, the people, the
   places, the words picked up, the food, the lessons, and the closing at the
   end of it: what it was, what it changed.

   Season  {id, title, kind, from, to, where, withWhom, tagline, hue, created,
            days{date → {line, energy}}, lists{people, places, words, food, lessons: [{id, a, b}]},
            closed: null | {at, said{…}}}
   A moment is an entry with `seasonId`.
   ============================================================ */

NAV_ICONS.seasons = '<svg viewBox="0 0 24 24"><path d="M4 18.5c2.2-5.5 5.2-8.2 8-8.2s5.8 2.7 8 8.2"/><path d="M12 10.3V5.5"/><path d="M7.3 12.2 5.2 9.6M16.7 12.2l2.1-2.6"/><path d="M3 20.5h18"/></svg>';
NAV_PAGES.seasons = {label: 'Seasons', short: 'Seasons', ico: NAV_ICONS.seasons, route: '#/seasons'};
if(NAV_DEFAULT.identity && !NAV_DEFAULT.identity.includes('seasons')) NAV_DEFAULT.identity.splice(Math.min(2, NAV_DEFAULT.identity.length), 0, 'seasons');

const SN_KINDS = [['trip', 'A trip'], ['program', 'A programme'], ['stay', 'A stay'], ['work', 'Work'], ['together', 'Together'], ['move', 'A move'], ['other', 'Something else']];
const SN_FEELINGS = ['Joyful', 'Awed', 'Grateful', 'Curious', 'Tender', 'Proud', 'Peaceful', 'Homesick', 'Anxious', 'Tired', 'Awkward', 'Lonely'];
/* each list is two things said about one thing: what, and the line that makes it yours */
const SN_LISTS = {
  people:  {name: 'People', a: 'Who', b: 'who they were to this season', empty: 'The people who made it what it was — host family, colleagues, a stranger on a train.'},
  places:  {name: 'Places', a: 'Where', b: 'what happened there', empty: 'Rooms, streets, stations, views — the places you would want to find again.'},
  words:   {name: 'Words', a: 'A word or phrase', b: 'what it means, and where you heard it', empty: 'Words and phrases you picked up, in any language.'},
  food:    {name: 'Food', a: 'What you ate', b: 'where, with whom, what you thought', empty: 'The meals you will remember.'},
  lessons: {name: 'Lessons', a: 'What I learned', b: 'what taught it to me', empty: 'Things you do not want to un-learn when you are home.'},
};
const SN_CLOSE = [
  ['what', 'In a sentence, what was this season?'],
  ['surprise', 'What surprised me?'],
  ['hard', 'What was harder than I said?'],
  ['changed', 'How am I different from the person who arrived?'],
  ['keep', 'What am I taking home with me?'],
  ['thanks', 'Who do I want to thank, and for what?'],
  ['again', 'What would I do differently — or exactly the same?'],
];

const seasonsAll = () => lifeArray('seasons');
const seasonById = id => seasonsAll().find(s => s.id === id) || null;
function seasonNew({title, kind = 'other', from, to, where = '', withWhom = '', tagline = ''}){
  const s = {id: uid(), title: String(title || '').trim() || 'A season', kind, from, to, where, withWhom, tagline, hue: Math.floor(Math.random() * 360),
    created: new Date().toISOString(), days: {}, lists: {people: [], places: [], words: [], food: [], lessons: []}, closed: null};
  seasonsAll().push(s); return s;
}
/* a record read from storage may predate a list or a field */
function seasonFix(s){
  if(!s.days || typeof s.days !== 'object') s.days = {};
  if(!s.lists || typeof s.lists !== 'object') s.lists = {};
  Object.keys(SN_LISTS).forEach(k => { if(!Array.isArray(s.lists[k])) s.lists[k] = []; });
  if(s.hue == null) s.hue = 30;
  return s;
}
function seasonDays(s){
  const out = []; if(!s.from || !s.to || s.to < s.from) return s.from ? [s.from] : [];
  for(let d = s.from, i = 0; d <= s.to && i < 400; d = addDays(d, 1), i++) out.push(d);
  return out;
}
const seasonMoments = s => (S.entries || []).filter(e => e.seasonId === s.id).sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
const seasonNow = s => { const T = today(); return s.from <= T && T <= s.to; };
function seasonPhase(s){
  const T = today();
  if(T < s.from) return {k: 'soon', say: `starts in ${daysBetween(T, s.from)} day${daysBetween(T, s.from) === 1 ? '' : 's'}`};
  if(T <= s.to){ const n = daysBetween(s.from, T) + 1, tot = daysBetween(s.from, s.to) + 1; return {k: 'now', n, tot, say: `day ${n} of ${tot}${tot - n ? ` · ${tot - n} to go` : ' · the last day'}`}; }
  return {k: 'past', say: `${daysBetween(s.to, T) === 0 ? 'ended today' : 'ended ' + daysBetween(s.to, T) + ' day' + (daysBetween(s.to, T) === 1 ? '' : 's') + ' ago'}`};
}
function seasonPhotos(s){ const ms = seasonMoments(s); return ms.flatMap(e => (e.media || []).map(m => Object.assign({entry: e}, m))); }
function seasonCover(s){ const ms = seasonMoments(s), star = ms.find(e => e.extra && e.extra.highlight && (e.media || []).length); const e = star || ms.find(e => (e.media || []).length); return e ? e.media[0] : null; }
/* the season being lived, if any: this is what Today nudges toward */
function seasonLiving(){
  const T = today();
  return seasonsAll().map(seasonFix).filter(s => seasonNow(s) || (s.to < T && daysBetween(s.to, T) <= 3 && !s.closed)).sort((a, b) => b.from.localeCompare(a.from))[0] || null;
}
