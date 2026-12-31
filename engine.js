// Pure calculations shared by the browser and Node tests. All internal lengths are metres.
const Logs = (() => {
  const defaults = {
    clean: 25,
    shale: 125,
    matrix: 2.65,
    fluid: 1,
    clay: 0.12,
    a: 1,
    m: 2,
    n: 2,
    rw: 0.08,
    vMax: 0.3,
    pMin: 0.12,
    sMax: 0.55,
  };
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const aliases = {
    d: ["DEPT", "DEPTH", "MD", "DEPTH_M", "DEPTH_FT"],
    gr: ["GR", "GAMMA", "GAMMA_RAY", "CGR", "SGR"],
    rho: ["RHOB", "RHOZ", "DEN", "DENSITY", "ZDEN"],
    neu: ["NPHI", "TNPH", "NEUT", "NPOR", "NPHI_PCT"],
    rt: ["RT", "ILD", "LLD", "RDEP", "RESDEEP", "AT90", "RESD"],
  };
  function parse(text, units = {}) {
    const lines = text
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter((x) => x && !x.startsWith("#"));
    if (!lines.length) throw Error("Empty log. Choose a CSV or unwrapped LAS 2.0 file.");
    const las = lines[0].startsWith("~");
    let missing = -999.25,
      section = "",
      version = "",
      names = [],
      unit = [],
      data = [];
    if (las) {
      for (const line of lines) {
        if (line.startsWith("~")) {
          section = line[1]?.toUpperCase();
          continue;
        }
        if (section === "A") {
          data.push(line.split(/\s+/));
          continue;
        }
        const match = line.match(/^([^\s.]+)\s*\.([^\s:]*)\s*([^:]*)/);
        if (!match) continue;
        const [, key, u, val] = match.map((x) => x.trim().toUpperCase());
        if (section === "C") {
          names.push(key);
          unit.push(u);
          continue;
        }
        if (key === "VERS") version = val || u;
        if (key === "WRAP" && (val || u) !== "NO")
          throw Error("Wrapped LAS is unsupported. Export LAS 2.0 with WRAP.NO.");
        if (key === "NULL" && (val || u)) missing = Number(val || u);
      }
      if (+version !== 2) throw Error("Expected LAS version 2.0.");
    } else {
      const sep = lines[0].includes(",") ? "," : lines[0].includes(";") ? ";" : "\t";
      const split = (line) => line.split(sep).map((x) => x.trim().replace(/^"|"$/g, "").trim());
      names = split(lines[0]).map((x) => x.toUpperCase());
      data = lines.slice(1).map(split);
    }
    const ids = {};
    for (const [key, options] of Object.entries(aliases)) {
      ids[key] = options.map((x) => names.indexOf(x)).find((i) => i >= 0) ?? -1;
      if (ids[key] >= 0 && names.lastIndexOf(names[ids[key]]) !== ids[key])
        throw Error("Duplicate curve " + names[ids[key]] + ". Choose one column per curve.");
    }
    if ([ids.d, ids.gr, ids.rho].some((i) => i < 0))
      throw Error("Required columns are Depth, GR and RHOB. NPHI and RT are optional.");
    if (data.length < 2 || data.length > 100000) throw Error("Use 2 to 100,000 samples per file.");
    if (las) {
      const curves = [
        [ids.gr, ["API", "GAPI", "GAP", "APIU"], "GR"],
        [ids.rt, ["OHMM", "OHM.M", "OHM-M", "OHM*M", "OHM_M", "OHM-M2/M", "OHMM2/M", "OHM·M"], "Rt"],
      ];
      for (const [i, allowed, label] of curves)
        if (unit[i] && !allowed.includes(unit[i]))
          throw Error("Unsupported " + label + " units. Convert to API and ohm-metres.");
    }
    const depthUnit = units.depth || unit[ids.d] || (names[ids.d] === "DEPTH_FT" ? "FT" : "M");
    const neutronUnit = units.neutron || unit[ids.neu] || (names[ids.neu] === "NPHI_PCT" ? "%" : "V/V");
    if (!["FT", "F", "FEET", "M", "METRES", "METERS"].includes(depthUnit))
      throw Error("Select metres or feet for depth.");
    const feet = depthUnit.startsWith("F"),
      pct = ["%", "PU", "PERCENT", "PCT"].includes(neutronUnit);
    if (
      ids.neu >= 0 &&
      !pct &&
      !["V/V", "V/VOL", "DEC", "FRAC", "DECIMAL", "C3/C3"].includes(neutronUnit)
    )
      throw Error("Select a neutron porosity unit.");
    const densityUnit = unit[ids.rho] || "G/CC";
    if (!["G/CC", "G/C3", "G/CM3", "G/CM^3", "G/CM³", "GCC", "KG/M3", "K/M3"].includes(densityUnit))
      throw Error("Unsupported RHOB units. Use g/cm³ or kg/m³.");
    let invalid = 0,
      nulls = 0;
    const rows = data.map((cells, i) => {
      if (cells.length !== names.length) throw Error("Column count mismatch at sample " + (i + 1) + ".");
      function read(k, scale = 1, min = -Infinity, max = Infinity) {
        if (ids[k] < 0) return null;
        const token = cells[ids[k]];
        const num = Number(token);
        if (!token || /^(null|na|nan|n\/a)$/i.test(token) || num === missing || (!las && num === -999)) {
          nulls++;
          return null;
        }
        const v = num * scale;
        if (
          !Number.isFinite(v) ||
          v < min ||
          v > max ||
          !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(token)
        ) {
          invalid++;
          return null;
        }
        return v;
      }
      const d = read("d", feet ? 0.3048 : 1);
      if (d === null) throw Error("Invalid depth at sample " + (i + 1) + ".");
      return {
        d,
        gr: read("gr", 1, 0),
        rho: read("rho", densityUnit.startsWith("K") ? 0.001 : 1, 1, 4),
        neu: read("neu", pct ? 0.01 : 1, -0.2, 1),
        rt: read("rt", 1, Number.MIN_VALUE),
      };
    });
    const sorted = rows.some((r, i) => i && r.d < rows[i - 1].d);
    rows.sort((a, b) => a.d - b.d);
    const steps = rows.slice(1).map((r, i) => r.d - rows[i].d);
    if (steps.includes(0))
      throw Error("Duplicate depths. Select a single well and remove repeated depths.");
    const ordered = steps.slice().sort((a, b) => a - b);
    const step = ordered[Math.floor((ordered.length - 1) / 2)];
    let gaps = 0;
    for (const [i, r] of rows.entries()) {
      const before = steps[i - 1] || 0,
        after = steps[i] || 0;
      r.break = before > 3 * step;
      if (r.break) gaps++;
      r.top = r.d - (r.break ? step : before) / 2;
      r.base = r.d + (after > 3 * step ? step : after) / 2;
      r.h = r.base - r.top;
    }
    const mapped = Object.entries(ids)
      .filter(([, i]) => i >= 0)
      .map(([key, i]) => key + " = " + names[i]);
    return { rows, step, gaps, sorted, invalid, nulls, mapped, feet, pct, las };
  }

  function compute(log, p = defaults) {
    if (
      !Object.keys(defaults).every((k) => Number.isFinite(p[k])) ||
      p.shale <= p.clean ||
      p.matrix <= p.fluid ||
      [p.a, p.m, p.n, p.rw].some((v) => v <= 0) ||
      [p.clay, p.vMax, p.pMin, p.sMax].some((v) => v < 0 || v > 1)
    )
      throw Error(
        "Check model values. Shale GR must exceed clean GR and matrix density must exceed fluid density.",
      );
    const rows = log.rows.map((r) => {
      const v = r.gr === null ? null : clamp((r.gr - p.clean) / (p.shale - p.clean));
      const pd = r.rho === null ? null : (p.matrix - r.rho) / (p.matrix - p.fluid);
      const pe = v === null || pd === null ? null : clamp(pd - v * p.clay);
      const reservoir = pe !== null && pe >= p.pMin && v <= p.vMax;
      const raw =
        pe > 0 && v <= p.vMax && r.rt !== null ? ((p.a * p.rw) / (r.rt * pe ** p.m)) ** (1 / p.n) : null;
      const sw = raw === null ? null : clamp(raw);
      const flag =
        pe === null
          ? "missing"
          : !reservoir
            ? "other"
            : sw === null
              ? "unknown"
              : sw <= p.sMax
                ? "candidate"
                : "wet";
      return { ...r, v, pd, pe, sw, raw, flag, reservoir };
    });
    const sum = (fn) => rows.reduce((s, r) => s + (fn(r) ? r.h : 0), 0);
    const zones = [];
    for (const r of rows) {
      if (!r.reservoir) continue;
      let z = zones.at(-1);
      if (!z || r.break || z.flag !== r.flag || Math.abs(z.base - r.top) > 1e-7) {
        z = { top: r.top, flag: r.flag, h: 0, pe: 0, v: 0, sw: r.sw === null ? null : 0 };
        zones.push(z);
      }
      z.base = r.base;
      z.h += r.h;
      z.pe += r.h * r.pe;
      z.v += r.h * r.v;
      if (r.sw !== null) z.sw += r.h * r.sw;
    }
    for (const z of zones) for (const k of ["v", "pe", "sw"]) if (z[k] !== null) z[k] /= z.h;
    const net = sum((r) => r.reservoir),
      unknown = sum((r) => r.flag === "unknown");
    const span = rows.at(-1).d - rows[0].d;
    return {
      rows,
      zones,
      span,
      net,
      unknown,
      valid: sum((r) => r.pe !== null),
      candidate: net > 0 && unknown >= net - 1e-8 ? null : sum((r) => r.flag === "candidate"),
      porosity: net ? rows.reduce((a, r) => a + (r.reservoir ? r.pe * r.h : 0), 0) / net : null,
    };
  }
  return { parse, compute, defaults, aliases };
})();
if (typeof module !== "undefined") module.exports = Logs;
