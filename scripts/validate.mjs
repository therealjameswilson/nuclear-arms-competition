import fs from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const read = (path) => fs.readFileSync(new URL(path, root), "utf8");
const fail = (message) => {
  console.error(`Validation failed: ${message}`);
  process.exitCode = 1;
};

const context = { window: {} };
vm.createContext(context);
vm.runInContext(read("data/frus-volume-index.js"), context, { filename: "data/frus-volume-index.js" });
vm.runInContext(read("data/site-data.js"), context, { filename: "data/site-data.js" });
const data = context.window.NUCLEAR_ARMS_DATA;
const frusIndex = context.window.NUCLEAR_ARMS_FRUS_VOLUME_INDEX;
const frusScope = JSON.parse(read("data/frus-relevance-scope.json"));

if (!data || typeof data !== "object") fail("site data did not initialize");
if (!frusIndex || typeof frusIndex !== "object") fail("FRUS volume index did not initialize");
if (frusScope?.totals?.volumesAudited !== 13 || frusScope?.totals?.documentsReviewed !== 3721 || frusScope?.totals?.documentsIncluded !== 2006) fail("FRUS National Security Policy relevance manifest has unexpected audit totals");
const scopedDocumentIds = new Set();
for (const volume of frusScope?.volumes || []) {
  if (volume.documentIds?.length !== volume.includedCount) fail(`${volume.volumeId} relevance manifest count does not match its document IDs`);
  for (const documentId of volume.documentIds || []) {
    const scopedId = `${volume.volumeId}/${documentId}`;
    if (scopedDocumentIds.has(scopedId)) fail(`duplicate FRUS relevance manifest entry ${scopedId}`);
    scopedDocumentIds.add(scopedId);
  }
}
if (scopedDocumentIds.size !== 2006) fail("FRUS relevance manifest must contain 2,006 unique volume/document pairs");

const expectedFrusVolumes = new Map([
  ["frus1949v01", 163],
  ["frus1950v01", 98],
  ["frus1951v01", 162],
  ["frus1952-54v02p1", 63],
  ["frus1952-54v02p2", 265],
  ["frus1955-57v19", 78],
  ["frus1955-57v20", 317],
  ["frus1958-60v03", 213],
  ["frus1961-63v07", 375],
  ["frus1961-63v08", 91],
  ["frus1964-68v10", 127],
  ["frus1964-68v11", 302],
  ["frus1969-76v32", 342],
  ["frus1969-76v33", 252],
  ["frus1969-76v34", 191],
  ["frus1969-76v35", 101],
  ["frus1977-80v04", 159],
  ["frus1977-80v26", 363],
  ["frus1981-88v11", 337],
  ["frus1981-88v44p1", 295],
  ["frus1989-92v31", 247]
]);
const indexedVolumeIds = new Set((frusIndex?.volumes || []).map((volume) => volume.id));
const indexedDocumentIds = new Set();
const indexedDocumentUrls = new Set();
const indexedCountsByVolume = new Map();
if (frusIndex?.meta?.documentCount !== 4541 || frusIndex?.documents?.length !== 4541) fail("FRUS volume index must contain the complete 4,541-document audited set");
if (frusIndex?.meta?.reviewedDocumentCount !== 6395) fail("FRUS relevance audit must account for all 6,395 reviewed source-volume entries");
if (frusIndex?.meta?.volumeCount !== expectedFrusVolumes.size || indexedVolumeIds.size !== expectedFrusVolumes.size) fail("FRUS volume index must contain exactly 21 published volumes");
if (!/^[0-9a-f]{40}$/.test(frusIndex?.meta?.sourceCommit || "")) fail("FRUS volume index must identify its official TEI source commit");
for (const [volumeId, expectedCount] of expectedFrusVolumes) {
  const volume = (frusIndex?.volumes || []).find((item) => item.id === volumeId);
  if (!volume) fail(`FRUS volume index is missing ${volumeId}`);
  if (volume?.documentCount !== expectedCount) fail(`${volumeId} should contain ${expectedCount} numbered documents, found ${volume?.documentCount}`);
  if (volume?.officialUrl !== `https://history.state.gov/historicaldocuments/${volumeId}`) fail(`${volumeId} has an invalid official landing page`);
}
for (const record of frusIndex?.documents || []) {
  for (const field of ["id", "date", "title", "publisher", "url", "eraId", "volumeId", "documentId", "documentNumber", "citation", "coverage"]) {
    if (!record[field]) fail(`${record.id || "unnamed indexed FRUS document"} is missing ${field}`);
  }
  if (!indexedVolumeIds.has(record.volumeId)) fail(`${record.id} references missing indexed volume ${record.volumeId}`);
  if (record.url !== `https://history.state.gov/historicaldocuments/${record.volumeId}/${record.documentId}`) fail(`${record.id} has an invalid History.state.gov document URL`);
  if (indexedDocumentIds.has(record.id)) fail(`duplicate indexed FRUS id ${record.id}`);
  if (indexedDocumentUrls.has(record.url)) fail(`duplicate indexed FRUS URL ${record.url}`);
  indexedDocumentIds.add(record.id);
  indexedDocumentUrls.add(record.url);
  indexedCountsByVolume.set(record.volumeId, (indexedCountsByVolume.get(record.volumeId) || 0) + 1);
  if (record.date < "1945-01-01" || record.date > "1992-12-31") fail(`${record.id} has an out-of-scope index date ${record.date}`);
  if (record.editorialStatus !== "official-volume-index") fail(`${record.id} must remain distinct from curated editorial summaries`);
  if (record.sourceCommit !== frusIndex.meta.sourceCommit) fail(`${record.id} does not identify the index TEI snapshot`);
}
for (const [volumeId, expectedCount] of expectedFrusVolumes) {
  if (indexedCountsByVolume.get(volumeId) !== expectedCount) fail(`${volumeId} contains ${indexedCountsByVolume.get(volumeId) || 0} indexed records, expected ${expectedCount}`);
}
if (indexedDocumentUrls.has("https://history.state.gov/historicaldocuments/frus1969-76v32/d294")) fail("incidental SALT I Document 294 should remain outside the relevant-document index");
for (const commandAndControlId of ["d193", "d202", "d209"]) {
  if (!indexedDocumentUrls.has(`https://history.state.gov/historicaldocuments/frus1977-80v04/${commandAndControlId}`)) fail(`National Security Policy command-and-control record ${commandAndControlId} is missing`);
}
for (const appendixId of ["appA", "appB", "appC", "appD", "appE", "appF", "appG"]) {
  if (!indexedDocumentUrls.has(`https://history.state.gov/historicaldocuments/frus1981-88v11/${appendixId}`)) fail(`START I appendix ${appendixId} is missing`);
}
if (!indexedDocumentUrls.has("https://history.state.gov/historicaldocuments/frus1981-88v44p1/appendix")) fail("National Security Policy Appendix Document A is missing");

const collections = [
  ["FRUS documents", data?.frusDocuments],
  ["agreements and initiatives", data?.agreements],
  ["presidential statements", data?.statements],
  ["State FOIA documents", data?.foiaDocuments],
  ["official data records", data?.officialRecords]
];
const records = collections.flatMap(([, items]) => Array.isArray(items) ? items : []);
const ids = new Set();

for (const [label, items] of collections) {
  if (!Array.isArray(items) || items.length === 0) fail(`${label} collection is empty or missing`);
}

for (const record of records) {
  for (const field of ["id", "date", "title", "publisher", "url", "eraId"]) {
    if (!record[field]) fail(`${record.id || "unnamed record"} is missing ${field}`);
  }
  if (ids.has(record.id)) fail(`duplicate record id ${record.id}`);
  ids.add(record.id);
  const year = Number(String(record.date).slice(0, 4));
  if (!Number.isInteger(year) || year < 1945 || year > 1992) fail(`${record.id} has an out-of-scope date: ${record.date}`);
  if (!String(record.url).startsWith("https://")) fail(`${record.id} does not use an HTTPS source URL`);
}

if ((data?.foiaDocuments || []).length < 12) fail("the State FOIA layer should contain at least 12 milestone documents");
for (const record of data?.foiaDocuments || []) {
  if (!String(record.url).startsWith("https://foia.state.gov/")) fail(`${record.id} does not link to the State FOIA Reading Room`);
  if (!record.caseNumber && !String(record.documentNumber || "").startsWith("Legacy file")) fail(`${record.id} must preserve a FOIA case number or legacy file reference`);
}

const expectedPresidentialTerms = new Map([
  ["truman-1945-1949", { president: "Harry S. Truman", termStart: "1945-04-12", termEnd: "1949-01-20" }],
  ["truman-1949-1953", { president: "Harry S. Truman", termStart: "1949-01-20", termEnd: "1953-01-20" }],
  ["eisenhower-1953-1957", { president: "Dwight D. Eisenhower", termStart: "1953-01-20", termEnd: "1957-01-20" }],
  ["eisenhower-1957-1961", { president: "Dwight D. Eisenhower", termStart: "1957-01-20", termEnd: "1961-01-20" }],
  ["kennedy-1961-1963", { president: "John F. Kennedy", termStart: "1961-01-20", termEnd: "1963-11-22" }],
  ["johnson-1963-1965", { president: "Lyndon B. Johnson", termStart: "1963-11-22", termEnd: "1965-01-20" }],
  ["johnson-1965-1969", { president: "Lyndon B. Johnson", termStart: "1965-01-20", termEnd: "1969-01-20" }],
  ["nixon-1969-1973", { president: "Richard Nixon", termStart: "1969-01-20", termEnd: "1973-01-20" }],
  ["nixon-1973-1974", { president: "Richard Nixon", termStart: "1973-01-20", termEnd: "1974-08-09" }],
  ["ford-1974-1977", { president: "Gerald R. Ford", termStart: "1974-08-09", termEnd: "1977-01-20" }],
  ["carter-1977-1981", { president: "Jimmy Carter", termStart: "1977-01-20", termEnd: "1981-01-20" }],
  ["reagan-1981-1985", { president: "Ronald Reagan", termStart: "1981-01-20", termEnd: "1985-01-20" }],
  ["reagan-1985-1989", { president: "Ronald Reagan", termStart: "1985-01-20", termEnd: "1989-01-20" }],
  ["bush-1989-1993", { president: "George H. W. Bush", termStart: "1989-01-20", termEnd: "1993-01-20" }]
]);
const statementsByTerm = new Map();
if ((data?.statements || []).length !== expectedPresidentialTerms.size) fail("the presidential layer must contain exactly one reference for each of 14 served terms");
for (const statement of data?.statements || []) {
  for (const field of ["president", "termId", "termLabel", "termStart", "termEnd"]) {
    if (!statement[field]) fail(`${statement.id} is missing presidential ${field}`);
  }
  const expectedTerm = expectedPresidentialTerms.get(statement.termId);
  if (!expectedTerm) fail(`${statement.id} uses unexpected presidential term ${statement.termId}`);
  if (statementsByTerm.has(statement.termId)) fail(`duplicate presidential term reference ${statement.termId}`);
  statementsByTerm.set(statement.termId, statement);
  for (const field of ["president", "termStart", "termEnd"]) {
    if (expectedTerm && statement[field] !== expectedTerm[field]) fail(`${statement.id} has incorrect ${field} for ${statement.termId}`);
  }
  if (statement.date < statement.termStart || statement.date > statement.termEnd) fail(`${statement.id} falls outside ${statement.termId}`);
}
for (const [termId, expectedTerm] of expectedPresidentialTerms) {
  if (!statementsByTerm.has(termId)) fail(`missing presidential term reference ${termId} for ${expectedTerm.president}`);
}

const eras = new Map((data?.eras || []).map((era) => [era.id, era]));
for (const record of records) {
  if (!eras.has(record.eraId)) fail(`${record.id} references missing era ${record.eraId}`);
}

const milestones = new Map((data?.milestones || []).map((item) => [item.id, item]));
const milestoneTerms = new Set();
for (const milestone of milestones.values()) {
  if (!ids.has(milestone.recordId)) fail(`${milestone.id} references missing record ${milestone.recordId}`);
  if (milestone.year < 1945 || milestone.year > 1992) fail(`${milestone.id} is outside 1945-1992`);
  if (milestone.presidentialTermId) {
    const statement = statementsByTerm.get(milestone.presidentialTermId);
    if (!statement) fail(`${milestone.id} references missing presidential term ${milestone.presidentialTermId}`);
    if (statement?.id !== milestone.recordId) fail(`${milestone.id} does not link its term to the matching presidential reference`);
    if (milestoneTerms.has(milestone.presidentialTermId)) fail(`duplicate ledger reference for presidential term ${milestone.presidentialTermId}`);
    milestoneTerms.add(milestone.presidentialTermId);
  }
}
if (milestoneTerms.size !== statementsByTerm.size) fail("the competition ledger must include exactly one reference for every presidential term");

for (const era of eras.values()) {
  for (const id of era.recordIds || []) if (!ids.has(id)) fail(`${era.id} references missing record ${id}`);
}
for (const id of data?.featuredEpisode?.recordIds || []) {
  if (!ids.has(id)) fail(`featured episode references missing record ${id}`);
}
for (const pathway of data?.pathways || []) {
  for (const id of pathway.recordIds || []) if (!ids.has(id)) fail(`${pathway.id} references missing record ${id}`);
  if ((pathway.volumes || []).length !== (pathway.volumeLinks || []).length) fail(`${pathway.id} has mismatched FRUS volume labels and links`);
  for (const url of pathway.volumeLinks || []) if (!String(url).startsWith("https://history.state.gov/")) fail(`${pathway.id} has a non-FRUS volume URL`);
}

const naraIds = new Set();
for (const plan of data?.naraQueries || []) {
  for (const field of ["id", "label", "query", "startYear", "endYear", "eraId", "focus", "caution"]) {
    if (!plan[field]) fail(`${plan.id || "unnamed NARA plan"} is missing ${field}`);
  }
  if (naraIds.has(plan.id)) fail(`duplicate NARA query id ${plan.id}`);
  naraIds.add(plan.id);
  if (!eras.has(plan.eraId)) fail(`${plan.id} references missing era ${plan.eraId}`);
  if (plan.startYear < 1945 || plan.endYear > 1992 || plan.startYear > plan.endYear) fail(`${plan.id} has an invalid date boundary`);
  if (plan.recordGroup && !/^\d+$/.test(plan.recordGroup)) fail(`${plan.id} has an invalid record group`);
  if (typeof plan.phrase !== "boolean") fail(`${plan.id} must declare phrase as a boolean`);
  if (plan.availableOnline !== true || plan.resultStatus !== "live-query-plan") fail(`${plan.id} must remain an online, live-query plan`);
}
if (naraIds.size < 10) fail("the NARA discovery layer should provide at least 10 bounded query plans");

const stockpile = data?.stockpileSeries || [];
if (stockpile.length !== 31 || stockpile[0]?.year !== 1962 || stockpile.at(-1)?.year !== 1992) {
  fail("official stockpile series must contain each year from 1962 through 1992");
}
if (Math.max(...stockpile.map((item) => item.value)) !== 31255) fail("official stockpile peak should be 31,255");

const html = read("records-stage.html");
const requiredIds = [
  "overview", "system", "periods", "turning-points", "agreements", "presidents", "frus-volume-index",
  "frus", "foia", "nara", "records", "method", "competitionLedger", "recordGrid", "recordDialog",
  "foiaTabs", "foiaCount", "foiaGrid", "statementSummary",
  "frusIndexQuery", "frusIndexVolume", "frusIndexCollection", "frusIndexCount", "frusIndexGrid", "frusIndexLoadMore", "frusIndexClear", "frusIndexSourceNote", "frusUnavailable",
  "naraQuery", "runNaraQuery", "naraPlan", "naraStatus", "naraResults"
];
for (const id of requiredIds) {
  if (!html.includes(`id="${id}"`)) fail(`records-stage.html is missing #${id}`);
}
for (const asset of ["assets/site.css", "assets/runtime-config.js", "assets/app.js", "data/frus-volume-index.js", "data/site-data.js"]) {
  if (!html.includes(asset) || !fs.existsSync(new URL(asset, root))) fail(`missing referenced asset ${asset}`);
}

if (!process.exitCode) {
  console.log(`Validated ${records.length} records: ${data.frusDocuments.length} FRUS, ${data.foiaDocuments.length} State FOIA, ${data.agreements.length} agreements/initiatives, ${data.statements.length} presidential term references, ${data.officialRecords.length} official data records.`);
  console.log(`Validated ${frusIndex.documents.length} official FRUS document links across ${frusIndex.volumes.length} audited published volumes at TEI snapshot ${frusIndex.meta.sourceCommit.slice(0, 8)}.`);
  console.log(`Validated ${milestones.size} milestones including ${milestoneTerms.size} presidential terms, ${eras.size} periods, ${data.pathways.length} FRUS pathways, ${naraIds.size} NARA query plans, and ${stockpile.length} annual stockpile values.`);
}
