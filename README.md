# ikbuilds.dev

Personal site of **Ik Egharevba** — Java, AWS and Kubernetes. Built with [Astro](https://astro.build).

## Run it locally

Requires Node.js 22.12+.

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # production build into ./dist
npm run preview  # serve the production build
```

## Where things live

| What | Where |
| --- | --- |
| Name, tagline, social links, projects, talks | `src/data/site.ts` |
| Blog posts (Markdown / MDX) | `src/content/blog/` |
| Pages | `src/pages/` |
| Colours, fonts, light/dark theme | `src/styles/global.css` |
| Header, footer, theme toggle, cards | `src/components/` |

## Writing a post

Create `src/content/blog/my-post.md` (or `.mdx` to use components):

```md
---
title: 'My post title'
description: 'One-line summary shown on cards and in search results.'
pubDate: 2026-12-15
tags: ['java', 'aws']
draft: false
---

Your content here.
```

- `draft: true` posts show up in `npm run dev` but are left out of the live site.
- The file name becomes the URL: `my-post.md` → `ikbuilds.dev/blog/my-post/`.

### Embedding a YouTube video

Use an `.mdx` file:

```mdx
import { YouTube } from '@astro-community/astro-embed-youtube';

<YouTube id="VIDEO_ID" title="What the video is about" />
```

It only loads the thumbnail until someone clicks play, so pages stay fast.
To show a talk recording on `/speaking`, add `youtubeId` to that talk in `src/data/site.ts`.

## Newsletter

The subscribe box shows an RSS link until you set `newsletterAction` in `src/data/site.ts`
to your provider's form URL (Buttondown, ConvertKit, Beehiiv, …).

## Deploy (Cloudflare Pages)

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → pick this repo.
2. Framework preset: **Astro** · Build command: `npm run build` · Output directory: `dist`.
3. After the first deploy: **Custom domains** → add `ikbuilds.dev` (and `www.ikbuilds.dev` redirecting to it).

Every push to `main` deploys automatically.
