// Local preview, drafts included. Rebuilds each time a page is loaded.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { build } from "./build.js";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
};
const port = process.env.PORT || 4000;

http
  .createServer((req, res) => {
    try {
      let file = path.posix.normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (file.endsWith("/")) {
        build({ drafts: true });
        file += "index.html";
      }
      const body = fs.readFileSync(`dist${file}`);
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "" }).end(body);
    } catch (err) {
      const missing = err.code === "ENOENT" || err.code === "EISDIR";
      if (!missing) console.error(err.message);
      res.writeHead(missing ? 404 : 500, { "Content-Type": "text/plain" });
      res.end(missing ? "Not found" : err.message);
    }
  })
  .listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
