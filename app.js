"use strict";
const $ = (id) => document.getElementById(id);
const num = (x, d = 2) => (x == null ? "—" : x.toFixed(d));
const pct = (x, d = 1) => (x == null ? "—" : num(x * 100, d) + "%");
const total = (x) => x.reduce((a, b) => a + b, 0);
const colors = {
  candidate: "#008675",
  wet: "#699ad6",
  unknown: "#efb653",
  other: "#e1e8ee",
  missing: "#9eacb7",
};
const labels = {
  candidate: "Low Sw",
  wet: "Higher Sw",
  unknown: "Sw unavailable",
  other: "Outside cutoffs",
  missing: "Missing input",
};
const dot = (k) => `<i class="dot" style="background:${colors[k]}"></i>${labels[k]}`;
const legend = () =>
  `<div class="legend">${Object.keys(colors)
    .map((k) => "<span>" + dot(k) + "</span>")
    .join("")}</div>`;
const title = (label, extra = "") => `<div class="title"><h2>${label}</h2>${extra}</div>`;
const table = (heads, body, cls = "") =>
  `<div class="scroll"><table class="${cls}"><thead><tr>${heads.map((h) => "<th>" + h + "</th>").join("")}</tr></thead><tbody>${body.map((row) => "<tr>" + row.map((c) => "<td>" + c + "</td>").join("") + "</tr>").join("")}</tbody></table></div>`;
const p = { ...Logs.defaults };
let log,
  result,
  name,
  view,
  selected,
  locked,
  tab = "logs",
  screen,
  windowRows;
const keys = {
  vMax: ["Shale volume · max", 0, 100],
  pMin: ["Effective porosity · min", 1, 50],
  sMax: ["Water saturation · max", 0, 100],
};
const fields = {
  clean: ["Clean GR (API)", 0, 1000],
  shale: ["Shale GR (API)", 1, 2000],
  matrix: ["Matrix density (g/cm³)", 1.5, 5],
  fluid: ["Fluid density (g/cm³)", 0.1, 1.8],
  clay: ["Shale φD (fraction)", 0, 1],
  rw: ["Rw (Ω·m)", 0.001, 100],
  a: ["Tortuosity factor a", 0.1, 10],
  m: ["Cementation m", 0.1, 6],
  n: ["Saturation n", 0.1, 6],
};
$("sliders").innerHTML = Object.entries(keys)
  .map(
    ([k, [label, min, max]]) =>
      `<label for="${k}" class="slider">${label}<output id="o${k}"></output></label><input type="range" min="${min}" max="${max}" id="${k}">`,
  )
  .join("");
for (const k of Object.keys(keys))
  $(k).oninput = () => {
    p[k] = +$(k).value / 100;
    calculate();
  };
$("reset").onclick = () => {
  Object.assign(p, Logs.defaults);
  calculate();
};
$("see").onclick = () => switchTo("zones");
function setLog(parsed, filename) {
  log = parsed;
  name = filename;
  $("name").textContent = filename || "Sundar-01";
  $("source").textContent = filename ? (log.las ? "LAS 2.0" : "CSV") : "Synthetic well";
  $("subtitle").textContent =
    `${num(log.rows[0].d, 2)} – ${num(log.rows.at(-1).d, 2)} m MD   ·   ${log.rows.length.toLocaleString("en-US")} samples   ·   ${num(log.step, 3)} m median step`;
  Object.assign(p, Logs.defaults);
  view = null;
  selected = null;
  locked = false;
  calculate(false);
  switchTo("logs");
  notice();
}
function notice(t = "") {
  $("notice").hidden = !t;
  $("notice").textContent = t;
}
function switchTo(key) {
  tab = key;
  document
    .querySelectorAll("[data-tab]")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.tab === tab));
  $("workspace").hidden = tab === "ml";
  $("ml").hidden = tab !== "ml";
  $("export").setAttribute("title", tab === "ml" ? "Export ML metrics" : "Export well data");
  document.querySelector(".view").style.display = tab === "logs" ? "flex" : "none";
  render();
}
document.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => switchTo(b.dataset.tab)));
function metric(label, value, unit, detail, ratio, color) {
  return `<div class="metric"><label>${label}</label><strong>${value}</strong><em>${unit}</em><small>${detail}</small><div class="meter"><div style="width:${Math.min(100, (ratio || 0) * 100)}%;background:${color}"></div></div></div>`;
}
function calculate(redraw = true) {
  result = Logs.compute(log, p);
  for (const k of Object.keys(keys)) {
    $(k).value = Math.round(p[k] * 100);
    $("o" + k).textContent = pct(p[k], 0);
  }
  $("params").textContent = `Rw ${p.rw} Ω·m   ·   m ${p.m}   ·   n ${p.n}`;
  const { span, net, valid, unknown, candidate, porosity, zones } = result;
  $("stats").innerHTML =
    metric("Gross interval", num(span), "m", pct(valid / span) + " screened", valid / span, "#637c92") +
    metric("Net reservoir", num(net), "m", pct(net / span) + " of gross", net / span, "#007f76") +
    metric(
      "Low-Sw interval",
      num(candidate),
      candidate === null ? "" : "m",
      unknown ? num(unknown) + " m without Sw" : "Sw ≤ " + pct(p.sMax, 0),
      candidate / span,
      "#247bd1",
    ) +
    metric(
      "Mean effective φ",
      porosity === null ? "—" : num(100 * porosity, 1),
      porosity === null ? "" : "%",
      "Weighted over net reservoir",
      porosity,
      "#8559c9",
    );
  const best = zones
    .map((z, i) => ({ ...z, i }))
    .filter((z) => z.flag === "candidate")
    .sort((a, b) => b.h - a.h)
    .slice(0, 3);
  $("review").innerHTML =
    `<p>${best.length ? "Thickest continuous low-Sw intervals" : unknown ? "Review intervals with missing saturation." : "No intervals pass all three cutoffs."}</p>` +
    best
      .map(
        (z) =>
          `<button class="jump" data-zone="${z.i}"><span>${num(z.top)} – ${num(z.base)} m</span><b>${num(z.h)} m ↗</b></button>`,
      )
      .join("") +
    `<div class="note">${unknown ? num(unknown) + " m of reservoir lacks a saturation estimate. " : ""}Low Sw is a screening result. Commercial pay is unverified.</div>`;
  if (redraw) render();
}
$("zoom").onclick = () => {
  const a = $("top").valueAsNumber,
    b = $("base").valueAsNumber;
  if (
    !(a < b && a >= result.rows[0].d - 1e-7 && b <= result.rows.at(-1).d + 1e-7) ||
    !result.rows.some((r) => r.d >= a && r.d <= b)
  )
    return notice("Use increasing depths inside the logged interval. Include at least one sample.");
  changeView([a, b]);
};
$("resetZoom").onclick = () => changeView(null);
function changeView(v) {
  notice();
  view = v;
  locked = false;
  selected = null;
  switchTo("logs");
}
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-zone]");
  if (!button) return;
  const z = result.zones[+button.dataset.zone],
    margin = Math.max(log.step * 2, z.h * 0.2);
  changeView([
    Math.max(z.top - margin, result.rows[0].d),
    Math.min(z.base + margin, result.rows.at(-1).d),
  ]);
  $("display").scrollIntoView({ block: "nearest" });
});
function render() {
  const el = $("display");
  if (tab === "ml") return showStudy();
  if (tab === "qc") return quality();
  if (tab === "zones") {
    el.innerHTML =
      title("Reservoir intervals", "<small>Full well · depth-weighted means</small>") +
      (result.zones.length
        ? table(
            ["Screen", "Top m", "Base m", "Thickness m", "Vsh", "φe", "Sw", "Log"],
            result.zones.map((z, i) => [
              dot(z.flag),
              num(z.top, 3),
              num(z.base, 3),
              num(z.h, 3),
              pct(z.v),
              pct(z.pe),
              pct(z.sw),
              `<button class="link" data-zone="${i}">Zoom ↗</button>`,
            ]),
          )
        : '<p class="pad">No reservoir intervals at these cutoffs.</p>');
    return;
  }
  if (tab === "cross") return crossplots();
  const [a, b] = view || [result.rows[0].d, result.rows.at(-1).d];
  $("top").value = +a.toFixed(8);
  $("base").value = +b.toFixed(8);
  windowRows = result.rows.filter((r) => r.d >= a - 1e-8 && r.d <= b + 1e-8);
  if (!windowRows.length) return;
  selected = selected ?? Math.floor(windowRows.length * 0.16);
  el.innerHTML =
    title(
      "Log tracks",
      `<small>${view ? "Zoomed · metrics cover full well" : "Full depth"} &nbsp; / &nbsp; <span id="hint"></span></small>`,
    ) +
    '<div id="readout"></div><div class="scroll"><div id="track"><canvas id="log" tabindex="0" aria-label="Measured depth tracks. Use arrow keys to inspect samples and Enter to pin."></canvas><div id="cursor"></div></div></div>' +
    legend();
  drawLogs(a, b);
  const canvas = $("log");
  function locate(e) {
    const y = e.clientY - canvas.getBoundingClientRect().top;
    if (y < screen.t) return;
    const target = a + ((b - a) * (y - screen.t)) / screen.h;
    let lo = 0,
      hi = windowRows.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (windowRows[mid].d < target) lo = mid + 1;
      else hi = mid;
    }
    selected = lo > 0 && target - windowRows[lo - 1].d < windowRows[lo].d - target ? lo - 1 : lo;
    inspect();
  }
  canvas.onpointermove = (e) => {
    if (!locked && e.pointerType === "mouse") locate(e);
  };
  canvas.onclick = (e) => {
    locked = !locked;
    locate(e);
    inspect();
  };
  canvas.onkeydown = (e) => {
    if (!["ArrowDown", "ArrowUp", "Enter", "Escape"].includes(e.key)) return;
    e.preventDefault();
    if (e.key === "Enter") locked = !locked;
    else if (e.key === "Escape") locked = false;
    else
      selected = Math.max(
        0,
        Math.min(windowRows.length - 1, selected + (e.key === "ArrowDown" ? 1 : -1)),
      );
    inspect();
  };
  inspect();
}
function inspect() {
  const r = windowRows[selected];
  $("cursor").style.top = screen.y(r.d) + "px";
  $("hint").textContent = locked
    ? "Pinned · tap to release"
    : $("track").clientWidth > $("display").clientWidth
      ? "Swipe sideways · tap to pin"
      : "Hover to inspect · click to pin";
  $("readout").innerHTML =
    `<b>${num(r.d)} m</b> <span>GR <b>${num(r.gr, 1)}</b></span><span>Rt <b>${num(r.rt)}</b></span><span>ρb <b>${num(r.rho, 3)}</b></span><span>φN <b>${pct(r.neu)}</b></span><span>Vsh <b>${pct(r.v)}</b></span><span>φe <b>${pct(r.pe)}</b></span><span>Sw <b>${pct(r.sw)}</b></span><span>${dot(r.flag)}</span>`;
}
function setup(id, height) {
  const canvas = $(id),
    w = canvas.parentElement.clientWidth,
    scale = Math.min(2, devicePixelRatio || 1);
  canvas.style.height = height + "px";
  canvas.width = w * scale;
  canvas.height = height * scale;
  const c = canvas.getContext("2d");
  c.scale(scale, scale);
  function line(x, y, u, v, color = "#dae2e8", lw = 1) {
    c.beginPath();
    c.strokeStyle = color;
    c.lineWidth = lw;
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  function text(t, x, y, color = "#516879", align = "center", font = "12px Arial") {
    c.fillStyle = color;
    c.textAlign = align;
    c.font = font;
    c.fillText(t, x, y);
  }
  return { c, w, line, text };
}
function drawLogs(a, b) {
  const t = 62,
    h = 488,
    H = t + h;
  const { c, w, line, text } = setup("log", H + 10);
  const y = (d) => t + (h * (d - a)) / (b - a);
  screen = { y, t, h };
  const depth = 72,
    flag = 60,
    space = w - depth - flag;
  const tracks = [
    ["Gamma ray", "0", "150", "API", 0.21],
    ["Resistivity", "0.2", "200", "Ω·m  /  log", 0.215],
    ["Density  /  Neutron", "1.95", "2.95", "g/cm³", 0.245],
    ["Shale", "0", "100", "Vsh %", 0.165],
    ["Water", "0", "100", "Sw %", 0.165],
  ];
  const ink = ["#087154", "#be483a", "#7648c3", "#ac7312", "#116ec1"];
  c.fillStyle = "#f7fafc";
  c.fillRect(0, 0, w, t);
  c.fillRect(0, t, depth, h);
  text("Depth", depth / 2, 21, "#293f54", "center", "bold 12px Arial");
  text("m MD", depth / 2, 43);
  text("Flag", w - flag / 2, 21, "#293f54", "center", "bold 12px Arial");
  const unit = 10 ** Math.floor(Math.log10((b - a) / 9));
  const dy = [1, 2, 2.5, 5, 10].map((x) => x * unit).find((x) => x >= (b - a) / 10) || 10 * unit;
  for (let i = 0; i < 60; i++) {
    const d = ((Math.ceil(a / (dy / 5)) + i) * dy) / 5;
    if (d > b + 1e-6) break;
    const major = Math.abs(d / dy - Math.round(d / dy)) < 1e-6;
    line(depth, y(d), w - flag, y(d), major ? "#b8c9d3" : "#e6ecf0", major ? 1 : 0.7);
    if (major) text(String(+d.toFixed(5)), depth - 10, y(d) + 4, "#455e73", "right");
  }
  let x = depth;
  tracks.forEach(([label, l, r, units, width], i) => {
    const u = width * space,
      mid = x + u / 2;
    line(x, 0, x, H, "#b5c4ce");
    text(label, mid, 19, ink[i], "center", "bold 12px Arial");
    text(l, x + 6, 38, ink[i], "left", "11px Arial");
    text(r, x + u - 6, 38, ink[i], "right", "11px Arial");
    text(units, mid, 38, ink[i], "center", "10px Arial");
    if (i === 2) {
      text("45", x + 6, 53, "#007d95", "left", "11px Arial");
      text("φN %", mid, 53, "#007d95", "center", "10px Arial");
      text("−15", x + u - 6, 53, "#007d95", "right", "11px Arial");
    }
    c.save();
    c.beginPath();
    c.rect(x, t, u, h);
    c.clip();
    if (i === 1) {
      for (let j = 0; j < 3; j++)
        for (let k = 1; k < 10; k++) {
          const pos = x + (u * (j + Math.log10(k))) / 3;
          line(pos, t, pos, H, k === 1 ? "#c1cfd9" : "#e4ebf0", 0.8);
        }
    } else
      for (let j = 1; j < 10; j++)
        line(x + (u * j) / 10, t, x + (u * j) / 10, H, j === 5 ? "#c6d3db" : "#e4ebf0", 0.8);
    function curve(fn, color, fill, origin = 0) {
      let path = [];
      function flush() {
        if (!path.length) return;
        c.beginPath();
        c.moveTo(...path[0]);
        for (const pt of path) c.lineTo(...pt);
        c.strokeStyle = color;
        c.lineWidth = 1.55;
        c.lineJoin = "round";
        c.stroke();
        if (fill) {
          c.lineTo(x + u * origin, path.at(-1)[1]);
          c.lineTo(x + u * origin, path[0][1]);
          c.closePath();
          c.fillStyle = fill;
          c.fill();
        }
        if (path.length === 1) {
          c.fillStyle = color;
          c.fillRect(path[0][0] - 1, path[0][1] - 1, 3, 3);
        }
        path = [];
      }
      for (const row of windowRows) {
        const v = fn(row);
        if (row.break || v === null) flush();
        if (v !== null) path.push([x + u * Math.max(0, Math.min(1, v)), y(row.d)]);
      }
      flush();
    }
    if (i === 0) curve((s) => (s.gr === null ? null : s.gr / 150), ink[i], "#47b78536");
    if (i === 1) curve((s) => (s.rt === null ? null : Math.log10(s.rt / 0.2) / 3), ink[i]);
    if (i === 2) {
      curve((s) => (s.rho === null ? null : s.rho - 1.95), ink[i]);
      curve((s) => (s.neu === null ? null : (0.45 - s.neu) / 0.6), "#00839d");
    }
    if (i === 3) curve((s) => s.v, ink[i], "#e9b84b77");
    if (i === 4) curve((s) => s.sw, ink[i], "#479eec60");
    if (i > 2) {
      const cut = x + u * (i === 3 ? p.vMax : p.sMax);
      c.setLineDash([4, 4]);
      line(cut, t, cut, H, "#45596c");
    }
    c.restore();
    x += u;
  });
  for (const r of windowRows) {
    c.fillStyle = colors[r.flag];
    const top = Math.max(t, y(r.top)),
      bottom = Math.min(H, y(r.base));
    c.fillRect(x + 4, Math.round(top), flag - 8, Math.max(1, Math.round(bottom) - Math.round(top)));
  }
  line(x, 0, x, H);
  line(0, t, w, t);
  line(0, H, w, H);
}
function crossplots() {
  $("display").innerHTML =
    title("Crossplots", "<small>Full well · colored by screen</small>") +
    '<div class="pad charts"><div><h3>Neutron and bulk density</h3><canvas id="scatter" aria-label="Neutron porosity versus bulk density"></canvas></div><div><h3>Gamma ray distribution</h3><canvas id="hist" aria-label="Gamma ray histogram"></canvas></div></div>' +
    legend();
  for (const scatter of [true, false]) {
    const { c, w, line, text } = setup(scatter ? "scatter" : "hist", 310);
    const bins = Array.from({ length: 15 }, () =>
      Object.fromEntries(Object.keys(colors).map((k) => [k, 0])),
    );
    const valid = result.rows.filter((r) =>
      scatter ? r.neu !== null && r.rho !== null : r.gr !== null,
    );
    if (!valid.length) {
      text("No usable samples", w / 2, 145);
      continue;
    }
    const range = (f, l, h) =>
      valid.reduce(([a, b], r) => [Math.min(a, f(r)), Math.max(b, f(r))], [l, h]);
    const [xmin, xmax] = scatter ? range((r) => r.neu * 100, 0, 45) : range((r) => r.gr, 0, 150);
    if (!scatter) for (const r of valid) bins[Math.min(14, Math.floor((15 * r.gr) / xmax))][r.flag]++;
    const [ymin, ymax] = scatter
      ? range((r) => r.rho, 1.95, 2.95)
      : [0, Math.ceil(Math.max(...bins.map((b) => total(Object.values(b)))) / 5) * 5];
    const X = (x) => 45 + ((w - 57) * (x - xmin)) / (xmax - xmin);
    const Y = (y) => 265 - (229 * (y - ymin)) / (ymax - ymin);
    text(scatter ? "RHOB (g/cm³)" : "Sample count", 5, 14, undefined, "left");
    for (let i = 0; i <= 5; i++) {
      const vx = xmin + (i * (xmax - xmin)) / 5,
        vy = ymin + (i * (ymax - ymin)) / 5;
      line(45, Y(vy), w - 12, Y(vy));
      line(X(vx), 36, X(vx), 265);
      text(num(vy, scatter ? 2 : 0), 38, Y(vy) + 4, undefined, "right");
      text(num(vx, 0), X(vx), 282);
    }
    text(scatter ? "NPHI (%)" : "GR (API)", w / 2, 305);
    if (scatter)
      for (const r of valid) {
        c.fillStyle = r.flag === "other" ? "#9aaab9aa" : colors[r.flag] + "aa";
        c.beginPath();
        c.arc(X(100 * r.neu), Y(r.rho), 2.7, 0, 2 * Math.PI);
        c.fill();
      }
    else
      bins.forEach((bin, i) => {
        let s = 0;
        for (const [k, n] of Object.entries(bin)) {
          c.fillStyle = colors[k];
          c.fillRect(46 + (i * (w - 57)) / 15, Y(s + n), (w - 57) / 15 - 2, Y(s) - Y(s + n));
          s += n;
        }
      });
  }
}
function sensitivity() {
  if (!result.net || result.candidate === null)
    return "<p>To evaluate Rw sensitivity, supply valid Rt in a reservoir interval.</p>";
  const rows = [0.75, 1, 1.25].map((f) => {
    const h = result.rows.reduce(
      (a, r) =>
        a + (r.reservoir && r.raw !== null && Math.min(1, r.raw * f ** (1 / p.n)) <= p.sMax ? r.h : 0),
      0,
    );
    return [
      f === 1 ? "Current" : f < 1 ? "−25%" : "+25%",
      num(p.rw * f, 5),
      num(h),
      num(h - result.candidate),
    ];
  });
  return (
    '<section id="sensitivity"><h3>Formation-water sensitivity</h3><p>How much low-Sw thickness changes when only Rw varies. These scenarios hold the other inputs fixed.</p>' +
    table(["Scenario", "Rw (Ω·m)", "Low Sw (m)", "Change (m)"], rows) +
    "</section>"
  );
}
function quality() {
  const { rows, valid, span } = result;
  const counts = (fn) => rows.filter(fn).length;
  const summary = [
    ["GR", "gr", "API"],
    ["RHOB", "rho", "g/cm³"],
    ["NPHI", "neu", "fraction"],
    ["Rt", "rt", "Ω·m"],
    ["Vsh", "v", "fraction"],
    ["φe", "pe", "fraction"],
    ["Sw", "sw", "fraction"],
  ].map(([label, k, unit]) => {
    const x = rows
      .map((r) => r[k])
      .filter((v) => v !== null)
      .sort((a, b) => a - b);
    return [
      label,
      unit,
      x.length,
      rows.length - x.length,
      num(x[0], 3),
      num(x[Math.floor(x.length / 2)], 3),
      num(x.at(-1), 3),
    ];
  });
  $("display").innerHTML =
    title("Data quality", "<small>Full measured interval</small>") +
    '<div class="pad"><h3>Input audit</h3><p id="mapped"></p><p>Depth ' +
    (log.feet ? "converted from feet" : "in metres") +
    " · NPHI " +
    (log.pct ? "converted from %" : "in fractions") +
    " · " +
    (log.sorted ? "sorted by depth" : "original order") +
    "</p>" +
    `<p>${log.gaps} depth gaps · ${log.nulls} null cells · ${log.invalid} rejected cells · ${num(span - valid)} m unscreened</p>
    <h3>Model checks</h3><p>${counts((r) => r.gr !== null && (r.gr < p.clean || r.gr > p.shale))} GR readings outside clean and shale endpoints. ${counts((r) => r.raw > 1)} Archie values capped at 100%. ${counts((r) => r.pd !== null && r.v !== null && (r.pd - r.v * p.clay < 0 || r.pd - r.v * p.clay > 1))} effective porosity estimates clipped.</p>
    <p>Blank Sw can reflect a shale cutoff, zero porosity or missing resistivity. Blank input cells stay missing. Display scales clip curves only in the plot. The exported CSV retains the interpreted values.</p>${sensitivity()}</div>` +
    table(["Curve", "Unit", "Present", "Absent", "Min", "P50¹", "Max"], summary) +
    '<p class="pad">¹ Upper middle observation. Check units and tool response against the original log before interpreting results.</p>';
  $("mapped").textContent = log.mapped.join("  ·  ");
}
function showStudy(group = "All groups") {
  const s = study[group],
    names = ["SS", "CSiS", "FSiS", "SiSh", "MS", "WS", "D", "PS", "BS"];
  const matrix = s.matrix.map((row, i) => [
    names[i],
    ...row.map(
      (n) => `<div style="padding:3px;background:rgba(14,175,146,${n / (total(row) || 1)})">${n}</div>`,
    ),
  ]);
  $("ml").innerHTML =
    `<div class="intro"><div><h1>Facies classification</h1><p>Independent SEG study · Nine classes · Random forest · Leave one well-name group out</p></div>
    <label>Test group &nbsp; <select id="group">${Object.keys(study)
      .map((k) => "<option>" + k + "</option>")
      .join("")}</select></label></div>
    <div class="scores card">${metric("Test records", s.n, "", "From 3,232 samples", s.n / 3232, "#557189") + metric("Forest accuracy", pct(s.accuracy), "", "Exact class matches", s.accuracy, "#007f76") + metric("Baseline accuracy", pct(s.baseline), "", "Training majority class", s.baseline, "#dba134") + metric("Macro F1", num(s.macro, 3), "", "All nine classes", s.macro, "#8259bf")}</div>
    <div class="study"><div class="card">${title("Confusion matrix", "<small>Rows observed · columns predicted</small>") + table(["", ...names], matrix, "matrix")}
    <div class="pad"><p>Darker teal means a larger share of that observed class. Each cell shows a sample count.</p>
    <p>SS sandstone · CSiS coarse siltstone · FSiS fine siltstone · SiSh marine siltstone and shale · MS mudstone · WS wackestone · D dolomite · PS packstone / grainstone · BS bafflestone</p></div></div>
    <div class="card">${
      title("Generalization by group") +
      table(
        ["Held out", "Records", "Accuracy", "F1"],
        Object.entries(study)
          .slice(1)
          .map(([k, v]) => [k, v.n, pct(v.accuracy), num(v.macro, 3)]),
      )
    }
    <div class="pad"><h3>How to read the results</h3><p>The forest uses GR, log resistivity, Δφ, PHIND and PE. Every prediction comes from a model trained on the other seven groups. The pooled metrics weight each record equally.</p>
    <p>Recruit F9 contains only bafflestone. Its high accuracy says little about other classes. Absent classes receive zero F1. This experiment does not classify your uploaded well or validate the saturation screen.</p>
    <a href="https://github.com/seg/tutorials-2016/tree/master/1610_Facies_classification">SEG source ↗</a> &nbsp; <a href="https://github.com/athasfin/smart-well-log-visualizer/blob/main/research/benchmark.py">Rebuild study ↗</a></div></div></div>`;
  $("group").value = group;
  $("group").onchange = (e) => showStudy(e.target.value);
}
function openDialog(label, content) {
  $("dialogTitle").textContent = label;
  $("body").innerHTML = content;
  $("dialog").setAttribute("aria-labelledby", "dialogTitle");
  $("dialog").showModal();
}
$("close").onclick = () => $("dialog").close();
function error(message) {
  $("error").hidden = false;
  $("error").textContent = message;
}
const err = '<p role="alert" class="error" id="error" hidden></p>';
$("edit").onclick = () => {
  openDialog(
    "Petrophysical model",
    `<form id="config"><p>Use formation-water resistivity at reservoir temperature. Calibrate the endpoints, densities and exponents for your well.</p>
    <div class="fields">${Object.entries(fields)
      .map(
        ([k, [title, min, max]]) =>
          `<label>${title}<input name="${k}" type="number" step="any" required min="${min}" max="${max}" value="${p[k]}"></label>`,
      )
      .join("")}</div>${err}<button class="primary">Apply to full well</button></form>`,
  );
  $("config").onsubmit = (e) => {
    e.preventDefault();
    const next = { ...p };
    for (const [k, v] of new FormData(e.target)) next[k] = Number(v);
    try {
      Logs.compute(log, next);
    } catch (ex) {
      return error(ex.message);
    }
    Object.assign(p, next);
    calculate();
    $("dialog").close();
  };
};
$("upload").onclick = () => {
  openDialog(
    "Import a well",
    `<form id="importForm"><p>Select a single-well CSV or unwrapped LAS 2.0 file up to 15 MB. Data stays in this browser. Importing resets model settings.</p>
    <input required type="file" aria-label="Well log" id="file" accept=".las,.csv,.txt,.tsv">
    <h3>Depth, GR and RHOB required</h3><p>Optional NPHI and deep resistivity (RT). Use API, g/cm³ and Ω·m. CSV defaults to metres and fractional NPHI. LAS uses its unit headers.</p>
    <div class="fields"><label>Depth<select id="depthUnit"><option value="">Auto</option><option value="M">Metres</option><option value="FT">Feet</option></select></label>
    <label>NPHI<select id="neuUnit"><option value="">Auto</option><option value="V/V">Fraction</option><option value="%">Percent</option></select></label></div>${err}
    <button class="primary">Open well</button></form><button id="demo">Restore synthetic well</button><button class="link" id="sample">Download example CSV ↓</button>`,
  );
  $("demo").onclick = () => {
    setLog(Logs.parse(example()), "");
    $("dialog").close();
  };
  $("sample").onclick = () => download("Sundar-01.csv", example());
  $("importForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = $("file").files[0];
    if (f.size > 15 * 1024 * 1024) return error("Choose a file under 15 MB.");
    const opts = { depth: $("depthUnit").value, neutron: $("neuUnit").value };
    try {
      const parsed = Logs.parse(await f.text(), opts);
      if (!e.target.isConnected || !$("dialog").open) return;
      if (!parsed.rows.some((r) => r.gr !== null && r.rho !== null))
        throw Error("No depth has both valid GR and RHOB.");
      setLog(parsed, f.name);
      $("dialog").close();
      if (log.invalid || log.gaps || log.nulls)
        notice("Review Data quality for gaps, nulls or rejected values.");
    } catch (ex) {
      if (e.target.isConnected) error(ex.message);
    }
  };
};
$("help").onclick = () =>
  openDialog(
    "Methods & limits",
    `<h3>Sandstone screening</h3>
<p>Vsh = (GR − GRclean) / (GRshale − GRclean). Density porosity φD = (ρmatrix − ρbulk) / (ρmatrix − ρfluid). This model approximates φe by subtracting Vsh × shale φD from density porosity. Vsh and φe are bounded to 0–1. NPHI is a visual check.</p>
<h3>Water saturation</h3><p>Sw = [a Rw / (Rt φeᵐ)]¹⁄ⁿ. Archie assumes nonconductive grains and negligible clay conduction. Sw is capped at 1 and hidden above the shale cutoff. Missing Rt leaves saturation unknown. Low Sw does not establish producibility.</p>
<h3>Thickness</h3><p>Adjacent samples share midpoint boundaries within the first and last depths. Gaps above three median steps interrupt intervals. Net reservoir passes both Vsh and φe cutoffs. Statistics cover the full measured interval, even when zoomed.</p>
<a href="https://wiki.aapg.org/Standard_interpretation">AAPG log interpretation ↗</a> &nbsp; <a href="https://wiki.aapg.org/Archie_equation">Archie equation ↗</a>`,
  );
function download(filename, content) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([content], { type: filename.endsWith(".csv") ? "text/csv" : "text/plain" }),
  );
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
const csv = (rows) =>
  rows.map((row) => row.map((v) => (typeof v === "number" ? +v.toFixed(9) : v)).join(",")).join("\r\n");
$("export").onclick = () => {
  if (tab === "ml")
    return download(
      "facies-benchmark.csv",
      csv([
        ["group", "records", "accuracy", "baseline", "macro_F1"],
        ...Object.entries(study).map(([k, s]) => [k, s.n, s.accuracy, s.baseline, s.macro]),
      ]),
    );
  openDialog(
    "Export interpretation",
    '<p>All exports cover the full well at the current cutoffs. Missing values are blank. Save the report alongside your CSV to record model settings.</p><button id="rows" class="primary">Sample results · CSV</button><button id="intervals">Reservoir intervals · CSV</button><button id="report">Interpretation report · TXT</button>',
  );
  $("rows").onclick = () =>
    download(
      "samples.csv",
      csv([
        [
          "MD_m",
          "GR_API",
          "RHOB_g_cc",
          "NPHI_fraction",
          "Rt_ohm_m",
          "Vsh",
          "PhiD",
          "PhiE",
          "Sw_raw",
          "Sw",
          "flag",
          "support_m",
        ],
        ...result.rows.map((r) => [
          r.d,
          r.gr,
          r.rho,
          r.neu,
          r.rt,
          r.v,
          r.pd,
          r.pe,
          r.raw,
          r.sw,
          r.flag,
          r.h,
        ]),
      ]),
    );
  $("intervals").onclick = () =>
    download(
      "intervals.csv",
      csv([
        ["top_m", "base_m", "thickness_m", "mean_phi_e", "mean_Vsh", "mean_Sw", "flag"],
        ...result.zones.map((z) => [z.top, z.base, z.h, z.pe, z.v, z.sw, z.flag]),
      ]),
    );
  $("report").onclick = () =>
    download(
      "interpretation.txt",
      `SMART WELL LOG VISUALIZER
${name || "Sundar-01 (synthetic example)"}
${$("subtitle").textContent}
Full interval · measured depth in metres
Screened ${num(result.valid)} m of ${num(result.span)} m
Net reservoir ${num(result.net)} m
Mean effective porosity in reservoir ${pct(result.porosity)}
Low Sw ${num(result.candidate)} m
Reservoir with unknown Sw ${num(result.unknown)} m
Depth gaps ${log.gaps}, rejected cells ${log.invalid}, null cells ${log.nulls}
Input mapping ${log.mapped.join(", ")}
Depth input ${log.feet ? "ft" : "m"}, neutron input ${log.pct ? "%" : "fraction"}

MODEL
${Object.keys(p)
  .map((k) => (fields[k] || keys[k])[0] + " = " + p[k])
  .join("\n")}
Cutoffs expressed as fractions. Linear gamma ray shale fraction. Density porosity less shale contribution. Archie restricted by shale cutoff.

RESERVOIR INTERVALS
${result.zones.map((z) => num(z.top, 3) + " to " + num(z.base, 3) + " m  |  " + labels[z.flag] + "  |  Mean Sw " + pct(z.sw)).join("\n") || "None"}

Screening only. Check against core, borehole conditions and formation-water data. Economic pay and fluid type are unverified.
https://github.com/athasfin/smart-well-log-visualizer`,
    );
};
let timer;
window.onresize = () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (["logs", "cross"].includes(tab)) render();
  }, 100);
};
setLog(Logs.parse(example()), "");
