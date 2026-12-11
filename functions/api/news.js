// Live news payload for the Cloudflare deployment.
//
// The build publishes a fresh data/news.json every 30 minutes to GitHub Pages,
// so this endpoint serves that copy (edge-cached) and falls back to the snapshot
// that shipped with this deployment. No parsing here: it stays far inside the
// Workers CPU budget, and the client still gets a single JSON contract.
const REMOTE = 'https://ahmedsameh1600.github.io/akhbarona/data/news.json';

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'public, max-age=120, s-maxage=300, stale-while-revalidate=900',
  'access-control-allow-origin': '*',
};

export async function onRequestGet({ request }) {
  try {
    const remote = await fetch(REMOTE, { cf: { cacheTtl: 240, cacheEverything: true } });
    if (remote.ok) {
      const text = await remote.text();
      if (text.length > 1000) return new Response(text, { status: 200, headers: { ...HEADERS, 'x-akhbarona': 'remote' } });
    }
  } catch (err) {
    /* fall through to the local snapshot */
  }

  try {
    const asset = await fetch(new URL('/data/news.json', request.url), { cf: { cacheTtl: 300 } });
    if (asset.ok) {
      return new Response(asset.body, { status: 200, headers: { ...HEADERS, 'x-akhbarona': 'snapshot' } });
    }
  } catch (err) {
    /* nothing left to serve */
  }

  return new Response(JSON.stringify({ error: 'news_unavailable' }), {
    status: 502,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
