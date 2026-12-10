/*
 * Tiny SVG chart helpers (no libraries, so the page works on GitHub Pages with no build step).
 * Every chart is redrawn at the width of its container, so it is responsive.
 */
(function (root) {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs, text) {
    const node = document.createElementNS(NS, tag);
    for (const k in attrs || {}) node.setAttribute(k, attrs[k]);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function niceScale(max, integer) {
    if (max <= 0) return { step: 1, max: 1 };
    const raw = max / 5;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
    let step = nice * mag;
    if (integer) step = Math.max(1, Math.ceil(step)); // counts: whole-number ticks only
    return { step, max: step * Math.ceil(max / step - 1e-9) };
  }

  function setup(container, height, label) {
    container.innerHTML = "";
    const w = Math.max(container.clientWidth, 260);
    const svg = el("svg", { width: w, height, viewBox: `0 0 ${w} ${height}`, role: "img", "aria-label": label || "" });
    container.appendChild(svg);
    return { svg, w, h: height };
  }

  // text that may contain "\n" -> several lines
  function multiline(svg, lines, x, y, cls) {
    const t = el("text", { x, y, class: cls, "text-anchor": "middle" });
    String(lines).split("\n").forEach((line, i) => {
      t.appendChild(el("tspan", { x, dy: i === 0 ? 0 : 13 }, line));
    });
    svg.appendChild(t);
  }

  function grid(svg, m, pw, ph, scale, yFormat) {
    for (let v = 0; v <= scale.max + 1e-9; v += scale.step) {
      const y = m.t + ph - (v / scale.max) * ph;
      svg.appendChild(el("line", { x1: m.l, x2: m.l + pw, y1: y, y2: y, class: v === 0 ? "axis-line" : "grid-line" }));
      svg.appendChild(el("text", { x: m.l - 8, y: y + 4, class: "ax-text", "text-anchor": "end" }, yFormat(v)));
    }
  }

  /* ---------- vertical bars (grouped or stacked) ---------- */
  function barChart(container, o) {
    const hasTwoLines = o.categories.some((c) => c.indexOf("\n") >= 0);
    const { svg, w, h } = setup(container, o.height || 280, o.ariaLabel);
    const m = { t: 22, r: 10, b: hasTwoLines ? 46 : 28, l: o.yWidth || 50 };
    const pw = w - m.l - m.r;
    const ph = h - m.t - m.b;
    const n = o.categories.length;
    const totals = o.categories.map((_, i) =>
      o.stacked ? o.series.reduce((s, x) => s + x.values[i], 0) : Math.max(...o.series.map((x) => x.values[i]))
    );
    const scale = niceScale(Math.max(...totals) * 1.05, o.integer);
    const yOf = (v) => m.t + ph - (v / scale.max) * ph;
    grid(svg, m, pw, ph, scale, o.yFormat || String);

    const groupW = pw / n;
    o.categories.forEach((cat, i) => {
      const cx = m.l + groupW * (i + 0.5);
      multiline(svg, cat, cx, h - m.b + 18, "ax-text");

      if (o.stacked) {
        const barW = Math.min(72, groupW * 0.5);
        let base = 0;
        o.series.forEach((s) => {
          const v = s.values[i];
          if (!v) return;
          const y1 = yOf(base + v);
          const y0 = yOf(base);
          const r = el("rect", { x: cx - barW / 2, y: y1, width: barW, height: y0 - y1, fill: s.color, stroke: "#fff", "stroke-width": 2 });
          r.appendChild(el("title", {}, `${cat} · ${s.name}: ${(o.valueFormat || String)(v)}`));
          svg.appendChild(r);
          if (y0 - y1 >= 18) {
            svg.appendChild(el("text", { x: cx, y: (y0 + y1) / 2 + 4, class: "bar-label", "text-anchor": "middle", fill: s.labelColor || "#191919" }, (o.valueFormat || String)(v)));
          }
          base += v;
        });
      } else {
        const k = o.series.length;
        const barW = Math.min(56, (groupW * 0.72) / k);
        const gap = 3;
        const start = cx - (k * barW + (k - 1) * gap) / 2;
        const compact = barW < 52;
        o.series.forEach((s, j) => {
          const v = s.values[i];
          const x = start + j * (barW + gap);
          const r = el("rect", { x, y: yOf(v), width: barW, height: Math.max(yOf(0) - yOf(v), 0), fill: s.color, rx: 3 });
          r.appendChild(el("title", {}, `${cat.replace("\n", " ")} · ${s.name}: ${o.labelFormat(v, false)}`));
          svg.appendChild(r);
          svg.appendChild(el("text", { x: x + barW / 2, y: yOf(v) - 6, class: "val-label", "text-anchor": "middle" }, o.labelFormat(v, compact)));
        });
      }
    });
  }

  /* ---------- horizontal stacked bars ---------- */
  function hBarChart(container, o) {
    const n = o.categories.length;
    const height = o.height || 40 + n * 44;
    const { svg, w, h } = setup(container, height, o.ariaLabel);
    const labelW = Math.min(150, Math.max(...o.categories.map((c) => c.length)) * 6.6 + 12);
    const m = { t: 6, r: 34, b: 26, l: labelW };
    const pw = w - m.l - m.r;
    const ph = h - m.t - m.b;
    const totals = o.categories.map((_, i) => o.series.reduce((s, x) => s + x.values[i], 0));
    const scale = niceScale(Math.max(...totals) * 1.02, true);
    const xOf = (v) => m.l + (v / scale.max) * pw;

    for (let v = 0; v <= scale.max + 1e-9; v += scale.step) {
      svg.appendChild(el("line", { x1: xOf(v), x2: xOf(v), y1: m.t, y2: m.t + ph, class: v === 0 ? "axis-line" : "grid-line" }));
      svg.appendChild(el("text", { x: xOf(v), y: h - 8, class: "ax-text", "text-anchor": "middle" }, v));
    }
    const rowH = ph / n;
    const barH = Math.min(30, rowH * 0.62);
    o.categories.forEach((cat, i) => {
      const cy = m.t + rowH * (i + 0.5);
      svg.appendChild(el("text", { x: m.l - 8, y: cy + 4, class: "ax-text", "text-anchor": "end" }, cat));
      let base = 0;
      o.series.forEach((s) => {
        const v = s.values[i];
        if (!v) return;
        const r = el("rect", { x: xOf(base), y: cy - barH / 2, width: xOf(base + v) - xOf(base), height: barH, fill: s.color, stroke: "#fff", "stroke-width": 2 });
        r.appendChild(el("title", {}, `${cat} · ${s.name}: ${(o.valueFormat || String)(v)}`));
        svg.appendChild(r);
        base += v;
      });
      svg.appendChild(el("text", { x: xOf(base) + 6, y: cy + 4, class: "val-label" }, base));
    });
  }

  /* ---------- lines ---------- */
  function lineChart(container, o) {
    const { svg, w, h } = setup(container, o.height || 280, o.ariaLabel);
    const m = { t: 14, r: 16, b: 44, l: 34 };
    const pw = w - m.l - m.r;
    const ph = h - m.t - m.b;
    const n = o.categories.length;
    const scale = niceScale(Math.max(...o.series.flatMap((s) => s.values)) * 1.1);
    if (scale.step < 1) { scale.step = 1; scale.max = Math.ceil(scale.max); }
    const xOf = (i) => m.l + (pw * (i + 0.5)) / n;
    const yOf = (v) => m.t + ph - (v / scale.max) * ph;
    grid(svg, m, pw, ph, scale, String);

    o.categories.forEach((c, i) => multiline(svg, c, xOf(i), h - m.b + 18, "ax-text"));

    o.series.forEach((s) => {
      const d = s.values.map((v, i) => `${i === 0 ? "M" : "L"}${xOf(i)},${yOf(v)}`).join(" ");
      svg.appendChild(el("path", { d, fill: "none", stroke: s.color, "stroke-width": 2.5, "stroke-linejoin": "round", "stroke-linecap": "round" }));
      s.values.forEach((v, i) => {
        const dot = el("circle", { cx: xOf(i), cy: yOf(v), r: 4.5, fill: s.color, stroke: "#fff", "stroke-width": 2 });
        dot.appendChild(el("title", {}, `${o.categories[i].replace("\n", " ")} · ${s.name}: ${v}`));
        svg.appendChild(dot);
      });
    });
  }

  /* ---------- legend (plain HTML next to the chart) ---------- */
  function legend(container, series) {
    container.innerHTML = series
      .map((s) => `<li><span class="swatch" style="background:${s.color}"></span>${s.name}</li>`)
      .join("");
  }

  root.Charts = { barChart, hBarChart, lineChart, legend };
})(window);
