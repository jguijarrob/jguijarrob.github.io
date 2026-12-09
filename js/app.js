/* PumpWatch dashboard: loads the CSVs, cleans them (analysis.js) and draws the page. */
(function () {
  "use strict";

  const { YEARS, parseCSV, cleanPumps, cleanLog, computeNumbers } = PumpWatch;
  const C = { blue: "#257de0", orange: "#f47230", aqua: "#00b894", navy: "#1f4e8c", light: "#9db8d9" };

  const eur = (n) => "€" + Math.round(n).toLocaleString("en-US");
  const eurAxis = (n) => "€" + n / 1000 + "k";
  const eurLabel = (n, compact) =>
    compact ? "€" + String(Math.round(n / 100) / 10).replace(/\.0$/, "") + "k" : eur(n);

  const $ = (id) => document.getElementById(id);

  async function loadText(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return res.text();
  }

  /* ---------- cards and table ---------- */
  function renderCards(n, m) {
    const a = m[2024];
    const b = m[2025];
    const cards = [
      ["Unplanned failures 2025", b.unplanned, `2024: ${a.unplanned}`],
      ["Money saved for the plant (EVC) 2025", eur(b.evcAll), `confirmed catches only: ${eur(b.evcConfirmed)}`],
      ["Model 4 invoice 2025", eur(b.model4), `+ ${eur(b.model4Pending)} pending technician confirmation`],
      ["Pumps in service (Model 2)", n, "P-037 replaced by P-061: counted once"],
    ];
    $("cards").innerHTML = cards
      .map(([label, value, sub]) => `<div class="card"><p class="card-label">${label}</p><p class="card-value">${value}</p><p class="card-sub">${sub}</p></div>`)
      .join("");
  }

  function renderTable(n, m) {
    const a = m[2024];
    const b = m[2025];
    const rows = [
      ["Unplanned failures", a.unplanned, b.unplanned],
      ["False alarms", a.falseAlarms, b.falseAlarms],
      ["Failures caught by PumpWatch (all alerts)", a.catches, b.catches],
      ["&nbsp;&nbsp;of which confirmed by the technician", a.confirmed, b.confirmed],
      ["Money saved, EVC (all catches)", eur(a.evcAll), eur(b.evcAll)],
      ["Money saved, EVC (confirmed catches only)", eur(a.evcConfirmed), eur(b.evcConfirmed)],
      ["Number of pumps (Model 2)", n, n],
      ["Model 4 invoice (confirmed catches × €6,000)", eur(a.model4), eur(b.model4), true],
      ["Model 4: catches pending confirmation", eur(a.model4Pending), eur(b.model4Pending)],
    ];
    $("numbers-body").innerHTML = rows
      .map(([label, x, y, hl]) => `<tr${hl ? ' class="highlight"' : ""}><th scope="row">${label}</th><td>${x}</td><td>${y}</td></tr>`)
      .join("");
    $("invoice-note").textContent =
      `The Model 4 invoice counts only catches confirmed by the technician. ` +
      `${b.pending} catches in 2025 (${eur(b.model4Pending)}) are pending confirmation; ` +
      `counting them the invoice would be ${eur(b.model4 + b.model4Pending)}.`;
  }

  /* ---------- charts ---------- */
  function chartSpecs(events, m) {
    const failures = [
      { name: "Caught, confirmed", color: C.blue, labelColor: "#fff", values: YEARS.map((y) => m[y].confirmed) },
      { name: "Caught, not confirmed", color: C.aqua, values: YEARS.map((y) => m[y].pending) },
      { name: "Missed (unplanned failure)", color: C.orange, values: YEARS.map((y) => m[y].unplanned) },
    ];
    const evc = [
      { name: "All catches", color: C.navy, values: YEARS.map((y) => m[y].evcAll) },
      { name: "Confirmed catches only", color: C.light, values: YEARS.map((y) => m[y].evcConfirmed) },
    ];
    const models = [
      ["Model 2\nper pump", "model2"],
      ["Model 4\nper catch", "model4"],
      ["Model 5\n30 % savings", "model5"],
    ];
    const contracts = YEARS.map((y, i) => ({
      name: String(y),
      color: i === 0 ? C.light : C.navy,
      values: models.map(([, k]) => m[y][k]),
    }));

    // events per quarter
    const quarters = [];
    YEARS.forEach((y) => [1, 2, 3, 4].forEach((q) => quarters.push([y, q])));
    const perQuarter = (test) => quarters.map(([y, q]) => events.filter((e) => e.year === y && e.quarter === q && test(e)).length);
    const timeline = [
      { name: "Unplanned failures", color: C.orange, values: perQuarter((e) => e.type === "unplanned_failure") },
      { name: "Catches (planned repairs)", color: C.blue, values: perQuarter((e) => e.isCatch) },
      { name: "False alarms", color: C.aqua, values: perQuarter((e) => e.type === "false_alarm_check") },
    ];

    // events by plant area
    const areas = {};
    events.forEach((e) => {
      if (!(e.isCatch || e.type === "unplanned_failure")) return;
      areas[e.area] = areas[e.area] || { catches: 0, failures: 0 };
      if (e.isCatch) areas[e.area].catches++;
      else areas[e.area].failures++;
    });
    const areaNames = Object.keys(areas).sort((x, y) => areas[y].catches + areas[y].failures - (areas[x].catches + areas[x].failures));
    const byArea = [
      { name: "Catches", color: C.blue, values: areaNames.map((a) => areas[a].catches) },
      { name: "Unplanned failures", color: C.orange, values: areaNames.map((a) => areas[a].failures) },
    ];

    return { failures, evc, models, contracts, timeline, quarters, areaNames, byArea };
  }

  function drawCharts(s) {
    Charts.barChart($("chart-failures"), {
      categories: YEARS.map(String), series: s.failures, stacked: true, height: 300,
      yWidth: 34, ariaLabel: "Failures per year, caught and missed",
    });
    Charts.barChart($("chart-evc"), {
      categories: YEARS.map(String), series: s.evc, height: 300, yWidth: 52,
      yFormat: eurAxis, labelFormat: eurLabel, ariaLabel: "Money saved for the plant per year",
    });
    Charts.barChart($("chart-contracts"), {
      categories: s.models.map(([label]) => label), series: s.contracts, height: 300, yWidth: 52,
      yFormat: eurAxis, labelFormat: eurLabel, ariaLabel: "Cost of each contract per year",
    });
    Charts.hBarChart($("chart-areas"), {
      categories: s.areaNames, series: s.byArea, ariaLabel: "Catches and unplanned failures by plant area",
    });
    Charts.lineChart($("chart-timeline"), {
      categories: s.quarters.map(([y, q]) => "Q" + q + "\n" + y), series: s.timeline, height: 300,
      ariaLabel: "Events per quarter",
    });
  }

  /* ---------- start ---------- */
  async function main() {
    try {
      const [pumpsText, logText] = await Promise.all([loadText("data/pumps.csv"), loadText("data/maintenance_log.csv")]);
      const pumps = cleanPumps(parseCSV(pumpsText));
      const events = cleanLog(parseCSV(logText), pumps);
      const { nPumps, byYear } = computeNumbers(events, pumps);
      const specs = chartSpecs(events, byYear);

      renderCards(nPumps, byYear);
      renderTable(nPumps, byYear);
      Charts.legend($("legend-failures"), specs.failures);
      Charts.legend($("legend-evc"), specs.evc);
      Charts.legend($("legend-contracts"), specs.contracts);
      Charts.legend($("legend-areas"), specs.byArea);
      Charts.legend($("legend-timeline"), specs.timeline);
      drawCharts(specs);

      let timer;
      window.addEventListener("resize", () => {
        clearTimeout(timer);
        timer = setTimeout(() => drawCharts(specs), 150);
      });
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
