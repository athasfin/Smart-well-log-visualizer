const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { parse, compute, defaults } = require("../engine");
const example = require("../example");
const read = (path) => fs.readFileSync(path, "utf8");
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + " vs " + b);
const las = read("examples/clean-sand.las");
const series = (ds) => parse("Depth,GR,RHOB,RT\n" + ds.map((d) => d + ",25,2.32,8").join("\n"));

test("Independent clean sand check, φD = .33/1.65 and Sw = sqrt(.08/(8*.04))", () => {
  const z = compute(parse(las));
  const r = z.rows[0];
  close(r.d, 304.8);
  close(r.neu, 0.2);
  close(r.v, 0);
  close(r.pd, 0.2);
  close(r.pe, 0.2);
  close(r.sw, 0.5);
  assert.equal(z.rows[2].sw, null);
  assert.equal(z.rows[2].flag, "unknown");
  close(z.rows[3].sw, 1);
  assert.equal(z.rows[4].sw, null);
  close(z.net, 1.75 * 0.3048);
  close(z.candidate, 0.75 * 0.3048);
  close(z.unknown, 0.5 * 0.3048);
});
test("Shale correction and configurable exponents", () => {
  const z = compute(parse("Depth,GR,RHOB,RT\n1,50,2.32,8\n2,150,2.25,10"), {
    ...defaults,
    m: 1,
    n: 1,
    a: 2,
  });
  close(z.rows[0].pe, 0.17);
  close(z.rows[0].sw, 0.16 / (8 * 0.17));
  close(z.rows[1].v, 1);
});
test("Out-of-order data sorted, adjacent half-cells conserve span", () => {
  const l = series([4, 1, 2, 0]);
  assert.equal(l.sorted, true);
  const z = compute(l);
  close(z.net, 4);
  close(z.candidate, 4);
  close(z.rows[2].h, 1.5);
});
test("Large gap splits zones and is excluded", () => {
  const l = series([0, 1, 2, 10, 11, 12]);
  const z = compute(l);
  assert.equal(l.gaps, 1);
  close(z.valid, 5);
  assert.equal(z.zones.length, 2);
});
test("Missing middle sample never bridges identical intervals", () => {
  const z = compute(parse("Depth,GR,RHOB\n1,25,2.32\n2,,2.32\n3,25,2.32"));
  assert.equal(z.zones.length, 2);
  close(z.valid, 1);
  assert.equal(z.candidate, null);
});
test("Original four-column CSV cannot establish saturation", () => {
  const z = compute(parse(read("sample_well_log.csv")));
  assert.equal(z.rows.length, 41);
  assert.ok(z.net > 0);
  close(z.net, z.unknown);
  assert.equal(z.candidate, null);
});
test("Reject duplicate depths, wrapped LAS and bad columns", () => {
  assert.throws(() => series([1, 1]), /Duplicate/);
  assert.throws(() => parse(las.replace("WRAP. NO", "WRAP. YES")), /Wrapped/);
  assert.throws(() => parse("Depth,GR\n0,50\n1,45"), /RHOB/);
  assert.throws(() => parse("Depth,GR,RHOB\n0,50\n1,45,2.3"), /Column/);
});
test("Negative resistivity and null GR remain unavailable", () => {
  const l = parse("MD,GR,DEN,LLD\n0,30,2.32,-1\n1,-999,2.32,9");
  assert.equal(l.invalid, 1);
  assert.equal(l.nulls, 1);
  assert.deepEqual(
    compute(l).rows.map((r) => r.flag),
    ["unknown", "missing"],
  );
});
test("Units, quotes and column aliases", () => {
  const l = parse('DEPTH_FT;GR;RHOZ;NPHI_PCT\n"100";25;2.32;20\n101;30;2.32;20');
  close(l.rows[0].neu, 0.2);
  close(l.rows[0].d, 30.48);
  close(parse(las.replace("G/CC", "KG/M3").replaceAll("2.32", "2320")).rows[0].rho, 2.32);
});
test("Reject degenerate model parameters", () => {
  for (const updates of [{ clean: 125 }, { fluid: 2.65 }, { rw: 0 }, { m: 0 }, { n: -1 }, { sMax: 2 }])
    assert.throws(() => compute(series([1, 2]), { ...defaults, ...updates }));
});
test("Synthetic well regression and monotonic Sw cutoff", () => {
  const l = parse(example()),
    z = compute(l);
  close(z.span, 120);
  close(z.net, 66.75);
  close(z.candidate, 39.25);
  close(z.unknown, 3.75);
  close(
    z.zones.reduce((sum, r) => sum + r.h, 0),
    z.net,
  );
  assert.ok(compute(l, { ...defaults, sMax: 0.35 }).candidate < z.candidate);
});
test("Pooled confusion counts and metrics match the eight test groups", () => {
  const data = JSON.parse(read("research/results.js").split("const study = ")[1].split(";")[0]);
  const [all, ...folds] = Object.values(data);
  assert.equal(folds.length, 8);
  assert.equal(all.n, 3232);
  const sum = (v) => v.reduce((a, b) => a + b, 0);
  close(sum(folds.map((f) => f.n)), all.n);
  all.matrix.forEach((row, i) =>
    row.forEach((n, j) => assert.equal(n, sum(folds.map((f) => f.matrix[i][j])))),
  );
  close(sum(all.matrix.map((r, i) => r[i])) / all.n, all.accuracy);
  close(
    sum(all.matrix.map((r, i) => (2 * r[i]) / (sum(r) + sum(all.matrix.map((v) => v[i]))))) / 9,
    all.macro,
  );
});
