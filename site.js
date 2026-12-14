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
const wrap = (n) => ((n % 12) + 12) % 12;

function keyUsesFlats(key) { return /^[A-G]b/.test(key) || ["F", "Dm", "Gm", "Cm", "Fm"].includes(key); }
function letterShift(from, to) { return (((LETTERS.indexOf(to[0]) - LETTERS.indexOf(from[0])) % 7) + 7) % 7; }
function spellNote(note, semitones, shift) {
  const letter = LETTERS[(LETTERS.indexOf(note[0]) + shift) % 7];
  const diff = ((((NOTE[note] + semitones - NATURAL[letter]) % 12) + 18) % 12) - 6;
  const spelled = diff === 0 ? letter : diff === 1 ? letter + "#" : diff === -1 ? letter + "b" : null;
  return spelled && ["Cb", "Fb", "E#", "B#"].includes(spelled) && note.length > 1 ? null : spelled;
}
function moveNote(note, semitones, flats, shift) {
  return spellNote(note, semitones, shift) ?? (flats ? FLATS : SHARPS)[wrap(NOTE[note] + semitones)];
}
// "Gm7/Eb" -> root, quality and bass each moved, as the app does.
function transposeChord(symbol, semitones, flats, shift) {
  const m = /^([A-G](?:#|b)?)(.*?)(?:\/([A-G](?:#|b)?))?$/.exec(symbol);
  if (!m || !semitones) return symbol;
  return moveNote(m[1], semitones, flats, shift) + m[2] + (m[3] ? "/" + moveNote(m[3], semitones, flats, shift) : "");
}

/* ---------- The song: Bulleya, as the live library has it (approved, key Dm, 85 bpm, 4/4) ---------- */
// Section names, repeats and bars exactly as charted in the dashboard.
const SONG = {
  key: "Dm",
  sections: [
    { name: "INTRO", repeat: 3, bars: ["Dm - F -", "Bb - Gm -", "Dm - F -", "Bb - Gm -"] },
    { name: "pre-chorus", repeat: 2, bars: ["Dm - F -", "Bb - Gm -", "Dm - F -", "Bb - Gm -", "Gm7/Eb - - -", "A7 - - -"] },
    { name: "chorus (hook)", repeat: 4, bars: ["Dm - F -", "Bb - Gm -", "Am - C -", "Bb - Dm -"] },
    { name: "Music 1", repeat: 2, bars: ["Dm - F -", "Bb - Gm -", "Dm - F -", "Bb - Gm -"] },
    { name: "VERSE 1", repeat: 1, bars: ["Dm - - -", "C/D - - -", "Bb/D - - -", "F/D - A -", "Dm - F -", "C/D - Am -", "Gm - Bb -", "F - - -"] },
  ],
};
const CHORUS = 2;

// "Dm F" -> ["Dm","-","F","-"]; "A7" -> ["A7","-","-","-"]; typed dashes are kept.
function beats(bar) {
  const t = bar.trim().split(/\s+/);
  if (t.includes("-")) return t;
  if (t.length === 1) return [t[0], "-", "-", "-"];
  if (t.length === 2) return [t[0], "-", t[1], "-"];
  return t;
}

const state = { semis: 0, listeners: [] };
const keyName = () => MINOR_KEYS[wrap(NOTE[SONG.key.replace(/m$/, "")] + state.semis)] + "m";
function chordIn(symbol) {
  if (symbol === "-") return symbol;
  const key = keyName();
  return transposeChord(symbol, wrap(state.semis), keyUsesFlats(key), letterShift(SONG.key, key));
}
function setKey(delta) {
  state.semis += delta;
  state.listeners.forEach((fn) => fn(delta));
}

// Chords crossfade with a blur, in place: nothing around them moves. `done` runs once the new names are in.
function swapChords(els, delta, done) {
  els.forEach((el) => el.classList.add("out"));
  setTimeout(() => { els.forEach((el) => { el.textContent = chordIn(el.dataset.chord); el.classList.remove("out"); }); done?.(); }, reduced.matches || !delta ? 0 : 110);
}

// One rule for every chart on the page (hero strip, phones, My charts preview): a chord too wide for its beat runs
// over the dash after it, and only then that dash hides (Gm7/Eb, C#m7). Measured, not guessed, so it holds in every
// key, font and width; an ordinary chord (Dm, Bb, A7) keeps its dash.
const measure = document.createRange();
function fitBeats(root) {
  root.querySelectorAll(".bar, .bar4").forEach((bar) => {
    let reach = -Infinity;
    for (const cell of bar.children) {
      measure.selectNodeContents(cell);
      const r = measure.getBoundingClientRect();
      if (!r.height) return; // not on screen (a hidden view): fitted again when it's shown
      if (cell.classList.contains("d") || cell.classList.contains("dash")) cell.classList.toggle("under", r.left < reach);
      else reach = r.right + r.height * 0.08; // the chord's own width and a hairline of space
    }
  });
}
const fitters = [];
const fitAll = () => fitters.forEach((fn) => fn());
document.fonts?.ready.then(fitAll);
document.fonts?.addEventListener?.("loadingdone", fitAll);
// A key label rolls in the direction of the change; quick repeated taps never stack.
function rollKey(box, delta) {
  const spans = [...box.querySelectorAll("span")];
  spans.slice(0, -1).forEach((s) => s.remove());
  const old = spans[spans.length - 1];
  old?.getAnimations().forEach((a) => a.finish());
  const fresh = document.createElement("span");
  fresh.textContent = keyName();
  box.append(fresh);
  if (old && delta && !reduced.matches) {
    const d = delta > 0 ? -1 : 1;
    old.animate([{ transform: "translateY(0)", opacity: 1 }, { transform: `translateY(${d * 100}%)`, opacity: 0 }], { duration: 160, easing: "cubic-bezier(.65,0,.35,1)" }).onfinish = () => old.remove();
    fresh.animate([{ transform: `translateY(${-d * 100}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 160, easing: "cubic-bezier(.65,0,.35,1)" });
  } else old?.remove();
}

/* ---------- Hero strip: the chorus ---------- */
const strip = document.querySelector("[data-strip]");
if (strip) {
  const cells = [...strip.querySelectorAll(".bar")];
  SONG.sections[CHORUS].bars.forEach((bar, i) => {
    cells[i].innerHTML = beats(bar).map((b) => b === "-" ? '<span class="beat dash">-</span>' : `<span class="beat"><span class="chord" data-chord="${b}">${b}</span></span>`).join("");
  });
  const chords = [...strip.querySelectorAll(".chord")];
  const keyBox = strip.querySelector(".keyname");
  const live = strip.querySelector("[data-live]");
  const fit = () => fitBeats(strip);
  fitters.push(fit);
  fit();
  if ("ResizeObserver" in window) new ResizeObserver(fit).observe(strip.querySelector(".bars"));
  state.listeners.push((delta) => {
    rollKey(keyBox, delta);
    swapChords(chords, delta, fit);
    live.textContent = `Key ${keyName()}`;
  });
  const up = strip.querySelector("[data-up]");
  let tapped = false;
  strip.querySelector("[data-down]").addEventListener("click", () => { tapped = true; setKey(-1); });
  up.addEventListener("click", () => { tapped = true; setKey(1); });
  // When the strip has faded in, one ring grows from + to show it can be tapped. Once, and never with reduced motion.
  const hint = (e) => {
    if (e.target !== strip) return;
    strip.removeEventListener("animationend", hint);
    if (tapped || reduced.matches) return;
    up.classList.add("hint");
    setTimeout(() => up.classList.remove("hint"), 1600);
  };
  strip.addEventListener("animationend", hint);
}

/* ---------- The phone ---------- */
const stage = document.querySelector("[data-stage]");
if (stage) {
  const chart = stage.querySelector("[data-chart]");
  const stepLive = document.querySelector("[data-step-live]");
  // A bar on four beat columns, like the app: a long chord (Gm7/Eb) runs over the dash after it,
  // which is then hidden (fitBeats), so nothing moves when the key changes.
  const barHtml = (bar) => beats(bar).map((b) => b === "-" ? '<i class="d">-</i>' : `<b class="chord" data-chord="${b}">${b}</b>`).join("");
  let number = 0;
  // A section that repeats keeps its x2 column on every row, so the bars line up down the section.
  chart.innerHTML = SONG.sections.map((sec, s) => {
    const rows = [];
    for (let i = 0; i < sec.bars.length; i += 2) rows.push(sec.bars.slice(i, i + 2));
    return `<p class="app-sec">${sec.name}</p>` + rows.map((r, ri) => {
      const last = ri === rows.length - 1 && sec.repeat > 1;
      return `<div class="app-row${sec.repeat > 1 ? " rep-sec" : ""}">${r.map((bar, bi) => `<span data-bar="${s}-${ri * 2 + bi}"><small>${++number}</small><span class="bar4">${barHtml(bar)}</span></span>`).join("")}${last ? `<em class="rep">x${sec.repeat}</em>` : ""}</div>`;
    }).join("");
  }).join("");

  // Bandmates' phones show the chorus in their own key; only the marked bar travels to them.
  const mates = [...stage.querySelectorAll("[data-mate]")];
  for (const mate of mates) {
    mate.innerHTML = `<p class="m-strip"><span class="live-dot"></span><b>R7KQ2M</b> · Song 3 of 12</p><p class="m-sub">Following Ravi</p><p class="m-title">Bulleya · <b class="m-key">${SONG.key}</b></p>` +
      `<p class="app-sec">${SONG.sections[CHORUS].name}</p>` +
      [0, 2].map((i) => `<div class="app-row">${[i, i + 1].map((b) => `<span data-bar="${CHORUS}-${b}"><span class="bar4">${barHtml(SONG.sections[CHORUS].bars[b])}</span></span>`).join("")}</div>`).join("");
  }
  const fit = () => fitBeats(stage);
  fitters.push(fit);
  fit();
  const phoneKey = stage.querySelector("[data-phone-key]");
  phoneKey.innerHTML = `<span>${SONG.key}</span>`;
  // Only the MD's phone follows the key change. Each bandmate reads in their own key (here the song's Dm),
  // as in the app: the marked bar travels to them, the key doesn't.
  state.listeners.push((delta) => {
    rollKey(phoneKey, delta);
    swapChords([...chart.querySelectorAll(".chord")], delta, () => fitBeats(chart));
  });
  stage.querySelector("[data-phone-down]").addEventListener("click", () => setKey(-1));
  stage.querySelector("[data-phone-up]").addEventListener("click", () => setKey(1));

  // The library: approved song titles exactly as the app lists them (from the dashboard, 14 Dec 2026).
  const TITLES = ["Aaj Ki Raat (Don)", "Aaj Ki Raat (Stree 2)", "Aaj Main Upar", "Aaj Se Teri", "Aaja Piya Tohe", "Abhi Mujhme Kahin", "Ae Dil Hai Mushkil", "Ae Mere Humsafar", "Ajeeb Daastaan", "Akele Hain To Kya Gham", "Bhor Bhaye Panghat", "Bikhra Ke Zulfen", "Billo Rani", "Bin Tere Sanam", "Bindiya Chamkegi", "Binte Dil", "Bol Na Halke", "Bulleya", "Chaand Mera Dil", "Chaand Taare", "Chaleya", "Chand Chupa Badal Mein", "Chanda Re", "Desi Girl", "Dil Hain Chhota Sa", "Dil Hain Ke Manta Nahin", "Dost Dost Na Raha", "Dream Girl", "Dulhe Ka Sehera", "Duniya Mein Logo Ko", "Gehra Hua", "Gerua", "Har Kisi Ko (Janbaaz)", "Humein Tumse Pyar", "Ishaaron Ishaaron", "Ishq Hua", "Ishq Sufiyana", "Jaaiye Aap Kahan", "Jaane Kaha Gaye Woh Din", "Jag Ghoomeya", "Jiya Jale", "Kabhi Shaam Dhale", "Kabira", "Kahin Door Jab Din", "Kalank", "Karvatein Badaltein Rahe", "Kehdoon Tumhein", "Kehena Hi Kya", "Khaabon Ke Parindey", "Kitna Pyaara Vaada", "Kya Hua Tera Vada", "Kya Jaanu Sajan", "Kya Yahi Pyar", "Laal Ishq", "Lambi Judai", "Main Jahan Rahoon", "Maine Poocha Chaand", "Mann Ki Lagan", "Mere Rang Mein", "Mitwa", "Moh Moh Ke Dhaage", "Mujhe Ishq Hai", "Muqaddar Ka Sikander", "Naadaan Parindey", "O Rabba Main To Margaya", "Parda", "Patta Patta", "Pehli Nazar", "Saagar Kinaare", "Shararat", "Soch Na Sake", "Teri Deewani", "Waadiyan Mera Daaman", "Yeh Dil Tum Bin", "Yeh Mera Dil", "Zaalima", "Zehnaseeb"];
  const list = stage.querySelector("[data-library]");
  list.innerHTML = TITLES.map((t) => `<li${t === "Bulleya" ? ' class="here"' : ""}>${t}</li>`).join("");

  /* Steps switch the phone between the app's screens. Tap, focus or point (with a short rest). */
  const steps = [...document.querySelectorAll("[data-step]")];
  const views = [...stage.querySelectorAll("[data-view]")];
  const bandStrip = stage.querySelector("[data-band-strip]");
  const said = { library: "The phone shows the song library.", chart: "The phone shows the Bulleya chart.", band: "The phone shows a band session: the bandmates' phones follow the bar the MD taps." };
  let run = 0;

  function show(step, replay = false) {
    if (stage.dataset.stage === step && !replay) return;
    stage.dataset.stage = step;
    steps.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.step === step)));
    stepLive.textContent = said[step];
    const view = step === "library" ? "library" : "chart";
    views.forEach((v) => (v.hidden = v.dataset.view !== view));
    bandStrip.hidden = step !== "band";
    if (view === "chart") fit(); // the chart may have changed key while it was hidden
    const scroller = list.parentElement;
    list.getAnimations().forEach((a) => a.cancel());
    if (step === "library" && !reduced.matches) {
      const travel = list.scrollHeight - scroller.clientHeight;
      if (travel > 0) list.animate([{ transform: "translateY(0)" }, { transform: `translateY(${-travel}px)` }], { duration: 14000, easing: "cubic-bezier(.45,0,.25,1)", fill: "forwards", delay: 250 });
    }
    clearMarks();
    run += 1;
    const chorus = chart.querySelectorAll(".app-sec")[CHORUS];
    chart.scrollTo({ top: step === "band" ? chorus.offsetTop - chart.offsetTop - 6 : 0, behavior: reduced.matches ? "instant" : "smooth" });
    if (step === "band") playSession(run);
  }

  function clearMarks() { stage.querySelectorAll(".now").forEach((el) => el.classList.remove("now")); stage.querySelector(".beams").innerHTML = ""; }

  // The MD taps a bar; it travels to every bandmate's phone, which lights the same bar.
  async function playSession(id) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(reduced.matches ? 0 : 650); // let the phones fan out first
    for (let b = 0; b < 4 && id === run; b++) {
      stage.querySelectorAll(".now").forEach((el) => el.classList.remove("now"));
      const main = chart.querySelector(`[data-bar="${CHORUS}-${b}"]`);
      main.classList.add("now");
      drawBeams(main);
      if (!reduced.matches) await wait(420);
      if (id !== run) return;
      stage.querySelectorAll(`.mate [data-bar="${CHORUS}-${b}"]`).forEach((el) => el.classList.add("now"));
      if (reduced.matches) return;
      await wait(1100);
    }
  }

  // Beams leave the MD's phone level with the marked bar and land on the same bar on each bandmate's phone:
  // from the phone's edge when the bandmate's phone is clear of it, else from the bar itself.
  function drawBeams(from) {
    const svg = stage.querySelector(".beams");
    const box = stage.getBoundingClientRect();
    svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
    const dev = stage.querySelector(".device").getBoundingClientRect();
    const devZ = +getComputedStyle(stage.querySelector(".device")).zIndex;
    const a = from.getBoundingClientRect();
    const ay = a.top + a.height / 2;
    const shown = [...stage.querySelectorAll(".mate")].filter((m) => getComputedStyle(m).display !== "none");
    svg.innerHTML = shown.map((m) => {
      const t = (m.querySelector(`[data-bar="${from.dataset.bar}"]`) || m).getBoundingClientRect();
      const ty = t.top + t.height / 2;
      const mr = m.getBoundingClientRect();
      let p; // [x1, y1, x2, y2], in page pixels
      // A bandmate's phone in front of the MD's (a narrow stage): the beam leaves the MD's phone edge and comes down
      // onto the bandmate's phone from above, over its bar's column, so it never crosses either phone's text.
      if (+getComputedStyle(m).zIndex > devZ && mr.left < dev.right && ay < mr.top - 12) {
        const x2 = Math.max(t.left + t.width / 2, dev.right + 12), y2 = mr.top + 1;
        const [x1, y1] = [dev.right - box.left, ay - box.top];
        const d = `M${x1},${y1} C${x2 - box.left},${y1} ${x2 - box.left},${y1} ${x2 - box.left},${y2 - box.top}`;
        return `<path class="beam" d="${d}"/>` + (reduced.matches ? "" : `<path class="pulse" d="${d}"/>`);
      }
      if (t.right <= dev.left + 1) p = [dev.left, ay, t.right, ty];
      else if (t.left >= dev.right - 1) p = [dev.right, ay, t.left, ty];
      else if (t.left > a.right) p = [a.right, ay, t.left, ty];
      else p = [a.left + a.width / 2, a.bottom, t.left + t.width / 2, t.top];
      const [x1, y1, x2, y2] = [p[0] - box.left, p[1] - box.top, p[2] - box.left, p[3] - box.top];
      const across = p[1] === ay; // sideways from an edge, or down from the bar
      const d = across
        ? `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`
        : `M${x1},${y1} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2}`;
      return `<path class="beam" d="${d}"/>` + (reduced.matches ? "" : `<path class="pulse" d="${d}"/>`);
    }).join("");
    svg.querySelectorAll(".pulse").forEach((p) => {
      const len = p.getTotalLength();
      p.style.strokeDasharray = `28 ${len}`;
      p.animate([{ strokeDashoffset: 28 }, { strokeDashoffset: -len }], { duration: 420, easing: "cubic-bezier(.45,0,.25,1)", fill: "forwards" });
    });
  }
  if ("ResizeObserver" in window) new ResizeObserver(() => { stage.querySelector(".beams").innerHTML = ""; fit(); }).observe(stage);

  // On a phone the steps sit right above the phone, so a tap never needs to move the page.
  for (const b of steps) {
    b.addEventListener("click", () => show(b.dataset.step, b.dataset.step === "band"));
    b.addEventListener("focus", () => show(b.dataset.step));
    // Hover intent: a step takes over only after the pointer rests on it, so moving across the list to the phone
    // doesn't flip the phone through every step on the way.
    if (finePointer.matches) {
      let t = 0;
      b.addEventListener("pointerenter", () => { clearTimeout(t); t = setTimeout(() => show(b.dataset.step), 160); });
      b.addEventListener("pointerleave", () => clearTimeout(t));
    }
  }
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
      const d = Number(el.dataset.depth);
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
      e.target.querySelectorAll("[data-reveal]").forEach((el) => {
        el.classList.add("in");
        // Once revealed, drop the mask so nothing inside (the bandmates' phones) is ever clipped.
        setTimeout(() => { el.style.clipPath = "none"; }, 900);
      });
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

/* ---------- Menu: a native dialog (focus stays inside, Escape closes, focus returns to the button) ---------- */
const menu = document.getElementById("menu");
if (menu && typeof menu.showModal === "function") {
  const openers = [...document.querySelectorAll("[data-menu-open]")];
  let opener = null;
  const setExpanded = (v) => openers.forEach((b) => b.setAttribute("aria-expanded", String(v)));
  const open = (btn) => { clearTimeout(closing); closing = 0; menu.classList.remove("closing"); opener = btn; if (!menu.open) menu.showModal(); setExpanded(true); menu.querySelector(".menu-links a").focus(); };
  // Closing is quicker than opening; with reduced motion it closes at once.
  let closing = 0;
  const close = (then) => {
    if (closing) return;
    const finish = () => { closing = 0; menu.classList.remove("closing"); if (menu.open) menu.close(); then?.(); };
    if (reduced.matches) return finish();
    menu.classList.add("closing");
    closing = setTimeout(finish, 150);
  };
  openers.forEach((b) => b.addEventListener("click", () => open(b)));
  menu.querySelector("[data-menu-close]").addEventListener("click", () => close());
  menu.addEventListener("close", () => { setExpanded(false); opener?.focus({ preventScroll: true }); });
  menu.addEventListener("cancel", (e) => { e.preventDefault(); close(); }); // Escape, with the same short exit
  // A link closes the menu first, then goes to its section (the page can't scroll while the menu is open).
  menu.querySelectorAll("[data-menu-link]").forEach((a) => a.addEventListener("click", (e) => {
    const target = document.querySelector(a.getAttribute("href"));
    if (!target) return;
    e.preventDefault();
    opener = null;
    close(() => {
      target.scrollIntoView({ behavior: reduced.matches ? "instant" : "smooth" });
      history.replaceState(null, "", a.getAttribute("href"));
      target.setAttribute("tabindex", "-1"); target.focus({ preventScroll: true });
    });
  }));
}

/* ---------- Slim bar: shown when you scroll back up past the hero, hidden as you read down ---------- */
const minibar = document.querySelector("[data-minibar]");
const heroEl = document.querySelector(".hero");
if (minibar && heroEl) {
  let last = window.scrollY, shown = false, ticking = false;
  const set = (v) => {
    if (v === shown) return;
    if (!v && minibar.contains(document.activeElement)) return; // never hide the bar from under the keyboard focus
    shown = v;
    minibar.classList.toggle("show", v);
    minibar.setAttribute("aria-hidden", String(!v));
    minibar.querySelectorAll("a, button").forEach((el) => (v ? el.removeAttribute("tabindex") : el.setAttribute("tabindex", "-1")));
  };
  minibar.addEventListener("focusin", () => set(true));
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY, past = y > heroEl.offsetHeight * 0.8;
      if (!past) set(false);
      else if (y < last - 6) set(true);
      else if (y > last + 6) set(false);
      last = y; ticking = false;
    });
  }, { passive: true });
}

/* ---------- My charts: a working mini editor. Type a song on the left, the phone shows it as the app does. ---------- */
const editor = document.querySelector("[data-editor]");
const preview = document.querySelector("[data-preview]");
if (editor && preview) {
  const CHORD = /^([A-G](?:#|b)?)([^\s/|]*)(?:\/([A-G](?:#|b)?))?$/;
  // Only letters, numbers and a few marks belong in a chord (F#m7, Bb/D, Csus4, Cmaj7(9), Bdim, C+).
  const ODD = /[^A-Za-z0-9#/+()°ø-]/;
  // For telling a row typed without bar lines ("G D Em C") from a stray line of words.
  const PLAIN_CHORD = /^[A-Ha-h](?:#|b)?(?:m|maj|min|dim|aug|sus|add|M)?\d{0,2}(?:\/[A-Ga-g](?:#|b)?)?$/;
  // Section names the app knows on a line of their own (the same list as the dashboard), with an optional number.
  const SECTION = /^(intro|prelude|verse|chorus|pre[- ]?chorus|bridge|mukhda|antara|antra|sthayi|music|interlude|instrumental|solo|hook|outro|ending|coda|alaap|sargam)(\s*\d+)?$/i;
  const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ownKeyBox = document.querySelector("[data-own-key]");
  const homeBox = document.querySelector("[data-own-home]");
  const saveState = document.querySelector("[data-save-state]");
  const status = document.querySelector("[data-editor-status]");
  let own = 0;

  // The song's key is its first chord (the dashboard has a key box; here the first chord stands in for it).
  const firstChord = () => {
    const m = /(?:^|[\s|>])([A-G](?:#|b)?)(m(?!aj))?/.exec(editor.value.replace(/\[[^\]]*\]/g, " "));
    return m ? m[1] + (m[2] || "") : null;
  };
  const MAJOR_KEYS = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  function ownKeyName(home) {
    if (!home) return "–";
    const minor = home.endsWith("m");
    const pitch = wrap(NOTE[home.replace(/m$/, "")] + own);
    return minor ? MINOR_KEYS[pitch] + "m" : MAJOR_KEYS[pitch];
  }
  function move(symbol, home) {
    if (!own || !home) return symbol;
    const key = ownKeyName(home);
    return transposeChord(symbol, wrap(own), keyUsesFlats(key), letterShift(home, key));
  }
  // A push (>G) is played just before the beat; N.C. is no chord. Both are as the dashboard reads them.
  const known = (t) => t === "-" || t === "%" || t === "N.C." || (CHORD.test(t.replace(/^>/, "")) && !ODD.test(t.replace(/^>/, "")));
  const shown = (t, home) => t === "N.C." ? t : t.startsWith(">") ? ">" + move(t.slice(1), home) : move(t, home);

  // What's wrong with a chord, and what to type instead.
  function chordProblem(t) {
    const q = `"${t}"`, rest = t.slice(1);
    if (/^H/.test(t) && known("B" + rest)) return `${q} isn't a chord the app knows. For B, type "B${rest}".`;
    if (/^[a-g]/.test(t) && known(t[0].toUpperCase() + rest)) return `Type ${q} with a capital letter: "${t[0].toUpperCase() + rest}".`;
    const plain = t.replace(/♯/g, "#").replace(/♭/g, "b");
    if (plain !== t && known(plain)) return `Type ${q} as "${plain}", with # and b.`;
    const odd = ODD.exec(t.replace(/^>/, ""));
    if (odd && /^>?[A-G]/.test(t)) return `${q} has a symbol the app can't read: "${odd[0]}". Use letters, numbers, # and b, like F#m7 or Bb/D.`;
    return `${q} isn't a chord the app knows. A chord starts with a letter from A to G, like G, Em or C/E.`;
  }

  function render() {
    const home = firstChord();
    let html = "", n = 0, prev = null, open = false, perBar = 4;
    const problems = [];
    const lines = editor.value.split("\n").map((l, i) => ({ text: l.trim(), at: i + 1 })).filter((l) => l.text);
    const loneRepeat = (l) => /^\(?\s*(?:x\s*(\d+)|(\d+)\s*x)\s*\)?$/i.exec(l || "");
    lines.forEach(({ text: line, at }, li) => {
      if (loneRepeat(line)) return; // applied to the row above it
      // A section: [Verse 1], a line ending in a colon (Verse 1:), or a section name on its own (CHORUS).
      const head = /^\[(?!note:|cue:)([^\]]+)\]$/i.exec(line)
        || (!line.includes("|") && (/^([^|[\]]{1,40}):$/.exec(line) || (SECTION.test(line) ? [, line] : null)));
      if (head) { html += `<p class="app-sec">${esc(head[1].trim())}</p>`; open = true; return; }
      const jump = /^to\s+(.+)$/i.exec(line);
      if (jump && !line.includes("|")) { html += `<p class="app-jump">To ${esc(jump[1])}</p>`; return; }
      if (!line.includes("|")) {
        const toks = line.split(/\s+/);
        problems.push({ at, text: toks.every((t) => t === "-" || PLAIN_CHORD.test(t))
          ? `Put each bar between | lines, like | ${toks.filter((t) => t !== "-").slice(0, 2).join(" | ")} |.`
          : `"${line}" isn't a section or a row of bars. Name a section in brackets, like [Verse 2].` });
        return;
      }
      if (!open) { html += `<p class="app-sec">Song</p>`; open = true; }
      const next = loneRepeat(lines[li + 1]?.text);
      const inline = /\|\s*x(\d+)\s*$/i.exec(line);
      const rep = inline ? inline : next ? [, next[1] || next[2]] : null;
      // A time signature at the start of a row (3/4 | G | D |) changes the time from there on.
      const sig = /^(\d{1,2})\/(2|4|8|16)\s*/.exec(line);
      if (sig && sig[2] === "4") perBar = Number(sig[1]);
      const body = (inline ? line.slice(0, inline.index + 1) : line).replace(/^\d{1,2}\/(?:2|4|8|16)\s*/, "");
      const cells = body.split("|").map((c) => c.trim()).filter(Boolean);
      // Two bars to a row on the phone (the app's larger text size); a long line wraps, its repeat on the last row.
      const barsHtml = cells.map((cell) => {
        const extras = [];
        const text = cell.replace(/\[(note|cue):\s*([^\]]*)\]/gi, (_, kind, words) => { extras.push(`<em class="${kind.toLowerCase()}">${esc(words)}</em>`); return " "; }).trim();
        let toks = text ? text.split(/\s+/) : [];
        if (toks.length === 1 && toks[0] === "%" && prev) toks = prev;
        const bad = toks.filter((t) => !known(t));
        bad.forEach((t) => problems.push({ at, text: chordProblem(t) }));
        // One chord fills the bar's beats; two chords in 4/4 take two beats each; typed dashes are kept.
        const beatsOf = toks.includes("-") ? toks : toks.length === 1 ? [toks[0], ...Array(Math.max(0, perBar - 1)).fill("-")] : toks.length === 2 && perBar === 4 ? [toks[0], "-", toks[1], "-"] : toks;
        if (toks.length) prev = toks;
        const cellsHtml = beatsOf.map((b) => b === "-" ? '<i class="d">-</i>' : bad.includes(b) ? `<b class="bad">${esc(b)}</b>` : `<b>${esc(shown(b, home))}</b>`).join("");
        return `<span><small>${++n}</small><span class="bar4">${cellsHtml}</span>${extras.join("")}</span>`;
      });
      for (let r = 0; r < barsHtml.length; r += 2) {
        const last = r + 2 >= barsHtml.length && rep;
        html += `<div class="app-row app-row--n" style="--n:2">${barsHtml.slice(r, r + 2).join("")}${last ? `<em class="rep">x${esc(rep[1])}</em>` : ""}</div>`;
      }
    });
    preview.innerHTML = html || '<p class="empty">Type a section like <code>[Verse 1]</code>, then a row like <code>| G - D - |</code>.</p>';
    // A section with a repeat keeps the x2 column on all its rows, so its bars line up.
    let group = [];
    const close = () => { if (group.some((row) => row.querySelector(".rep"))) group.forEach((row) => row.classList.add("rep-sec")); group = []; };
    for (const el of preview.children) { if (el.classList.contains("app-row")) group.push(el); else close(); }
    close();
    fitBeats(preview);

    // Every problem, each with its line and what to type instead (the first few, then a count).
    const seen = new Set(), list = problems.filter((p) => !seen.has(p.at + p.text) && seen.add(p.at + p.text));
    const CAP = 6;
    const out = list.length ? `<ul>${list.slice(0, CAP).map((p) => `<li><span class="line">Line ${p.at}:</span> ${esc(p.text)}</li>`).join("")}${list.length > CAP ? `<li>And ${list.length - CAP} more.</li>` : ""}</ul>` : "";
    if (status.innerHTML !== out) status.innerHTML = out;
    const name = ownKeyName(home);
    if (ownKeyBox.textContent !== name) ownKeyBox.innerHTML = `<span>${esc(name)}</span>`;
    homeBox.textContent = home || "not set";
  }
  fitters.push(() => fitBeats(preview));
  if ("ResizeObserver" in window) new ResizeObserver(() => fitBeats(preview)).observe(preview);

  // The strip's saved state, as in My charts. This demo has nothing to save, so once you edit, the state steps aside
  // (it never claims your edit is saved, or asks you to save it); Reset example brings the saved example back.
  const setSaved = (yes) => { saveState.hidden = !yes; };
  let t = 0;
  editor.addEventListener("input", () => { setSaved(false); clearTimeout(t); t = setTimeout(render, 120); });
  document.querySelector("[data-reset]")?.addEventListener("click", () => {
    clearTimeout(t);
    editor.value = editor.defaultValue;
    own = 0;
    setSaved(true);
    render();
  });
  const shiftOwn = (d) => { own += d; render(); };
  document.querySelector("[data-own-down]")?.addEventListener("click", () => shiftOwn(-1));
  document.querySelector("[data-own-up]")?.addEventListener("click", () => shiftOwn(1));
  render();
}
