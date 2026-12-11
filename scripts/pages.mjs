// Generates the three static pages so the shell (header, nav, footer) stays
// identical everywhere. Run: node scripts/pages.mjs
import { writeFile } from 'node:fs/promises';

const SITE = 'اخبارنا';
const TAGLINE = 'أخبار مصر والعالم… أول بأول';
const SECTIONS = [
  { key: 'misr', name: 'مصر' },
  { key: 'arab', name: 'عربي وعالمي' },
  { key: 'sport', name: 'رياضة' },
  { key: 'eco', name: 'اقتصاد' },
  { key: 'art', name: 'فن' },
  { key: 'tech', name: 'تكنولوجيا' },
  { key: 'acc', name: 'حوادث' },
];

const ICON = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 10.6 12 3l9 7.6V21H3z"/><path d="M9.5 21v-6h5v6"/></svg>',
  news: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 5h13v14H4z"/><path d="M17 9h3v8a2 2 0 0 1-2 2h-1"/><path d="M7 8.5h7M7 11.5h7M7 14.5h4"/></svg>',
  ball: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="m12 7.2 4 3-1.5 4.8h-5L8 10.2z"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V11M10 20V5M16 20v-6M2 20h20"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>',
  fb: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M14 9h3V6h-3c-2.2 0-4 1.8-4 4v2H8v3h2v6h3v-6h3l1-3h-4v-2c0-.6.4-1 1-1z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4l7.2 9.3L4.4 20h2.3l5.5-5.6L16.8 20H20l-7.4-9.6L19.4 4h-2.3l-5 5.1L8.2 4z"/></svg>',
  yt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 8.2c-.2-1.1-.9-1.8-2-2C17.2 6 12 6 12 6s-5.2 0-7 .2c-1.1.2-1.8.9-2 2C2.8 9.6 2.8 12 2.8 12s0 2.4.2 3.8c.2 1.1.9 1.8 2 2 1.8.2 7 .2 7 .2s5.2 0 7-.2c1.1-.2 1.8-.9 2-2 .2-1.4.2-3.8.2-3.8s0-2.4-.2-3.8zM10.4 15V9l4.8 3z"/></svg>',
};

function head({ page, title, desc }) {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${desc}">
<meta name="theme-color" content="#0e1c2e">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:type" content="website">
<meta property="og:locale" content="ar_EG">
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&family=Noto+Kufi+Arabic:wght@700;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/style.css">
</head>
<body data-page="${page}">`;
}

function topbar() {
  return `<div class="topbar">
  <div class="wrap topbar-in">
    <div class="tb-right">
      <span class="tb-date" id="tbDate">اليوم</span>
      <span class="tb-sep"></span>
      <span class="tb-live"><i class="dot"></i> <span id="lastUpdate">تحديث مستمر</span></span>
    </div>
    <div class="tb-left">
      <a href="#" aria-label="فيسبوك">${ICON.fb}</a>
      <a href="#" aria-label="إكس">${ICON.x}</a>
      <a href="#" aria-label="يوتيوب">${ICON.yt}</a>
    </div>
  </div>
</div>`;
}

function masthead() {
  return `<header class="masthead">
  <div class="wrap mast-in">
    <div class="brand">
      <a class="wordmark" href="index.html">${SITE}<span class="dot">.</span></a>
      <div class="tagline">${TAGLINE}</div>
    </div>
    <form class="search" action="section.html" method="get" role="search">
      <input type="search" name="q" placeholder="ابحث في الأخبار" aria-label="ابحث في الأخبار" autocomplete="off">
      <button type="submit" aria-label="بحث">${ICON.search}</button>
    </form>
  </div>
</header>`;
}

function nav(active) {
  const links = [
    `<a class="navlink ${active === 'home' ? 'is-active' : ''}" href="index.html">الرئيسية</a>`,
    ...SECTIONS.map(
      (s) => `<a class="navlink ${active === s.key ? 'is-active' : ''}" href="section.html?c=${s.key}">${s.name}</a>`,
    ),
  ];
  return `<nav class="mainnav" id="mainnav"><div class="wrap nav-in">${links.join('')}</div></nav>`;
}

function ticker() {
  return `<div class="ticker">
  <div class="wrap tick-in">
    <span class="tick-label"><i></i> عاجل</span>
    <div class="tick-view"><div class="tick-track" id="tickTrack"></div></div>
  </div>
</div>`;
}

function footer() {
  return `<footer class="foot">
  <div class="wrap foot-in">
    <div class="foot-brand">
      <div class="wordmark">${SITE}<span class="dot">.</span></div>
      <p>بوابة أخبار عربية تجمع لك أهم ما نُشر في المواقع الإخبارية على مدار الساعة، مع ذكر المصدر ورابط الخبر الأصلي في كل خبر.</p>
    </div>
    <div class="foot-col">
      <h4>الأقسام</h4>
      <ul>${SECTIONS.map((s) => `<li><a href="section.html?c=${s.key}">${s.name}</a></li>`).join('')}</ul>
    </div>
    <div class="foot-col">
      <h4>المصادر</h4>
      <ul>
        <li>اليوم السابع</li>
        <li>سكاي نيوز عربية</li>
        <li>BBC عربي</li>
        <li>CNN بالعربية</li>
      </ul>
    </div>
  </div>
  <div class="foot-bar"><div class="wrap"><span>© 2026 ${SITE} — جميع الأخبار والصور ملك لأصحابها.</span><span>المحتوى مجمّع من مصادر إخبارية معلنة، والمصدر مذكور مع كل خبر.</span></div></div>
</footer>`;
}

function bottomnav(active) {
  const items = [
    { key: 'home', href: 'index.html', label: 'الرئيسية', icon: ICON.home },
    { key: 'misr', href: 'section.html?c=misr', label: 'مصر', icon: ICON.news },
    { key: 'sport', href: 'section.html?c=sport', label: 'رياضة', icon: ICON.ball },
    { key: 'eco', href: 'section.html?c=eco', label: 'اقتصاد', icon: ICON.chart },
    { key: 'search', href: 'section.html?q=', label: 'بحث', icon: ICON.search },
  ];
  return `<nav class="bottomnav">${items
    .map((i) => `<a class="${active === i.key ? 'is-active' : ''}" href="${i.href}">${i.icon}<span>${i.label}</span></a>`)
    .join('')}</nav>`;
}

function tail() {
  return `<div class="toast" id="toast"><span></span></div>
<script src="assets/app.js"></script>
</body>
</html>`;
}

function page({ page: pageKey, active, title, desc, body, withTicker = true }) {
  return [
    head({ page: pageKey, title, desc }),
    topbar(),
    masthead(),
    nav(active),
    withTicker ? ticker() : '',
    body,
    footer(),
    bottomnav(active),
    tail(),
  ].join('\n');
}

const homeBody = `<main class="wrap">
  <section class="hero" id="hero">
    <div class="skel" style="aspect-ratio:16/9"></div>
    <div class="side-list">
      <div class="skel" style="height:88px;margin-bottom:14px"></div>
      <div class="skel" style="height:88px;margin-bottom:14px"></div>
      <div class="skel" style="height:88px;margin-bottom:14px"></div>
      <div class="skel" style="height:88px"></div>
    </div>
  </section>
  <section class="tier" id="tier"></section>
  <div class="cols">
    <div class="stream" id="stream"></div>
    <aside class="side">
      <div class="widget">
        <header class="whead"><h3>آخر الأخبار</h3><span class="live"></span></header>
        <ol class="timeline" id="timeline"></ol>
      </div>
      <div class="widget">
        <header class="whead"><h3>مختارات اخبارنا</h3></header>
        <ol class="picks" id="picks"></ol>
        <div class="widget-note">أهم خبر في كل قسم، من اختيار محرر اخبارنا.</div>
      </div>
    </aside>
  </div>
</main>`;

const listBody = `<main class="wrap">
  <div class="pagehead">
    <div class="eyebrow">اخبارنا</div>
    <h1 id="pageTitle">مصر</h1>
    <div class="sub" id="pageSub"></div>
    <div class="chips" id="chips"></div>
  </div>
  <div class="grid" id="listGrid"></div>
  <div class="loadmore" id="loadMoreWrap"><button type="button" id="loadMore">المزيد من الأخبار</button></div>
</main>`;

const articleBody = `<main class="wrap">
  <article class="article" id="article">
    <div class="skel" style="height:40px;margin-bottom:12px"></div>
    <div class="skel" style="height:26px;width:60%;margin-bottom:20px"></div>
    <div class="skel" style="aspect-ratio:16/9;margin-bottom:20px"></div>
    <div class="skel" style="height:120px"></div>
  </article>
</main>`;

const pages = [
  {
    file: 'index.html',
    html: page({
      page: 'home',
      active: 'home',
      title: `${SITE} | أخبار مصر والعالم أول بأول`,
      desc: 'اخبارنا — بوابة أخبار عربية: مصر، عربي وعالمي، رياضة، اقتصاد، فن، تكنولوجيا، حوادث. أخبار متجددة على مدار الساعة مع ذكر المصدر.',
      body: homeBody,
    }),
  },
  {
    file: 'section.html',
    html: page({
      page: 'list',
      active: 'misr',
      title: `الأقسام | ${SITE}`,
      desc: 'تصفح أخبار اخبارنا قسمًا قسمًا: مصر، عربي وعالمي، رياضة، اقتصاد، فن، تكنولوجيا، حوادث.',
      body: listBody,
    }),
  },
  {
    file: 'article.html',
    html: page({
      page: 'article',
      active: '',
      title: `خبر | ${SITE}`,
      desc: 'تفاصيل الخبر من اخبارنا مع رابط المصدر الأصلي.',
      body: articleBody,
    }),
  },
];

for (const p of pages) {
  await writeFile(new URL(`../docs/${p.file}`, import.meta.url), p.html);
  console.log('wrote', p.file, p.html.length, 'bytes');
}
