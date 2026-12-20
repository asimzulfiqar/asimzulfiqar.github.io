#!/usr/bin/env node
/**
 * Generates assets/pdf/zulfiqar_asim_cv.pdf directly from assets/json/resume.json
 * so the web CV (/cv/) and downloadable PDF CV always stay in sync.
 *
 * Usage:
 *   node scripts/generate_cv_pdf.js
 *   npm run build:cv
 */

const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const RESUME_PATH = path.join(ROOT, "assets", "json", "resume.json");
const OUTPUT_PDF = path.join(ROOT, "assets", "pdf", "zulfiqar_asim_cv.pdf");

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(d) {
  if (!d) return "";
  const s = String(d).trim();
  if (/^\d{4}-\d{2}/.test(s)) {
    const [year, month] = s.split("-");
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const mIdx = parseInt(month, 10) - 1;
    if (mIdx >= 0 && mIdx < 12) return `${months[mIdx]} ${year}`;
  }
  return s;
}

function formatRange(start, end) {
  const s = formatDate(start);
  const e = end ? formatDate(end) : "Present";
  if (!s) return e;
  if (s === e) return s;
  return `${s} – ${e}`;
}

function sortByDateDesc(items, key) {
  if (!Array.isArray(items)) return [];
  return [...items].sort((a, b) => String(b[key] || "").localeCompare(String(a[key] || "")));
}

function linkOrText(text, url) {
  const safeText = escapeHtml(text);
  if (url && /^https?:\/\//i.test(url)) {
    return `<a href="${escapeHtml(url)}">${safeText}</a>`;
  }
  return safeText;
}

function renderHtml(resume) {
  const b = resume.basics || {};
  const loc = b.location ? [b.location.city, b.location.region, b.location.countryCode].filter(Boolean).join(", ") : "";

  const contactParts = [];
  if (loc) contactParts.push(`<span>${escapeHtml(loc)}</span>`);
  if (b.email) contactParts.push(`<a href="mailto:${escapeHtml(b.email)}">${escapeHtml(b.email)}</a>`);
  if (b.phone) contactParts.push(`<a href="tel:${escapeHtml(b.phone.replace(/\s+/g, ""))}">${escapeHtml(b.phone)}</a>`);
  if (b.url) contactParts.push(`<a href="${escapeHtml(b.url)}">${escapeHtml(b.url.replace(/^https?:\/\//, ""))}</a>`);
  if (Array.isArray(b.profiles)) {
    for (const p of b.profiles) {
      if (p.url && p.network) {
        contactParts.push(`<a href="${escapeHtml(p.url)}">${escapeHtml(p.network)}</a>`);
      }
    }
  }

  const workItems = sortByDateDesc(resume.work, "startDate")
    .map(
      (w) => `
      <div class="entry">
        <div class="entry-header">
          <div>
            <span class="entry-title">${linkOrText(w.position || "", w.url)}</span>
            <span class="entry-org"> · ${escapeHtml(w.name || "")}</span>
          </div>
          <div class="entry-meta">
            <span class="date">${escapeHtml(formatRange(w.startDate, w.endDate))}</span>
            ${w.location ? `<span class="loc"> | ${escapeHtml(w.location)}</span>` : ""}
          </div>
        </div>
        ${w.summary ? `<p class="entry-summary">${escapeHtml(w.summary)}</p>` : ""}
        ${
          Array.isArray(w.highlights) && w.highlights.length
            ? `<div class="tags">${w.highlights.map((h) => `<span class="tag">${escapeHtml(h)}</span>`).join("")}</div>`
            : ""
        }
      </div>`
    )
    .join("");

  const eduItems = sortByDateDesc(resume.education, "startDate")
    .map(
      (e) => `
      <div class="entry">
        <div class="entry-header">
          <div>
            <span class="entry-title">${linkOrText(e.studyType || "", e.url)}</span>
            <span class="entry-org"> · ${escapeHtml(e.institution || "")}</span>
          </div>
          <div class="entry-meta">
            <span class="date">${escapeHtml(formatRange(e.startDate, e.endDate))}</span>
            ${e.location ? `<span class="loc"> | ${escapeHtml(e.location)}</span>` : ""}
          </div>
        </div>
        <p class="entry-sub">
          ${escapeHtml(e.area || "")}${e.score ? ` — <strong>${escapeHtml(e.score)}</strong>` : ""}
        </p>
        ${
          Array.isArray(e.courses) && e.courses.length
            ? `<p class="entry-courses"><strong>Key Coursework / Focus:</strong> ${escapeHtml(e.courses.slice(0, 8).join(", "))}${e.courses.length > 8 ? ", …" : ""}</p>`
            : ""
        }
      </div>`
    )
    .join("");

  const pubItems = sortByDateDesc(resume.publications, "releaseDate")
    .map(
      (p) => `
      <div class="entry">
        <div class="entry-header">
          <div class="entry-title">${linkOrText(p.name || "", p.url)}</div>
          <div class="entry-meta"><span class="date">${escapeHtml(formatDate(p.releaseDate))}</span></div>
        </div>
        ${p.publisher ? `<p class="entry-sub">${escapeHtml(p.publisher)}</p>` : ""}
        ${p.summary ? `<p class="entry-summary">${escapeHtml(p.summary)}</p>` : ""}
      </div>`
    )
    .join("");

  const volunteerItems = sortByDateDesc(resume.volunteer, "startDate")
    .map(
      (v) => `
      <div class="entry">
        <div class="entry-header">
          <div>
            <span class="entry-title">${linkOrText(v.position || "", v.url)}</span>
            ${v.organization ? `<span class="entry-org"> · ${escapeHtml(v.organization)}</span>` : ""}
          </div>
          <div class="entry-meta"><span class="date">${escapeHtml(formatRange(v.startDate, v.endDate))}</span></div>
        </div>
        ${v.summary ? `<p class="entry-summary">${escapeHtml(v.summary)}</p>` : ""}
      </div>`
    )
    .join("");

  const projectItems = (resume.projects || [])
    .map(
      (p) => `
      <div class="entry">
        <div class="entry-header">
          <div class="entry-title">${linkOrText(p.name || "", p.url)}</div>
          <div class="entry-meta"><span class="date">${escapeHtml(formatRange(p.startDate, p.endDate))}</span></div>
        </div>
        ${p.summary ? `<p class="entry-summary">${escapeHtml(p.summary)}</p>` : ""}
        ${
          Array.isArray(p.highlights) && p.highlights.length
            ? `<div class="tags">${p.highlights.map((h) => `<span class="tag">${escapeHtml(h)}</span>`).join("")}</div>`
            : ""
        }
      </div>`
    )
    .join("");

  const awardItems = sortByDateDesc(resume.awards, "date")
    .map(
      (a) => `
      <div class="entry compact">
        <div class="entry-header">
          <div>
            <span class="entry-title">${linkOrText(a.title || "", a.url)}</span>
            ${a.awarder ? `<span class="entry-org"> · ${escapeHtml(a.awarder)}</span>` : ""}
          </div>
          <div class="entry-meta"><span class="date">${escapeHtml(formatDate(a.date))}</span></div>
        </div>
        ${a.summary ? `<p class="entry-summary">${escapeHtml(a.summary)}</p>` : ""}
      </div>`
    )
    .join("");

  const certItems = sortByDateDesc(resume.certificates, "date")
    .map(
      (c) => `
      <div class="cert-row">
        <span class="cert-name">${linkOrText(c.name || "", c.url)}</span>
        <span class="cert-meta">${escapeHtml(c.issuer || "")}${c.date ? ` (${escapeHtml(c.date)})` : ""}</span>
      </div>`
    )
    .join("");

  const skillItems = (resume.skills || [])
    .map(
      (s) => `
      <div class="skill-row">
        <strong>${escapeHtml(s.name || "")}:</strong>
        <span>${escapeHtml((s.keywords || []).join(", "))}</span>
      </div>`
    )
    .join("");

  const langItems = (resume.languages || [])
    .map((l) => `${escapeHtml(l.language)}${l.fluency ? ` (${escapeHtml(l.fluency)})` : ""}`)
    .join(" · ");

  const interestItems = (resume.interests || [])
    .map((i) => `${escapeHtml(i.name)}${i.keywords && i.keywords.length ? `: ${escapeHtml(i.keywords.join(", "))}` : ""}`)
    .join(" · ");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(b.name || "CV")} - Curriculum Vitae</title>
  <style>
    @page {
      size: A4;
      margin: 10mm 13mm;
    }
    * {
      box-sizing: border-box;
    }
    body {
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #1f2937;
      font-size: 9pt;
      line-height: 1.36;
      margin: 0;
      padding: 0;
    }
    a {
      color: #1d4ed8;
      text-decoration: none;
    }
    header {
      border-bottom: 2px solid #1e3a8a;
      padding-bottom: 8px;
      margin-bottom: 12px;
    }
    h1 {
      font-size: 20pt;
      margin: 0 0 2px 0;
      color: #111827;
      letter-spacing: -0.02em;
    }
    .subtitle {
      font-size: 10.5pt;
      color: #374151;
      margin: 0 0 6px 0;
      font-weight: 500;
    }
    .contact {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 12px;
      font-size: 8.6pt;
      color: #4b5563;
    }
    .summary-bar {
      margin: 6px 0 0 0;
      font-size: 9pt;
      color: #374151;
    }
    section {
      margin-bottom: 8px;
    }
    h2 {
      font-size: 10.5pt;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #1e3a8a;
      border-bottom: 1px solid #d1d5db;
      padding-bottom: 2px;
      margin: 0 0 5px 0;
      break-after: avoid;
    }
    .entry {
      margin-bottom: 6px;
      break-inside: avoid;
    }
    .entry.compact {
      margin-bottom: 5px;
    }
    .entry-header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 10px;
    }
    .entry-title {
      font-weight: 700;
      color: #111827;
    }
    .entry-org {
      color: #374151;
      font-weight: 500;
    }
    .entry-meta {
      font-size: 8.4pt;
      color: #6b7280;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .entry-sub {
      margin: 1px 0 2px 0;
      font-size: 8.8pt;
      color: #4b5563;
      font-style: italic;
    }
    .entry-summary {
      margin: 2px 0 3px 0;
      color: #374151;
      text-align: left;
    }
    .entry-courses {
      margin: 2px 0 0 0;
      font-size: 8.5pt;
      color: #4b5563;
    }
    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 3px 5px;
      margin-top: 3px;
    }
    .tag {
      font-size: 7.8pt;
      background: #eff6ff;
      color: #1e40af;
      border: 1px solid #dbeafe;
      border-radius: 3px;
      padding: 1px 5px;
    }
    .skill-row {
      margin-bottom: 3px;
      font-size: 9pt;
    }
    .cert-row {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 3px;
      font-size: 8.9pt;
      break-inside: avoid;
    }
    .cert-meta {
      color: #6b7280;
      white-space: nowrap;
    }
    .inline-list {
      font-size: 9pt;
      margin: 0;
    }
  </style>
</head>
<body>
  <header>
    <h1>${escapeHtml(b.name || "")}</h1>
    ${b.label ? `<p class="subtitle">${escapeHtml(b.label)}</p>` : ""}
    <div class="contact">${contactParts.join("")}</div>
    ${b.summary ? `<p class="summary-bar">${escapeHtml(b.summary)}</p>` : ""}
  </header>

  ${workItems ? `<section><h2>Experience</h2>${workItems}</section>` : ""}
  ${eduItems ? `<section><h2>Education</h2>${eduItems}</section>` : ""}
  ${pubItems ? `<section><h2>Publications &amp; Books</h2>${pubItems}</section>` : ""}
  ${volunteerItems ? `<section><h2>Technical Reviewing &amp; Community</h2>${volunteerItems}</section>` : ""}
  ${projectItems ? `<section><h2>Projects</h2>${projectItems}</section>` : ""}
  ${skillItems ? `<section><h2>Skills</h2>${skillItems}</section>` : ""}
  ${awardItems ? `<section><h2>Awards</h2>${awardItems}</section>` : ""}
  ${certItems ? `<section><h2>Certificates</h2>${certItems}</section>` : ""}
  ${langItems ? `<section><h2>Languages</h2><p class="inline-list">${langItems}</p></section>` : ""}
  ${interestItems ? `<section><h2>Interests</h2><p class="inline-list">${interestItems}</p></section>` : ""}
</body>
</html>`;
}

function findBrowser() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
        ]
      : process.platform === "darwin"
        ? [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
            "/Applications/Chromium.app/Contents/MacOS/Chromium",
          ]
        : [
            "/usr/bin/google-chrome",
            "/usr/bin/google-chrome-stable",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
            "/snap/bin/chromium",
          ];

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }

  // Fallback to PATH lookup
  for (const bin of ["google-chrome", "chromium", "chromium-browser", "chrome", "msedge"]) {
    try {
      const cmd = process.platform === "win32" ? "where" : "which";
      const found = execFileSync(cmd, [bin], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
        .split(/\r?\n/)[0]
        .trim();
      if (found && fs.existsSync(found)) return found;
    } catch {
      // ignore
    }
  }

  throw new Error(
    "Could not find Chrome, Chromium, or Edge to render PDF. Set CHROME_PATH environment variable to your browser binary."
  );
}

function main() {
  const resume = JSON.parse(fs.readFileSync(RESUME_PATH, "utf8"));
  const html = renderHtml(resume);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cv-pdf-"));
  const tmpHtml = path.join(tmpDir, "cv.html");
  fs.writeFileSync(tmpHtml, html, "utf8");

  fs.mkdirSync(path.dirname(OUTPUT_PDF), { recursive: true });

  const browser = findBrowser();
  const fileUrl = "file://" + tmpHtml.replace(/\\/g, "/");

  try {
    execFileSync(
      browser,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--no-pdf-header-footer",
        `--print-to-pdf=${OUTPUT_PDF}`,
        fileUrl,
      ],
      { stdio: "inherit" }
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const stat = fs.statSync(OUTPUT_PDF);
  console.log(`Generated ${OUTPUT_PDF} (${Math.round(stat.size / 1024)} KB) from ${RESUME_PATH}`);
}

main();
