/*
 * PumpWatch - reading, cleaning and numbers (no browser code here, so it also runs in Node).
 *
 * Commercial figures come from the Session 3 slides (illustrative):
 *   unplanned failure 25,000 | planned repair 5,000 | false alarm check 800
 *   Model 2: 1,200 per pump per year | Model 4: 6,000 per failure caught
 *   Model 5: 30 % of the measured savings
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PumpWatch = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const YEARS = [2024, 2025];
  const PRICE = {
    unplanned: 25000,
    planned: 5000,
    falseAlarm: 800,
    perPump: 1200,
    perCatch: 6000,
    share: 0.3,
  };
  PRICE.savingPerCatch = PRICE.unplanned - PRICE.planned; // 20,000

  /* ---------- CSV ---------- */
  function parseCSV(text) {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
        } else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(field); field = ""; rows.push(row); row = [];
      } else field += c;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    const header = rows.shift().map((h) => h.trim());
    return rows
      .filter((r) => r.some((v) => v !== ""))
      .map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] === undefined ? "" : r[i]])));
  }

  /* ---------- Cleaning ---------- */
  // P7, p-012, "P-07 ", P012, P-4  ->  P-007, P-012, P-007, P-012, P-004
  function normId(value) {
    const digits = String(value || "").replace(/\D/g, "");
    return digits ? "P-" + digits.padStart(3, "0") : null;
  }

  function cleanPumps(rows) {
    return rows.map((r) => ({
      id: normId(r.pump_id),
      area: r.area.trim(),
      replacedBy: normId(r.replaced_by),
    }));
  }

  function cleanLog(rows, pumps) {
    const areaOf = Object.fromEntries(pumps.map((p) => [p.id, p.area]));
    // the log is chronological: sort by event id
    const sorted = rows.slice().sort((a, b) => (a.event_id < b.event_id ? -1 : 1));

    let lastDate = null;
    const seen = new Set();
    const events = [];

    for (const r of sorted) {
      // rows without a date: use the date of the previous event (gives the right year)
      const date = /^\d{4}-\d{2}-\d{2}$/.test(r.date.trim()) ? r.date.trim() : lastDate;
      lastDate = date;

      // costs written in thousands (5, 25) -> euros
      let cost = Number(r.cost);
      if (cost < 100) cost *= 1000;

      const e = {
        id: r.event_id,
        date,
        year: Number(date.slice(0, 4)),
        quarter: Math.ceil(Number(date.slice(5, 7)) / 3),
        pump: normId(r.pump_id),
        type: r.event_type.trim().toLowerCase(),
        alert: r.pumpwatch_alert.trim().toLowerCase() === "yes",
        confirmed: r.technician_confirmed.trim().toLowerCase() === "yes",
        cost,
      };
      e.area = areaOf[e.pump] || "Unknown";
      e.isCatch = e.type === "planned_repair" && e.alert;

      // the same event exported twice
      const key = [e.date, e.pump, e.type].join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      events.push(e);
    }
    return events;
  }

  /* ---------- Numbers ---------- */
  function computeNumbers(events, pumps) {
    // One pump = one position in the plant. P-037 was replaced by P-061 in June 2025,
    // so 61 rows - 1 replaced = 60 pumps.
    const nPumps = pumps.length - pumps.filter((p) => p.replacedBy).length;

    const byYear = {};
    for (const y of YEARS) {
      const d = events.filter((e) => e.year === y);
      const unplanned = d.filter((e) => e.type === "unplanned_failure").length;
      const falseAlarms = d.filter((e) => e.type === "false_alarm_check").length;
      const catches = d.filter((e) => e.isCatch).length;
      const confirmed = d.filter((e) => e.isCatch && e.confirmed).length;
      const pending = catches - confirmed;

      const evcAll = catches * PRICE.savingPerCatch - falseAlarms * PRICE.falseAlarm;
      const evcConfirmed = confirmed * PRICE.savingPerCatch - falseAlarms * PRICE.falseAlarm;

      byYear[y] = {
        unplanned,
        falseAlarms,
        catches,
        confirmed,
        pending,
        evcAll,
        evcConfirmed,
        model2: nPumps * PRICE.perPump,
        model4: confirmed * PRICE.perCatch, // invoice: confirmed catches only
        model4All: catches * PRICE.perCatch, // if every alert is counted
        model4Pending: pending * PRICE.perCatch, // waiting for the technician
        model5: PRICE.share * evcConfirmed,
      };
    }
    return { nPumps, byYear };
  }

  // the same counts, quarter by quarter (used when a single year is selected)
  function computeQuarters(events) {
    const out = [];
    for (const year of YEARS) {
      for (let quarter = 1; quarter <= 4; quarter++) {
        const d = events.filter((e) => e.year === year && e.quarter === quarter);
        const unplanned = d.filter((e) => e.type === "unplanned_failure").length;
        const falseAlarms = d.filter((e) => e.type === "false_alarm_check").length;
        const catches = d.filter((e) => e.isCatch).length;
        const confirmed = d.filter((e) => e.isCatch && e.confirmed).length;
        out.push({
          year, quarter, unplanned, falseAlarms, catches, confirmed, pending: catches - confirmed,
          evcAll: catches * PRICE.savingPerCatch - falseAlarms * PRICE.falseAlarm,
          evcConfirmed: confirmed * PRICE.savingPerCatch - falseAlarms * PRICE.falseAlarm,
        });
      }
    }
    return out;
  }

  return { YEARS, PRICE, parseCSV, normId, cleanPumps, cleanLog, computeNumbers, computeQuarters };
});
