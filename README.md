# Smart Well Log Visualizer

[Download the project](https://github.com/athasfin/smart-well-log-visualizer/archive/refs/heads/main.zip) · [Engineering notes](docs/methods.md) · [LAS example](examples/clean-sand.las) · [Facies experiment](research/benchmark.py)

**How much of a sandstone interval passes a water saturation cutoff, and how sensitive is that answer to the assumed water resistivity?**

Open `index.html` in the extracted folder. The browser reads local CSV and unwrapped LAS 2.0 files. The viewer has no server, telemetry, external fonts or runtime dependencies. The example well is synthetic. A separate machine learning study uses published field records.

![A well log panel with a depth cursor, gamma ray, deep resistivity, density and neutron curves, shale volume, water saturation and screening flags](docs/workspace.png)

## Try the two-minute case

1. Open **Sundar-01**. Of 120.00 m measured depth, 66.75 m meet the shale and effective porosity cutoffs. Of that reservoir, 39.25 m also have modeled water saturation at or below 55%. Another 3.75 m have no saturation estimate.
2. Select the thickest interval in **Interval review**. The tracks zoom to a 15.00 m bed. Click to pin the cursor or use the arrow keys. The metrics above the tracks always summarize the full well.
3. Open **Data quality**. The sensitivity table changes only formation-water resistivity. At 0.06 Ω·m the low-Sw thickness is 43.25 m. At 0.10 Ω·m it falls to 31.75 m. The difference shows why Rw needs local calibration.
4. Use **Edit** to try a different model. Compare the curves in **Crossplots** and inspect thickness-weighted means in **Intervals**. Export sample results, reservoir intervals and a text record of the assumptions.
5. Import [the original four-column CSV](sample_well_log.csv). With no deep resistivity, the saturation result is unavailable. The porosity screen still works.

## Bring a well

| Measurement | Common headers | Units |
| --- | --- | --- |
| Measured depth | Depth, DEPT, MD, DEPTH_FT | m or ft |
| Gamma ray | GR, GAMMA, GAMMA_RAY | API |
| Bulk density | RHOB, RHOZ, DEN | g/cm³ |
| Neutron porosity, optional | NPHI, TNPH, NPHI_PCT | fraction or % |
| Deep resistivity, optional | RT, ILD, LLD, RDEP | Ω·m, linear values |

Use one well per file with unique depths. CSV defaults to metres and fractional porosity. Check the units at import. The [data contract](docs/methods.md) lists limitations and null handling.

## Independent ML study

How well do five wireline measurements classify nine facies in a held-out well-name group? The [SEG tutorial CSV](https://github.com/seg/tutorials-2016/blob/master/1610_Facies_classification/training_data.csv) contains 3,232 records and eight distinct group names. Each group is held out once. No depth, formation, group identity or stratigraphic indicators enter the model.

| Out-of-group result | Value |
| --- | ---: |
| Random forest accuracy | 45.67% |
| Training-majority accuracy | 22.83% |
| Random forest macro F1 | 0.371 |

Open **ML study** to switch groups, inspect the confusion matrix or download scores. Some facies are difficult to distinguish. Of 259 sandstone records, 198 are classified as coarse siltstone. This benchmark tests facies prediction only. It gives no validation of the porosity or saturation model and does not run predictions on imported files.

## Verification

Run the calculation tests from the repository root with Node.js 20 or later.

```sh
node --test tests/engine.test.js
```

For optional browser checks, install Python Playwright and Chromium. The test covers offline loading, controls, imports, exports, and mobile and desktop widths.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
```

To regenerate the field study with Python 3.12, use a fresh virtual environment. The script verifies the CSV checksum, fits eight models and writes only aggregate results to `research/results.js`. An existing copy can be supplied as a path after the script name.

```sh
python -m pip install -r research/requirements.txt
python research/benchmark.py
node --test tests/engine.test.js
```

## Scope and sources

This is an educational screening tool. Calibrate the shale, matrix, fluid and electrical parameters against local evidence. Low modeled Sw alone cannot establish hydrocarbon type, flow capacity, reserves or commercial pay.

- [AAPG, Standard interpretation](https://wiki.aapg.org/Standard_interpretation) and [Archie equation](https://wiki.aapg.org/Archie_equation)
- [USGS, LAS format](https://www.usgs.gov/programs/national-geological-and-geophysical-data-preservation-program/las-format)
- [Brendon Hall, Facies classification using machine learning, SEG tutorial](https://github.com/seg/tutorials-2016/tree/master/1610_Facies_classification)

Thasfin Ahmed · Petroleum and Mining Engineering · Shahjalal University of Science and Technology  
[MIT license](LICENSE) for the project code. The SEG data remain with the original source.
