// Turns the Markdown notes in content/ into static pages in dist/.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import matter from "gray-matter";
import MarkdownIt from "markdown-it";

const SITE = "Tobi Ogunsina";
const NAV = [
  ["Home", "/"],
  ["Blog", "/blog/"],
  ["About", "/about/"],
];

const slugify = (s) =>
  s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");

const md = new MarkdownIt({ html: true, linkify: true, typographer: true });
const esc = md.utils.escapeHtml;

// Obsidian's %%comments%% are private, so drop them everywhere except in code.
const stripComments = (s) =>
  s.replace(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)|%%[\s\S]*?%%/g, (_, code) => code ?? "");

// Finds what a link points to: a path from the note, a path from the vault
// root, or (as Obsidian does) just a file name anywhere in the vault.
function resolve(env, target) {
  const { note, files } = env;
  const names = [target, `${target}.md`].map((n) => n.toLowerCase());
  const dir = path.posix.dirname(note.file);
  const find = (test) => files.find((f) => names.some((n) => test(f.file.toLowerCase(), n)));
  return (
    find((f, n) => f === path.posix.join(dir, n).toLowerCase()) ??
    find((f, n) => f === path.posix.normalize(n)) ??
    find((f, n) => path.posix.basename(f) === n)
  );
}

function linkTo(env, target, hash) {
  const fragment = hash ? `#${slugify(hash)}` : "";
  if (!target) return fragment;
  const found = resolve(env, target);
  if (!found) {
    console.warn(`warning: ${env.note.file}: "${target}" is missing or still a draft`);
    return null;
  }
  if (found !== env.note) found.backlinks?.add(env.note);
  return found.url + fragment;
}

// [[note]], [[note#heading|label]] and ![[image.png]]
md.inline.ruler.before("link", "wikilink", (state, silent) => {
  const m = /^(!?)\[\[([^\[\]\n]+)\]\]/.exec(state.src.slice(state.pos));
  if (!m) return false;
  if (!silent) {
    const [ref, label] = m[2].split("|").map((s) => s.trim());
    const [target, hash] = ref.split("#");
    const url = linkTo(state.env, target, hash);
    const isImage = m[1] && /\.(png|jpe?g|gif|svg|webp|avif)$/i.test(target);
    if (url && isImage) {
      // In an Obsidian embed, a numeric label is a width.
      const width = /^\d+/.exec(label ?? "")?.[0];
      const alt = width ? "" : (label ?? "");
      state.push("html_inline", "", 0).content =
        `<img src="${esc(url)}" alt="${esc(alt)}"${width ? ` width="${width}"` : ""}>`;
    } else {
      if (url) state.push("link_open", "a", 1).attrs = [["href", url]];
      state.push("text", "", 0).content = label || ref.replace(/^#/, "");
      if (url) state.push("link_close", "a", -1);
    }
  }
  state.pos += m[0].length;
  return true;
});

// Ordinary relative links and images, plus an id on every heading.
md.core.ruler.push("links_and_ids", (state) => {
  const seen = {};
  state.tokens.forEach((token, i) => {
    if (token.type === "heading_open") {
      const text = state.tokens[i + 1].children
        .filter((t) => t.type === "text" || t.type === "code_inline")
        .map((t) => t.content)
        .join("");
      const id = slugify(text);
      const n = (seen[id] = (seen[id] ?? -1) + 1);
      token.attrSet("id", n ? `${id}-${n}` : id);
    }
    for (const child of token.children ?? []) {
      const attr = { link_open: "href", image: "src" }[child.type];
      const value = attr && child.attrGet(attr);
      if (!value || /^([a-z][a-z\d+.-]*:|\/|#)/i.test(value)) continue;
      const [target, hash] = decodeURIComponent(value).split("#");
      child.attrSet(attr, linkTo(state.env, target, hash) ?? value);
    }
  });
});

function readDate(data, file) {
  const date = new Date(data.date ?? NaN);
  if (isNaN(date)) throw new Error(`${file}: posts need a date, e.g. "date: 2027-01-31"`);
  return date.toISOString().slice(0, 10);
}

function readContent(drafts) {
  return fs
    .readdirSync("content", { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative("content", path.join(e.parentPath, e.name)).split(path.sep).join("/"))
    .filter((file) => !file.split("/").some((part) => /^[._]/.test(part)))
    .sort()
    .map((file) => {
      if (!file.endsWith(".md")) return { file, url: encodeURI(`/${file}`) };
      const { data, content } = matter(fs.readFileSync(`content/${file}`, "utf8"));
      if (data.draft && !drafts) return null;
      const slug = file.slice(0, -3).split("/").map(slugify).join("/");
      return {
        file,
        url: slug === "index" ? "/" : `/${slug}/`,
        title: String(data.title || path.posix.basename(file, ".md")),
        description: data.description ?? "",
        draft: Boolean(data.draft),
        date: file.startsWith("blog/") ? readDate(data, file) : null,
        body: stripComments(content),
        backlinks: new Set(),
      };
    })
    .filter(Boolean);
}

function postList(notes) {
  const posts = notes.filter((n) => n.date).sort((a, b) => b.date.localeCompare(a.date));
  if (!posts.length) return "<p>Nothing published yet.</p>";
  const items = posts.map(
    (p) =>
      `<li><time>${p.date}</time> <a href="${p.url}">${esc(p.title)}</a>${p.draft ? " (draft)" : ""}</li>`,
  );
  return `<ul class="posts">\n${items.join("\n")}\n</ul>`;
}

function page(note, html) {
  const title = note.url === "/" ? SITE : `${note.title} · ${SITE}`;
  const nav = NAV.map(
    ([label, url]) => `<a href="${url}"${url === note.url ? ' aria-current="page"' : ""}>${label}</a>`,
  );
  const backlinks = [...note.backlinks].map((n) => `<li><a href="${n.url}">${esc(n.title)}</a></li>`);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${note.description ? `<meta name="description" content="${esc(note.description)}">\n` : ""}<link rel="icon" href="/favicon.svg">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<nav aria-label="Main">
${nav.join("\n")}
</nav>
<main>
<h1>${esc(note.title)}</h1>
${note.date ? `<p><time>${note.date}</time>${note.draft ? " (draft)" : ""}</p>\n` : ""}${html}
</main>
${
  note.date && backlinks.length
    ? `<aside class="backlinks">\n<h2>Linked from</h2>\n<ul>\n${backlinks.join("\n")}\n</ul>\n</aside>\n`
    : ""
}</body>
</html>
`;
}

export function build({ drafts = false } = {}) {
  const files = readContent(drafts);
  const notes = files.filter((f) => f.backlinks);
  // Render everything before writing, so that every backlink is known.
  const bodies = notes.map((note) =>
    md.render(note.body, { note, files }).replace("<p>{{posts}}</p>", () => postList(notes)),
  );

  fs.rmSync("dist", { recursive: true, force: true });
  fs.cpSync("public", "dist", { recursive: true });
  for (const f of files) {
    if (!f.backlinks) fs.cpSync(`content/${f.file}`, `dist/${f.file}`);
  }
  notes.forEach((note, i) => {
    fs.mkdirSync(`dist${note.url}`, { recursive: true });
    fs.writeFileSync(`dist${note.url}index.html`, page(note, bodies[i]));
  });
  return notes.length;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`Built ${build()} pages in dist/`);
}
