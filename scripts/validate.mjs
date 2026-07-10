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
  "overview", "system", "periods", "turning-points", "agreements", "presidents",
  "frus", "foia", "nara", "records", "method", "competitionLedger", "recordGrid", "recordDialog",
  "foiaTabs", "foiaCount", "foiaGrid", "statementSummary",
  "naraQuery", "runNaraQuery", "naraPlan", "naraStatus", "naraResults"
];
for (const id of requiredIds) {
  if (!html.includes(`id="${id}"`)) fail(`records-stage.html is missing #${id}`);
}
for (const asset of ["assets/site.css", "assets/runtime-config.js", "assets/app.js", "data/site-data.js"]) {
  if (!html.includes(asset) || !fs.existsSync(new URL(asset, root))) fail(`missing referenced asset ${asset}`);
}

if (!process.exitCode) {
  console.log(`Validated ${records.length} records: ${data.frusDocuments.length} FRUS, ${data.foiaDocuments.length} State FOIA, ${data.agreements.length} agreements/initiatives, ${data.statements.length} presidential term references, ${data.officialRecords.length} official data records.`);
  console.log(`Validated ${milestones.size} milestones including ${milestoneTerms.size} presidential terms, ${eras.size} periods, ${data.pathways.length} FRUS pathways, ${naraIds.size} NARA query plans, and ${stockpile.length} annual stockpile values.`);
}
