# The U.S.–Soviet Nuclear Arms Competition, 1945–1992

A public, source-first research portal built around *Foreign Relations of the United States* (FRUS), with official agreement texts, presidential statements, and U.S. government data as supporting layers.

**Public site:** https://therealjameswilson.github.io/nuclear-arms-competition/records-stage.html

The interface architecture is adapted from the [Critical Minerals Records Stage v2](https://therealjameswilson.github.io/critical-minerals-records-stage-v2/records-stage.html) and rebuilt for a chronological arms-competition record.

## What the site does

- traces seven phases of the competition from the atomic monopoly through the post-Soviet Lisbon Protocol;
- connects a 41-document curated event ledger to a separate index of 4,541 relevant official documents drawn from 21 National Security Affairs/Policy and nuclear-arms-control volumes;
- distinguishes treaties, executive agreements, political commitments, and reciprocal unilateral initiatives;
- pairs internal diplomatic records with exactly one official public reference for each of the 14 presidential terms served from Truman through George H. W. Bush;
- adds 18 milestone releases from the [Department of State FOIA Reading Room](https://foia.state.gov/), with case and document identifiers retained;
- visualizes the declassified official U.S. stockpile series without manufacturing a comparable Soviet series;
- runs 17 bounded, on-demand searches against live National Archives Catalog metadata;
- exposes source status, editorial summaries, uncertainty, and limitations in the interface.

The curated dataset contains 41 FRUS documents, 18 State FOIA releases, 14 agreements and initiatives, 14 presidential term references, and 3 official data records. A separate audited FRUS library indexes 4,541 relevant documents after reviewing 6,395 numbered entries across 21 published volumes. The distinction keeps complete source discovery separate from editorial selection.

## Source hierarchy

1. FRUS documents and volumes published by the Department of State's Office of the Historian.
2. Curated declassified releases from the Department of State FOIA Reading Room.
3. Official agreement texts and treaty records published by U.S. government institutions.
4. Official presidential statements from the Public Papers or presidential libraries.
5. Declassified or published U.S. government quantitative data.
6. Live, unreviewed NARA Catalog metadata used only for archival discovery.
7. Clearly labeled editorial metadata that connects the layers above.

See [METHODOLOGY.md](METHODOLOGY.md) for the full source and caveat policy.

## NARA Catalog access

The GitHub Pages site never contains a NARA API key. Its browser sends a selected, bounded query plan to a public server-side gateway; that gateway adds the secret key and returns minimized Catalog metadata with `Cache-Control: no-store`. Results exist only in the current page and are not written to this repository, browser storage, or a response cache.

The current deployment intentionally shares the user-owned gateway already operating for the Critical Minerals Records Stage. A dedicated gateway can later isolate quota and uptime without changing the browser interface. If live access fails, every plan retains a keyword-search link to the official Catalog and the rest of the portal remains usable.

NARA’s [Catalog API terms](https://www.archives.gov/research/catalog/help/api) require the key to remain private, set a default query quota, prohibit caching or storing returned content, and prescribe the attribution notice displayed in the site.

## Run locally

```bash
npm run check
npm run dev
```

Then open `http://localhost:4173/records-stage.html`.

Use `npm run check:links` for a live network check of every external official-source URL. The report is written to `link-report.json` and is excluded from version control.

Use `npm run build:frus-index` to rebuild `data/frus-volume-index.js` from the pinned commit in the official [HistoryAtState/frus](https://github.com/HistoryAtState/frus) TEI repository. The checked-in relevance manifest preserves the document-level National Security Policy audit; dedicated SALT, START, and arms-control compilations use the coverage rules documented in `METHODOLOGY.md`.

Use `npm run check:nara` for one bounded live gateway query. It verifies the server-side key path, normalized response shape, numeric NAIDs, and required no-store policy without writing the response to disk.

## Project structure

```text
records-stage.html       Main public portal
assets/site.css          Responsive visual system
assets/app.js            Search, filters, timeline, dialogs, and URL state
assets/runtime-config.js Public URL for the secret-bearing NARA gateway
data/site-data.js        Curated records and editorial metadata
data/frus-volume-index.js Generated official FRUS volume-document index
data/frus-relevance-scope.json Audited National Security Policy inclusion manifest
scripts/build-frus-volume-index.py Reproducible official-TEI index builder
scripts/validate.mjs     Structural and referential-integrity checks
scripts/link-check.mjs   Optional official-source URL check
scripts/nara-smoke.mjs   Optional bounded live NARA gateway check
```

## Rights and citation

The software is released under the MIT License. Linked U.S. government records are governed by their source institutions. Cite the underlying official document—not this portal's summary—for substantive historical claims. A machine-readable project citation is provided in `CITATION.cff`.
