# اخبارنا — static build for GitHub Pages

Nothing in this archive needs a server, a database or a credential. The build reads
public RSS feeds and public article pages, and writes one JSON file the site renders.

## What is here

```
site/
  docs/                     the served folder (GitHub Pages → /docs)
    index.html              home: lead + tier + 7 section rails + عاجل ticker + sidebar
    section.html            section listing and search  (section.html?c=sport · ?q=الأهلي)
    article.html            article page                (article.html?i=<story id>)
    assets/style.css
    assets/app.js
    assets/favicon.svg
    data/news.json          headlines + cleaned article bodies (the only generated file)
    .nojekyll
  lib/http.js               one fetch helper (user agent, timeout, size cap)
  lib/feeds.js              16 RSS feeds → normalised, deduped, sectioned items
  lib/extract.js            article fetch + cleaning (paragraphs, sub-headings, inline images)
  scripts/build.mjs         rebuilds docs/data/news.json
  scripts/pages.mjs         regenerates the three HTML pages from the shared shell
  scripts/preview.mjs       local preview: node scripts/preview.mjs → http://localhost:8099
  .github/workflows/refresh.yml
```

All page paths are relative, so the site works at `https://ahmedsameh1600.github.io/akhbarona/`
and at any other subpath.

## Repo and Pages setup (for the GitHub agent)

1. Create a **public** repo `akhbarona` under `ahmedsameh1600` (Pages from a private repo needs a paid plan).
2. Push the **contents of `site/`** to `main` — `.github/`, `docs/`, `lib/`, `scripts/`, `DEPLOY.md`.
   The token that pushes must carry the `workflow` scope, because the commit adds
   `.github/workflows/refresh.yml`; without it GitHub rejects the push.
3. Repo → Settings → Pages → Source: **Deploy from a branch**, Branch: `main`, Folder: **`/docs`**, Save.
4. Repo → Settings → Actions → General → Workflow permissions: **Read and write permissions**
   (the refresh job commits news.json back to main; with the default read-only setting the push fails).
5. Actions → **refresh news** → *Run workflow* once, or wait for the next `:00` / `:30` cron.

Live address: `https://ahmedsameh1600.github.io/akhbarona/`

## Refresh cycle

- Cron `*/30 * * * *`. The job runs `node scripts/build.mjs`, commits only when
  `docs/data/news.json` actually changed, and the push redeploys Pages.
- Scheduled runs can start a few minutes late; GitHub pauses schedules on repos with no
  activity for 60 days, but this job commits, so it keeps itself alive.
- History is squashed to a single commit automatically once it passes 200 commits,
  so the repo stays small.
- Locally: `node scripts/build.mjs` (Node 20+, no `npm install`, needs internet).

## What the payload carries, and its size

`docs/data/news.json` ≈ 270 KB: 381 headlines (16 per section) plus **full cleaned bodies for the
newest 6 stories in each of the 7 sections** — 42 bodies, about 87k characters, at most 2 inline
images each, and at most 8k characters of text per story.

Every other story keeps its feed summary; its article page shows the summary plus one line saying
the full text is not available. That keeps one refresh small enough to commit every 30 minutes.

## Rules baked into the cleaning

- Text is reduced to plain paragraphs, sub-headings and image URLs — no scripts, ads, share bars,
  navigation, teaser lists or related-story blocks.
- The publisher's own structured body (JSON-LD `articleBody`) wins when it is at least as long as the
  cleaned HTML, which is what makes اليوم السابع pages clean.
- Paywalled, blocked or too-short pages return "not available" and the page falls back to the summary.
- Every article page keeps a small source credit under the headline and the original link in a
  footnote line, so attribution travels with the text.

## Editing the site

- Layout, styles: `docs/assets/style.css`, `docs/assets/app.js`.
- The shared header/nav/footer lives in `scripts/pages.mjs`; change it there and run
  `node scripts/pages.mjs` to regenerate the three pages.
- Sections and feeds: `lib/feeds.js` (`FEEDS`, `SECTIONS`).
- How many stories carry a full body: `BODIES_PER_SECTION` in `scripts/build.mjs`.
