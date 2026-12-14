#!/usr/bin/env node
/*
  Refresh the song list baked into songs.html (Node 22, no dependencies).

    node tools/refresh-songs.mjs                 fetch the live list and rewrite songs.html
    node tools/refresh-songs.mjs --url <url>     use another endpoint (a local server, say)
    node tools/refresh-songs.mjs --from <file>   read the list from a JSON file in the endpoint's format
    node tools/refresh-songs.mjs --check         print what would change, write nothing

  Only the part between the "songs:start" and "songs:end" comments in songs.html is replaced. Every value from the
  server is HTML-escaped. Nothing is written if the fetch fails, the reply is not the expected shape or the list is
  empty, so a bad run never blanks the page.
*/
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ENDPOINT = "https://indian-music-chord-pipeline.onrender.com/api/public/songs";
const PAGE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "songs.html");
const START = /<!-- songs:start[^>]*-->/;
const END = "<!-- songs:end -->";
const TIMEOUT_MS = 90_000; // the server sleeps when idle and can take a minute to wake

function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? null : process.argv[i + 1] ?? null;
}

function fail(message) {
  console.error(`refresh-songs: ${message}`);
  process.exit(1);
}

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);

// Keep only the five public fields, in the types the page expects.
function clean(raw) {
  if (!raw || raw.ok !== true || !Array.isArray(raw.songs)) fail("the reply is not {ok: true, songs: [...]}");
  const songs = raw.songs
    .map((s) => ({
      title: text(s?.title),
      film: text(s?.film),
      year: Number.isInteger(s?.year) ? s.year : null,
      singers: Array.isArray(s?.singers) ? s.singers.map(text).filter(Boolean) : [],
      composer: text(s?.composer),
    }))
    .filter((s) => s.title);
  if (!songs.length) fail("the list is empty; songs.html left as it was");
  return songs.sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base" }));
}

// Songs are grouped under their first letter; anything not A-Z goes under "#".
function groupOf(title) {
  const first = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").charAt(0).toUpperCase();
  return /[A-Z]/.test(first) ? first : "#";
}

function render(songs) {
  const groups = new Map();
  for (const s of songs) {
    const g = groupOf(s.title);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(s);
  }
  const ind = "      ";
  const out = [];
  for (const [letter, rows] of groups) {
    const id = letter === "#" ? "songs-other" : `songs-${letter.toLowerCase()}`;
    out.push(`${ind}<section class="songs-group" aria-labelledby="${id}">`);
    out.push(`${ind}  <h2 class="songs-letter" id="${id}">${escapeHtml(letter)}</h2>`);
    out.push(`${ind}  <ul class="songs-rows" role="list">`);
    for (const s of rows) {
      const meta = [s.film, s.year].filter((v) => v !== null).join(" · ");
      const also = [...s.singers, s.composer].filter(Boolean).join(", ");
      const attr = also ? ` data-also="${escapeHtml(also)}"` : "";
      const metaHtml = meta ? `<span class="tune-meta">${escapeHtml(meta)}</span>` : "";
      out.push(`${ind}    <li class="tune"${attr}><span class="tune-title">${escapeHtml(s.title)}</span>${metaHtml}</li>`);
    }
    out.push(`${ind}  </ul>`);
    out.push(`${ind}</section>`);
  }
  return out.join("\n");
}

async function load() {
  const from = arg("--from");
  if (from) return JSON.parse(await readFile(from, "utf8"));
  const url = arg("--url") || ENDPOINT;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { accept: "application/json" } });
    if (!res.ok) fail(`${url} answered ${res.status}`);
    return await res.json();
  } catch (err) {
    fail(err.name === "AbortError" ? `${url} did not answer within ${TIMEOUT_MS / 1000} s` : `could not fetch ${url}: ${err.message}`);
  } finally {
    clearTimeout(timer);
  }
}

const songs = clean(await load());
const html = await readFile(PAGE, "utf8");
const start = html.match(START);
const end = html.indexOf(END);
if (!start || end === -1 || end < start.index) fail("could not find the songs:start / songs:end comments in songs.html");
const head = html.slice(0, start.index + start[0].length);
const tail = html.slice(end);
const next = `${head}\n${render(songs)}\n      ${tail}`;

if (next === html) {
  console.log("refresh-songs: songs.html is already up to date.");
} else if (process.argv.includes("--check")) {
  console.log("refresh-songs: songs.html would change (run without --check to write it).");
} else {
  await writeFile(PAGE, next);
  console.log(`refresh-songs: songs.html updated.`);
}
