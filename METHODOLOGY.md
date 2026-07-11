# Method and source policy

This portal combines a curated documentary guide with a comprehensive index of the relevant documents in selected published FRUS volumes on the nuclear arms competition between the United States and the Soviet Union from 1945 through 1992. It is not an index of every FRUS volume, a bilateral arsenal database, or an official product of the U.S. Department of State.

## Documentary spine

*Foreign Relations of the United States* (FRUS) supplies the chronological and interpretive spine. The launch set selects documents that illuminate major U.S. policy decisions, diplomatic exchanges, strategic assessments, crises, negotiations, and implementation problems. Each document card links to the official Office of the Historian transcription and its surrounding volume.

FRUS is authoritative for the documentary record it publishes, but it is selective and U.S.-centered. Soviet positions appear through diplomatic exchanges, translations, intelligence assessments, and other records held by the U.S. government; they are not a substitute for a balanced U.S.-Soviet archival corpus.

## FRUS volume index policy

The audited volume library is a source-discovery layer, not an enlargement of the 41-document editorial spine. On July 11, 2026, the project reviewed 6,395 numbered entries in 21 published National Security Affairs, National Security Policy, nuclear arms-control, SALT I, SALT II, and START I volumes and indexed 4,541 relevant official document pages.

- The 13 mixed National Security Affairs and National Security Policy volumes were screened document by document. Their 2,006 inclusions are fixed in `data/frus-relevance-scope.json`, with reviewed and included counts for every volume.
- Dedicated nuclear arms-control volumes are included complete when the entire compilation is substantively in scope. SALT II and both START I volumes therefore retain every numbered entry, including separately numbered appendix facsimiles.
- SALT I includes 342 of 343 entries. Document 294 is excluded because it is an incidental press-coordination message centered on the space agreement and contains no substantive strategic-arms policy.
- The 1977–1980 Arms Control and Nonproliferation volume includes the ASAT, comprehensive-test-ban, peaceful-nuclear-explosions, nonproliferation, safeguards, nuclear-fuel-cycle, Latin American nonproliferation, and United Nations disarmament chapters. Chemical/biological-only and conventional-arms-transfer chapters are excluded.
- Official titles, chapter headings, dates, citations, and links come from the Office of the Historian's TEI files. Index cards do not receive generated document-level interpretations and are labeled “Official volume index,” not “Editorial summary.”
- Display dates preserve the first official document dateline when present. Undated documents remain labeled “undated”; the hidden sort date falls back to the TEI document or volume boundary and must not be cited as a historical date.
- The generated index is reproducible with `npm run build:frus-index` and is pinned to official `HistoryAtState/frus` commit `23c6cc0cbe5e65ba8d87e4f994fe66a52c40f5e6`.
- Announced volumes with landing pages but no numbered documents in the official TEI source are disclosed as gaps rather than represented as complete.

The index establishes coverage and direct access; it does not claim that every included document has equal historical importance. The curated pathways remain the guide to turning points and causal interpretation.

## Supporting official layers

- Agreement cards link to official treaty texts or official treaty records from the Department of State, Congress, GovInfo, presidential libraries, or FRUS.
- Presidential cards link to the Public Papers of the Presidents or presidential-library records and provide exactly one reference for each term served from Truman through George H. W. Bush.
- State FOIA cards link directly to released PDFs in the Department of State FOIA Reading Room and retain the displayed case and document identifiers.
- Quantitative panels use official U.S. government data. The stockpile series comes from the National Nuclear Security Administration; the nuclear-test total comes from the Department of Energy's official test chronology.
- The NARA discovery panel requests current Catalog metadata through a server-side gateway and keeps those results outside the curated record set.

## Presidential term reference policy

The presidential layer is a term-by-term route through the public record, not a claim that one speech can summarize an administration. It contains 14 references: two each for Truman, Eisenhower, Johnson, Nixon, and Reagan, and one each for Kennedy, Ford, Carter, and George H. W. Bush.

- A term inherited after a presidential death or resignation is counted separately from an elected term.
- Kennedy's term and Nixon's second term are retained as shortened terms; Ford's inherited term is separately represented.
- Each selected reference must address nuclear use, competition, testing, production, deterrence, strategic negotiation, defense, or reduction.
- The linked presidential text is an official U.S. government publication or presidential-library record.
- The competition ledger carries the same 14 references so every term is represented in both the chronology and the public-record section.
- Other presidential statements remain discoverable through the FRUS, agreement, and archival layers where relevant, but the presidential card set stays at one reference per term.

## State Department FOIA release policy

The FOIA section is a curated declassification layer, not a mirror of the Reading Room and not a live keyword search. Its milestone documents were selected because they add material on intelligence assessment, technical verification, negotiating instructions, allied consultation, public diplomacy, or implementation to the FRUS-centered narrative.

- Each card opens the released PDF on `foia.state.gov` and preserves a case number and document identifier when the Reading Room supplies them.
- Some older Reading Room files expose only a legacy filename. The site labels those files and does not invent a case number.
- The date in a FOIA review stamp is a release or review date, not necessarily the historical document date.
- Several digitized microfiche records return the placeholder date `0001-01-01` in Reading Room search metadata. Their historical dates were verified inside the scans and are explicitly described as document dates.
- OCR quality, release markings, and redactions vary. The editorial summary is a research aid; the PDF remains the source.
- Inclusion records a useful released document, not completeness of the FOIA case or a judgment that every item in the associated case is relevant.

## NARA discovery policy

The portal provides 17 structured searches that connect major themes in the FRUS spine to potentially relevant descriptions in the National Archives Catalog. These are discovery plans, not additions to the curated evidence ledger.

- Searches run only after the user selects a plan and presses the search button.
- The NARA API key remains a server-side secret and is never sent to the browser or committed to GitHub.
- API responses use a no-store policy and are not written to the repository, browser storage, or a project cache.
- Every returned description is labeled as an unreviewed lead. Metadata matching does not establish substantive relevance.
- NARA date filters can match dates inherited from an ancestor series or file unit. A result is not proof that an individual document was created inside the displayed date range.
- Result links are reconstructed from numeric National Archives Identifiers and point to the official Catalog.
- If the API or gateway is unavailable, the static portal remains functional and offers a keyword-search fallback to the official Catalog.

The interface displays NARA’s required non-endorsement notice. Current terms and technical guidance are published on the [official NARA API page](https://www.archives.gov/research/catalog/help/api).

## Editorial rules

- Editorial summaries are always labeled and never replace the linked source, including released FOIA scans.
- Treaty status is stated as of 1992 unless a card explicitly gives a later entry-into-force date needed to prevent confusion.
- SALT II is labeled signed but not ratified and never in force.
- The Threshold Test Ban Treaty and Peaceful Nuclear Explosions Treaty are labeled as entering into force in 1990, not at signature.
- The 1991 Presidential Nuclear Initiatives are reciprocal unilateral political commitments, not a treaty or a verified bilateral elimination regime.
- The Lisbon Protocol is treated as a 1992 post-Soviet coda.
- Interpretive connections among events are hypotheses for reading the linked records, not claims of a single mechanical cause.

## Quantitative limits

Stockpile totals, deployed warheads, treaty-accountable warheads, delivery vehicles, and nuclear tests measure different things and are not combined. The portal does not infer a Soviet stockpile series from non-government estimates or present such estimates as comparable to declassified official U.S. totals.

## Date and coverage policy

The main chronology begins in 1945 and ends in 1992. The final year captures the Lisbon Protocol and the immediate conversion of a bilateral U.S.-Soviet framework into a successor-state implementation problem. Later treaty entry-into-force facts appear only as status notes.
