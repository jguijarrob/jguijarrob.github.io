/*
 * PumpWatch - fictitious Model 4 invoice.
 * The page is a list of drawing operations in millimetres (A4, origin top-left).
 * The same list is drawn as SVG (preview in the Invoice tab) and written as a PDF (download).
 * The Python dashboard draws the same invoice, so both versions look the same.
 * Runs in the browser and in Node. ASCII text only (standard Helvetica font in the PDF).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./analysis.js"));
  else root.Invoice = factory(root.PumpWatch);
})(typeof self !== "undefined" ? self : this, function (PumpWatch) {
  "use strict";

  const VAT_RATE = 0.21; // shown as a reminder only, never added
  const PAYMENT_DAYS = 30;
  const NAVY = "#1f4e8c", INK = "#191919", GREY = "#666666", LINE = "#d9d9d9", SOFT = "#f3f6fa", PEACH = "#fdeee4", WHITE = "#ffffff";
  const SIGNATURE = [[124.0, 241.0], [124.6, 242.0], [125.2, 242.8], [125.7, 243.6], [126.3, 244.1], [126.9, 244.4], [127.5, 244.4], [128.0, 244.2], [128.6, 243.6], [129.2, 242.9], [129.8, 241.9], [130.4, 240.7], [130.9, 239.5], [131.5, 238.2], [132.1, 237.0], [132.7, 235.9], [133.2, 235.0], [133.8, 234.2], [134.4, 233.7], [135.0, 233.5], [135.6, 233.6], [136.1, 234.0], [136.7, 234.6], [137.3, 235.4], [137.9, 236.4], [138.4, 237.5], [139.0, 238.7], [139.6, 239.8], [140.2, 240.9], [140.8, 241.8], [141.3, 242.6], [141.9, 243.2], [142.5, 243.5], [143.1, 243.6], [143.6, 243.4], [144.2, 243.1], [144.8, 242.6], [145.4, 242.0], [146.0, 241.3], [146.5, 240.6], [147.1, 239.9], [147.7, 239.3], [148.3, 238.8], [148.8, 238.6], [149.4, 238.5], [150.0, 238.6], [150.6, 239.0], [151.2, 239.5], [151.7, 240.2], [152.3, 241.1], [152.9, 242.1], [153.5, 243.1], [154.0, 244.1], [154.6, 245.0], [155.2, 245.8], [155.8, 246.5], [156.4, 247.0], [156.9, 247.3], [157.5, 247.4], [158.1, 247.2], [158.7, 246.9], [159.2, 246.3], [159.8, 245.6], [160.4, 244.8], [161.0, 244.0], [161.6, 243.1], [162.1, 242.2], [162.7, 241.4], [163.3, 240.7], [163.9, 240.2], [164.4, 239.8], [165.0, 239.6], [165.6, 239.6], [166.2, 239.7], [166.8, 240.0], [167.3, 240.3], [167.9, 240.7], [168.5, 241.2], [169.1, 241.7], [169.6, 242.1], [170.2, 242.4], [170.8, 242.6], [171.4, 242.6], [172.0, 242.6], [172.5, 242.3], [173.1, 241.9], [173.7, 241.4], [174.3, 240.8], [174.8, 240.1], [175.4, 239.3], [176.0, 238.6]];

  // Helvetica character widths (1/1000 em), characters 32..126, needed to right-align text in the PDF
  const WIDTHS = { r: [278, 278, 355, 556, 556, 889, 667, 222, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 222, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584], b: [278, 333, 474, 556, 556, 889, 722, 278, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 278, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584] };

  const amount = (v) => (Math.round(v * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const isoDate = (d) => d.toISOString().slice(0, 10);

  /* ---------- the invoice: data + drawing operations ---------- */
  function build(year, events, byYear) {
    const confirmedCatches = events.filter((e) => e.year === year && e.isCatch && e.confirmed);
    const issue = new Date(Date.UTC(year + 1, 0, 15));
    const due = new Date(issue.getTime() + PAYMENT_DAYS * 86400000);
    const number = "PW-" + year + "-0001";
    const price = PumpWatch.PRICE.perCatch;

    const lines = [];
    for (let q = 1; q <= 4; q++) {
      const ids = confirmedCatches.filter((e) => e.quarter === q).map((e) => e.id).sort();
      if (ids.length) lines.push({ desc: `Q${q} ${year} - failures caught and confirmed`, ids, qty: ids.length });
    }
    const net = lines.reduce((s, l) => s + l.qty, 0) * price;
    const total = net; // the final amount is the invoice of the exercise: VAT is mentioned, not added
    const pending = byYear[year].pending;
    const pendingNet = pending * price;

    const ops = [];
    const text = (x, y, s, size = 9, bold = false, align = "l", color = INK) => ops.push({ t: "text", x, y, s, size, bold, align, color });
    const rect = (x, y, w, h, fill) => ops.push({ t: "rect", x, y, w, h, fill });
    const line = (x1, y1, x2, y2, w = 0.25, color = LINE) => ops.push({ t: "line", x1, y1, x2, y2, w, color });
    const L = 18, R = 192;

    // header band
    rect(0, 0, 210, 34, NAVY);
    text(L, 18, "PumpWatch", 24, true, "l", WHITE);
    text(L, 25, "Predictive maintenance for water-treatment pumps", 8.5, false, "l", WHITE);
    text(R, 19, "INVOICE", 24, true, "r", WHITE);
    text(R, 26, "No. " + number, 9.5, false, "r", WHITE);

    // seller and customer
    text(L, 46, "FROM", 7.5, true, "l", GREY);
    text(L, 52, "PumpWatch S.L.", 10, true);
    text(L, 57.5, "Calle de la Presa 12, 28045 Madrid, Spain", 8.5);
    text(L, 62.5, "VAT ID: ESB00000000", 8.5);
    text(L, 67.5, "billing@pumpwatch.example  |  +34 900 000 000", 8.5);
    text(112, 46, "BILL TO", 7.5, true, "l", GREY);
    text(112, 52, "Riverside Water Treatment Plant", 10, true);
    text(112, 57.5, "Attn: Plant Manager", 8.5);
    text(112, 62.5, "Avenida del Rio 100, 41001 Sevilla, Spain", 8.5);
    text(112, 67.5, "VAT ID: ESA00000000", 8.5);

    // invoice data
    rect(L, 78, 174, 28, SOFT);
    const meta = [
      ["Invoice no.", number], ["Issue date", isoDate(issue)], ["Due date", isoDate(due)],
      ["Service period", `${year}-01-01 to ${year}-12-31`], ["Contract", "Model 4: per catch"], ["Currency", "EUR"],
    ];
    meta.forEach(([label, value], i) => {
      const x = 22 + (i % 3) * 58;
      const y = 84 + Math.floor(i / 3) * 12;
      text(x, y, label, 7.5, false, "l", GREY);
      text(x, y + 5.5, value, 9.5, true);
    });

    // line items
    rect(L, 114, 174, 8, NAVY);
    text(L + 3, 119.3, "Description", 8.5, true, "l", WHITE);
    text(135, 119.3, "Qty", 8.5, true, "r", WHITE);
    text(163, 119.3, "Unit price", 8.5, true, "r", WHITE);
    text(R - 3, 119.3, "Amount (EUR)", 8.5, true, "r", WHITE);
    let y = 122;
    lines.forEach((l) => {
      text(L + 3, y + 4.8, l.desc, 9);
      text(L + 3, y + 9, "Events " + l.ids.join(", "), 7, false, "l", GREY);
      text(135, y + 4.8, String(l.qty), 9, false, "r");
      text(163, y + 4.8, amount(price), 9, false, "r");
      text(R - 3, y + 4.8, amount(l.qty * price), 9, false, "r");
      line(L, y + 12, R, y + 12);
      y += 12;
    });
    const ye = y + 6;

    // totals
    text(130, ye + 4, "Subtotal (net)", 9);
    text(R - 3, ye + 4, amount(net), 9, false, "r");
    text(130, ye + 10, "VAT", 9);
    text(R - 3, ye + 10, "not added", 9, false, "r", GREY);
    rect(126, ye + 14, 66, 10, NAVY);
    text(130, ye + 20.6, "TOTAL DUE (EUR)", 9.5, true, "l", WHITE);
    text(R - 3, ye + 20.6, amount(total), 10.5, true, "r", WHITE);
    text(R, ye + 28.5, `VAT (${Math.round(VAT_RATE * 100)} % if applicable) is not included in this total.`, 7.5, false, "r", GREY);

    // catches not invoiced yet
    if (pending) {
      rect(L, ye + 32, 174, 13, PEACH);
      text(L + 3, ye + 38, `Not included: ${pending} catches in ${year} are pending technician confirmation (EUR ${amount(pendingNet)} net).`, 8.5);
      text(L + 3, ye + 42.5, "They will be invoiced once confirmed.", 8.5);
    }

    // payment details
    text(L, 228, "PAYMENT DETAILS", 7.5, true, "l", GREY);
    text(L, 234, "Bank: Banco Ficticio S.A.", 8.5);
    text(L, 239, "IBAN: ES00 0000 0000 0000 0000 0000", 8.5);
    text(L, 244, "BIC/SWIFT: FICTESMM", 8.5);
    text(L, 249, "Payment reference: " + number, 8.5);
    text(L, 257, `Payment terms: net ${PAYMENT_DAYS} days from the issue date (due ${isoDate(due)}).`, 8.5);
    text(L, 262, "Late-payment interest and recovery costs apply as set by law.", 8.5);

    // signature
    text(120, 228, "SIGNED FOR PUMPWATCH S.L.", 7.5, true, "l", GREY);
    ops.push({ t: "path", pts: SIGNATURE, w: 0.5, color: NAVY });
    line(120, 249, R, 249, 0.3, INK);
    text(120, 254, "Jaime Guijarro", 9.5, true);
    text(120, 259, "Authorised signatory, PumpWatch S.L.", 8.5);
    text(120, 264, "Madrid, " + isoDate(issue), 8.5, false, "l", GREY);

    // footer
    line(L, 282, R, 282);
    text(L, 287, "PumpWatch S.L.  |  Madrid, Spain  |  Fictitious invoice for an academic case study. Not a real tax document.", 7, false, "l", GREY);
    text(R, 287, "Page 1 of 1", 7, false, "r", GREY);

    return { number, net, total, lines, pending, ops, fileName: `PumpWatch_Invoice_${year}.pdf` };
  }

  /* ---------- SVG preview ---------- */
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const PT = 25.4 / 72; // millimetres per point

  function toSVG(ops) {
    const body = ops.map((o) => {
      if (o.t === "rect") return `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${o.fill}"/>`;
      if (o.t === "line") return `<line x1="${o.x1}" y1="${o.y1}" x2="${o.x2}" y2="${o.y2}" stroke="${o.color}" stroke-width="${o.w}"/>`;
      if (o.t === "path") {
        return `<polyline points="${o.pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${o.color}" stroke-width="${o.w}" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      const anchor = o.align === "r" ? "end" : "start";
      return `<text x="${o.x}" y="${o.y}" font-size="${(o.size * PT).toFixed(3)}" font-weight="${o.bold ? 700 : 400}" fill="${o.color}" text-anchor="${anchor}">${esc(o.s)}</text>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297" font-family="Helvetica, Arial, sans-serif" role="img" aria-label="Invoice preview">` +
      `<rect width="210" height="297" fill="#fff"/>${body.join("")}</svg>`;
  }

  /* ---------- PDF (hand-written, one A4 page, standard Helvetica) ---------- */
  function toPDF(ops, title) {
    const MM = 72 / 25.4;
    const num = (v) => (Math.round(v * 1000) / 1000).toString();
    const rgb = (hex) => [1, 3, 5].map((i) => num(parseInt(hex.slice(i, i + 2), 16) / 255)).join(" ");
    const pdfEsc = (s) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
    const textWidth = (s, bold, size) => {
      const t = bold ? WIDTHS.b : WIDTHS.r;
      let w = 0;
      for (const ch of s) w += t[ch.charCodeAt(0) - 32] || 556;
      return (w * size) / 1000;
    };
    const Y = (y) => num((297 - y) * MM);

    const c = ["1 J 1 j"];
    ops.forEach((o) => {
      if (o.t === "rect") c.push(`${rgb(o.fill)} rg ${num(o.x * MM)} ${Y(o.y + o.h)} ${num(o.w * MM)} ${num(o.h * MM)} re f`);
      else if (o.t === "line") c.push(`${num(o.w * MM)} w ${rgb(o.color)} RG 0 J ${num(o.x1 * MM)} ${Y(o.y1)} m ${num(o.x2 * MM)} ${Y(o.y2)} l S 1 J`);
      else if (o.t === "path") {
        const pts = o.pts.map((p, i) => `${num(p[0] * MM)} ${Y(p[1])} ${i ? "l" : "m"}`).join(" ");
        c.push(`${num(o.w * MM)} w ${rgb(o.color)} RG ${pts} S`);
      } else {
        let x = o.x * MM;
        if (o.align === "r") x -= textWidth(o.s, o.bold, o.size);
        c.push(`BT /${o.bold ? "F2" : "F1"} ${num(o.size)} Tf ${rgb(o.color)} rg ${num(x)} ${Y(o.y)} Td (${pdfEsc(o.s)}) Tj ET`);
      }
    });
    const content = c.join("\n");

    const objs = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(210 * MM)} ${num(297 * MM)}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
      `<< /Title (${pdfEsc(title)}) /Author (PumpWatch S.L.) /Producer (PumpWatch dashboard) >>`,
    ];
    let out = "%PDF-1.4\n";
    const offsets = [];
    objs.forEach((o, i) => {
      offsets.push(out.length);
      out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    offsets.forEach((off) => { out += String(off).padStart(10, "0") + " 00000 n \n"; });
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return out; // ASCII only: one character = one byte
  }

  function pdfBlob(inv) {
    const s = toPDF(inv.ops, "PumpWatch invoice " + inv.number);
    const bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    return new Blob([bytes], { type: "application/pdf" });
  }

  return { build, toSVG, toPDF, pdfBlob, amount };
});
