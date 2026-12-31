// Deterministic teaching example with depth-correlated beds and one missing RT interval.
function example() {
  let seed = 618;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  const out = ["Depth,GR,RHOB,NPHI,RT"];
  const beds = [
    [10, 0.72, 0.11, 1],
    [26, 0.09, 0.24, 0.32],
    [33, 0.63, 0.13, 1],
    [42, 0.16, 0.19, 0.88],
    [54, 0.82, 0.1, 1],
    [73, 0.11, 0.225, 0.36],
    [82, 0.52, 0.17, 0.9],
    [95, 0.06, 0.26, 0.94],
    [103, 0.7, 0.14, 1],
    [114, 0.115, 0.2, 0.41],
    [121, 0.77, 0.1, 1],
  ];
  let v = 0.8,
    phi = 0.12,
    s = 1;
  for (let i = 0; i <= 480; i++) {
    const x = i / 4,
      [, shale, p, sw] = beds.find((b) => x < b[0]);
    v += 0.4 * (shale - v) + 0.1 * noise();
    phi += 0.32 * (p - phi) + 0.013 * noise();
    s += 0.35 * (sw - s) + 0.05 * noise();
    const gr = 25 + 100 * v + 5 * Math.sin(x * 1.7) + 11 * noise();
    const rho = 2.65 - 1.65 * (phi + 0.12 * v) + 0.037 * noise();
    const neu = phi + 0.24 * v + 0.033 * noise() - (sw < 0.5 ? 0.037 : 0);
    const rt = ((0.08 / (phi * s) ** 2) * (1 + 0.55 * noise())) / (1 + v * 4);
    out.push(
      [
        1840 + x,
        gr.toFixed(2),
        rho.toFixed(4),
        neu.toFixed(4),
        x > 36 && x < 40 ? "" : rt.toFixed(3),
      ].join(","),
    );
  }
  return out.join("\n");
}
if (typeof module !== "undefined") module.exports = example;
