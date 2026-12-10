/*
 * ROI calculator for an AI reception assistant for small private clinics.
 * Pure functions: the same code runs in the browser and in Node (to test it).
 *
 * Problem unit: a lost booking (a patient calls or writes, gets no answer in time and books elsewhere).
 * EVC (value created for the client) = bookings recovered x (revenue - direct cost) - cost of my errors.
 * Floor = what it costs me to serve one clinic for one year.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Calc = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const YEARS = ["quiet", "normal", "bad"];
  const YEAR_LABEL = { quiet: "Quiet", normal: "Normal", bad: "Bad" };

  // The example of the worksheet (B1 to B3): a clinic with 4 professionals
  const DEFAULTS = {
    professionals: 4,
    problems: { quiet: 160, normal: 240, bad: 400 }, // lost bookings per year, without the assistant
    solvedPct: 70, // % of them the assistant turns into a booking
    revenuePerAppt: 100, // EUR per appointment
    directCost: 20, // EUR direct cost per appointment
    errorsPerYear: 40, // wrong bookings or wrong hand-offs per year
    costPerError: 25, // EUR per error (empty slot + staff time)
    cost: { telephony: 180, cloud: 1050, support: 600, other: 240 }, // my cost to serve one clinic, EUR per year
    price: { perProMonth: 65, perBooking: 18, sharePct: 17, hybridProMonth: 35, hybridPerBooking: 10 },
  };

  const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
  const round2 = (v) => Math.round(v * 100) / 100;

  function compute(raw) {
    const i = {
      professionals: num(raw.professionals),
      solvedPct: Math.min(num(raw.solvedPct), 100),
      revenuePerAppt: num(raw.revenuePerAppt),
      directCost: num(raw.directCost),
      errorsPerYear: num(raw.errorsPerYear),
      costPerError: num(raw.costPerError),
    };
    const problems = {}, cost = {}, price = {};
    YEARS.forEach((y) => (problems[y] = num(raw.problems[y])));
    Object.keys(DEFAULTS.cost).forEach((k) => (cost[k] = num(raw.cost[k])));
    Object.keys(DEFAULTS.price).forEach((k) => (price[k] = num(raw.price[k])));

    const floor = cost.telephony + cost.cloud + cost.support + cost.other;
    const savingPerBooking = i.revenuePerAppt - i.directCost;
    const errorsCost = i.errorsPerYear * i.costPerError;

    const years = {};
    YEARS.forEach((y) => {
      const solved = (problems[y] * i.solvedPct) / 100;
      years[y] = { problems: problems[y], solved, evc: solved * savingPerBooking - errorsCost, revenueRecovered: solved * i.revenuePerAppt };
    });

    const seat = (perMonth) => perMonth * i.professionals * 12;
    const options = [
      { id: "o1", name: "Option 1: per professional", short: "Per professional", fee: (y) => seat(price.perProMonth) },
      { id: "o2", name: "Option 2: per booking", short: "Per booking", fee: (y) => price.perBooking * y.solved },
      { id: "o3", name: "Option 3: share of recovered revenue", short: "% of revenue", fee: (y) => (price.sharePct / 100) * y.revenueRecovered },
      { id: "hy", name: "My model (hybrid)", short: "My model", fee: (y) => seat(price.hybridProMonth) + price.hybridPerBooking * y.solved },
    ].map((o) => {
      const byYear = {};
      YEARS.forEach((y) => {
        const p = o.fee(years[y]);
        byYear[y] = { price: round2(p), margin: round2(p - floor), client: round2(years[y].evc - p) };
      });
      return { id: o.id, name: o.name, short: o.short, byYear };
    });

    YEARS.forEach((y) => (years[y].evc = round2(years[y].evc)));
    return { floor, savingPerBooking, errorsCost, years, options };
  }

  return { YEARS, YEAR_LABEL, DEFAULTS, compute };
});
