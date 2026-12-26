# TempTrail

[![CI](https://github.com/Sharif899/temptrail/actions/workflows/ci.yml/badge.svg)](https://github.com/Sharif899/temptrail/actions/workflows/ci.yml)

Prove the cold chain held.

![TempTrail premium 3D cover](media/cover.webp)

TempTrail is a free open source workbench that turns temperature logger
files into cold chain evidence for clinics, pharmacies, food routes,
medicine routes and quality teams. Paste or choose a CSV file in the
browser. TempTrail measures time in range, excursion load, freeze risk,
recording gaps, stability budget use and mean kinetic temperature, then
exports a Markdown or JSON report with a SHA 256 fingerprint.

Live: https://sharif899.github.io/temptrail/

Tests: 20 passed.

## Why it exists

A fridge can look cold at inspection time after warming all weekend.
A shipment can arrive frozen after thawing on the road. The logger file
already holds the evidence, but raw rows are hard for a quality owner to
judge quickly. TempTrail makes the excursion visible, measures how far
and how long temperature moved outside the chosen profile, and keeps
unknown recording gaps separate from safe time.

## What it does

1. Reads logger CSV files with detected time and temperature columns.
2. Converts Fahrenheit temperature columns to Celsius.
3. Supports vaccine fridge, frozen shipment, chilled food, room
   temperature medicine and custom profiles.
4. Integrates intervals between readings, so duration matters.
5. Reports time in range, time out of range and coverage.
6. Measures excursion load in degree minutes, split into heat load and
   cold load.
7. Lists each excursion with start, end, peak and peak distance.
8. Flags freeze risk readings for profiles where freezing matters.
9. Detects long recording gaps and treats that time as unknown.
10. Calculates mean kinetic temperature beside lowest, highest and mean.
11. Tracks stability budget use when a quality owner sets a budget.
12. Exports Markdown and JSON evidence. The browser shows a SHA 256
    fingerprint of the Markdown report.
13. Summarises humidity, device and place evidence when supplied.
14. Includes four invented sample cases, clearly labelled as invented.

## Verified sample numbers

The invented vaccine fridge power cut sample gives 56.7 percent time in
range, 221 minutes out of range, 571.9 degree minutes of excursion load,
a peak of 12.6 C and mean kinetic temperature of 8.3 C. The invented
stable clinic sample gives 100 percent time in range. These are sample
calculations, not field results.

## Privacy and security

Everything runs in the browser. There is no server, no account and no
model call, so logger files never leave the page. Files over 5 MB are
refused by the workbench. All file text is escaped before rendering.
The engine is deterministic and the same engine file runs in the browser
and in the Node test suite.

## Honest limits

TempTrail analyses the file supplied. It cannot prove sensor placement,
calibration, product temperature or stock safety. It never declares
stock safe or unsafe. A qualified quality owner makes the release
decision using product stability data and local procedure.

## Run it

Open index.html in a browser, or serve the folder with any static host.
There are no dependencies and no build step.

Run the tests with Node 20 or newer:

```bash
npm test
```

## Roadmap

1. Logger format packs for common device exports, contributed with
   invented fixtures.
2. Humidity excursion evidence beside temperature evidence.
3. Printable quality report view.
4. Offline install support for clinics with weak connectivity.
5. Field pilot with a clinic or pharmacy, with consent and published
   limits before any outcome claim.

## Built by

Sherif Olabode, Senior AI Evaluator and Software Engineer in Lagos.

GitHub: https://github.com/Sharif899
Portfolio: https://0xninofi.vercel.app

MIT licensed. Contributions welcome. See CONTRIBUTING.md.

## Star And Contribute

TempTrail turns temperature logger files into cold chain evidence for clinics, pharmacies, food and medicine routes. If it helps your quality work, star the repo so other operators can find it.

New contributors can start with a scoped issue labelled `good first issue`. Comment on the issue first so work is not duplicated.

