# t2oguns.github.io

My personal site: Markdown notes in `content/`, turned into plain HTML by `build.js`. No client-side JavaScript.

## Writing a post

Add a Markdown file to `content/blog/`. The file name becomes the address, so `content/blog/my-post.md` is published at `/blog/my-post/`.

```md
---
title: My post
date: 2027-01-31
description: One sentence for search results and link previews.
draft: true
---

Write here. Start headings at `##`; the title is already the `#`.
```

Delete `draft: true` to publish. Drafts are left off the site, but **this repository is public, so anything you push can be read on GitHub**.

## Using Obsidian

Open the `content/` folder as a vault. These work on the site too:

- `[[note]]`, `[[note|label]]` and `[[note#heading]]` links. Posts list the pages that link to them.
- `![[image.png]]`, with the image anywhere in `content/`. Add alt text with `![[image.png|alt text]]`.
- `%%comments%%`, which are removed.

Callouts, note embeds, math, and plugins are not supported.

For new posts, turn on the core Templates plugin and set its folder to `_templates`. Files and folders starting with `_` or `.` are never published.

## Preview and deploy

```sh
npm ci
npm run dev
```

The preview is at http://localhost:4000 and includes drafts. Refresh to see edits. `npm run build` writes the published version to `dist/`.

Pushing to `main` deploys through GitHub Actions.

## Everything else

- `content/index.md`, `content/about.md`: the other pages
- `content/blog.md`: the blog page; `{{posts}}` is replaced by the list of posts
- `public/`: résumé, favicon, and `style.css`
