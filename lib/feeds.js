/**
 * akhbarona — shared news engine.
 * Used by the Cloudflare Pages Function (functions/api/news.js) and by the
 * local build/preview scripts. Plain JS only: fetch + regex, no DOM, no Node APIs.
 */

export const SOURCES = {
  youm7: 'اليوم السابع',
  sky: 'سكاي نيوز عربية',
  bbc: 'BBC عربي',
  cnn: 'CNN بالعربية',
};

const Y = (id) => `https://www.youm7.com/rss/SectionRss?SectionID=${id}`;

// sec = default section for every item in that feed
export const FEEDS = {
  y65: { url: Y(65), src: 'youm7', sec: 'misr' }, // أخبار عاجلة
  y97: { url: Y(97), src: 'youm7', sec: 'misr' }, // تقارير مصرية
  y319: { url: Y(319), src: 'youm7', sec: 'misr' }, // سياسة
  y296: { url: Y(296), src: 'youm7', sec: 'misr' }, // محافظات
  y88: { url: Y(88), src: 'youm7', sec: 'arab' }, // أخبار عربية
  y286: { url: Y(286), src: 'youm7', sec: 'arab' }, // أخبار عالمية
  y298: { url: Y(298), src: 'youm7', sec: 'sport' }, // رياضة
  y332: { url: Y(332), src: 'youm7', sec: 'sport' }, // كرة عالمية
  y297: { url: Y(297), src: 'youm7', sec: 'eco' }, // اقتصاد وبورصة
  y48: { url: Y(48), src: 'youm7', sec: 'art' }, // فن
  y94: { url: Y(94), src: 'youm7', sec: 'art' }, // ثقافة
  y328: { url: Y(328), src: 'youm7', sec: 'tech' }, // علوم وتكنولوجيا
  y203: { url: Y(203), src: 'youm7', sec: 'acc' }, // حوادث
  sky: { url: 'https://www.skynewsarabia.com/rss', src: 'sky', sec: 'arab', byPath: true },
  cnn: { url: 'https://arabic.cnn.com/api/v1/rss/rss.xml', src: 'cnn', sec: 'arab', byPath: true },
  bbc: { url: 'https://feeds.bbci.co.uk/arabic/rss.xml', src: 'bbc', sec: 'arab' },
};

export const SECTIONS = [
  { key: 'misr', name: 'مصر' },
  { key: 'arab', name: 'عربي وعالمي' },
  { key: 'sport', name: 'رياضة' },
  { key: 'eco', name: 'اقتصاد' },
  { key: 'art', name: 'فن' },
  { key: 'tech', name: 'تكنولوجيا' },
  { key: 'acc', name: 'حوادث' },
];

const SECTION_NAMES = Object.fromEntries(SECTIONS.map((s) => [s.key, s.name]));

// Path-based section mapping for the pan-Arab feeds.
const SKY_PATHS = {
  'middle-east': 'arab',
  world: 'arab',
  technology: 'tech',
  business: 'eco',
  varieties: 'art',
};
const CNN_PATHS = {
  'middle-east': 'arab',
  world: 'arab',
  africa: 'arab',
  europe: 'arab',
  americas: 'arab',
  asia: 'arab',
  technology: 'tech',
  business: 'eco',
  sport: 'sport',
  sports: 'sport',
  entertainment: 'art',
  culture: 'art',
};

const AR_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };

const AR_MONTHS = {
  يناير: 1, فبراير: 2, مارس: 3, ابريل: 4, أبريل: 4, مايو: 5, يونيو: 6,
  يوليو: 7, اغسطس: 8, أغسطس: 8, سبتمبر: 9, اكتوبر: 10, أكتوبر: 10,
  نوفمبر: 11, ديسمبر: 12,
};

function latinDigits(s) {
  return s.replace(/[٠-٩]/g, (d) => AR_DIGITS[d] || d);
}

function stripCdata(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

function decodeEntities(s) {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

function stripTags(s) {
  return decodeEntities(String(s).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function tagText(raw, name) {
  const m = raw.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? stripCdata(m[1]).trim() : '';
}

function attrOf(raw, name, attr) {
  const m = raw.match(new RegExp(`<${name}\\b[^>]*\\b${attr}="([^"]*)"[^>]*>`, 'i'));
  return m ? decodeEntities(m[1]) : '';
}

/** Arabic long date, e.g. "الجمعة، 11 ديسمبر 2026 04:21 م" (Cairo time). */
function parseArabicDate(text) {
  const s = latinDigits(text || '');
  const m = s.match(/(\d{1,2})\s+([\u0600-\u06FF]+)\s+(\d{4})\s+(\d{1,2}):(\d{2})\s*([صم])?/);
  if (!m) return null;
  const month = AR_MONTHS[m[2]];
  if (!month) return null;
  let hour = Number(m[4]);
  const minute = Number(m[5]);
  const half = m[6];
  if (half === 'م' && hour < 12) hour += 12;
  if (half === 'ص' && hour === 12) hour = 0;
  // Cairo is UTC+2 year-round since 2023 (no DST).
  return new Date(Date.UTC(Number(m[3]), month - 1, Number(m[1]), hour - 2, minute)).toISOString();
}

function parseDate(text) {
  if (!text) return null;
  const t = text.trim();
  if (/[\u0600-\u06FF]/.test(t)) {
    const a = parseArabicDate(t);
    if (a) return a;
  }
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function hashId(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function cleanDescription(raw) {
  let text = String(raw || '');
  // Youm7 appends "المصدر:..." plus a self-link inside the description.
  text = text.split('المصدر:')[0];
  text = stripTags(text);
  text = text.replace(/^(?:المصدر|مصدر)\s*:?\s*/, '');
  if (text.length > 240) {
    const cut = text.slice(0, 240);
    const lastSpace = cut.lastIndexOf(' ');
    text = `${cut.slice(0, lastSpace > 120 ? lastSpace : 240).trim()}…`;
  }
  return text;
}

function pickImage(raw) {
  let url = attrOf(raw, 'enclosure', 'url');
  if (!url) url = attrOf(raw, 'media:content', 'url');
  if (!url) url = attrOf(raw, 'media:thumbnail', 'url');
  if (!url || !/^https?:\/\//i.test(url)) return '';
  return url.replace(/^http:\/\//i, 'https://');
}

function sectionFromPath(link, feed) {
  const map = feed.src === 'sky' ? SKY_PATHS : feed.src === 'cnn' ? CNN_PATHS : null;
  if (!map) return feed.sec;
  const m = link.match(/^https?:\/\/[^/]+\/([^/?#]+)/);
  if (!m) return feed.sec;
  return map[m[1].toLowerCase()] || feed.sec;
}

function parseFeed(xml, feed) {
  const out = [];
  const re = /<item[\s>][\s\S]*?<\/item>/gi;
  let m;
  while ((m = re.exec(xml))) {
    const raw = m[0];
    const title = stripTags(tagText(raw, 'title'));
    const link = stripTags(tagText(raw, 'link')) || attrOf(raw, 'guid', 'url');
    if (!title || !/^https?:\/\//i.test(link)) continue;
    const desc = cleanDescription(tagText(raw, 'description'));
    const ts = parseDate(tagText(raw, 'pubDate') || tagText(raw, 'dc:date')) || new Date().toISOString();
    const sec = sectionFromPath(link, feed);
    out.push({
      id: hashId(link),
      t: title,
      u: link,
      s: SOURCES[feed.src] || feed.src,
      c: sec,
      cn: SECTION_NAMES[sec] || '',
      d: desc,
      i: pickImage(raw),
      ts,
    });
  }
  return out;
}

function normTitle(t) {
  return t
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[«»"'“”‘’()\[\]،.,:!?—–-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchText(url, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36',
        accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        'accept-language': 'ar,en;q=0.8',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

const PER_SECTION = 16;

/** Fetch every feed, normalise, dedupe and shape the payload the site renders. */
export async function buildPayload() {
  const results = await Promise.all(
    Object.values(FEEDS).map(async (feed) => {
      try {
        const xml = await fetchText(feed.url);
        return parseFeed(xml, feed);
      } catch (err) {
        return [];
      }
    }),
  );

  const seen = new Set();
  const all = [];
  for (const item of results.flat()) {
    const key = normTitle(item.t);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    all.push(item);
  }
  all.sort((a, b) => new Date(b.ts) - new Date(a.ts));

  const sections = SECTIONS.map((s) => ({
    key: s.key,
    name: s.name,
    items: all.filter((i) => i.c === s.key).slice(0, PER_SECTION),
  }));

  const filled = sections.filter((s) => s.items.length);
  if (!filled.length) throw new Error('no feed produced items');

  const latest = all.slice(0, 12).map(({ id, t, u, s, c, cn, ts }) => ({ id, t, u, s, c, cn, ts }));
  const picks = filled.map((s) => s.items[0]).slice(0, 7);

  return {
    updated: new Date().toISOString(),
    total: all.length,
    sections,
    latest,
    picks,
  };
}
