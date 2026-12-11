// Builds the static news payload: feeds + cleaned article bodies -> docs/data/news.json
// Runs in GitHub Actions every 30 minutes. No dependencies, Node 20+.
import { writeFile, mkdir } from 'node:fs/promises';
import { buildPayload } from '../lib/feeds.js';
import { extractArticle } from '../lib/extract.js';

// How many stories per section carry a full body. Everything else keeps its
// summary and says so on the article page.
const BODIES_PER_SECTION = 6;
const CONCURRENCY = 6;

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      out[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return out;
}

const payload = await buildPayload();

const targets = [];
for (const section of payload.sections) {
  for (const item of section.items.slice(0, BODIES_PER_SECTION)) {
    targets.push({ id: item.id, u: item.u, s: item.s });
  }
}

const started = Date.now();
const bodies = {};
let ok = 0;
let bytes = 0;

await mapLimit(targets, CONCURRENCY, async (item) => {
  try {
    const result = await extractArticle(item.u, { source: item.s });
    if (!result.ok || !result.blocks || !result.blocks.length) return;
    // Keep the payload small: at most two inline images per story.
    let imgs = 0;
    const blocks = result.blocks.filter((b) => {
      if (b.t !== 'img') return true;
      imgs += 1;
      return imgs <= 2;
    });
    const chars = blocks.reduce((n, b) => n + (b.t === 'p' ? b.text.length : 0), 0);
    if (chars < 400) return;
    bodies[item.id] = { blocks, chars };
    ok += 1;
    bytes += chars;
  } catch (e) {
    /* a failed body just falls back to the summary */
  }
});

payload.bodies = bodies;
payload.bodiesMeta = { requested: targets.length, filled: ok, chars: bytes };

await mkdir(new URL('../docs/data/', import.meta.url), { recursive: true });
const json = JSON.stringify(payload);
await writeFile(new URL('../docs/data/news.json', import.meta.url), json);

console.log(
  `news.json: ${payload.total} items · ` +
    payload.sections.map((s) => `${s.name}:${s.items.length}`).join(' · ') +
    ` · bodies ${ok}/${targets.length} (${Math.round(bytes / 1000)}k chars) · ` +
    `${Math.round(json.length / 1024)} KB · ${Date.now() - started}ms`,
);
