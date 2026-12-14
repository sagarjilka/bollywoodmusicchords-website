/* Bandish Live — the song list page.
   The list is baked into songs.html so it shows at once and without JavaScript. This adds the search box, then asks
   the server for the live list and swaps it in. If the server is slow (it sleeps when idle) or down, the baked list
   stays and nothing is shown. Server values only ever reach the page through textContent. */
(() => {
  const list = document.querySelector("[data-songs]");
  if (!list) return;
  const form = document.querySelector("[data-songs-search]");
  const input = document.querySelector("[data-songs-q]");
  const empty = document.querySelector("[data-songs-empty]");
  const status = document.querySelector("[data-songs-status]");
  const TIMEOUT_MS = 12000;
  const empty0 = empty.innerHTML; // "Not in the list yet. Ask us to add it."
  const CHECKING = "Checking the full list…";
  let loading = false; // true while the live list is on its way

  // Lower case, no accents, no punctuation, single spaces: "Ae Dil Hai Mushkil (2016)" -> "ae dil hai mushkil 2016".
  const fold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f'\u2019]/g, "").toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, " ").trim();

  let rows = [];
  function index() {
    rows = [...list.querySelectorAll(".tune")].map((li) => ({
      li,
      // Title and film are separate spans with nothing between them, so join their text with a space.
      text: " " + fold([...[...li.children].map((c) => c.textContent), li.dataset.also].join(" ")),
    }));
    // Offer film, singer and composer only when the list holds them. A titles-only list says so, so a search for
    // a singer is never answered with "not in the list".
    const details = !!list.querySelector(".tune-meta, .tune[data-also]");
    input.placeholder = details ? "Song, film, singer or composer" : "Song title";
  }

  // Each word typed must start a word somewhere in the song's title, film, year, singers or composer.
  let said = "";
  function filter(announce) {
    const words = fold(input.value).split(" ").filter(Boolean);
    let any = false;
    for (const r of rows) {
      const hit = words.every((w) => r.text.includes(" " + w));
      r.li.hidden = !hit;
      if (hit) any = true;
    }
    for (const g of list.querySelectorAll(".songs-group")) g.hidden = !g.querySelector(".tune:not([hidden])");
    empty.hidden = any;
    // While the live list is loading, a miss may only mean the song is new, so hold the "not in the list" answer.
    if (!any) {
      if (loading) { if (empty.textContent !== CHECKING) empty.textContent = CHECKING; }
      else if (empty.innerHTML !== empty0) empty.innerHTML = empty0;
      empty.classList.toggle("is-checking", loading);
    }
    if (!announce) return;
    const next = !words.length ? "Showing all songs." : any ? "Showing matching songs." : empty.textContent.trim();
    if (next !== said) status.textContent = said = next;
  }

  let wait;
  input.addEventListener("input", () => {
    filter(false);
    clearTimeout(wait);
    wait = setTimeout(() => filter(true), 450); // announce once typing pauses
  });
  form.addEventListener("submit", (e) => { e.preventDefault(); filter(true); });
  form.hidden = false;
  index();
  if (input.value) filter(false); // the browser may restore what was typed on Back

  // ---------- The live list ----------
  const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
  function clean(data) {
    if (!data || data.ok !== true || !Array.isArray(data.songs)) return null;
    const songs = data.songs.map((s) => ({
      title: text(s && s.title),
      film: text(s && s.film),
      year: s && Number.isInteger(s.year) ? s.year : null,
      singers: s && Array.isArray(s.singers) ? s.singers.map(text).filter(Boolean) : [],
      composer: text(s && s.composer),
    })).filter((s) => s.title);
    if (!songs.length) return null; // never swap a full list for an empty one
    return songs.sort((a, b) => a.title.localeCompare(b.title, "en", { sensitivity: "base" }));
  }

  function groupOf(title) {
    const first = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").charAt(0).toUpperCase();
    return /[A-Z]/.test(first) ? first : "#";
  }

  function el(tag, cls, content) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (content != null) node.textContent = content;
    return node;
  }

  // The first row the visitor can see (below the search box), and where it sits on the screen.
  function firstSeen() {
    const top = form.getBoundingClientRect().bottom;
    for (const r of rows) {
      if (r.li.hidden) continue;
      const box = r.li.getBoundingClientRect();
      if (box.bottom > top) return { title: r.li.querySelector(".tune-title").textContent, y: box.top };
    }
    return null;
  }

  // The same markup tools/refresh-songs.mjs bakes into the page: songs grouped under their first letter, every
  // title that doesn't start with A-Z in one "#" group (in the order the groups first appear).
  function render(songs) {
    const groups = new Map();
    for (const s of songs) {
      const g = groupOf(s.title);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(s);
    }
    const frag = document.createDocumentFragment();
    for (const [g, tunes] of groups) {
      const id = g === "#" ? "songs-other" : "songs-" + g.toLowerCase();
      const section = el("section", "songs-group");
      section.setAttribute("aria-labelledby", id);
      const h = el("h2", "songs-letter", g);
      h.id = id;
      const ul = el("ul", "songs-rows");
      ul.setAttribute("role", "list");
      section.append(h, ul);
      frag.append(section);
      for (const s of tunes) ul.append(row(s));
    }
    // Rows can grow (film and year under the title), so keep the row the visitor was reading where it was.
    const seen = window.scrollY > 0 ? firstSeen() : null;
    const root = document.documentElement;
    root.style.overflowAnchor = "none"; // we place the page ourselves; the browser's own anchoring would add to it
    list.replaceChildren(frag);
    index();
    filter(false);
    if (seen) {
      const same = rows.find((r) => !r.li.hidden && r.li.querySelector(".tune-title").textContent === seen.title);
      if (same) window.scrollBy(0, same.li.getBoundingClientRect().top - seen.y);
    }
    requestAnimationFrame(() => { root.style.overflowAnchor = ""; });
  }

  function row(s) {
    const li = el("li", "tune");
    const also = [...s.singers, s.composer].filter(Boolean).join(", ");
    if (also) li.dataset.also = also;
    li.append(el("span", "tune-title", s.title));
    const meta = [s.film, s.year].filter((v) => v !== null).join(" · ");
    if (meta) li.append(el("span", "tune-meta", meta));
    return li;
  }

  const url = list.dataset.endpoint;
  if (!url || !window.fetch || !window.AbortController) return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  loading = true;
  fetch(url, { signal: ctrl.signal, headers: { Accept: "application/json" }, credentials: "omit" })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const songs = clean(data);
      if (songs) render(songs);
    })
    .catch(() => {}) // slow, asleep or down: keep the baked list
    .finally(() => {
      clearTimeout(timer);
      loading = false;
      if (input.value.trim()) filter(true); // turn a held "Checking the full list…" into the real answer
    });
})();
