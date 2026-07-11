import fs from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const context = { window: {} };
vm.createContext(context);
vm.runInContext(fs.readFileSync(new URL("data/frus-volume-index.js", root), "utf8"), context);
vm.runInContext(fs.readFileSync(new URL("data/site-data.js", root), "utf8"), context);
const data = context.window.NUCLEAR_ARMS_DATA;
const frusIndex = context.window.NUCLEAR_ARMS_FRUS_VOLUME_INDEX;
const records = [...data.frusDocuments, ...data.foiaDocuments, ...data.agreements, ...data.statements, ...data.officialRecords];
const urls = [...new Set([
  ...records.map((record) => record.url),
  ...frusIndex.documents.map((record) => record.url),
  ...frusIndex.volumes.map((volume) => volume.officialUrl),
  ...frusIndex.unavailableVolumes.map((volume) => volume.officialUrl),
  ...data.foiaDocuments.map((record) => record.relatedUrl),
  ...data.pathways.flatMap((pathway) => pathway.volumeLinks),
  ...data.sources.map((source) => source.url)
])].filter((url) => /^https:\/\//.test(url));

const queue = [...urls];
const results = [];
const acceptable = (status) => (status >= 200 && status < 400) || [401, 403, 405, 429].includes(status);

async function worker() {
  while (queue.length) {
    const url = queue.shift();
    try {
      const response = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
        headers: { "user-agent": "nuclear-arms-competition-source-check/1.0" }
      });
      const contentType = response.headers.get("content-type") || "";
      let softError = /\/error\/?(?:[?#].*)?$/.test(new URL(response.url).pathname);
      if (/text\/html/i.test(contentType)) {
        const body = await response.text();
        softError ||= /<title[^>]*>\s*(?:page not found|technical difficulties)\s*<\/title>/i.test(body) ||
          /site (?:is )?currently experiencing technical difficulties/i.test(body);
      } else {
        await response.body?.cancel();
      }
      results.push({ url, status: response.status, ok: acceptable(response.status) && !softError, finalUrl: response.url, softError });
    } catch (error) {
      results.push({ url, status: 0, ok: false, error: error.message });
    }
  }
}

await Promise.all(Array.from({ length: 8 }, worker));
results.sort((a, b) => a.url.localeCompare(b.url));
fs.writeFileSync(new URL("link-report.json", root), `${JSON.stringify(results, null, 2)}\n`);

const failures = results.filter((result) => !result.ok);
for (const result of failures) console.error(`${result.status || "ERR"} ${result.url}${result.error ? ` — ${result.error}` : ""}`);
console.log(`Checked ${results.length} official-source URLs; ${results.length - failures.length} reachable, ${failures.length} failed.`);
if (failures.length) process.exitCode = 1;
