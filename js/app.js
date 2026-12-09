/* PumpWatch dashboard: loads the CSVs, cleans them (analysis.js), and redraws the page
   when the plant manager changes the year or how catches are counted. */
(function () {
  "use strict";

  const { YEARS, PRICE, parseCSV, cleanPumps, cleanLog, computeNumbers, computeQuarters } = PumpWatch;
  const C = { blue: "#257de0", orange: "#f47230", aqua: "#00b894", navy: "#1f4e8c", light: "#9db8d9" };

  const state = { year: "all", basis: "confirmed" };
  let data = null; // { nPumps, byYear, quarters, events }

  const eur = (n) => "€" + Math.round(n).toLocaleString("en-US");
  const eurAxis = (n) => "€" + n / 1000 + "k";
  const eurLabel = (n, compact) =>
    compact ? "€" + String(Math.round(n / 100) / 10).replace(/\.0$/, "") + "k" : eur(n);
  const $ = (id) => document.getElementById(id);

  /* ---------- what is selected ---------- */
  const years = () => (state.year === "all" ? YEARS : [Number(state.year)]);
  const periodLabel = () => (state.year === "all" ? "2024-2025" : state.year);
  const confirmedOnly = () => state.basis === "confirmed";
  const basisLabel = () => (confirmedOnly() ? "Confirmed catches only" : "All alerts counted");

  // figures for one year (or one quarter) under the chosen way of counting catches
  function view(m) {
    const catches = confirmedOnly() ? m.confirmed : m.catches;
    const evc = confirmedOnly() ? m.evcConfirmed : m.evcAll;
    return { catches, evc };
  }
  function contracts(m) {
    const { evc } = view(m);
    return {
      model2: m.model2,
      model4: confirmedOnly() ? m.model4 : m.model4All,
      model5: PRICE.share * evc,
    };
  }
  const sum = (list, fn) => list.reduce((s, x) => s + fn(x), 0);

  /* ---------- cards ---------- */
  function renderCards() {
    const ms = years().map((y) => data.byYear[y]);
    const unplanned = sum(ms, (m) => m.unplanned);
    const caughtAll = sum(ms, (m) => m.catches);
    const evc = sum(ms, (m) => view(m).evc);
    const invoice = sum(ms, (m) => contracts(m).model4);
    const pending = confirmedOnly() ? sum(ms, (m) => m.model4Pending) : 0;
    const p = periodLabel();

    const cards = [
      [`Unplanned failures ${p}`, unplanned, `${caughtAll} caught by PumpWatch (planned repairs)`],
      [`Money saved for the plant (EVC) ${p}`, eur(evc), basisLabel().toLowerCase()],
      [`Model 4 invoice ${p}`, eur(invoice),
        pending ? `+ ${eur(pending)} pending technician confirmation` : "every alert counted"],
      ["Pumps in service (Model 2)", data.nPumps, "P-037 replaced by P-061: counted once"],
    ];
    $("cards").innerHTML = cards
      .map(([label, value, sub]) =>
        `<div class="card"><p class="card-label">${label}</p><p class="card-value">${value}</p><p class="card-sub">${sub}</p></div>`)
      .join("");
  }

  /* ---------- table ---------- */
  function renderTable() {
    const ys = years();
    const all = ys.length > 1;
    const rows = [
      ["Unplanned failures", (m) => m.unplanned, String],
      ["False alarms", (m) => m.falseAlarms, String],
      ["Failures caught by PumpWatch (all alerts)", (m) => m.catches, String],
      ["&nbsp;&nbsp;of which confirmed by the technician", (m) => m.confirmed, String],
      ["Money saved, EVC (all catches)", (m) => m.evcAll, eur],
      ["Money saved, EVC (confirmed catches only)", (m) => m.evcConfirmed, eur],
      ["Number of pumps (Model 2)", () => data.nPumps, String, false, false],
      ["Model 4 invoice (confirmed catches × €6,000)", (m) => m.model4, eur, true],
      ["Model 4: catches pending confirmation", (m) => m.model4Pending, eur],
    ];
    $("numbers-head").innerHTML =
      `<tr><th scope="col"></th>${ys.map((y) => `<th scope="col">${y}</th>`).join("")}${all ? '<th scope="col">Total</th>' : ""}</tr>`;
    $("numbers-body").innerHTML = rows
      .map(([label, get, fmt, hl, summable]) => {
        const cells = ys.map((y) => `<td>${fmt(get(data.byYear[y]))}</td>`).join("");
        const total = all
          ? `<td>${summable === false ? fmt(get()) : fmt(sum(ys.map((y) => data.byYear[y]), get))}</td>`
          : "";
        return `<tr${hl ? ' class="highlight"' : ""}><th scope="row">${label}</th>${cells}${total}</tr>`;
      })
      .join("");

    const ms = ys.map((y) => data.byYear[y]);
    const pending = sum(ms, (m) => m.pending);
    const pendingEur = sum(ms, (m) => m.model4Pending);
    const invoice = sum(ms, (m) => m.model4);
    $("invoice-note").textContent = pending
      ? `The Model 4 invoice counts only catches confirmed by the technician. ${pending} catches in ${periodLabel()} ` +
        `(${eur(pendingEur)}) are pending confirmation; counting them the invoice would be ${eur(invoice + pendingEur)}.`
      : `All catches in ${periodLabel()} are confirmed by the technician.`;
  }

  /* ---------- charts ---------- */
  function periods() {
    // one bar per year when both years are shown, one bar per quarter for a single year
    if (state.year === "all") {
      return YEARS.map((y) => ({ label: String(y), m: data.byYear[y] }));
    }
    return data.quarters
      .filter((q) => q.year === Number(state.year))
      .map((q) => ({ label: "Q" + q.quarter, m: q }));
  }

  function drawAll() {
    const ys = years();
    const per = periods();
    const unit = state.year === "all" ? "year" : "quarter";
    const sel = data.events.filter((e) => ys.indexOf(e.year) >= 0);
    const countsAsCatch = (e) => e.isCatch && (!confirmedOnly() || e.confirmed);

    // 1 · failures
    $("t-failures").textContent = `Failures per ${unit}: caught and missed`;
    const failures = confirmedOnly()
      ? [
          { name: "Caught, confirmed", color: C.blue, labelColor: "#fff", values: per.map((p) => p.m.confirmed) },
          { name: "Caught, not confirmed", color: C.aqua, values: per.map((p) => p.m.pending) },
          { name: "Missed (unplanned failure)", color: C.orange, values: per.map((p) => p.m.unplanned) },
        ]
      : [
          { name: "Caught (all alerts)", color: C.blue, labelColor: "#fff", values: per.map((p) => p.m.catches) },
          { name: "Missed (unplanned failure)", color: C.orange, values: per.map((p) => p.m.unplanned) },
        ];
    Charts.legend($("legend-failures"), failures);
    Charts.barChart($("chart-failures"), {
      categories: per.map((p) => p.label), series: failures, stacked: true, height: 300, yWidth: 34, integer: true,
      ariaLabel: `Failures per ${unit}, caught and missed`,
    });

    // 2 · EVC
    $("t-evc").textContent = `Money saved for the plant (EVC) per ${unit}`;
    $("s-evc").textContent = `${basisLabel()}: catches × €20,000 saved, minus false alarms × €800`;
    const evc = [{ name: basisLabel(), color: C.navy, values: per.map((p) => view(p.m).evc) }];
    Charts.legend($("legend-evc"), evc);
    Charts.barChart($("chart-evc"), {
      categories: per.map((p) => p.label), series: evc, height: 300, yWidth: 52,
      yFormat: eurAxis, labelFormat: eurLabel, ariaLabel: `Money saved per ${unit}`,
    });

    // 3 · contracts (always per year)
    const models = [["Model 2\nper pump", "model2"], ["Model 4\nper catch", "model4"], ["Model 5\n30 % savings", "model5"]];
    const contractSeries = ys.map((y) => ({
      name: String(y), color: y === 2024 ? C.light : C.navy,
      values: models.map(([, k]) => contracts(data.byYear[y])[k]),
    }));
    $("s-contracts").textContent = `${basisLabel()}. ` + (confirmedOnly()
      ? "The Model 4 invoice leaves out the catches pending confirmation."
      : "The Model 4 invoice would include the catches still pending confirmation.");
    Charts.legend($("legend-contracts"), contractSeries);
    Charts.barChart($("chart-contracts"), {
      categories: models.map(([label]) => label), series: contractSeries, height: 300, yWidth: 52,
      yFormat: eurAxis, labelFormat: eurLabel, ariaLabel: "Cost of each contract",
    });

    // 4 · areas
    const areas = {};
    sel.forEach((e) => {
      if (!(countsAsCatch(e) || e.type === "unplanned_failure")) return;
      areas[e.area] = areas[e.area] || { catches: 0, failures: 0 };
      if (e.type === "unplanned_failure") areas[e.area].failures++;
      else areas[e.area].catches++;
    });
    const names = Object.keys(areas).sort((a, b) => areas[b].catches + areas[b].failures - (areas[a].catches + areas[a].failures));
    const byArea = [
      { name: "Catches", color: C.blue, values: names.map((a) => areas[a].catches) },
      { name: "Unplanned failures", color: C.orange, values: names.map((a) => areas[a].failures) },
    ];
    $("s-areas").textContent = `Catches and unplanned failures, ${periodLabel()}`;
    Charts.legend($("legend-areas"), byArea);
    Charts.hBarChart($("chart-areas"), {
      categories: names, series: byArea, ariaLabel: "Catches and unplanned failures by plant area",
    });

    // 5 · quarters of the selected year(s)
    const quarters = data.quarters.filter((q) => ys.indexOf(q.year) >= 0);
    const timeline = [
      { name: "Unplanned failures", color: C.orange, values: quarters.map((q) => q.unplanned) },
      { name: confirmedOnly() ? "Catches (confirmed)" : "Catches (all alerts)", color: C.blue,
        values: quarters.map((q) => (confirmedOnly() ? q.confirmed : q.catches)) },
      { name: "False alarms", color: C.aqua, values: quarters.map((q) => q.falseAlarms) },
    ];
    $("s-timeline").textContent = `Unplanned failures, catches and false alarms, ${periodLabel()}`;
    Charts.legend($("legend-timeline"), timeline);
    Charts.lineChart($("chart-timeline"), {
      categories: quarters.map((q) => "Q" + q.quarter + "\n" + q.year), series: timeline, height: 300,
      ariaLabel: "Events per quarter",
    });
  }

  function render() {
    renderCards();
    renderTable();
    drawAll();
    document.querySelectorAll(".segmented button").forEach((b) => {
      b.setAttribute("aria-pressed", String(state[b.dataset.group] === b.dataset.value));
    });
  }

  /* ---------- start ---------- */
  async function loadText(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return res.text();
  }

  async function main() {
    try {
      const [pumpsText, logText] = await Promise.all([loadText("data/pumps.csv"), loadText("data/maintenance_log.csv")]);
      const pumps = cleanPumps(parseCSV(pumpsText));
      const evs = cleanLog(parseCSV(logText), pumps);
      const { nPumps, byYear } = computeNumbers(evs, pumps);
      data = { nPumps, byYear, quarters: computeQuarters(evs), events: evs };

      document.querySelectorAll(".segmented button").forEach((b) =>
        b.addEventListener("click", () => {
          state[b.dataset.group] = b.dataset.value;
          render();
        })
      );
      let timer;
      window.addEventListener("resize", () => {
        clearTimeout(timer);
        timer = setTimeout(drawAll, 150);
      });

      render();
      document.body.classList.add("ready");
    } catch (err) {
      $("error").hidden = false;
      $("error").textContent =
        "Could not load the data. If you opened index.html directly from disk, serve the folder instead " +
        "(for example: python3 -m http.server) or use the GitHub Pages link. " + err.message;
    }
  }

  main();
})();
