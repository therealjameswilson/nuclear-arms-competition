import fs from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const context = { window: {} };
vm.createContext(context);
vm.runInContext(fs.readFileSync(new URL("assets/runtime-config.js", root), "utf8"), context);
vm.runInContext(fs.readFileSync(new URL("data/site-data.js", root), "utf8"), context);

const proxy = String(context.window.NUCLEAR_ARMS_RUNTIME_CONFIG?.naraProxyUrl || "").replace(/\/+$/, "");
const plan = context.window.NUCLEAR_ARMS_DATA?.naraQueries?.[0];
if (!proxy || !plan) throw new Error("NARA runtime configuration or query plans are missing");

const request = async (url) => {
  const response = await fetch(url, {
    cache: "no-store",
    credentials: "omit",
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`NARA gateway returned HTTP ${response.status}`);
  if (!(response.headers.get("cache-control") || "").includes("no-store")) throw new Error("NARA gateway response is missing no-store policy");
  return response.json();
};

const ping = await request(`${proxy}/ping`);
if (!ping.ok || !ping.nara) throw new Error("NARA gateway is reachable but API access is not ready");

const params = new URLSearchParams({
  q: plan.query,
  record_group: plan.recordGroup,
  date_start: String(plan.startYear),
  date_end: String(plan.endYear),
  limit: "3",
  page: "1",
  photos_only: "0",
  type_of_materials: "any"
});
const payload = await request(`${proxy}/nara/search?${params}`);
if (!Array.isArray(payload.hits) || payload.recordStatus !== "live") throw new Error("NARA gateway returned an unexpected result shape");
for (const hit of payload.hits) {
  if (hit.naid && !/^\d+$/.test(String(hit.naid))) throw new Error("NARA gateway returned a nonnumeric NAID");
}

console.log(`NARA gateway ready; live query returned ${payload.returned ?? payload.hits.length} of ${payload.total ?? "unknown"} descriptions with no-store policy.`);
