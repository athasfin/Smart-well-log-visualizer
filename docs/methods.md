# Engineering notes

[Return to the project](../README.md) · [Calculation code](../engine.js) · [Regression tests](../tests/engine.test.js)

## Measurement contract

The input is a single log run with 2 to 100,000 samples and a 15 MiB file limit in the browser. Use decimal points. A CSV can use commas, tabs or semicolons and simple quoted numeric cells. Embedded delimiters, multiline cells, mixed wells and merged headers are unsupported.

For [LAS 2.0](https://www.usgs.gov/programs/national-geological-and-geophysical-data-preservation-program/las-format), use an unwrapped file with a version section, curve mnemonics and one whitespace-separated record per line. The parser reads the NULL value, depth and neutron units, and converts bulk density in KG/M3 to g/cm³. It implements a subset of LAS. Check the curve mapping under Data quality. For competing aliases the first matching mnemonic in [the alias list](../engine.js) wins. Rename curves to control the mapping. A spectral GR substitute or an invaded resistivity curve can change the interpretation.

The parser sorts by increasing depth and rejects duplicate or missing depths. CSV nulls include empty cells, NA, N/A, NaN, null, −999 and −999.25. Rejected inputs include GR below zero, RHOB outside 1–4 g/cm³, NPHI outside −0.2 to 1.0, nonpositive Rt and unparseable cells. These are project screening bounds. They are not universal tool limits. Missing data are never interpolated.

## Assumptions and equations

All fractions use 0–1 internally. These defaults represent an illustrative sandstone. The sliders update the full interval. The model editor exposes the remaining parameters.

| Quantity | Implementation | Default |
| --- | --- | --- |
| Gamma ray shale proxy Vsh | (GR − GRclean) / (GRshale − GRclean), clipped to 0–1 | 25 and 125 API |
| Density porosity φD | (ρma − ρb) / (ρma − ρf) | 2.65 and 1.00 g/cm³ |
| Effective porosity proxy φe | φD − Vsh × φD,shale, clipped to 0–1 | φD,shale = 0.12 |
| Archie water saturation Sw | [a Rw / (Rt × φeᵐ)] raised to 1/n | Rw = 0.08 Ω·m, a = 1, m = 2, n = 2 |
| Reservoir screen | Vsh ≤ cutoff and φe ≥ cutoff | 0.30 and 0.12 |
| Low-Sw flag | Reservoir with known Sw ≤ cutoff | 0.55 |

The [AAPG overview](https://wiki.aapg.org/Standard_interpretation) describes GR endpoints and the density equation. The linear shale subtraction is the project's simplified mixing assumption. It assumes shale contributes a constant apparent porosity. NPHI is displayed for comparison only. Gas, washouts, lithology, organic matter or radioactive clean sands can bias these proxies. No borehole corrections are applied.

[Archie's relation](https://wiki.aapg.org/Archie_equation) assumes negligible conductivity in the mineral framework. Conductive clays can bias the answer even below the shale cutoff. Use [formation-water resistivity](https://wiki.aapg.org/Determination_of_water_resistivity) at formation temperature and a deep resistivity representative of the uninvaded interval. Sw is unavailable above the shale cutoff, without positive Rt or without positive φe. The sample export retains uncapped Sw. Values above one are flagged in the audit and capped at one for screening.

The sensitivity test scales the uncapped Sw by (Rw scenario / Rw base) raised to 1/n and reapplies the cap and cutoff. The ±25% choices are illustrative. A calibrated uncertainty distribution would require independent evidence.

## Thickness and denominators

Each sample owns half the distance to each neighbor. The top and base stop at the first and last measured depth. Spacing greater than three times the lower median positive step creates a break. Each side then receives only half a median step toward the gap. Missing GR or RHOB excludes a cell from the screened thickness. Net-to-gross uses the entire measured span, including gaps. Means weight each valid reservoir cell by its represented thickness.

An interval ends whenever the flag changes, the next sample fails the reservoir criteria or a depth gap interrupts the run. A dash in the low-Sw metric means all identified reservoir lacks saturation estimates. A zero means no qualifying thickness under these cutoffs. Check the screened fraction and unknown thickness before comparing wells. All lengths are along hole. They are not true vertical thicknesses.

## Independent numerical check

Import [clean-sand.las](../examples/clean-sand.las). The first sample is at 1,000 ft or 304.8 m. GR is 25 API, RHOB is 2.32 g/cm³, and Rt is 8 Ω·m. At default settings Vsh is zero and φe equals (2.65 − 2.32) / 1.65 = 0.20. Sw equals √(0.08 / (8 × 0.20²)) = 0.50. The third sample has missing Rt. The five-sample file spans 0.6096 m and contains 0.2286 m flagged low Sw and 0.1524 m of reservoir with unknown Sw.

## Facies validation

[The experiment](../research/benchmark.py) uses the [SEG tutorial training file](https://github.com/seg/tutorials-2016/blob/master/1610_Facies_classification/training_data.csv) and [Hall's class definitions](https://github.com/seg/tutorials-2016/blob/master/1610_Facies_classification/manuscript/facies_classification.md). The repository stores summary counts and scores. The script checks the source bytes before training. The eight distinct names in this particular CSV define the split, including Recruit F9 with 68 class-9 observations.

Each split trains 200 trees with minimum leaf size 3 and seed 42 on the remaining groups. The baseline predicts the most common class of the training split. Pooled accuracy counts exact matches across all held-out records. Macro F1 averages classwise F1 for labels 1–9 with undefined scores set to zero. This convention penalizes missing classes in individual groups. Compare the matrices as well as the scores.

These are within-dataset transfer results. They do not establish performance in new basins. The classes describe lithofacies, whereas the engineering screen asks whether an interval meets porosity, shale and saturation cutoffs. Neither experiment establishes economic pay.
