"use strict";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MAX_WIDTH = { small: 3, medium: 8, large: Infinity };
const SUN_LABELS = { full: "Full sun", part: "Part sun", shade: "Shade" };
const MOISTURE_LABELS = { dry: "Dry", average: "Average", wet: "Wet" };
const TYPE_LABELS = {
  tree: "Tree",
  shrub: "Shrub",
  perennial: "Perennial",
  grass: "Grass",
  groundcover: "Groundcover",
  fern: "Fern",
  vine: "Vine",
};
const STORAGE_KEY = "atlanta-native-plants:saved";
const MAX_RESULTS = 15;
// Season for each month, January first. Used to color bloom cells.
const SEASONS = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "fall", "fall", "fall", "winter"];

let plants = [];
let ranked = [];
let saved = loadSaved();
let invasives = [];
let showTab = () => {};

const $ = (id) => document.getElementById(id);

/* ---------- small helpers ---------- */

// Build DOM nodes without innerHTML so data can never be interpreted as markup.
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "class") node.className = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined) continue;
    node.append(typeof child === "object" ? child : document.createTextNode(String(child)));
  }
  return node;
}

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function loadSaved() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSaved() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    /* storage may be unavailable (private mode); the list just won't persist */
  }
}

function monthText(months) {
  if (!months.length) return "Grown for foliage";
  const sorted = [...months].sort((a, b) => a - b);
  const parts = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i <= sorted.length; i++) {
    const cur = sorted[i];
    if (cur !== prev + 1) {
      parts.push(start === prev ? MONTHS[start - 1] : `${MONTHS[start - 1]} to ${MONTHS[prev - 1]}`);
      start = cur;
    }
    prev = cur;
  }
  return parts.join(", ");
}

function sizeText(p) {
  return `${p.height_ft} ft tall, ${p.width_ft} ft wide`;
}

/* ---------- filtering and ranking ---------- */

function getFilters() {
  const data = new FormData($("quiz"));
  return {
    sun: data.get("sun"),
    moisture: data.get("moisture"),
    space: data.get("space"),
    goals: data.getAll("goal"),
  };
}

function matches(p, f) {
  if (!p.sun.includes(f.sun)) return false;
  if (!p.moisture.includes(f.moisture)) return false;
  if (p.width_ft > MAX_WIDTH[f.space]) return false;
  if (f.goals.includes("tidy") && p.tidy < 4) return false;
  if (f.goals.includes("evergreen") && !p.evergreen) return false;
  if (f.goals.includes("winter") && p.winter_interest.length === 0) return false;
  return true;
}

function score(p, f) {
  let s = p.wildlife_value;
  if (f.goals.includes("pollinators") && (p.wildlife.includes("bees") || p.wildlife.includes("butterflies"))) s += 3;
  if (f.goals.includes("birds") && p.wildlife.includes("birds")) s += 3;
  if (f.goals.includes("hummingbirds") && p.wildlife.includes("hummingbirds")) s += 3;
  if (f.goals.includes("host") && p.host_for.length > 0) s += 3;
  return s;
}

function topPicksByLayer(list) {
  const seen = new Set();
  const picks = [];
  for (const p of list) {
    if (!seen.has(p.type)) {
      seen.add(p.type);
      picks.push(p);
    }
  }
  return picks;
}

/* ---------- rendering ---------- */

function renderCalendar(container, list, emptyMessage) {
  clear(container);
  const withBloom = list.filter((p) => p.bloom_months.length > 0);
  if (withBloom.length === 0) {
    if (emptyMessage) container.append(el("p", { class: "muted" }, emptyMessage));
    return;
  }

  const grid = el("div", { class: "cal", role: "group", "aria-label": "Bloom calendar" });
  grid.append(el("div", { class: "cal-name cal-head" }, "Plant"));
  MONTHS.forEach((m) => grid.append(el("div", { class: "cal-head" }, m)));

  for (const p of withBloom) {
    grid.append(el("div", { class: "cal-name", title: p.common }, p.common));
    MONTHS.forEach((m, i) => {
      const on = p.bloom_months.includes(i + 1);
      grid.append(
        el("div", {
          class: on ? `cell on s-${SEASONS[i]}` : "cell",
          title: on ? `${p.common} blooms in ${m}` : "",
        })
      );
    });
  }

  const counts = MONTHS.map((_, i) => withBloom.filter((p) => p.bloom_months.includes(i + 1)).length);
  grid.append(el("div", { class: "cal-name cal-total" }, "Plants in bloom"));
  counts.forEach((n) => {
    const level = n === 0 ? "" : ` c${Math.min(n, 4)}`;
    grid.append(el("div", { class: `count${level}` }, n === 0 ? "" : n));
  });

  const gaps = MONTHS.filter((_, i) => counts[i] === 0);
  container.append(el("div", { class: "cal-scroll" }, grid));
  container.append(
    el(
      "p",
      { class: "muted" },
      gaps.length === 0 ? "Something is in bloom every month." : `No blooms in: ${gaps.join(", ")}.`
    )
  );
}

// A thin twelve-month strip: colored months are when the plant blooms.
function bloomStrip(p) {
  return el(
    "div",
    { class: "bloom-strip", role: "img", "aria-label": `Blooms: ${monthText(p.bloom_months)}` },
    MONTHS.map((_, i) => el("span", { class: p.bloom_months.includes(i + 1) ? `on s-${SEASONS[i]}` : "" }))
  );
}

function plantCard(p) {
  const isSaved = saved.includes(p.id);
  const facts = [
    ["Size", sizeText(p)],
    ["Blooms", monthText(p.bloom_months)],
    ["Supports", p.wildlife.length ? p.wildlife.join(", ") : "Habitat and ground cover"],
  ];
  if (p.host_for.length) facts.push(["Host plant for", p.host_for.join(", ")]);
  if (p.winter_interest.length) facts.push(["Winter interest", p.winter_interest.join(", ")]);

  return el(
    "article",
    { class: "plant" },
    bloomStrip(p),
    p.photo ? el("img", { src: p.photo, alt: p.common, loading: "lazy" }) : null,
    p.photo && p.photo_credit ? el("p", { class: "credit" }, p.photo_credit) : null,
    el("h3", {}, p.common),
    el("p", { class: "sci" }, p.scientific),
    el(
      "ul",
      { class: "tags" },
      el("li", {}, TYPE_LABELS[p.type] || p.type),
      el("li", {}, p.sun.map((s) => SUN_LABELS[s]).join(" / ")),
      el("li", {}, p.moisture.map((m) => MOISTURE_LABELS[m]).join(" / ")),
      p.evergreen ? el("li", {}, "Evergreen") : null,
      p.winter_interest.length ? el("li", {}, "Winter interest") : null,
      el("li", {}, `Tidiness ${p.tidy}/5`)
    ),
    el(
      "dl",
      { class: "facts" },
      facts.map(([label, value]) => el("div", {}, el("dt", {}, `${label}: `), el("dd", {}, value)))
    ),
    el("p", { class: "facts" }, p.notes),
    el(
      "button",
      {
        type: "button",
        class: "btn secondary small",
        "aria-pressed": String(isSaved),
        onclick: () => toggleSaved(p.id),
      },
      isSaved ? "Remove from my list" : "Add to my list"
    )
  );
}

function renderResults() {
  const container = $("results");
  clear(container);
  if (ranked.length === 0) {
    container.append(
      el(
        "section",
        { class: "card" },
        el("h2", {}, "No matches"),
        el("p", {}, "Nothing in the starter list fits all of those answers. Try loosening a goal, choosing a larger space, or changing the moisture or sun level.")
      )
    );
    return;
  }

  const shown = ranked.slice(0, MAX_RESULTS);
  const picks = topPicksByLayer(ranked);
  const calendarBox = el("div");

  container.append(
    el(
      "section",
      { class: "card" },
      el("h2", {}, `${ranked.length} match${ranked.length === 1 ? "" : "es"}`),
      el("p", { class: "muted" }, "Top pick for each layer of the planting:"),
      el("ul", { class: "picks" }, picks.map((p) => el("li", {}, `${TYPE_LABELS[p.type]}: ${p.common}`))),
      el("div", { class: "cards" }, shown.map(plantCard)),
      ranked.length > shown.length
        ? el("p", { class: "muted" }, `Showing the top ${shown.length} of ${ranked.length}. Add goals to narrow the list.`)
        : null
    ),
    el("section", { class: "card" }, el("h2", {}, "Bloom calendar for these results"), calendarBox)
  );
  renderCalendar(calendarBox, shown, "");
}

function renderSaved() {
  const list = saved.map((id) => plants.find((p) => p.id === id)).filter(Boolean);
  const box = $("saved");
  clear(box);

  if (list.length === 0) {
    box.append(el("p", { class: "muted" }, "Nothing saved yet. Use \"Add to my list\" on any plant."));
  } else {
    box.append(
      el(
        "ul",
        {},
        list.map((p) =>
          el(
            "li",
            {},
            `${p.common} (${p.scientific}), ${TYPE_LABELS[p.type] || p.type}, blooms ${monthText(p.bloom_months)}`,
            el("button", { type: "button", class: "linklike", onclick: () => toggleSaved(p.id) }, "remove")
          )
        )
      )
    );
  }
  renderCalendar($("saved-calendar"), list, "");
}

/* ---------- actions ---------- */

function toggleSaved(id) {
  saved = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id];
  persistSaved();
  renderSaved();
  renderCatalog();
  if (ranked.length) renderResults();
}

function onSubmit(event) {
  event.preventDefault();
  if (plants.length === 0) return;
  const f = getFilters();
  ranked = plants
    .filter((p) => matches(p, f))
    .map((p) => ({ p, s: score(p, f) }))
    .sort((a, b) => b.s - a.s || a.p.common.localeCompare(b.p.common))
    .map((x) => x.p);
  renderResults();
  $("results").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function copyList() {
  const lines = saved
    .map((id) => plants.find((p) => p.id === id))
    .filter(Boolean)
    .map((p) => `${p.common} (${p.scientific}): ${TYPE_LABELS[p.type] || p.type}, ${sizeText(p)}, blooms ${monthText(p.bloom_months)}`);
  const status = $("copy-status");
  if (lines.length === 0) {
    status.textContent = "Your list is empty.";
    return;
  }
  try {
    await navigator.clipboard.writeText(lines.join("\n"));
    status.textContent = "Copied to clipboard.";
  } catch {
    status.textContent = "Couldn't copy automatically. Select the list above and copy it manually.";
  }
}

function clearList() {
  saved = [];
  persistSaved();
  renderSaved();
  renderCatalog();
  if (ranked.length) renderResults();
  $("copy-status").textContent = "";
}

/* ---------- tabs ---------- */

function setupTabs() {
  const tabs = [$("tab-find"), $("tab-catalog"), $("tab-avoid")];
  const panels = {
    "tab-find": $("panel-find"),
    "tab-catalog": $("panel-catalog"),
    "tab-avoid": $("panel-avoid"),
  };

  const select = (tab) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      panels[t.id].hidden = !on;
    });
  };

  showTab = (id) => select($(id));

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      const step = event.key === "ArrowRight" ? 1 : tabs.length - 1;
      const next = tabs[(i + step) % tabs.length];
      select(next);
      next.focus();
    });
  });
}

/* ---------- full catalog ---------- */

function fillSelect(select, allLabel, labels) {
  select.append(el("option", { value: "" }, allLabel));
  for (const [value, label] of Object.entries(labels)) {
    select.append(el("option", { value }, label));
  }
}

function setupCatalog() {
  fillSelect($("cat-type"), "All types", TYPE_LABELS);
  fillSelect($("cat-sun"), "Any sun", SUN_LABELS);
  fillSelect($("cat-moisture"), "Any moisture", MOISTURE_LABELS);
  $("cat-search").addEventListener("input", renderCatalog);
  ["cat-type", "cat-sun", "cat-moisture", "cat-sort"].forEach((id) =>
    $(id).addEventListener("change", renderCatalog)
  );
}

function catalogRows() {
  const query = $("cat-search").value.trim().toLowerCase();
  const type = $("cat-type").value;
  const sun = $("cat-sun").value;
  const moisture = $("cat-moisture").value;
  const sort = $("cat-sort").value;

  const rows = plants.filter((p) => {
    if (type && p.type !== type) return false;
    if (sun && !p.sun.includes(sun)) return false;
    if (moisture && !p.moisture.includes(moisture)) return false;
    if (query) {
      const haystack = [p.common, p.scientific, p.type, p.notes, ...p.wildlife, ...p.host_for, ...p.winter_interest]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  const firstBloom = (p) => (p.bloom_months.length ? Math.min(...p.bloom_months) : 13);
  const byName = (a, b) => a.common.localeCompare(b.common);
  const sorters = {
    name: byName,
    type: (a, b) => a.type.localeCompare(b.type) || byName(a, b),
    size: (a, b) => a.height_ft - b.height_ft || byName(a, b),
    bloom: (a, b) => firstBloom(a) - firstBloom(b) || byName(a, b),
  };
  return rows.sort(sorters[sort] || byName);
}

function catalogRow(p) {
  const isSaved = saved.includes(p.id);
  const extras = [...p.wildlife];
  if (p.winter_interest.length) extras.push(`winter: ${p.winter_interest.join(", ")}`);

  return el(
    "tr",
    {},
    el(
      "td",
      { class: "photo-cell" },
      p.photo ? el("img", { class: "thumb", src: p.photo, alt: p.common, loading: "lazy" }) : null,
      p.photo && p.photo_credit ? el("div", { class: "credit" }, p.photo_credit) : null
    ),
    el("th", { scope: "row" }, el("span", { class: "cat-name" }, p.common), el("br"), el("span", { class: "sci" }, p.scientific)),
    el("td", {}, TYPE_LABELS[p.type] || p.type),
    el("td", {}, p.sun.map((s) => SUN_LABELS[s]).join(", ")),
    el("td", {}, p.moisture.map((m) => MOISTURE_LABELS[m]).join(", ")),
    el("td", {}, `${p.height_ft} x ${p.width_ft} ft`),
    el("td", {}, monthText(p.bloom_months)),
    el("td", {}, extras.length ? extras.join("; ") : "None listed"),
    el("td", { class: "notes" }, p.notes),
    el(
      "td",
      {},
      el(
        "button",
        {
          type: "button",
          class: "btn secondary small",
          "aria-pressed": String(isSaved),
          onclick: () => toggleSaved(p.id),
        },
        isSaved ? "Remove" : "Add"
      )
    )
  );
}

function renderCatalog() {
  const rows = catalogRows();
  const body = $("cat-body");
  clear(body);
  $("cat-count").textContent = `Showing ${rows.length} of ${plants.length} plants`;
  if (rows.length === 0) {
    body.append(el("tr", {}, el("td", { colspan: "10" }, "No plants match those filters.")));
    return;
  }
  rows.forEach((p) => body.append(catalogRow(p)));
}

/* ---------- hero bloom ribbon ---------- */

function renderRibbon() {
  const ribbon = $("bloom-ribbon");
  if (!ribbon) return;
  clear(ribbon);

  // Prefer plants that feed pollinators, since those are the blooms people go looking for.
  const feedsPollinators = (p) => p.wildlife.some((w) => ["bees", "butterflies", "hummingbirds"].includes(w));

  const featured = new Set();

  MONTHS.forEach((name, i) => {
    const inBloom = plants
      .filter((p) => p.bloom_months.includes(i + 1))
      .sort(
        (a, b) =>
          Number(feedsPollinators(b)) - Number(feedsPollinators(a)) ||
          b.wildlife_value - a.wildlife_value ||
          a.common.localeCompare(b.common)
      );
    // Vary the names across months: take the best pollinator plant not already featured.
    const fresh = inBloom.find((p) => feedsPollinators(p) && !featured.has(p.id));
    const standout = fresh || inBloom[0];
    if (standout) featured.add(standout.id);

    ribbon.append(
      el(
        "li",
        { class: `rib s-${SEASONS[i]}` },
        el("span", { class: "rib-n" }, inBloom.length || ""),
        el("span", { class: "rib-bar", style: `--n:${inBloom.length}` }),
        el("span", { class: "rib-month" }, name),
        el("span", { class: "rib-plant" }, standout ? standout.common : "Quiet month")
      )
    );
  });

  $("ribbon-caption").textContent =
    `Native plants in bloom each month, from the ${plants.length} in this catalog. ` +
    "Taller bars mean more plants flowering, and the name is a pollinator favorite for that month. " +
    "Winter is quiet, so look for berries, bark, and evergreens.";
}

/* ---------- avoid and swap ---------- */

function goToCatalog(plant) {
  $("cat-type").value = "";
  $("cat-sun").value = "";
  $("cat-moisture").value = "";
  $("cat-sort").value = "name";
  $("cat-search").value = plant.common;
  renderCatalog();
  showTab("tab-catalog");
  $("panel-catalog").scrollIntoView({ behavior: "smooth", block: "start" });
}

function plantChips(ids) {
  return ids
    .map((id) => plants.find((p) => p.id === id))
    .filter(Boolean)
    .map((p) =>
      el("li", {}, el("button", { type: "button", class: "chip", onclick: () => goToCatalog(p) }, p.common))
    );
}

function avoidCard(item) {
  const recommended = [
    ...plantChips(item.recommended_ids),
    ...item.recommended_other.map((name) => el("li", { class: "chip plain" }, name)),
  ];
  const suggested = plantChips(item.suggested_ids);

  return el(
    "article",
    { class: "plant avoid" },
    item.photo ? el("img", { src: item.photo, alt: item.common, loading: "lazy" }) : null,
    item.photo && item.photo_credit ? el("p", { class: "credit" }, item.photo_credit) : null,
    el("h3", {}, item.common),
    el("p", { class: "sci" }, item.scientific),
    el("p", {}, item.why),
    recommended.length
      ? el("div", {}, el("p", { class: "label" }, `Native swaps recommended by ${item.recommended_source}`), el("ul", { class: "chips" }, recommended))
      : null,
    suggested.length
      ? el("div", {}, el("p", { class: "label" }, "Ideas from this catalog"), el("ul", { class: "chips" }, suggested))
      : null
  );
}

function renderAvoid() {
  const box = $("avoid-list");
  clear(box);
  if (invasives.length === 0) {
    box.append(el("p", { class: "muted" }, "The avoid list couldn't be loaded."));
    return;
  }
  invasives.forEach((item) => box.append(avoidCard(item)));
}

async function init() {
  setupTabs();
  $("quiz").addEventListener("submit", onSubmit);
  $("copy-list").addEventListener("click", copyList);
  $("print-list").addEventListener("click", () => window.print());
  $("clear-list").addEventListener("click", clearList);

  try {
    const response = await fetch("plants.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const raw = await response.json();
    // Older entries without a winter_interest field are treated as having none.
    plants = raw.map((p) => ({ ...p, winter_interest: p.winter_interest || [] }));
  } catch (error) {
    $("status").textContent =
      "Couldn't load plants.json. If you opened index.html straight from your files, run a local server instead (see the README).";
    $("cat-count").textContent = "The plant list couldn't be loaded.";
    return;
  }
  renderRibbon();
  renderSaved();
  setupCatalog();
  renderCatalog();

  try {
    const response = await fetch("invasives.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    invasives = await response.json();
  } catch (error) {
    invasives = [];
  }
  renderAvoid();
}

init();
