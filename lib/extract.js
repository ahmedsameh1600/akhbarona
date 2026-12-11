/**
 * Article body extractor — fetch a publisher page and return clean, ordered
 * blocks (paragraphs, sub-headings, inline images) that the site renders in its
 * own layout. Ads, navigation, share bars, related lists and scripts are dropped.
 *
 * Reusable: extractArticle(url) is the whole public surface. It has no DOM
 * dependency (Cloudflare Workers has none), only a small tag walker.
 */
import { fetchText } from './http.js';

const SKIP_TAGS = new Set([
  'script', 'style', 'noscript', 'nav', 'header', 'footer', 'aside', 'form', 'iframe',
  'svg', 'button', 'select', 'option', 'input', 'template', 'figcaption', 'video', 'audio',
]);

const SKIP_ATTR = /(^|[\s_-])(ad|ads|advert|advertisement|adslot|banner|promo|promoBar|newsletter|subscribe|subscription|paywall|social|share|sharing|related|recommend|comment|comments|breadcrumb|tags?|toolbar|menu|navbar|footer|sidebar|most-?read|trending|widget|popup|modal|outbrain|taboola|cookie|consent|skip-link|visually-hidden|sr-only|nav)([\s_-]|$)/i;

const BOILERPLATE = /^(اقرأ\s|اقرأ أيضا|اقرأ أيضاً|اقرأ المزيد|تابعنا|اشترك|إشترك|شاهد أيضا|شاهد أيضاً|الأكثر قراءة|الأكثر تداولاً|مواضيع ذات صلة|أخبار ذات صلة|شارك|تعليقات|إعلان|إعلانات|المصدر\s*:|جميع الحقوق|©|ads?\b|advertisement|share this|read more|related|subscribe|sign up|cookie)/i;

const JUNK_IMG = /(logo|icon|avatar|sprite|emoji|pixel|spacer|placeholder|default_img|blank|1x1|badge|button|banner-?ad|arrow|bread|graphic|share|social|sprite|footer|header|topbar|\/static\/|\/ads?\/|ad\.(png|jpe?g|gif)|advert|rss|youtube|facebook|twitter|instagram|whatsapp|apple|google-?play)/i;
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

const JUNK_HOST = /(google-analytics|googletagmanager|doubleclick|facebook\.com\/tr|scorecardresearch|quantserve|adservice)/i;

function decodeEntities(s) {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

const UI_PHRASES = /(Post to Facebook|Post to X|Post to Twitter|Tweet|بريد إلكتروني|تم نسخ الرابط|نسخ الرابط|شارك على|شارك عبر|طباعة|Copy link|WhatsApp|Telegram|LinkedIn)/gi;

function tidy(s) {
  return decodeEntities(String(s || ''))
    .replace(/[\u200b\u200e\u200f\u202a-\u202e\ufeff]/g, '')
    .replace(UI_PHRASES, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function absolutize(src, base) {
  if (!src) return '';
  const raw = decodeEntities(src).trim();
  if (!raw || raw.startsWith('data:')) return '';
  try {
    return new URL(raw, base).toString().replace(/^http:\/\//i, 'https://');
  } catch (e) {
    return '';
  }
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? (m[2] ?? m[3] ?? m[4] ?? '') : '';
}

/** Ordered block extraction from raw HTML, with container-level skipping. */
export function blocksFromHtml(html, baseUrl) {
  const blocks = [];
  const stack = []; // { tag, skip }
  let buf = '';
  let mode = ''; // 'p' | 'h'
  let skipping = 0;

  const pushText = () => {
    const text = tidy(buf);
    buf = '';
    if (!text) return;
    if (mode === 'h') {
      if (text.length >= 3 && text.length <= 140 && !BOILERPLATE.test(text)) blocks.push({ t: 'h', text });
      return;
    }
    if (text.length < 45) return;
    if (BOILERPLATE.test(text)) return;
    if (/[<>{}]|data-uri|function\s*\(|window\.|var\s/.test(text)) return;
    // Link farms and section menus arrive as one long run with no sentence end.
    if (text.length > 200 && !/[.؟!]/.test(text)) return;
    // Headline teaser lists: several question marks or ellipses in one block.
    if ((text.match(/[؟]/g) || []).length >= 2 || (text.match(/\.\./g) || []).length >= 2) return;
    const last = blocks[blocks.length - 1];
    if (last && last.t === 'p' && last.text === text) return;
    blocks.push({ t: 'p', text });
  };

  html = String(html || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    .replace(/<!doctype[^>]*>/gi, '');

  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9:_-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let last = 0;
  let skipSince = 0;
  let m;
  while ((m = re.exec(html))) {
    const between = html.slice(last, m.index);
    if (between && !skipping && mode && buf.length < 12000) {
      buf += between;
    }
    last = re.lastIndex;
    if (skipping > 0 && !skipSince) skipSince = m.index;
    if (skipping > 0 && skipSince && m.index - skipSince > 5000) {
      skipping = 0;
      skipSince = 0;
      for (const node of stack) node.skip = false;
    }
    if (skipping === 0) skipSince = 0;

    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrs = m[3] || '';

    if (closing) {
      const idx = stack.map((s) => s.tag).lastIndexOf(tag);
      if (idx !== -1) {
        for (let i = stack.length - 1; i >= idx; i--) {
          const node = stack.pop();
          if (node.skip) skipping = Math.max(0, skipping - 1);
          if (node.opensText) pushText();
        }
      }
      if (tag === 'p' || tag === 'h1' || tag === 'h2' || tag === 'h3') mode = '';
      continue;
    }

    const selfClosing = VOID_TAGS.has(tag) || /\/\s*$/.test(attrs);
    const cls = `${attr(m[0], 'class')} ${attr(m[0], 'id')}`;
    const skip = SKIP_TAGS.has(tag) || SKIP_ATTR.test(cls) || attr(m[0], 'aria-hidden') === 'true';

    if (tag === 'br') {
      if (!skipping && (mode === 'p' || mode === 'h')) buf += ' ';
      continue;
    }

    if (tag === 'img') {
      if (!skipping) {
        const src = absolutize(
          attr(m[0], 'src') || attr(m[0], 'data-src') || attr(m[0], 'data-original') || attr(m[0], 'data-lazy-src'),
          baseUrl,
        );
        const w = Number(attr(m[0], 'width') || 0);
        const h = Number(attr(m[0], 'height') || 0);
        const bad =
          !src || JUNK_HOST.test(src) || JUNK_IMG.test(src) || JUNK_IMG.test(cls) ||
          (w && w < 200) || (h && h < 120) || !/\.(jpe?g|png|webp)(\?|$)/i.test(src);
        if (!bad) {
          const bare = src.split('?')[0];
          const dup = blocks.some((b) => b.t === 'img' && b.src.split('?')[0] === bare);
          if (!dup) blocks.push({ t: 'img', src });
        }
      }
      continue;
    }

    if (tag.includes('-')) continue; // custom element: consume, stay transparent

    const opensText = tag === 'p' || tag === 'h2' || tag === 'h3';
    if (!selfClosing) stack.push({ tag, skip, opensText });
    if (skip) skipping += 1;
    if (opensText && !skipping) {
      mode = tag === 'p' ? 'p' : 'h';
      buf = '';
    }
  }
  pushText();
  return blocks;
}

const NAV_WORDS = ['الرئيسية', 'الأكثر قراءة', 'آخر الأخبار', 'برامجنا', 'إنفوغرافيك', 'اشترك', 'إشترك', 'تسجيل الدخول', 'سياسة الخصوصية', 'شروط الخدمة', 'خيارات الإعلانات', 'للإعلان', 'جميع الحقوق', 'اتصل بنا', 'من نحن', 'الأقسام', 'Cable News Network', 'cookie'];

function looksLikeChrome(text) {
  let hits = 0;
  for (const w of NAV_WORDS) if (text.includes(w)) hits += 1;
  if (hits >= 3) return true;
  if (hits >= 2 && text.length > 300) return true;
  if (/©|جميع الحقوق|All Rights Reserved/i.test(text)) return true;
  return false;
}

/**
 * Fallback for pages whose containers defeat the strict walker: scan every
 * paragraph in the document and keep the ones that read like article text.
 */
function looseBlocks(html, baseUrl) {
  const clean = String(html || '').replace(/<!--[\s\S]*?-->/g, '');
  const paras = [];
  const re = /<p[^>]*>([\s\S]{40,6000}?)<\/p>/gi;
  let m;
  while ((m = re.exec(clean))) {
    const text = tidy(m[1].replace(/<[^>]*>/g, ' '));
    if (text.length < 60) continue;
    if (BOILERPLATE.test(text)) continue;
    if (/[<>{}]|data-uri|function\s*\(|window\.|var\s/.test(text)) continue;
    if (looksLikeChrome(text)) continue;
    if (paras.some((b) => b.text === text)) continue;
    paras.push({ t: 'p', text, at: m.index });
    if (textLength(paras) > 18000) break;
  }
  if (textLength(paras) < 400) return [];

  // Keep only images that sit inside the run of paragraphs we kept, so tag bars,
  // related-story thumbnails and page furniture never reach the article body.
  const from = paras[0].at;
  const to = paras[paras.length - 1].at;
  const imgs = [];
  const imgRe = /<img[^>]+(?:src|data-src|data-original|data-lazy-src)=["']([^"']+)["'][^>]*>/gi;
  let im;
  while ((im = imgRe.exec(clean)) && imgs.length < 3) {
    if (im.index < from || im.index > to) continue;
    const src = absolutize(im[1], baseUrl);
    if (!src || JUNK_HOST.test(src) || JUNK_IMG.test(src) || !/\.(jpe?g|png|webp)(\?|$)/i.test(src)) continue;
    if (imgs.some((x) => x.src.split('?')[0] === src.split('?')[0])) continue;
    imgs.push({ t: 'img', src, at: im.index });
  }

  return [...imgs, ...paras]
    .sort((a, b) => a.at - b.at)
    .map(({ at, ...rest }) => rest);
}

// Sub-headings only count when they sit inside the run of paragraphs; headings
// that come before or after the body are section menus and teaser lists.
function trimHeadings(blocks) {
  const firstP = blocks.findIndex((b) => b.t === 'p');
  let lastP = -1;
  for (let i = blocks.length - 1; i >= 0; i--) {
    if (blocks[i].t === 'p') {
      lastP = i;
      break;
    }
  }
  if (firstP === -1) return [];
  return blocks.filter((b, i) => {
    if (b.t === 'p' || b.t === 'img') return true;
    return i > firstP && i < lastP;
  });
}

function textLength(blocks) {
  return blocks.reduce((n, b) => n + (b.t === 'p' ? b.text.length : 0), 0);
}

function splitLongParagraph(text, size = 520) {
  const out = [];
  let rest = text;
  while (rest.length > size) {
    const cut = rest.slice(0, size);
    const at = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('؟ '), cut.lastIndexOf('! '));
    if (at < size * 0.4) {
      const sp = cut.lastIndexOf(' ');
      out.push(rest.slice(0, sp > 0 ? sp : size).trim());
      rest = rest.slice(sp > 0 ? sp : size).trim();
    } else {
      out.push(rest.slice(0, at + 1).trim());
      rest = rest.slice(at + 1).trim();
    }
  }
  if (rest) out.push(rest);
  return out.filter(Boolean);
}

function fromJsonLd(html, baseUrl) {
  const out = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    let data;
    try {
      data = JSON.parse(m[1].trim());
    } catch (e) {
      continue;
    }
    const queue = Array.isArray(data) ? [...data] : [data];
    while (queue.length) {
      const node = queue.shift();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node['@graph'])) queue.push(...node['@graph']);
      const type = String(node['@type'] || '');
      if (/Article|BlogPosting|Reportage/i.test(type) && typeof node.articleBody === 'string') {
        const body = tidy(node.articleBody);
        if (body.length > 600) {
          for (const para of body.split(/\n+/)) {
            const clean = tidy(para);
            if (clean.length >= 45) for (const piece of splitLongParagraph(clean)) out.push({ t: 'p', text: piece });
          }
          const img = Array.isArray(node.image) ? node.image[0] : node.image;
          const src = absolutize(typeof img === 'string' ? img : img && img.url, baseUrl);
          if (src && !JUNK_IMG.test(src)) out.unshift({ t: 'img', src });
          if (out.length) return out;
        }
      }
      for (const v of Object.values(node)) if (v && typeof v === 'object') queue.push(v);
    }
  }
  return out;
}

/**
 * Fetch and clean one article.
 * @returns {{ok:boolean, reason?:string, title?:string, byline?:string,
 *            blocks?:Array<{t:string,text?:string,src?:string}>, chars?:number}}
 */
function stripByline(blocks, source) {
  if (!source) return blocks;
  const first = blocks.find((b) => b.t === 'p');
  if (!first) return blocks;
  const esc = source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^${esc}\\s*[-–—:]\\s*[^,،]{0,30}\\s+`);
  first.text = first.text.replace(re, '').trim();
  return blocks;
}

export async function extractArticle(url, { timeoutMs = 11000, source = '' } = {}) {
  let html;
  try {
    const res = await fetchText(url, { timeoutMs, maxBytes: 4_500_000 });
    html = res.text;
  } catch (err) {
    return { ok: false, reason: err && err.status ? `http_${err.status}` : 'unreachable' };
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]{0,300}?)<\/title>/i);
  const bylineMatch = html.match(/<meta[^>]+name=["']author["'][^>]+content=["']([^"']{2,80})["']/i);

  const strict = trimHeadings(blocksFromHtml(html, url));
  const ld = fromJsonLd(html, url);
  const loose = textLength(strict) < 600 ? looseBlocks(html, url) : [];

  // Prefer the publisher's own structured body (no navigation, no share bars),
  // then the container walk, then the loose paragraph scan.
  let blocks;
  const ldLen = textLength(ld);
  if (ldLen >= 800 && ldLen >= textLength(strict) * 0.9) {
    blocks = [...ld];
  } else if (textLength(strict) >= 600) {
    blocks = strict;
  } else if (textLength(loose) >= 400) {
    blocks = loose;
  } else {
    blocks = [strict, ld, loose].sort((a, b) => textLength(b) - textLength(a))[0] || [];
  }
  let chars = textLength(blocks);

  const paraCount = blocks.filter((b) => b.t === 'p').length;
  if (chars < 600 && !(chars >= 400 && paraCount >= 2)) {
    const paywalled = /(اشترك الآن|للاشتراك|اشترك للوصول|subscribe to (continue|read)|paywall|sign in to continue)/i.test(html);
    return { ok: false, reason: paywalled ? 'paywalled' : 'too_short', chars };
  }

  // Cap: keep the body readable, drop trailing junk and runaway galleries.
  const capped = [];
  let imgs = 0;
  for (const b of blocks) {
    if (b.t === 'img') {
      if (imgs >= 8) continue;
      imgs += 1;
    }
    capped.push(b);
    if (textLength(capped) > 20000) break;
  }

  blocks = stripByline(capped, source);

  return {
    ok: true,
    title: titleMatch ? tidy(titleMatch[1]).slice(0, 160) : '',
    byline: bylineMatch ? tidy(bylineMatch[1]) : '',
    blocks: capped,
    chars: textLength(capped),
  };
}
