/**
 * Shared HTTP helper for the akhbarona news engine.
 * One place for user-agent, timeout and size handling so the feed reader and
 * the article extractor behave the same way (and can be reused by other projects).
 */

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';

export async function fetchText(url, { timeoutMs = 9000, accept, maxBytes = 6_000_000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'user-agent': UA,
        accept: accept || 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'ar,en;q=0.8',
      },
    });
    const status = res.status;
    if (!res.ok) {
      const err = new Error(`HTTP ${status} for ${url}`);
      err.status = status;
      throw err;
    }
    const type = res.headers.get('content-type') || '';
    const text = await res.text();
    return { text: text.length > maxBytes ? text.slice(0, maxBytes) : text, status, type };
  } finally {
    clearTimeout(timer);
  }
}
