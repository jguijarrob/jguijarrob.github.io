(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const { YEARS, YEAR_LABEL, DEFAULTS, compute } = Calc;
  const C = { navy: "#1f4e8c", light: "#9db8d9" };

  /* ---------- inputs: id, label, path in the inputs object, unit ---------- */
  const GROUPS = [
    { title: "Your clinic", fields: [
      ["professionals", "Professionals with their own agenda", ["professionals"], ""],
      ["revenuePerAppt", "Revenue per appointment", ["revenuePerAppt"], "€"],
      ["directCost", "Direct cost per appointment", ["directCost"], "€"],
    ] },
    { title: "Lost bookings per year (without the assistant)", fields: [
      ["p-quiet", "Quiet year", ["problems", "quiet"], ""],
      ["p-normal", "Normal year", ["problems", "normal"], ""],
      ["p-bad", "Bad year", ["problems", "bad"], ""],
    ] },
    { title: "What the assistant does", fields: [
      ["solvedPct", "Lost bookings it recovers", ["solvedPct"], "%"],
      ["errorsPerYear", "Errors per year (wrong booking or hand-off)", ["errorsPerYear"], ""],
      ["costPerError", "Cost of one error", ["costPerError"], "€"],
    ] },
    { title: "My cost to serve one clinic (€ per year)", fields: [
      ["c-telephony", "Telephony line", ["cost", "telephony"], "€"],
      ["c-cloud", "Cloud, data and inference", ["cost", "cloud"], "€"],
      ["c-support", "Support and maintenance", ["cost", "support"], "€"],
      ["c-other", "Other (legal, insurance)", ["cost", "other"], "€"],
    ] },
    { title: "My prices", fields: [
      ["pr-pro", "Option 1: per professional and month", ["price", "perProMonth"], "€"],
      ["pr-booking", "Option 2: per booking made", ["price", "perBooking"], "€"],
      ["pr-share", "Option 3: share of recovered revenue", ["price", "sharePct"], "%"],
      ["pr-hpro", "My model: per professional and month", ["price", "hybridProMonth"], "€"],
      ["pr-hbook", "My model: per booking made", ["price", "hybridPerBooking"], "€"],
    ] },
  ];

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const getPath = (o, p) => p.reduce((x, k) => x[k], o);
  const setPath = (o, p, v) => { const last = p.pop(); getPath(o, p)[last] = v; p.push(last); };

  const eur = (n) => Math.round(n).toLocaleString("en-US") + " €";
  const k = (n) => (n < 0 ? "−" : "") + Math.abs(Math.round(n)).toLocaleString("en-US") + " €";
  const pct = (n) => Math.round(n * 100) + " %";

  let inputs = clone(DEFAULTS);

  function buildForm() {
    $("form").innerHTML = GROUPS.map((g) => `
      <fieldset>
        <legend>${g.title}</legend>
        ${g.fields.map(([id, label, , unit]) => `
          <label for="${id}"><span>${label}</span>
            <span class="field"><input id="${id}" type="number" inputmode="decimal" min="0" step="any">${unit ? `<i>${unit}</i>` : ""}</span>
          </label>`).join("")}
      </fieldset>`).join("");
    GROUPS.forEach((g) => g.fields.forEach(([id, , path]) => {
      $(id).addEventListener("input", (e) => {
        const v = parseFloat(e.target.value);
        setPath(inputs, path, Number.isFinite(v) && v >= 0 ? v : 0);
        render();
      });
    }));
  }

  function fillForm() {
    GROUPS.forEach((g) => g.fields.forEach(([id, , path]) => { $(id).value = getPath(inputs, path); }));
  }

  function render() {
    const r = compute(inputs);
    const hy = r.options[3];

    $("cards").innerHTML = [
      ["Floor: what I spend to serve one clinic", eur(r.floor) + " / year", "telephony + cloud + support + other"],
      ["Ceiling: value for the clinic, normal year", eur(r.years.normal.evc) + " / year", `${Math.round(r.years.normal.solved)} bookings recovered × ${eur(r.savingPerBooking)} − errors ${eur(r.errorsCost)}`],
      ["My price, normal year (my model)", eur(hy.byYear.normal.price) + " / year", `${eur(hy.byYear.normal.price / 12)} per month`],
      ["Price as a share of the value", r.years.normal.evc > 0 ? pct(hy.byYear.normal.price / r.years.normal.evc) : "n/a", `the clinic keeps ${eur(hy.byYear.normal.client)} a year`],
    ].map(([l, v, s]) => `<div class="card"><p class="card-label">${l}</p><p class="card-value">${v}</p><p class="card-sub">${s}</p></div>`).join("");

    const head = `<tr><th scope="col">€ per year</th>${YEARS.map((y) => `<th scope="col">${YEAR_LABEL[y]}: I get (margin)</th><th scope="col">${YEAR_LABEL[y]}: client gains</th>`).join("")}</tr>`;
    const evcRow = `<tr class="highlight"><th scope="row">Value created (EVC)</th>${YEARS.map((y) => `<td>—</td><td>${k(r.years[y].evc)}</td>`).join("")}</tr>`;
    const rows = r.options.map((o, idx) => `<tr${idx === 3 ? ' class="highlight"' : ""}><th scope="row">${o.name}</th>${YEARS.map((y) => {
      const d = o.byYear[y];
      return `<td>${k(d.price)} <span class="muted">(margin ${k(d.margin)})</span></td><td>${k(d.client)}</td>`;
    }).join("")}</tr>`).join("");
    $("result-table").innerHTML = `<thead>${head}</thead><tbody>${evcRow}${rows}</tbody>`;

    drawCharts(r);
  }

  function drawCharts(r) {
    YEARS.forEach((y) => {
      Charts.barChart($("chart-" + y), {
        categories: ["Opt. 1", "Opt. 2", "Opt. 3", "My\nmodel"],
        series: [
          { name: "I get (price)", color: C.navy, labelColor: "#ffffff", values: r.options.map((o) => Math.max(0, Math.round(o.byYear[y].price))) },
          { name: "Clinic keeps", color: C.light, values: r.options.map((o) => Math.max(0, Math.round(o.byYear[y].client))) },
        ],
        stacked: true, height: 280, yWidth: 52,
        yFormat: (v) => v.toLocaleString("en-US"), valueFormat: (v) => v.toLocaleString("en-US"), ariaLabel: `Split of the value created, ${YEAR_LABEL[y].toLowerCase()} year, in €`,
      });
    });
  }

  buildForm();
  fillForm();
  Charts.legend($("legend"), [{ name: "I get (price)", color: C.navy }, { name: "Clinic keeps", color: C.light }]);
  render();

  $("reset").addEventListener("click", () => { inputs = clone(DEFAULTS); fillForm(); render(); });

  let timer;
  window.addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => drawCharts(compute(inputs)), 150); });
})();
