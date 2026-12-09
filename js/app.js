/* PumpWatch dashboard: loads the CSVs, cleans them (analysis.js) and draws the page. */
(function () {
  "use strict";

  const { YEARS, parseCSV, cleanPumps, cleanLog, computeNumbers, computeQuarters } = PumpWatch;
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
      .map(([label, value, sub]) =>
        `<div class="card"><p class="card-label">${label}</p><p class="card-value">${value}</p><p class="card-sub">${sub}</p></div>`)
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

    const quarters = computeQuarters(events);
    const timeline = [
      { name: "Unplanned failures", color: C.orange, values: quarters.map((q) => q.unplanned) },
      { name: "Catches (planned repairs)", color: C.blue, values: quarters.map((q) => q.catches) },
      { name: "False alarms", color: C.aqua, values: quarters.map((q) => q.falseAlarms) },
    ];

    const areas = {};
    events.forEach((e) => {
      if (!(e.isCatch || e.type === "unplanned_failure")) return;
      areas[e.area] = areas[e.area] || { catches: 0, failures: 0 };
      if (e.isCatch) areas[e.area].catches++;
      else areas[e.area].failures++;
    });
    const areaNames = Object.keys(areas).sort(
      (x, y) => areas[y].catches + areas[y].failures - (areas[x].catches + areas[x].failures)
    );
    const byArea = [
      { name: "Catches", color: C.blue, values: areaNames.map((a) => areas[a].catches) },
      { name: "Unplanned failures", color: C.orange, values: areaNames.map((a) => areas[a].failures) },
    ];

    return { failures, evc, models, contracts, timeline, quarters, areaNames, byArea };
  }

  function drawCharts(s) {
    Charts.barChart($("chart-failures"), {
      categories: YEARS.map(String), series: s.failures, stacked: true, height: 300, yWidth: 34, integer: true,
      ariaLabel: "Failures per year, caught and missed",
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
      categories: s.quarters.map((q) => "Q" + q.quarter + "\n" + q.year), series: s.timeline, height: 300,
      ariaLabel: "Events per quarter",
    });
  }

  /* ---------- invoice tab ---------- */
  function setupInvoice(events, byYear) {
    const select = $("invoice-year");
    select.innerHTML = YEARS.map((y) => `<option value="${y}">${y}</option>`).join("");
    select.value = String(YEARS[YEARS.length - 1]);
    let current;

    function show() {
      current = Invoice.build(Number(select.value), events, byYear);
      $("invoice-paper").innerHTML = Invoice.toSVG(current.ops);
    }
    select.addEventListener("change", show);
    $("invoice-download").addEventListener("click", () => {
      const url = URL.createObjectURL(Invoice.pdfBlob(current));
      const a = document.createElement("a");
      a.href = url;
      a.download = current.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    show();
  }

  function setupTabs(onDashboard) {
    const names = ["dashboard", "invoice"];
    names.forEach((name) => {
      $("tab-btn-" + name).addEventListener("click", () => {
        names.forEach((n) => {
          const on = n === name;
          $("tab-" + n).hidden = !on;
          $("tab-btn-" + n).classList.toggle("active", on);
          $("tab-btn-" + n).setAttribute("aria-selected", String(on));
        });
        if (name === "dashboard") onDashboard();
      });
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

      setupInvoice(events, byYear);
      setupTabs(() => drawCharts(specs));

      let timer;
      window.addEventListener("resize", () => {
        clearTimeout(timer);
        timer = setTimeout(() => { if (!$("tab-dashboard").hidden) drawCharts(specs); }, 150);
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
