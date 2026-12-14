// Bandish Live — site behaviour (web-redesign). Plain JS, no libraries.
document.documentElement.classList.add("js");
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

/* ---------- Chord spelling: the same rules as the app (mobile_app/src/domain/chords.ts) ---------- */
const NOTE = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11, "B#": 0 };
const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const MINOR_KEYS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"];
const LETTERS = "CDEFGAB";
const NATURAL = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function minorKey(pitch) { return MINOR_KEYS[((pitch % 12) + 12) % 12] + "m"; }
function keyUsesFlats(key) { return /^[A-G]b/.test(key) || ["F", "Dm", "Gm", "Cm", "Fm"].includes(key); }
function letterShift(from, to) { return (((LETTERS.indexOf(to[0]) - LETTERS.indexOf(from[0])) % 7) + 7) % 7; }
function spellNote(note, semitones, shift) {
  const letter = LETTERS[(LETTERS.indexOf(note[0]) + shift) % 7];
  const diff = ((((NOTE[note] + semitones - NATURAL[letter]) % 12) + 18) % 12) - 6;
  const spelled = diff === 0 ? letter : diff === 1 ? letter + "#" : diff === -1 ? letter + "b" : null;
  return spelled && ["Cb", "Fb", "E#", "B#"].includes(spelled) && note.length > 1 ? null : spelled;
}
function transposeChord(symbol, semitones, preferFlats, shift) {
  const m = /^([A-G](?:#|b)?)(.*)$/.exec(symbol);
  if (!m || !semitones) return symbol;
  const plain = (n) => (preferFlats ? FLATS : SHARPS)[(((NOTE[n] + semitones) % 12) + 12) % 12];
  return (spellNote(m[1], semitones, shift) ?? plain(m[1])) + m[2];
}

/* ---------- The live chord strip ---------- */
const strip = document.querySelector("[data-strip]");
if (strip) {
  const homeKey = strip.dataset.key;            // "Dm"
  const homePitch = NOTE[homeKey.replace(/m$/, "")];
  const chords = [...strip.querySelectorAll(".chord")];
  chords.forEach((el) => (el.dataset.home = el.textContent.trim()));
  const keyBox = strip.querySelector(".keyname");
  const live = strip.querySelector("[data-live]");
  let semis = 0;
  let busy = null;

  const render = (dir) => {
    const key = minorKey(homePitch + semis);
    const shift = letterShift(homeKey, key);
    const flats = keyUsesFlats(key);
    const next = chords.map((el) => transposeChord(el.dataset.home, ((semis % 12) + 12) % 12, flats, shift));

    // Key label rolls: the old name slides out, the new one in, in the direction of the change.
    // Quick repeated taps never stack: anything still leaving is removed at once.
    const spans = [...keyBox.querySelectorAll("span")];
    spans.slice(0, -1).forEach((s) => s.remove());
    const old = spans[spans.length - 1];
    old?.getAnimations().forEach((a) => a.finish());
    const fresh = document.createElement("span");
    fresh.textContent = key;
    keyBox.append(fresh);
    if (!reduced.matches && old) {
      const d = dir > 0 ? -1 : 1;
      old.animate([{ transform: "translateY(0)", opacity: 1 }, { transform: `translateY(${d * 100}%)`, opacity: 0 }], { duration: 160, easing: "cubic-bezier(.65,0,.35,1)" }).onfinish = () => old.remove();
      fresh.animate([{ transform: `translateY(${-d * 100}%)`, opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], { duration: 160, easing: "cubic-bezier(.65,0,.35,1)" });
    } else if (old) old.remove();

    // Chords crossfade with a blur, in place: the bars never move.
    clearTimeout(busy);
    chords.forEach((el) => el.classList.add("out"));
    busy = setTimeout(() => {
      chords.forEach((el, i) => { el.textContent = next[i]; el.classList.remove("out"); });
    }, reduced.matches ? 60 : 110);
    live.textContent = `Key ${key}: ${next.join(", ")}`;
  };

  strip.querySelector("[data-down]").addEventListener("click", () => { semis -= 1; render(-1); });
  strip.querySelector("[data-up]").addEventListener("click", () => { semis += 1; render(1); });
}

/* ---------- Depth: the photographs move a little with the pointer (desktop only, never the text) ---------- */
const layers = [...document.querySelectorAll("[data-depth]")];
if (layers.length && finePointer.matches && !reduced.matches) {
  const hero = document.querySelector(".hero");
  let raf = 0, tx = 0, ty = 0, cx = 0, cy = 0;
  hero.addEventListener("pointermove", (e) => {
    const r = hero.getBoundingClientRect();
    tx = (e.clientX - r.left) / r.width - 0.5;
    ty = (e.clientY - r.top) / r.height - 0.5;
    if (!raf) raf = requestAnimationFrame(step);
  });
  hero.addEventListener("pointerleave", () => { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(step); });
  function step() {
    cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
    for (const el of layers) {
      const d = Number(el.dataset.depth);       // px of travel at the edge
      el.style.transform = `translate3d(${(-cx * d).toFixed(2)}px, ${(-cy * d).toFixed(2)}px, 0) scale(1.03)`;
    }
    raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.001 ? requestAnimationFrame(step) : 0;
  }
}

/* ---------- One mask reveal per section's picture, once, when it comes into view ---------- */
const reveals = document.querySelectorAll("[data-reveal]");
if (reveals.length && "IntersectionObserver" in window && !reduced.matches) {
  // Watch the section, not the masked picture: a fully masked element has no visible area to intersect.
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      e.target.querySelectorAll("[data-reveal]").forEach((el) => el.classList.add("in"));
      io.unobserve(e.target);
    }
  }, { threshold: 0.25 });
  new Set([...reveals].map((el) => el.closest("section") || el.parentElement)).forEach((s) => io.observe(s));
} else reveals.forEach((el) => el.classList.add("in"));

/* ---------- Magnetic primary button with a liquid fill from the pointer ---------- */
for (const btn of document.querySelectorAll("[data-magnetic]")) {
  btn.addEventListener("pointermove", (e) => {
    const r = btn.getBoundingClientRect();
    btn.style.setProperty("--mx", `${e.clientX - r.left}px`);
    btn.style.setProperty("--my", `${e.clientY - r.top}px`);
    if (!finePointer.matches || reduced.matches) return;
    const x = (e.clientX - r.left - r.width / 2) / r.width;
    const y = (e.clientY - r.top - r.height / 2) / r.height;
    btn.style.transform = `translate(${(x * 10).toFixed(1)}px, ${(y * 8).toFixed(1)}px)`;
  });
  btn.addEventListener("pointerleave", () => { btn.style.transform = ""; });
}
