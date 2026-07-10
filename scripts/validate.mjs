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
vm.runInContext(read("data/site-data.js"), context, { filename: "data/site-data.js" });
const data = context.window.NUCLEAR_ARMS_DATA;

if (!data || typeof data !== "object") fail("site data did not initialize");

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

const eras = new Map((data?.eras || []).map((era) => [era.id, era]));
for (const record of records) {
  if (!eras.has(record.eraId)) fail(`${record.id} references missing era ${record.eraId}`);
}

const milestones = new Map((data?.milestones || []).map((item) => [item.id, item]));
for (const milestone of milestones.values()) {
  if (!ids.has(milestone.recordId)) fail(`${milestone.id} references missing record ${milestone.recordId}`);
  if (milestone.year < 1945 || milestone.year > 1992) fail(`${milestone.id} is outside 1945-1992`);
}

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
  "overview", "system", "periods", "turning-points", "agreements", "presidents",
  "frus", "foia", "nara", "records", "method", "competitionLedger", "recordGrid", "recordDialog",
  "foiaTabs", "foiaCount", "foiaGrid",
  "naraQuery", "runNaraQuery", "naraPlan", "naraStatus", "naraResults"
];
for (const id of requiredIds) {
  if (!html.includes(`id="${id}"`)) fail(`records-stage.html is missing #${id}`);
}
for (const asset of ["assets/site.css", "assets/runtime-config.js", "assets/app.js", "data/site-data.js"]) {
  if (!html.includes(asset) || !fs.existsSync(new URL(asset, root))) fail(`missing referenced asset ${asset}`);
}

if (!process.exitCode) {
  console.log(`Validated ${records.length} records: ${data.frusDocuments.length} FRUS, ${data.foiaDocuments.length} State FOIA, ${data.agreements.length} agreements/initiatives, ${data.statements.length} presidential statements, ${data.officialRecords.length} official data records.`);
  console.log(`Validated ${milestones.size} milestones, ${eras.size} periods, ${data.pathways.length} FRUS pathways, ${naraIds.size} NARA query plans, and ${stockpile.length} annual stockpile values.`);
}
