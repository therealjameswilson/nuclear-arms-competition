# The U.S.–Soviet Nuclear Arms Competition, 1945–1992

A public, source-first research portal built around *Foreign Relations of the United States* (FRUS), with official agreement texts, presidential statements, and U.S. government data as supporting layers.

**Public site:** https://therealjameswilson.github.io/nuclear-arms-competition/records-stage.html

The interface architecture is adapted from the [Critical Minerals Records Stage v2](https://therealjameswilson.github.io/critical-minerals-records-stage-v2/records-stage.html) and rebuilt for a chronological arms-competition record.

## What the site does

- traces seven phases of the competition from the atomic monopoly through the post-Soviet Lisbon Protocol;
- connects a curated event ledger to individual FRUS documents and complete FRUS volumes;
- distinguishes treaties, executive agreements, political commitments, and reciprocal unilateral initiatives;
- pairs internal diplomatic records with official public statements by U.S. Presidents;
- visualizes the declassified official U.S. stockpile series without manufacturing a comparable Soviet series;
- exposes source status, editorial summaries, uncertainty, and limitations in the interface.

The launch dataset contains 41 FRUS documents, 14 agreements and initiatives, 13 presidential statements, and 3 official data records. It is a curated research set, not a claim of exhaustive coverage.

## Source hierarchy

1. FRUS documents and volumes published by the Department of State's Office of the Historian.
2. Official agreement texts and treaty records published by U.S. government institutions.
3. Official presidential statements from the Public Papers or presidential libraries.
4. Declassified or published U.S. government quantitative data.
5. Clearly labeled editorial metadata that connects the layers above.

See [METHODOLOGY.md](METHODOLOGY.md) for the full source and caveat policy.

## Run locally

```bash
npm run check
npm run dev
```

Then open `http://localhost:4173/records-stage.html`.

Use `npm run check:links` for a live network check of every external official-source URL. The report is written to `link-report.json` and is excluded from version control.

## Project structure

```text
records-stage.html       Main public portal
assets/site.css          Responsive visual system
assets/app.js            Search, filters, timeline, dialogs, and URL state
data/site-data.js        Curated records and editorial metadata
scripts/validate.mjs     Structural and referential-integrity checks
scripts/link-check.mjs   Optional official-source URL check
```

## Rights and citation

The software is released under the MIT License. Linked U.S. government records are governed by their source institutions. Cite the underlying official document—not this portal's summary—for substantive historical claims. A machine-readable project citation is provided in `CITATION.cff`.
