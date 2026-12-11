/* ============ اخبارنا — client ============ */
const SECTIONS = [
  { key: 'misr', name: 'مصر' },
  { key: 'arab', name: 'عربي وعالمي' },
  { key: 'sport', name: 'رياضة' },
  { key: 'eco', name: 'اقتصاد' },
  { key: 'art', name: 'فن' },
  { key: 'tech', name: 'تكنولوجيا' },
  { key: 'acc', name: 'حوادث' },
];
const COLORS = {
  misr: '#0e1c2e',
  arab: '#0f6e63',
  sport: '#1f7a3d',
  eco: '#a5731b',
  art: '#7b3f8f',
  tech: '#1f5fa8',
  acc: '#b3121f',
};
const NAMES = Object.fromEntries(SECTIONS.map((s) => [s.key, s.name]));

const PAGE = document.body.dataset.page || 'home';
const $ = (sel, root = document) => root.querySelector(sel);
const store = new Map();
let DATA = null;
let knownIds = new Set();
let firstRender = true;

/* ---------- helpers ---------- */
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function cleanTitle(t) {
  return String(t || '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim();
}
function chip(key, name, small) {
  return `<span class="chip${small ? ' sm' : ''}" style="--c:${COLORS[key] || '#0e1c2e'}">${esc(name || NAMES[key] || '')}</span>`;
}
function plural(n, one, two, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${many}`;
  return `${n} ${one}`;
}
function relTime(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (!Number.isFinite(diff) || diff < 0) return 'الآن';
  if (diff < 90) return 'الآن';
  const m = Math.floor(diff / 60);
  if (m < 60) return `منذ ${plural(m, 'دقيقة', 'دقيقتين', 'دقائق')}`;
  const h = Math.floor(m / 60);
  if (h < 24) return `منذ ${plural(h, 'ساعة', 'ساعتين', 'ساعات')}`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'أمس';
  if (d < 7) return `منذ ${plural(d, 'يوم', 'يومين', 'أيام')}`;
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' }).format(new Date(iso));
}
function clockTime(iso) {
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(iso));
}
function fullDate(iso) {
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
}
function isFresh(iso) {
  return Date.now() - new Date(iso).getTime() < 25 * 60 * 1000;
}
function hrefFor(item) {
  return `article.html?i=${encodeURIComponent(item.id)}`;
}

/* ---------- card templates ---------- */
function rowHTML(item) {
  const img = item.i
    ? `<div class="row-thumb"><img src="${esc(item.i)}" alt="" loading="lazy" onerror="this.parentNode.classList.add('is-empty');this.remove()"></div>`
    : `<div class="row-thumb is-empty">اخبارنا</div>`;
  return `<a class="row" href="${hrefFor(item)}">
    ${img}
    <div class="row-body">
      <h3 class="row-title clamp2">${esc(cleanTitle(item.t))}</h3>
      <div class="meta"><span class="src">${esc(item.s)}</span><span class="sep"></span><span>${relTime(item.ts)}</span></div>
    </div>
  </a>`;
}
function cardHTML(item, withChip = true) {
  const img = item.i
    ? `<div class="card-img"><img src="${esc(item.i)}" alt="" loading="lazy" onerror="this.parentNode.classList.add('is-empty');this.remove()"></div>`
    : `<div class="card-img"></div>`;
  return `<a class="card" href="${hrefFor(item)}">
    ${img}
    <div class="card-body">
      ${withChip ? chip(item.c, item.cn) : ''}
      <h3 class="card-title clamp3">${esc(cleanTitle(item.t))}</h3>
      <div class="meta"><span class="src">${esc(item.s)}</span><span class="sep"></span><span>${relTime(item.ts)}</span></div>
    </div>
  </a>`;
}
function featHTML(item) {
  const img = item.i
    ? `<div class="card-img"><img src="${esc(item.i)}" alt="" loading="lazy" onerror="this.parentNode.classList.add('is-empty');this.remove()"></div>`
    : `<div class="card-img"></div>`;
  return `<a class="feat" href="${hrefFor(item)}">
    ${img}
    <h3 class="feat-title clamp3">${esc(cleanTitle(item.t))}</h3>
    ${item.d ? `<p class="feat-ex clamp2">${esc(item.d)}</p>` : ''}
    <div class="meta"><span class="src">${esc(item.s)}</span><span class="sep"></span><span>${relTime(item.ts)}</span></div>
  </a>`;
}
function leadHTML(item) {
  const img = item.i
    ? `<div class="lead-img"><img src="${esc(item.i)}" alt="" onerror="this.parentNode.classList.add('is-empty');this.remove()">${chip(item.c, item.cn)}${isFresh(item.ts) ? '<span class="badge-new">جديد</span>' : ''}</div>`
    : `<div class="lead-img"></div>`;
  return `<a class="lead" href="${hrefFor(item)}">
    ${img}
    <h2 class="lead-title">${esc(cleanTitle(item.t))}</h2>
    ${item.d ? `<p class="lead-ex clamp2">${esc(item.d)}</p>` : ''}
    <div class="meta"><span class="src">${esc(item.s)}</span><span class="sep"></span><span>${relTime(item.ts)}</span></div>
  </a>`;
}

/* ---------- data ---------- */
function indexItems(data) {
  store.clear();
  for (const s of data.sections || []) for (const it of s.items) store.set(it.id, it);
  for (const it of data.picks || []) if (!store.has(it.id)) store.set(it.id, it);
  for (const it of data.latest || []) if (!store.has(it.id)) store.set(it.id, it);
}
function allItems(data) {
  const map = new Map();
  for (const s of data.sections || []) for (const it of s.items) if (!map.has(it.id)) map.set(it.id, it);
  return [...map.values()].sort((a, b) => new Date(b.ts) - new Date(a.ts));
}

function apply(data) {
  if (!data || !data.sections) return;
  indexItems(data);
  const ids = new Set([...store.keys()]);
  const fresh = firstRender ? new Set() : new Set([...ids].filter((id) => !knownIds.has(id)));
  DATA = data;
  knownIds = ids;
  render(fresh);
  firstRender = false;
  const stamp = $('#lastUpdate');
  if (stamp) stamp.textContent = `آخر تحديث ${clockTime(data.updated)}`;
}

// Prefer the live endpoint when the host provides one (Cloudflare), fall back
// to the file generated at build time (GitHub Pages).
const FEED_URLS = ['api/news', 'data/news.json'];

async function fetchPayload() {
  for (const url of FEED_URLS) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) return await res.json();
    } catch (e) { /* try the next source */ }
  }
  return null;
}

async function load() {
  const data = await fetchPayload();
  if (data) apply(data);
}

// The page reloads the generated payload every few minutes, so a reader who
// leaves the tab open still sees headlines land without a refresh.
async function refreshLive() {
  try {
    const live = await fetchPayload();
    if (!live || !live.sections) return;
    if (DATA && live.updated === DATA.updated) return;
    const before = DATA;
    apply(live);
    if (before) toast('وصلت أخبار جديدة · تم التحديث');
  } catch (e) { /* keep whatever we have */ }
}

let toastTimer = null;
function toast(text) {
  const box = $('#toast');
  if (!box) return;
  box.querySelector('span').textContent = text;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 2600);
}

/* ---------- ticker (every page) ---------- */
function renderTicker() {
  const track = $('#tickTrack');
  if (!track || !DATA.latest) return;
  const group = DATA.latest
    .map((it) => `<a class="tick-item" href="article.html?i=${encodeURIComponent(it.id)}"><b>${clockTime(it.ts)}</b><span>${esc(cleanTitle(it.t))}</span></a>`)
    .join('');
  track.innerHTML = `<div class="tick-group">${group}</div><div class="tick-group" aria-hidden="true">${group}</div>`;
}

/* ---------- home ---------- */
function renderHome() {
  const all = allItems(DATA);

  const hero = $('#hero');
  if (hero && all.length) {
    hero.innerHTML = `${leadHTML(all[0])}<div class="side-list">${all.slice(1, 5).map(rowHTML).join('')}</div>`;
  }

  const tier = $('#tier');
  if (tier) tier.innerHTML = all.slice(5, 8).map((it) => cardHTML(it)).join('');

  const stream = $('#stream');
  if (stream) {
    stream.innerHTML = (DATA.sections || [])
      .filter((s) => s.items.length)
      .map((s) => {
        const feature = s.items[0];
        const rest = s.items.slice(1, 5);
        return `<section class="block" id="sec-${s.key}" style="--c:${COLORS[s.key] || '#c8a02c'}">
          <header class="blockhead">
            <h2>${esc(s.name)}</h2>
            <span class="rule"></span>
            <a class="more" href="section.html?c=${s.key}">المزيد ←</a>
          </header>
          <div class="block-body">
            ${featHTML(feature)}
            <div class="block-list">${rest.map(rowHTML).join('')}</div>
          </div>
        </section>`;
      })
      .join('');
  }

  const timeline = $('#timeline');
  if (timeline && DATA.latest) {
    timeline.innerHTML = DATA.latest
      .slice(0, 9)
      .map((it) => `<li><a href="article.html?i=${encodeURIComponent(it.id)}"><span class="t">${clockTime(it.ts)}</span><span class="x clamp2">${esc(cleanTitle(it.t))}</span></a></li>`)
      .join('');
  }

  const picks = $('#picks');
  if (picks && DATA.picks) {
    picks.innerHTML = DATA.picks
      .map((it, i) => `<li><a href="article.html?i=${encodeURIComponent(it.id)}"><span class="num">${i + 1}</span><span class="x clamp2">${esc(cleanTitle(it.t))}</span></a></li>`)
      .join('');
  }
}

/* ---------- section / search ---------- */
let listState = { items: [], shown: 0 };

function renderList() {
  const params = new URLSearchParams(location.search);
  const q = (params.get('q') || '').trim();
  const c = params.get('c') || '';
  const title = $('#pageTitle');
  const sub = $('#pageSub');
  const grid = $('#listGrid');
  const chips = $('#chips');
  if (!grid) return;

  let items;
  if (q) {
    const needle = q.toLowerCase();
    items = allItems(DATA).filter((it) => `${it.t} ${it.d}`.toLowerCase().includes(needle));
    if (title) title.textContent = `نتائج البحث عن: ${q}`;
    if (sub) sub.textContent = items.length ? `${items.length} خبر` : 'لا توجد نتائج';
  } else {
    const sec = SECTIONS.find((s) => s.key === c) || SECTIONS[0];
    items = (DATA.sections || []).find((s) => s.key === sec.key)?.items || [];
    if (title) title.textContent = sec.name;
    if (sub) sub.textContent = `${items.length} خبر · مرتبة من الأحدث`;
  }

  if (chips) {
    chips.innerHTML = SECTIONS.map((s) => `<a class="${!q && s.key === (c || 'misr') ? 'is-active' : ''}" href="section.html?c=${s.key}">${s.name}</a>`).join('');
  }

  listState = { items, shown: 0 };
  grid.innerHTML = '';
  $('#loadMoreWrap').style.display = 'none';
  if (!items.length) {
    grid.innerHTML = `<div class="empty">لا توجد أخبار مطابقة الآن. جرّب كلمة أخرى.</div>`;
    return;
  }
  showMore();
}

function showMore() {
  const grid = $('#listGrid');
  const next = listState.items.slice(listState.shown, listState.shown + 9);
  grid.insertAdjacentHTML('beforeend', next.map((it) => cardHTML(it)).join(''));
  listState.shown += next.length;
  $('#loadMoreWrap').style.display = listState.shown < listState.items.length ? 'flex' : 'none';
}

/* ---------- article ---------- */
function findItem(id) {
  if (store.has(id)) return store.get(id);
  return allItems(DATA).find((it) => it.id === id) || (DATA.picks || []).find((it) => it.id === id) || null;
}

function renderArticle() {
  const id = new URLSearchParams(location.search).get('i') || '';
  const item = findItem(id);
  const root = $('#article');
  if (!root) return;
  if (!item) {
    root.innerHTML = `<div class="empty">الخبر غير متاح الآن.<br><br><a href="index.html" style="color:var(--gold);font-weight:800">العودة إلى الرئيسية</a></div>`;
    return;
  }
  const sec = SECTIONS.find((s) => s.key === item.c);
  document.title = `${cleanTitle(item.t)} | اخبارنا`;
  const shareURL = location.href;

  root.innerHTML = `
    <div class="crumbs"><a href="index.html">الرئيسية</a><span>›</span><a href="section.html?c=${item.c}">${esc(sec ? sec.name : item.cn)}</a></div>
    <h1 class="a-title">${esc(cleanTitle(item.t))}</h1>
    <div class="a-meta">
      <div class="a-src"><span class="av">${esc((item.s || 'أ').slice(0, 1))}</span><span>${esc(item.s)}</span></div>
      <span class="a-date">${fullDate(item.ts)} — ${clockTime(item.ts)}</span>
    </div>
    ${item.i ? `<div class="a-img"><img src="${esc(item.i)}" alt="" onerror="this.parentNode.remove()"></div>` : ''}
    <div class="a-body" id="aBody">
      <div class="skel" style="height:20px;margin-bottom:14px"></div>
      <div class="skel" style="height:20px;margin-bottom:14px"></div>
      <div class="skel" style="height:20px;width:70%"></div>
      <div class="a-loading">جارٍ تحميل نص الخبر…</div>
    </div>
    <div class="a-foot">المصدر: ${esc(item.s)} · <a href="${esc(item.u)}" target="_blank" rel="noopener nofollow">الخبر الأصلي</a></div>
    <div class="share">
      <span>شارك:</span>
      <button type="button" id="copyLink">نسخ الرابط</button>
      <a href="https://api.whatsapp.com/send?text=${encodeURIComponent(`${cleanTitle(item.t)} — ${shareURL}`)}" target="_blank" rel="noopener">واتساب</a>
      <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareURL)}" target="_blank" rel="noopener">فيسبوك</a>
    </div>
    <section class="related" id="related"></section>
  `;

  const copy = $('#copyLink');
  if (copy) {
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(shareURL);
        toast('تم نسخ الرابط');
      } catch (e) {
        toast('تعذر النسخ');
      }
    });
  }

  renderRelated(item);
  loadArticleBody(item);
}

function renderRelated(item) {
  const box = $('#related');
  if (!box || !DATA) return;
  const related = (DATA.sections || []).find((s) => s.key === item.c)?.items.filter((it) => it.id !== item.id).slice(0, 3) || [];
  box.innerHTML = related.length
    ? `<h2>أخبار ذات صلة</h2><div class="grid">${related.map((it) => cardHTML(it)).join('')}</div>`
    : '';
}

// The feed thumbnail and the first inline image are usually the same photo:
// drop the inline copy so the article does not show it twice.
function imageKey(src) {
  if (!src) return '';
  const clean = String(src).split('?')[0].split('#')[0];
  const parts = clean.split('/');
  return (parts[parts.length - 1] || '').replace(/\.(jpe?g|png|webp|gif)$/i, '');
}

function dedupeHero(blocks, heroSrc) {
  const hero = imageKey(heroSrc);
  if (!hero) return blocks;
  return blocks.filter((b) => !(b.t === 'img' && imageKey(b.src) === hero));
}

function blockHTML(b) {
  if (b.t === 'img') {
    return `<figure class="a-fig"><img src="${esc(b.src)}" alt="" loading="lazy" onerror="this.parentNode.remove()"></figure>`;
  }
  if (b.t === 'h') return `<h3 class="a-sub">${esc(b.text)}</h3>`;
  return `<p>${esc(b.text)}</p>`;
}

function summaryHTML(item, note) {
  const paras = String(item.d || '')
    .split(/(?<=[.!؟])\s+/)
    .filter(Boolean);
  const lead = paras.length ? paras[0] : '';
  const rest = paras.slice(1);
  return `${lead ? `<p class="a-lead">${esc(lead)}</p>` : ''}
    ${rest.map((p) => `<p>${esc(p)}</p>`).join('')}
    ${note ? `<div class="a-note">${note}</div>` : ''}`;
}

async function loadArticleBody(item) {
  const box = $('#aBody');
  if (!box) return;
  const baked = DATA && DATA.bodies ? DATA.bodies[item.id] : null;
  if (baked && Array.isArray(baked.blocks) && baked.blocks.length) {
    box.innerHTML = dedupeHero(baked.blocks, item.i).map(blockHTML).join('');
    return;
  }
  // Stories outside the baked set: ask the live endpoint, if this host has one.
  try {
    const res = await fetch(`api/article?u=${encodeURIComponent(item.u)}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.blocks) && data.blocks.length) {
        box.innerHTML = dedupeHero(data.blocks, item.i).map(blockHTML).join('');
        return;
      }
    }
  } catch (e) { /* fall through to the summary */ }
  box.innerHTML = summaryHTML(item, 'النص الكامل غير متاح حاليًا، وده ملخص الخبر. تقدر تفتح الخبر الأصلي من الرابط اللي تحت.');
}

/* ---------- render router ---------- */
function render(fresh = new Set()) {
  if (!DATA) return;
  renderTicker();
  if (PAGE === 'home') renderHome();
  else if (PAGE === 'list') renderList();
  else if (PAGE === 'article') renderArticle();
  if (fresh.size) {
    document.querySelectorAll('a.row, a.card, a.lead, a.feat').forEach((el) => {
      const m = (el.getAttribute('href') || '').match(/i=([^&]+)/);
      if (m && fresh.has(decodeURIComponent(m[1]))) el.classList.add('is-new');
    });
  }
}

/* ---------- boot ---------- */
document.addEventListener('DOMContentLoaded', () => {
  const dateEl = $('#tbDate');
  if (dateEl) dateEl.textContent = fullDate(new Date().toISOString());

  if (PAGE === 'list') {
    const c = new URLSearchParams(location.search).get('c');
    if (c) {
      document.querySelectorAll('.navlink').forEach((a) => {
        const m = (a.getAttribute('href') || '').match(/c=([a-z]+)/);
        a.classList.toggle('is-active', !!m && m[1] === c);
      });
    }
  }

  const loadMore = $('#loadMore');
  if (loadMore) loadMore.addEventListener('click', showMore);

  load();
  setInterval(refreshLive, 300000);
});
