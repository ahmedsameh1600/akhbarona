import { extractArticle } from '../../lib/extract.js';

// Full body for any story the site links to, cleaned the same way the build
// does it. Only the publishers this site aggregates are allowed through.
const HOSTS = {
  'youm7.com': 'اليوم السابع',
  'www.youm7.com': 'اليوم السابع',
  'skynewsarabia.com': 'سكاي نيوز عربية',
  'www.skynewsarabia.com': 'سكاي نيوز عربية',
  'bbc.com': 'BBC عربي',
  'www.bbc.com': 'BBC عربي',
  'bbc.co.uk': 'BBC عربي',
  'arabic.cnn.com': 'CNN بالعربية',
  'cnn.com': 'CNN بالعربية',
  'www.cnn.com': 'CNN بالعربية',
};

const memo = new Map();
const MEMO_MS = 60 * 60 * 1000;

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400',
      ...extra,
    },
  });
}

export async function onRequestGet({ request }) {
  let target;
  try {
    target = new URL(new URL(request.url).searchParams.get('u') || '');
  } catch (e) {
    return json({ ok: false, reason: 'bad_url' }, 400);
  }
  if (target.protocol !== 'https:' || !HOSTS[target.hostname]) {
    return json({ ok: false, reason: 'host_not_allowed' }, 403);
  }

  const key = target.toString();
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < MEMO_MS) return json(hit.body, 200, { 'x-akhbarona': 'memo' });

  const result = await extractArticle(key, { source: HOSTS[target.hostname] });
  const body = { ...result, url: key };
  if (result.ok) {
    memo.set(key, { at: Date.now(), body });
    if (memo.size > 300) memo.delete(memo.keys().next().value);
  }
  return json(body, 200, { 'x-akhbarona': 'fresh' });
}
