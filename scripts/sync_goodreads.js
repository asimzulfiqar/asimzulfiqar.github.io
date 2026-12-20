#!/usr/bin/env node
/**
 * Syncs "Currently Reading" and "Recently Read" books from Goodreads RSS
 * into _pages/bookshelf.md while preserving the curated Favorite Reads section.
 *
 * Requires:
 *   GOODREADS_RSS_KEY  (from the RSS icon at the bottom of your Goodreads "My Books" page)
 * Optional:
 *   GOODREADS_USER_ID  (defaults to 47764030)
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const BOOKSHELF_PATH = path.join(ROOT, "_pages", "bookshelf.md");
const USER_ID = process.env.GOODREADS_USER_ID || "47764030";
const RSS_KEY = (process.env.GOODREADS_RSS_KEY || "").trim();

if (!RSS_KEY) {
  console.log("GOODREADS_RSS_KEY is not set; skipping Goodreads sync.");
  process.exit(0);
}

function decodeXml(str) {
  if (!str) return "";
  return str
    .replace(/^<!\[CDATA\[/, "")
    .replace(/\]\]>$/, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function extractTag(block, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(re);
  return m ? decodeXml(m[1]) : "";
}

async function fetchShelf(shelf) {
  const url = `https://www.goodreads.com/review/list_rss/${encodeURIComponent(USER_ID)}?key=${encodeURIComponent(RSS_KEY)}&shelf=${encodeURIComponent(shelf)}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "asimzulfiqar-portfolio-goodreads-sync/1.0" },
  });
  if (!res.ok) {
    throw new Error(`Goodreads RSS (${shelf}) returned HTTP ${res.status}`);
  }
  const xml = await res.text();
  const items = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
  for (const match of itemMatches) {
    const block = match[1];
    const title = extractTag(block, "title");
    const author = extractTag(block, "author_name");
    const bookId = extractTag(block, "book_id");
    const rating = parseInt(extractTag(block, "user_rating") || "0", 10);
    const link = bookId ? `https://www.goodreads.com/book/show/${bookId}` : extractTag(block, "link");
    if (title) {
      items.push({ title, author, rating, link });
    }
  }
  return items;
}

function replaceBlock(content, marker, replacement) {
  const start = `<!-- GOODREADS:${marker}:START -->`;
  const end = `<!-- GOODREADS:${marker}:END -->`;
  const startIdx = content.indexOf(start);
  const endIdx = content.indexOf(end);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Missing markers for ${marker} in ${BOOKSHELF_PATH}`);
  }
  return content.slice(0, startIdx + start.length) + "\n" + replacement + "\n" + content.slice(endIdx);
}

function formatBookLine(b, includeRating) {
  const titlePart = b.link ? `[**${b.title}**](${b.link})` : `**${b.title}**`;
  const authorPart = b.author ? ` — *${b.author}*` : "";
  const ratingPart = includeRating && b.rating > 0 ? ` (${"★".repeat(b.rating)})` : "";
  return `- ${titlePart}${authorPart}${ratingPart}`;
}

async function main() {
  const [currentlyReading, recentlyRead] = await Promise.all([
    fetchShelf("currently-reading"),
    fetchShelf("read"),
  ]);

  let md = fs.readFileSync(BOOKSHELF_PATH, "utf8");

  if (currentlyReading.length > 0) {
    const lines = currentlyReading.map((b) => formatBookLine(b, false)).join("\n");
    md = replaceBlock(md, "CURRENTLY_READING", lines);
  }

  if (recentlyRead.length > 0) {
    const recentLines = [
      "## Recently Finished",
      "",
      ...recentlyRead.slice(0, 8).map((b) => formatBookLine(b, true)),
      "",
      "---",
      "",
    ].join("\n");
    md = replaceBlock(md, "RECENTLY_READ", recentLines);
  }

  fs.writeFileSync(BOOKSHELF_PATH, md, "utf8");
  console.log(
    `Synced ${currentlyReading.length} currently-reading and ${Math.min(recentlyRead.length, 8)} recently-read books to ${BOOKSHELF_PATH}`
  );
}

main().catch((err) => {
  console.error("Goodreads sync failed:", err.message);
  process.exit(1);
});
