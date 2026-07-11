(() => {
  "use strict";

  const data = window.NUCLEAR_ARMS_DATA || {
    meta: {}, lanes: [], milestones: [], lenses: [], eras: [], turningPoints: [],
    agreements: [], statements: [], frusDocuments: [], officialRecords: [],
    foiaDocuments: [], pathways: [], naraQueries: [], stockpileSeries: [], dataNotes: [], methods: [], sources: []
  };
  const frusVolumeIndex = window.NUCLEAR_ARMS_FRUS_VOLUME_INDEX || {
    meta: {}, volumes: [], unavailableVolumes: [], documents: []
  };

  const $ = (id) => document.getElementById(id);
  const text = (value) => String(value == null ? "" : value);
  const asArray = (value) => Array.isArray(value) ? value : value ? [value] : [];
  const unique = (items) => [...new Set(items.filter(Boolean))];
  const normalize = (value) => text(value).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const titleCase = (value) => text(value).replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  const escapeHtml = (value) => text(value).replace(/[&<>'"]/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
  })[char]);
  const formatNumber = (value) => Number(value || 0).toLocaleString("en-US");

  const eraById = new Map(asArray(data.eras).map((era) => [era.id, era]));
  const sourceClasses = {
    FRUS: "frus",
    Agreement: "agreement",
    "Presidential statement": "statement",
    "Official data": "data",
    "State FOIA": "foia",
    NARA: "nara"
  };

  const runtimeConfig = window.NUCLEAR_ARMS_RUNTIME_CONFIG || {};
  const naraProxyUrl = text(runtimeConfig.naraProxyUrl).replace(/\/+$/, "");

  const records = [
    ...asArray(data.frusDocuments).map((record) => ({ ...record, sourceType: "FRUS" })),
    ...asArray(data.agreements).map((record) => ({ ...record, sourceType: "Agreement" })),
    ...asArray(data.statements).map((record) => ({ ...record, sourceType: "Presidential statement" })),
    ...asArray(data.foiaDocuments).map((record) => ({ ...record, sourceType: "State FOIA" })),
    ...asArray(data.officialRecords).map((record) => ({ ...record, sourceType: "Official data" }))
  ].sort((a, b) => text(a.date).localeCompare(text(b.date)) || text(a.title).localeCompare(text(b.title)));
  const frusIndexDocuments = asArray(frusVolumeIndex.documents).map((record) => ({ ...record, sourceType: "FRUS" }));

  const recordById = new Map([...records, ...frusIndexDocuments].map((record) => [record.id, record]));
  const milestoneById = new Map(asArray(data.milestones).map((milestone) => [milestone.id, milestone]));
  const statementByTermId = new Map(asArray(data.statements).map((statement) => [statement.termId, statement]));

  const searchState = {
    query: "",
    source: "",
    era: "",
    theme: "",
    president: "",
    limit: 18
  };

  const ledgerState = {
    year: Number(data.meta?.defaultYear || 1962),
    lane: "",
    side: "",
    selectedId: data.meta?.defaultMilestone || ""
  };

  const agreementState = { type: "", status: "", theme: "" };
  const frusIndexState = { query: "", volumeId: "", collection: "", limit: 24 };
  let activeEra = data.meta?.defaultEra || data.eras?.[0]?.id || "";
  let activePresident = "";
  let activeFoiaEra = "";
  let naraStatusVersion = 0;

  function sourceBadge(sourceType) {
    return `<span class="badge ${sourceClasses[sourceType] || ""}">${escapeHtml(sourceType)}</span>`;
  }

  function editorialBadge(record = {}) {
    return record.editorialStatus === "official-volume-index"
      ? '<span class="badge index">Official volume index</span>'
      : '<span class="badge editorial">Editorial summary</span>';
  }

  function optionMarkup(values, label, selected = "", formatter = titleCase) {
    return [`<option value="">${escapeHtml(label)}</option>`]
      .concat(values.map((value) => `<option value="${escapeHtml(value)}"${value === selected ? " selected" : ""}>${escapeHtml(formatter(value))}</option>`))
      .join("");
  }

  function displayDate(record) {
    return record.dateDisplay || record.date || record.year || "Undated";
  }

  function recordHaystack(record) {
    return normalize([
      record.title, record.shortTitle, record.summary, record.significance, record.sourceType,
      record.publisher, record.series, record.citation, record.administration, record.president,
      record.occasion, record.location, record.termLabel, record.instrumentType, record.status, record.side,
      record.chapter, record.volumeId, record.collection,
      record.caseNumber, record.documentNumber, record.documentFrom, record.documentTo,
      record.themes, record.systems, record.actors, record.parties, record.verification,
      record.limits, eraById.get(record.eraId)?.label
    ].flat().join(" "));
  }

  function recordMatches(record, state = searchState) {
    const tokens = normalize(state.query).split(/\s+/).filter(Boolean);
    const haystack = recordHaystack(record);
    return tokens.every((token) => haystack.includes(token)) &&
      (!state.source || record.sourceType === state.source) &&
      (!state.era || record.eraId === state.era) &&
      (!state.theme || asArray(record.themes).includes(state.theme)) &&
      (!state.president || record.president === state.president || record.administration === state.president);
  }

  function recordCard(record, compact = false) {
    if (!record) return "";
    const themes = asArray(record.themes).slice(0, compact ? 2 : 4);
    const externalLabel = record.sourceType === "FRUS" ? "Read in FRUS" :
      record.sourceType === "Agreement" ? "Open official text" :
        record.sourceType === "Presidential statement" ? "Read official statement" :
          record.sourceType === "State FOIA" ? "Open FOIA release" : "Open official data";
    return `<article class="record-card" data-source="${escapeHtml(record.sourceType)}">
      <div class="record-meta">${escapeHtml(displayDate(record))} · ${escapeHtml(record.publisher || record.sourceType)}</div>
      <div class="badge-row">${sourceBadge(record.sourceType)}${editorialBadge(record)}</div>
      <h3>${escapeHtml(record.shortTitle || record.title)}</h3>
      <p class="record-summary">${escapeHtml(record.summary || "Open the official record for full context.")}</p>
      <div class="badge-row">${themes.map((theme) => `<span class="badge">${escapeHtml(titleCase(theme))}</span>`).join("")}</div>
      <div class="card-actions">
        <button type="button" data-record-open="${escapeHtml(record.id)}">View record note</button>
        <a href="${escapeHtml(record.url)}" target="_blank" rel="noopener">${externalLabel} ↗</a>
      </div>
    </article>`;
  }

  function tinyRecord(record) {
    if (!record) return "";
    return `<article class="feature-record">
      <div class="record-kicker">${sourceBadge(record.sourceType)} ${escapeHtml(displayDate(record))}</div>
      <h3>${escapeHtml(record.shortTitle || record.title)}</h3>
      <p>${escapeHtml(record.summary || "")}</p>
      <div class="card-actions"><button type="button" data-record-open="${escapeHtml(record.id)}">Record note</button><a href="${escapeHtml(record.url)}" target="_blank" rel="noopener">Official source ↗</a></div>
    </article>`;
  }

  function agreementCard(agreement) {
    const status = agreement.status || "Status documented in source";
    return `<article class="agreement-card" data-status="${escapeHtml(status)}">
      <div class="record-kicker">${sourceBadge("Agreement")} <span>${escapeHtml(displayDate(agreement))}</span></div>
      <h3>${escapeHtml(agreement.shortTitle || agreement.title)}</h3>
      <p>${escapeHtml(agreement.summary)}</p>
      <div class="badge-row">
        <span class="badge">${escapeHtml(agreement.instrumentType || "Instrument")}</span>
        <span class="badge">${escapeHtml(status)}</span>
      </div>
      <div class="card-actions">
        <button type="button" data-record-open="${escapeHtml(agreement.id)}">Scope and verification</button>
        <a href="${escapeHtml(agreement.url)}" target="_blank" rel="noopener">Official text ↗</a>
      </div>
    </article>`;
  }

  function statementCard(statement) {
    return `<article class="statement-card">
      <div class="record-kicker">${sourceBadge("Presidential statement")} <span>${escapeHtml(statement.president)}</span></div>
      <span class="statement-term">${escapeHtml(statement.termLabel)}</span>
      <h3>${escapeHtml(statement.shortTitle || statement.title)}</h3>
      <span class="statement-date">${escapeHtml(displayDate(statement))}${statement.location ? ` · ${escapeHtml(statement.location)}` : ""}</span>
      ${statement.excerpt ? `<blockquote>${escapeHtml(statement.excerpt)}</blockquote>` : `<p>${escapeHtml(statement.summary)}</p>`}
      <div class="card-actions">
        <button type="button" data-record-open="${escapeHtml(statement.id)}">Context note</button>
        <a href="${escapeHtml(statement.url)}" target="_blank" rel="noopener">Official text ↗</a>
      </div>
    </article>`;
  }

  function openRecord(id) {
    const record = recordById.get(id);
    const dialog = $("recordDialog");
    if (!record || !dialog) return;
    const era = eraById.get(record.eraId);
    const detailPairs = [
      ["Source layer", record.sourceType],
      ["Publisher", record.publisher],
      ["Period", era?.label],
      ["Administration", record.administration || record.president],
      ["FRUS volume", record.series],
      ["Compilation", record.chapter],
      ["Coverage", record.coverage],
      ["Presidential term", record.termLabel],
      ["Parties / actors", asArray(record.parties || record.actors).join("; ")],
      ["FOIA case", record.caseNumber],
      ["FOIA document", record.sourceType === "State FOIA" ? record.documentNumber : ""],
      ["Sent from", record.documentFrom],
      ["Sent to", record.documentTo],
      ["FRUS document", record.sourceType === "FRUS" ? record.documentNumber : ""],
      ["Instrument status", record.status],
      ["Verification", record.verification]
    ].filter(([, value]) => value);
    $("dialogContent").innerHTML = `<article class="dialog-body">
      <div class="badge-row">${sourceBadge(record.sourceType)}${editorialBadge(record)}</div>
      <h2 id="dialogTitle">${escapeHtml(record.title)}</h2>
      <p class="dialog-date">${escapeHtml(displayDate(record))}${record.citation ? ` · ${escapeHtml(record.citation)}` : ""}</p>
      <p class="dialog-summary">${escapeHtml(record.summary)}</p>
      ${record.significance ? `<h3>Why it matters</h3><p class="dialog-significance">${escapeHtml(record.significance)}</p>` : ""}
      ${detailPairs.length ? `<dl>${detailPairs.map(([term, value]) => `<div><dt>${escapeHtml(term)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>` : ""}
      <div class="badge-row">${asArray(record.themes).map((theme) => `<span class="badge">${escapeHtml(titleCase(theme))}</span>`).join("")}</div>
      ${record.caveat ? `<p class="dialog-citation"><strong>Use note:</strong> ${escapeHtml(record.caveat)}</p>` : ""}
      <div class="card-actions"><a class="button-link" href="${escapeHtml(record.url)}" target="_blank" rel="noopener">Open official source ↗</a>${record.relatedUrl ? `<a href="${escapeHtml(record.relatedUrl)}" target="_blank" rel="noopener">Search related FOIA releases ↗</a>` : ""}</div>
    </article>`;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  function initTheme() {
    let stored = "";
    try { stored = localStorage.getItem("nuclear-arms-theme") || ""; } catch { stored = ""; }
    const preferred = window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.dataset.theme = stored || preferred;
    $("themeToggle")?.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("nuclear-arms-theme", next); } catch { /* The chosen theme still applies for this page view. */ }
    });
  }

  function initNavigation() {
    const toggle = $("navToggle");
    const nav = $("primaryNav");
    if (!toggle || !nav) return;
    const close = () => {
      toggle.setAttribute("aria-expanded", "false");
      nav.classList.remove("is-open");
    };
    toggle.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!expanded));
      nav.classList.toggle("is-open", !expanded);
    });
    nav.querySelectorAll("a").forEach((link) => link.addEventListener("click", close));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });
  }

  function renderMetrics() {
    const metrics = [
      [formatNumber(frusIndexDocuments.length), `FRUS documents indexed · ${data.frusDocuments.length} curated notes`],
      [data.foiaDocuments.length, "State FOIA releases"],
      [data.agreements.length, "Instruments & initiatives"],
      [data.statements.length, "Presidential term references"],
      [unique(records.flatMap((record) => asArray(record.themes))).length, "Research themes"],
      [data.stockpileSeries.length ? `${data.stockpileSeries[0].year}–${data.stockpileSeries.at(-1).year}` : "1945–1992", "Official U.S. stockpile series"]
    ];
    $("metricsStrip").innerHTML = metrics.map(([value, label]) => `<div class="metric"><strong>${escapeHtml(value)}</strong><span>${escapeHtml(label)}</span></div>`).join("");
  }

  function renderQuickLinks() {
    const links = asArray(data.searchPrompts).length ? data.searchPrompts : ["Cuban Missile Crisis", "test ban", "SALT", "Reykjavik", "START"];
    $("quickLinks").innerHTML = links.map((query) => `<button type="button" data-search-query="${escapeHtml(query)}">${escapeHtml(query)}</button>`).join("");
  }

  function runGlobalSearch(query) {
    const section = $("searchResultsSection");
    const found = records.filter((record) => recordMatches(record, { query, source: "", era: "", theme: "", president: "" }));
    $("globalQuery").value = query;
    const shown = Math.min(found.length, 12);
    $("globalResultsSummary").textContent = found.length > shown
      ? `${found.length} curated records match “${query}”; showing the first ${shown}. Use the Evidence ledger for the full result set.`
      : `${found.length} curated record${found.length === 1 ? "" : "s"} match “${query}”.`;
    $("globalResults").innerHTML = found.length ? found.slice(0, 12).map((record) => recordCard(record, true)).join("") : '<p>No curated record matches every search term. Try a shorter phrase or use the Evidence ledger filters.</p>';
    section.classList.remove("is-hidden");
    section.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function initGlobalSearch() {
    $("globalSearchForm")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const query = $("globalQuery").value.trim();
      if (query) runGlobalSearch(query);
    });
    $("closeSearch")?.addEventListener("click", () => $("searchResultsSection").classList.add("is-hidden"));
  }

  function milestonePosition(year) {
    return Math.max(0, Math.min(100, ((Number(year) - 1945) / (1992 - 1945)) * 100));
  }

  function filteredMilestones() {
    return data.milestones.filter((milestone) =>
      (!ledgerState.lane || milestone.lane === ledgerState.lane) &&
      (!ledgerState.side || milestone.side === ledgerState.side)
    );
  }

  function selectNearestMilestone() {
    const available = filteredMilestones();
    if (!available.length) return null;
    const current = milestoneById.get(ledgerState.selectedId);
    if (current && available.some((item) => item.id === current.id) && Math.abs(current.year - ledgerState.year) <= 3) return current;
    return available.slice().sort((a, b) => Math.abs(a.year - ledgerState.year) - Math.abs(b.year - ledgerState.year) || text(a.date).localeCompare(text(b.date)))[0];
  }

  function renderLedgerInspector(milestone) {
    if (!milestone) {
      $("ledgerInspector").innerHTML = '<p>No milestone matches the selected lane and actor.</p>';
      return;
    }
    const record = recordById.get(milestone.recordId);
    $("ledgerInspector").innerHTML = `<span class="folio">${escapeHtml(milestone.lane)} · ${escapeHtml(milestone.side)}</span>
      <h3>${escapeHtml(milestone.title)}</h3>
      <span class="record-date">${escapeHtml(milestone.dateDisplay || milestone.date || milestone.year)}</span>
      <p>${escapeHtml(milestone.summary)}</p>
      <div class="ledger-key">${asArray(milestone.themes).map((theme) => `<span>${escapeHtml(titleCase(theme))}</span>`).join("")}</div>
      ${record ? `<div class="card-actions"><button class="button-link" type="button" data-record-open="${escapeHtml(record.id)}">Open record note</button><a class="button-link" href="${escapeHtml(record.url)}" target="_blank" rel="noopener">Official source ↗</a></div>` : ""}`;
  }

  function renderLedger() {
    const selected = selectNearestMilestone();
    if (selected) ledgerState.selectedId = selected.id;
    const visible = filteredMilestones();
    const yearPosition = milestonePosition(ledgerState.year);
    $("ledgerYear").value = String(ledgerState.year);
    $("ledgerYearValue").value = String(ledgerState.year);

    const lanes = ledgerState.lane ? data.lanes.filter((lane) => lane.id === ledgerState.lane) : data.lanes;
    $("competitionLedger").innerHTML = lanes.map((lane) => {
      const laneMilestones = visible.filter((milestone) => milestone.lane === lane.id);
      return `<div class="lane">
        <div class="lane-label"><strong>${escapeHtml(lane.label)}</strong><span>${escapeHtml(lane.description)}</span></div>
        <div class="lane-track" style="--year-position:${yearPosition}%">
          ${laneMilestones.map((milestone) => `<button class="milestone-dot${Math.abs(milestone.year - ledgerState.year) <= 1 ? " is-near" : ""}${milestone.id === ledgerState.selectedId ? " is-active" : ""}" type="button" style="left:${milestonePosition(milestone.year)}%" data-milestone-id="${escapeHtml(milestone.id)}" data-side="${escapeHtml(milestone.side)}" data-label="${escapeHtml(`${milestone.year}: ${milestone.title}`)}" aria-label="${escapeHtml(`${milestone.year}, ${lane.label}, ${milestone.side}: ${milestone.title}`)}"></button>`).join("")}
        </div>
      </div>`;
    }).join("");

    renderLedgerInspector(selected);
    const nearby = visible.filter((item) => Math.abs(item.year - ledgerState.year) <= 2).sort((a, b) => text(a.date).localeCompare(text(b.date)));
    $("ledgerWindow").innerHTML = nearby.length ? nearby.slice(0, 6).map((item) => {
      const termReference = statementByTermId.get(item.presidentialTermId);
      return `<button class="window-card text-button${termReference ? " is-term-reference" : ""}" type="button" data-milestone-id="${escapeHtml(item.id)}">
        <strong>${escapeHtml(item.title)}</strong>
        <span>${escapeHtml(item.year)} · ${escapeHtml(item.lane)} · ${escapeHtml(item.side)}</span>
        ${termReference ? `<em>${escapeHtml(termReference.president)} · ${escapeHtml(termReference.termLabel.split(" · ")[0])} reference</em>` : ""}
      </button>`;
    }).join("") : '<p>No curated milestone falls within two years of this selection. The Evidence ledger may still contain records for the year.</p>';
    $("ledgerTableBody").innerHTML = visible.slice().sort((a, b) => text(a.date).localeCompare(text(b.date))).map((item) => {
      const record = recordById.get(item.recordId);
      return `<tr><td>${escapeHtml(item.dateDisplay || item.date || item.year)}</td><td>${escapeHtml(data.lanes.find((lane) => lane.id === item.lane)?.label || item.lane)}</td><td>${escapeHtml(item.side)}</td><td>${escapeHtml(item.title)}</td><td>${record ? `<a href="${escapeHtml(record.url)}" target="_blank" rel="noopener">Open official source ↗</a>` : "—"}</td></tr>`;
    }).join("");
  }

  function initLedger() {
    $("ledgerLane").innerHTML = optionMarkup(data.lanes.map((lane) => lane.id), "All lanes", "", (id) => data.lanes.find((lane) => lane.id === id)?.label || id);
    $("ledgerSide").innerHTML = optionMarkup(unique(data.milestones.map((item) => item.side)), "All actors", "", (value) => value);
    $("ledgerYear")?.addEventListener("input", (event) => { ledgerState.year = Number(event.target.value); renderLedger(); });
    $("yearPrev")?.addEventListener("click", () => { ledgerState.year = Math.max(1945, ledgerState.year - 1); renderLedger(); });
    $("yearNext")?.addEventListener("click", () => { ledgerState.year = Math.min(1992, ledgerState.year + 1); renderLedger(); });
    $("ledgerLane")?.addEventListener("change", (event) => { ledgerState.lane = event.target.value; renderLedger(); });
    $("ledgerSide")?.addEventListener("change", (event) => { ledgerState.side = event.target.value; renderLedger(); });
    renderLedger();
  }

  function renderLenses() {
    $("lensGrid").innerHTML = data.lenses.map((lens, index) => `<article class="lens-card">
      <span class="lens-number">0${index + 1}</span>
      <h3>${escapeHtml(lens.title)}</h3>
      <p><strong>${escapeHtml(lens.question)}</strong></p>
      <p>${escapeHtml(lens.summary)}</p>
      <button class="text-button" type="button" data-lens-theme="${escapeHtml(lens.primaryTheme || lens.themes?.[0] || "")}">Follow this documentary route →</button>
    </article>`).join("");
  }

  function renderPeriod() {
    const era = eraById.get(activeEra) || data.eras[0];
    if (!era) return;
    if (!$("periodRail").children.length) {
      $("periodRail").innerHTML = data.eras.map((item) => `<button class="period-tab" id="period-tab-${escapeHtml(item.id)}" role="tab" type="button" aria-selected="${item.id === era.id}" aria-controls="periodDetail" tabindex="${item.id === era.id ? "0" : "-1"}" data-era-id="${escapeHtml(item.id)}"><strong>${escapeHtml(item.label)}</strong><span>${escapeHtml(item.years)}</span></button>`).join("");
    }
    $("periodRail").querySelectorAll("[data-era-id]").forEach((button) => {
      const selected = button.dataset.eraId === era.id;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    const representative = asArray(era.recordIds).map((id) => recordById.get(id)).filter(Boolean).slice(0, 3);
    $("periodDetail").setAttribute("aria-labelledby", `period-tab-${era.id}`);
    $("periodDetail").innerHTML = `<div class="period-summary">
      <div><span class="folio">${escapeHtml(era.years)} · ${escapeHtml(era.subtitle || "Historical phase")}</span><h3>${escapeHtml(era.thesis)}</h3><p>${escapeHtml(era.summary)}</p></div>
      <div class="period-dilemmas">
        <div class="dilemma"><strong>U.S. posture</strong><p>${escapeHtml(era.usPosture)}</p></div>
        <div class="dilemma"><strong>Soviet posture in U.S. records</strong><p>${escapeHtml(era.sovietPosture)}</p></div>
        <div class="dilemma"><strong>Central danger</strong><p>${escapeHtml(era.danger)}</p></div>
        <div class="dilemma"><strong>Constraint or outcome</strong><p>${escapeHtml(era.outcome)}</p></div>
      </div>
    </div>
    <div class="period-records">${representative.map((record) => tinyRecord(record)).join("")}</div>`;
  }

  function initPeriods() {
    renderPeriod();
    $("periodRail")?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-era-id]");
      if (!button) return;
      activeEra = button.dataset.eraId;
      renderPeriod();
    });
    $("periodRail")?.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      const tabs = [...$("periodRail").querySelectorAll("[data-era-id]")];
      const index = tabs.indexOf(document.activeElement);
      if (index < 0) return;
      event.preventDefault();
      const next = event.key === "ArrowRight" ? (index + 1) % tabs.length : (index - 1 + tabs.length) % tabs.length;
      tabs[next].focus();
      activeEra = tabs[next].dataset.eraId;
      renderPeriod();
      $(`period-tab-${activeEra}`)?.focus();
    });
  }

  function renderTurningPoints() {
    $("turningGrid").innerHTML = data.turningPoints.map((point, index) => `<article class="turning-card" data-index="${index + 1}">
      <span class="turning-year">${escapeHtml(point.year)}</span>
      <h3>${escapeHtml(point.title)}</h3>
      <p>${escapeHtml(point.summary)}</p>
      <button class="text-button" type="button" data-search-query="${escapeHtml(point.query || point.title)}">Open linked records →</button>
    </article>`).join("");
  }

  function renderFeatured() {
    const ids = asArray(data.featuredEpisode?.recordIds);
    $("featuredRecords").innerHTML = `<div class="feature-records">${ids.map((id) => tinyRecord(recordById.get(id))).join("")}</div>`;
  }

  function renderStockpile() {
    const series = data.stockpileSeries;
    if (!series.length) return;
    const max = Math.max(...series.map((item) => item.value));
    const peak = series.find((item) => item.value === max);
    const last = series.at(-1);
    const drop = Math.round((1 - last.value / peak.value) * 100);
    $("stockpileSummary").innerHTML = [
      [formatNumber(peak.value), `Peak stockpile · ${peak.year}`],
      [formatNumber(last.value), `Stockpile · ${last.year}`],
      [`${drop}%`, `Reduction from peak to ${last.year}`]
    ].map(([value, label]) => `<div class="number-callout"><strong>${escapeHtml(value)}</strong><span>${escapeHtml(label)}</span></div>`).join("");
    $("stockpileChart").innerHTML = series.map((item, index) => {
      const height = Math.max(2, (item.value / max) * 100);
      const showYear = index === 0 || index === series.length - 1 || item.year % 5 === 0 || item.year === peak.year;
      return `<div class="stock-bar-wrap" style="--bar-height:${height}%">
        <button class="stock-bar" type="button" aria-label="${item.year}: ${formatNumber(item.value)} U.S. nuclear warheads"></button>
        <span class="stock-tooltip">${item.year} · ${formatNumber(item.value)}</span>
        ${showYear ? `<span class="stock-bar-label">${item.year}</span>` : ""}
      </div>`;
    }).join("");
    $("dataNotes").innerHTML = data.dataNotes.map((note) => {
      const external = /^https?:\/\//.test(note.url);
      return `<article class="data-note"><strong>${escapeHtml(note.value)}</strong><span>${escapeHtml(note.label)}</span><a href="${escapeHtml(note.url)}"${external ? ' target="_blank" rel="noopener"' : ""}>${escapeHtml(note.linkLabel || "Official source")}${external ? " ↗" : " →"}</a></article>`;
    }).join("");
  }

  function renderAgreements() {
    const found = data.agreements.filter((agreement) =>
      (!agreementState.type || agreement.instrumentType === agreementState.type) &&
      (!agreementState.status || agreement.status === agreementState.status) &&
      (!agreementState.theme || asArray(agreement.themes).includes(agreementState.theme))
    );
    $("agreementCount").textContent = `${found.length} curated entr${found.length === 1 ? "y" : "ies"}`;
    $("agreementGrid").innerHTML = found.map(agreementCard).join("");
  }

  function initAgreements() {
    $("agreementType").innerHTML = optionMarkup(unique(data.agreements.map((item) => item.instrumentType)).sort(), "All instrument types");
    $("agreementStatus").innerHTML = optionMarkup(unique(data.agreements.map((item) => item.status)).sort(), "All statuses", "", (value) => value);
    $("agreementTheme").innerHTML = optionMarkup(unique(data.agreements.flatMap((item) => asArray(item.themes))).sort(), "All themes");
    [["agreementType", "type"], ["agreementStatus", "status"], ["agreementTheme", "theme"]].forEach(([id, key]) => {
      $(id)?.addEventListener("change", (event) => { agreementState[key] = event.target.value; renderAgreements(); });
    });
    renderAgreements();
  }

  function renderStatements() {
    const presidents = unique(data.statements.map((item) => item.president));
    if (!$("statementTabs").children.length) {
      $("statementTabs").innerHTML = ["", ...presidents].map((president) => `<button class="statement-tab" type="button" aria-pressed="${president === activePresident}" data-president-tab="${escapeHtml(president)}">${escapeHtml(president || "All Presidents")}</button>`).join("");
    }
    $("statementTabs").querySelectorAll("[data-president-tab]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.presidentTab === activePresident));
    });
    const found = activePresident ? data.statements.filter((item) => item.president === activePresident) : data.statements;
    const termCount = unique(found.map((item) => item.termId)).length;
    $("statementSummary").textContent = activePresident
      ? `${termCount} term reference${termCount === 1 ? "" : "s"} for ${activePresident}`
      : `${unique(data.statements.map((item) => item.termId)).length} presidential terms · ${presidents.length} Presidents · one official reference per term`;
    $("statementGrid").innerHTML = found.map(statementCard).join("");
  }

  function initStatements() {
    renderStatements();
    $("statementTabs")?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-president-tab]");
      if (!button) return;
      activePresident = button.dataset.presidentTab;
      renderStatements();
    });
  }

  function renderPathways() {
    $("pathwayGrid").innerHTML = data.pathways.map((pathway, index) => `<article class="pathway-card">
      <span class="folio">Pathway ${String(index + 1).padStart(2, "0")} · ${escapeHtml(pathway.years)}</span>
      <h3>${escapeHtml(pathway.title)}</h3>
      <p>${escapeHtml(pathway.summary)}</p>
      <ul class="pathway-volumes">${asArray(pathway.volumes).map((volume, volumeIndex) => {
        const url = asArray(pathway.volumeLinks)[volumeIndex];
        return `<li>${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(volume)} ↗</a>` : escapeHtml(volume)}</li>`;
      }).join("")}</ul>
      <button class="text-button" type="button" data-pathway-era="${escapeHtml(pathway.eraId || "")}">Open curated documents →</button>
    </article>`).join("");
  }

  function frusIndexCard(record) {
    return `<article class="frus-index-card">
      <div class="record-kicker">${sourceBadge("FRUS")} <span>${escapeHtml(record.citation)}</span></div>
      <span class="frus-index-date">${escapeHtml(displayDate(record))}</span>
      <h3 title="${escapeHtml(record.title)}">${escapeHtml(record.title)}</h3>
      <p class="frus-index-chapter">${escapeHtml(record.chapter || record.series)}</p>
      <div class="badge-row">${asArray(record.themes).slice(0, 4).map((theme) => `<span class="badge">${escapeHtml(titleCase(theme))}</span>`).join("")}</div>
      <div class="card-actions">
        <button type="button" data-record-open="${escapeHtml(record.id)}">Index details</button>
        <a href="${escapeHtml(record.url)}" target="_blank" rel="noopener">Read in FRUS ↗</a>
      </div>
    </article>`;
  }

  function frusIndexMatches(record) {
    const tokens = normalize(frusIndexState.query).split(/\s+/).filter(Boolean);
    const haystack = normalize([
      record.title, record.chapter, record.citation, record.administration,
      record.collection, record.volumeId, record.themes
    ].flat().join(" "));
    return tokens.every((token) => haystack.includes(token)) &&
      (!frusIndexState.volumeId || record.volumeId === frusIndexState.volumeId) &&
      (!frusIndexState.collection || record.collection === frusIndexState.collection);
  }

  function renderFrusIndex() {
    const found = frusIndexDocuments.filter(frusIndexMatches);
    const volumeCount = unique(found.map((record) => record.volumeId)).length;
    $("frusIndexCount").textContent = `${formatNumber(found.length)} official document${found.length === 1 ? "" : "s"} · ${volumeCount} published volume${volumeCount === 1 ? "" : "s"}`;
    $("frusIndexGrid").innerHTML = found.slice(0, frusIndexState.limit).map(frusIndexCard).join("") || '<p class="frus-index-empty">No indexed FRUS documents match these filters.</p>';
    $("frusIndexLoadMore").classList.toggle("is-hidden", found.length <= frusIndexState.limit);
  }

  function initFrusIndex() {
    if (!frusIndexDocuments.length) return;
    const volumes = asArray(frusVolumeIndex.volumes);
    $("frusIndexVolume").innerHTML = `<option value="">All ${volumes.length} published volumes</option>` + volumes.map((volume) =>
      `<option value="${escapeHtml(volume.id)}">${escapeHtml(volume.volumeTitle)} (${formatNumber(volume.documentCount)})</option>`
    ).join("");
    const collections = unique(volumes.map((volume) => volume.collection));
    $("frusIndexCollection").innerHTML = optionMarkup(collections, "All volume families", "", (value) => value);
    $("frusIndexSourceNote").innerHTML = `Snapshot ${escapeHtml(frusVolumeIndex.meta.snapshotDate)} · official TEI commit <a href="${escapeHtml(frusVolumeIndex.meta.sourceRepository)}/commit/${escapeHtml(frusVolumeIndex.meta.sourceCommit)}" target="_blank" rel="noopener"><code>${escapeHtml(text(frusVolumeIndex.meta.sourceCommit).slice(0, 8))}</code> ↗</a> · document titles and dates are official metadata, not generated summaries.`;
    $("frusUnavailable").innerHTML = asArray(frusVolumeIndex.unavailableVolumes).map((volume) =>
      `<li><a href="${escapeHtml(volume.officialUrl)}" target="_blank" rel="noopener">${escapeHtml(volume.title)} ↗</a><span>${escapeHtml(volume.note)}</span></li>`
    ).join("");
    $("frusIndexQuery")?.addEventListener("input", (event) => {
      frusIndexState.query = event.target.value;
      frusIndexState.limit = 24;
      renderFrusIndex();
    });
    $("frusIndexVolume")?.addEventListener("change", (event) => {
      frusIndexState.volumeId = event.target.value;
      frusIndexState.limit = 24;
      renderFrusIndex();
    });
    $("frusIndexCollection")?.addEventListener("change", (event) => {
      frusIndexState.collection = event.target.value;
      frusIndexState.limit = 24;
      renderFrusIndex();
    });
    $("frusIndexClear")?.addEventListener("click", () => {
      Object.assign(frusIndexState, { query: "", volumeId: "", collection: "", limit: 24 });
      $("frusIndexQuery").value = "";
      $("frusIndexVolume").value = "";
      $("frusIndexCollection").value = "";
      renderFrusIndex();
    });
    $("frusIndexLoadMore")?.addEventListener("click", () => {
      frusIndexState.limit += 24;
      renderFrusIndex();
    });
    renderFrusIndex();
  }

  function foiaReference(record) {
    const documentReference = record.documentNumber
      ? text(record.documentNumber).startsWith("Legacy file")
        ? text(record.documentNumber)
        : `Document ${record.documentNumber}`
      : "";
    return [
      record.caseNumber ? `Case ${record.caseNumber}` : "",
      documentReference
    ].filter(Boolean).join(" · ") || "Legacy FOIA Reading Room file";
  }

  function foiaCard(record) {
    return `<article class="foia-card">
      <div class="record-kicker">${sourceBadge("State FOIA")} <span>${escapeHtml(displayDate(record))}</span></div>
      <h3>${escapeHtml(record.shortTitle || record.title)}</h3>
      <p>${escapeHtml(record.summary)}</p>
      <p class="foia-reference">${escapeHtml(foiaReference(record))}</p>
      <div class="card-actions">
        <button type="button" data-record-open="${escapeHtml(record.id)}">Why this document matters</button>
        <a href="${escapeHtml(record.url)}" target="_blank" rel="noopener">Open released PDF ↗</a>
      </div>
    </article>`;
  }

  function renderFoia() {
    const documents = asArray(data.foiaDocuments);
    const eraIds = unique(documents.map((record) => record.eraId));
    const tabs = ["", ...eraIds];
    $("foiaTabs").innerHTML = tabs.map((eraId) => {
      const label = eraId ? eraById.get(eraId)?.label || eraId : "All milestones";
      return `<button class="foia-tab" type="button" data-foia-era="${escapeHtml(eraId)}" aria-pressed="${String(activeFoiaEra === eraId)}">${escapeHtml(label)}</button>`;
    }).join("");
    const found = documents.filter((record) => !activeFoiaEra || record.eraId === activeFoiaEra);
    $("foiaCount").textContent = `${found.length} curated release${found.length === 1 ? "" : "s"}`;
    $("foiaGrid").innerHTML = found.map((record) => foiaCard(record)).join("");
  }

  function initFoia() {
    if (!asArray(data.foiaDocuments).length) return;
    renderFoia();
    $("foiaTabs")?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-foia-era]");
      if (!button) return;
      activeFoiaEra = button.dataset.foiaEra;
      renderFoia();
    });
  }

  function naraValue(value) {
    if (value == null) return "";
    if (["string", "number", "boolean"].includes(typeof value)) return text(value);
    if (Array.isArray(value)) return value.map(naraValue).filter(Boolean).join("; ");
    if (typeof value === "object") {
      if (value.logicalDate) return text(value.logicalDate);
      if (value.heading) return text(value.heading);
      if (value.status || value.note) return text(value.status || value.note);
      if (value.year) {
        const parts = [value.year, value.month, value.day].filter((part) => part != null);
        return parts.join("-");
      }
      return Object.values(value).map(naraValue).filter(Boolean).join("; ");
    }
    return "";
  }

  function naraCatalogSearchUrl(plan) {
    return `https://catalog.archives.gov/search?q=${encodeURIComponent(plan.query)}`;
  }

  function naraMatch(hit, plan) {
    const stopWords = new Set(["and", "for", "the", "with", "from", "treaty", "nuclear"]);
    const tokens = normalize(plan.query).split(/\s+/).filter((token) => token.length > 2 && !stopWords.has(token));
    const haystack = normalize([hit.title, hit.description, naraValue(hit.creators), hit.levelOfDescription, hit.recordGroupNumber].join(" "));
    const matched = tokens.filter((token) => haystack.includes(token)).length;
    const exact = normalize(plan.query) && haystack.includes(normalize(plan.query));
    const recordGroupMatch = plan.recordGroup && text(hit.recordGroupNumber) === text(plan.recordGroup);
    const score = (exact ? 20 : 0) + matched * 3 + (recordGroupMatch ? 2 : 0);
    if (exact || (tokens.length && matched === tokens.length)) return { score, label: "all query terms matched", className: "match-all" };
    if (matched >= Math.max(1, Math.ceil(tokens.length / 2))) return { score, label: "partial metadata match", className: "match-partial" };
    if (recordGroupMatch) return { score, label: "record-group context", className: "match-context" };
    return { score, label: "broad archival lead", className: "match-broad" };
  }

  function truncate(value, limit = 460) {
    const source = text(value).replace(/\s+/g, " ").trim();
    return source.length > limit ? `${source.slice(0, limit - 1).trimEnd()}…` : source;
  }

  async function fetchNaraJson(url, timeoutMs = 15000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: controller.signal
      });
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) throw new Error("The NARA gateway returned an unexpected response.");
      const cacheControl = response.headers.get("cache-control") || "";
      if (!cacheControl.includes("no-store")) throw new Error("The NARA gateway did not confirm its no-store policy.");
      const payload = await response.json();
      if (!response.ok) throw new Error(`The NARA gateway returned HTTP ${response.status}.`);
      return payload;
    } catch (error) {
      if (error.name === "AbortError") throw new Error("The NARA request timed out.");
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  function selectedNaraPlan() {
    return data.naraQueries.find((plan) => plan.id === $("naraQuery")?.value) || data.naraQueries[0];
  }

  function renderNaraPlan({ clearResults = false } = {}) {
    const plan = selectedNaraPlan();
    if (!plan) return;
    const recordGroup = plan.recordGroup ? `Record Group ${plan.recordGroup}` : "All relevant Catalog holdings";
    $("naraPlan").innerHTML = `<div>
      <span class="folio">${escapeHtml(plan.startYear)}–${escapeHtml(plan.endYear)} · ${escapeHtml(recordGroup)}</span>
      <h3>${escapeHtml(plan.label)}</h3>
      <p>${escapeHtml(plan.focus)}</p>
    </div>
    <div class="nara-plan-meta">
      <span><strong>Live query</strong>${escapeHtml(plan.query)}</span>
      <span><strong>Discovery limit</strong>Online, unrestricted Catalog descriptions</span>
      <p><strong>Use note:</strong> ${escapeHtml(plan.caution)}</p>
      <a href="${escapeHtml(naraCatalogSearchUrl(plan))}" target="_blank" rel="noopener">Open keyword search in the official Catalog ↗</a>
      <small>The Catalog fallback carries the keywords only; reapply the displayed date and record-group limits when reviewing results there.</small>
    </div>`;
    if (clearResults) {
      $("naraResults").innerHTML = '<p class="empty-note">This pathway is ready. Run the search to request current Catalog metadata.</p>';
    }
  }

  function naraResultCard(hit, plan) {
    const naid = /^\d+$/.test(text(hit.naid).trim()) ? text(hit.naid).trim() : "";
    const officialUrl = naid ? `https://catalog.archives.gov/id/${encodeURIComponent(naid)}` : naraCatalogSearchUrl(plan);
    const match = naraMatch(hit, plan);
    const title = truncate(naraValue(hit.title), 180) || (naid ? `NARA Catalog record ${naid}` : "Untitled Catalog description");
    const date = truncate(naraValue(hit.dateNote), 160);
    const description = truncate(naraValue(hit.description));
    const creator = truncate(naraValue(hit.creators), 180);
    const types = truncate(naraValue(hit.generalRecordsTypes), 140);
    const restriction = truncate(naraValue(hit.useRestriction), 140);
    const meta = [naid ? `NAID ${naid}` : "NAID not returned", naraValue(hit.levelOfDescription), hit.recordGroupNumber ? `RG ${hit.recordGroupNumber}` : ""].filter(Boolean).join(" · ");
    return `<article class="nara-card">
      <div class="badge-row"><span class="badge nara">NARA live metadata</span><span class="badge ${escapeHtml(match.className)}">${escapeHtml(match.label)}</span><span class="badge editorial">Unreviewed lead</span></div>
      <h3><a href="${escapeHtml(officialUrl)}" target="_blank" rel="noopener">${escapeHtml(title)}</a></h3>
      <p class="record-meta">${escapeHtml(meta)}</p>
      ${date ? `<p><strong>Date metadata:</strong> ${escapeHtml(date)}</p>` : ""}
      ${creator ? `<p><strong>Creator metadata:</strong> ${escapeHtml(creator)}</p>` : ""}
      ${types ? `<p><strong>Record type:</strong> ${escapeHtml(types)}</p>` : ""}
      ${restriction ? `<p><strong>Use restriction:</strong> ${escapeHtml(restriction)}</p>` : ""}
      ${description ? `<p>${escapeHtml(description)}</p>` : '<p class="caveat">No scope note was returned in this search response. Open the Catalog record for its archival hierarchy and full description.</p>'}
      <p class="caveat">Metadata matching identifies a research lead; it does not establish substantive relevance or an exact item date.</p>
    </article>`;
  }

  async function checkNaraAccess() {
    const statusVersion = ++naraStatusVersion;
    if (!naraProxyUrl) {
      $("naraStatus").innerHTML = '<span class="status-dot is-error"></span><strong>Live gateway not configured.</strong> Official Catalog keyword searches remain available in every pathway.';
      return;
    }
    try {
      const payload = await fetchNaraJson(`${naraProxyUrl}/ping`, 8000);
      if (!payload?.ok || !payload?.nara) throw new Error("NARA access is not ready.");
      if (statusVersion !== naraStatusVersion) return;
      $("naraStatus").innerHTML = '<span class="status-dot is-ready"></span><strong>Live NARA access ready.</strong> Searches run only when requested and responses are not stored.';
    } catch {
      if (statusVersion !== naraStatusVersion) return;
      $("naraStatus").innerHTML = '<span class="status-dot is-error"></span><strong>Live NARA access is temporarily unavailable.</strong> The curated site and official Catalog fallbacks remain available.';
    }
  }

  async function runNaraQuery() {
    const plan = selectedNaraPlan();
    const button = $("runNaraQuery");
    if (!plan || !button) return;
    if (!naraProxyUrl) {
      $("naraResults").innerHTML = `<article class="nara-card"><h3>${escapeHtml(plan.label)}</h3><p>Live in-page access is not configured.</p><a href="${escapeHtml(naraCatalogSearchUrl(plan))}" target="_blank" rel="noopener">Continue with this keyword search in the official Catalog ↗</a></article>`;
      return;
    }
    ++naraStatusVersion;
    button.disabled = true;
    $("naraQuery").disabled = true;
    button.textContent = "Searching NARA…";
    $("naraStatus").innerHTML = '<span class="status-dot is-searching"></span><strong>Requesting current Catalog metadata…</strong>';
    $("naraResults").innerHTML = '<p class="loading-note">Running the bounded query. No prior response is substituted.</p>';
    const params = new URLSearchParams({
      q: plan.query,
      date_start: String(plan.startYear),
      date_end: String(plan.endYear),
      limit: "12",
      page: "1",
      photos_only: "0",
      type_of_materials: "any"
    });
    if (plan.recordGroup) params.set("record_group", plan.recordGroup);
    if (plan.phrase) params.set("phrase", "1");
    try {
      const payload = await fetchNaraJson(`${naraProxyUrl}/nara/search?${params}`);
      if (payload.recordStatus !== "live" || !Array.isArray(payload.hits)) throw new Error("The NARA gateway response did not identify a live result list.");
      const uniqueHits = [...new Map(payload.hits.map((hit, index) => [text(hit.naid || `missing-${index}`), hit])).values()];
      const ranked = uniqueHits.slice().sort((a, b) => naraMatch(b, plan).score - naraMatch(a, plan).score);
      const total = Number.isFinite(Number(payload.total)) ? Number(payload.total) : ranked.length;
      const retrieved = payload.retrievedAt ? new Date(payload.retrievedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "just now";
      $("naraStatus").innerHTML = `<span class="status-dot is-ready"></span><strong>Live NARA response.</strong> Showing ${formatNumber(ranked.length)} of ${formatNumber(total)} current Catalog descriptions · retrieved ${escapeHtml(retrieved)}.`;
      $("naraResults").innerHTML = ranked.length
        ? ranked.map((hit) => naraResultCard(hit, plan)).join("")
        : `<article class="nara-card"><h3>No descriptions returned</h3><p>Try the keyword-only version in the official Catalog. Date and record-group filters may exclude records described at a broader archival level.</p><a href="${escapeHtml(naraCatalogSearchUrl(plan))}" target="_blank" rel="noopener">Open official Catalog search ↗</a></article>`;
    } catch (error) {
      $("naraStatus").innerHTML = '<span class="status-dot is-error"></span><strong>Live NARA search is unavailable.</strong> No stale or cached response has been substituted.';
      $("naraResults").innerHTML = `<article class="nara-card"><h3>${escapeHtml(plan.label)}</h3><p>${escapeHtml(error.message)}</p><a href="${escapeHtml(naraCatalogSearchUrl(plan))}" target="_blank" rel="noopener">Continue with this keyword search in the official Catalog ↗</a></article>`;
    } finally {
      button.disabled = false;
      $("naraQuery").disabled = false;
      button.textContent = "Search live NARA metadata";
    }
  }

  function initNara() {
    if (!data.naraQueries.length) return;
    $("naraQuery").innerHTML = data.naraQueries.map((plan) => `<option value="${escapeHtml(plan.id)}">${escapeHtml(`${plan.startYear}–${plan.endYear} · ${plan.label}`)}</option>`).join("");
    $("naraQuery").addEventListener("change", () => renderNaraPlan({ clearResults: true }));
    $("runNaraQuery").addEventListener("click", runNaraQuery);
    renderNaraPlan();
    checkNaraAccess();
  }

  function populateRecordFilters() {
    $("recordSource").innerHTML = optionMarkup(unique(records.map((record) => record.sourceType)), "All source layers", searchState.source, (value) => value);
    $("recordEra").innerHTML = optionMarkup(data.eras.map((era) => era.id), "All periods", searchState.era, (id) => eraById.get(id)?.label || id);
    $("recordTheme").innerHTML = optionMarkup(unique(records.flatMap((record) => asArray(record.themes))).sort(), "All themes", searchState.theme);
    const administrations = unique(records.map((record) => record.administration || record.president));
    $("recordPresident").innerHTML = optionMarkup(administrations, "All administrations", searchState.president, (value) => value);
    $("recordQuery").value = searchState.query;
  }

  function syncSearchParams() {
    const params = new URLSearchParams(location.search);
    const mapping = { q: "query", source: "source", era: "era", theme: "theme", administration: "president" };
    Object.entries(mapping).forEach(([param, key]) => {
      if (searchState[key]) params.set(param, searchState[key]);
      else params.delete(param);
    });
    const next = `${location.pathname}${params.toString() ? `?${params}` : ""}${location.hash}`;
    history.replaceState(null, "", next);
  }

  function renderRecords() {
    const found = records.filter((record) => recordMatches(record));
    $("recordCount").textContent = `${found.length} curated record${found.length === 1 ? "" : "s"}`;
    $("recordGrid").innerHTML = found.slice(0, searchState.limit).map((record) => recordCard(record)).join("") || "<p>No records match the current filters.</p>";
    $("loadMore").classList.toggle("is-hidden", found.length <= searchState.limit);
    syncSearchParams();
  }

  function applyRecordRoute(state) {
    Object.assign(searchState, { query: "", source: "", era: "", theme: "", president: "", limit: 18 }, state);
    populateRecordFilters();
    renderRecords();
    $("records").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function initRecords() {
    const params = new URLSearchParams(location.search);
    searchState.query = params.get("q") || "";
    searchState.source = params.get("source") || "";
    searchState.era = params.get("era") || "";
    searchState.theme = params.get("theme") || "";
    searchState.president = params.get("administration") || "";
    populateRecordFilters();
    [["recordSource", "source"], ["recordEra", "era"], ["recordTheme", "theme"], ["recordPresident", "president"]].forEach(([id, key]) => {
      $(id)?.addEventListener("change", (event) => { searchState[key] = event.target.value; searchState.limit = 18; renderRecords(); });
    });
    $("recordQuery")?.addEventListener("input", (event) => { searchState.query = event.target.value; searchState.limit = 18; renderRecords(); });
    $("clearFilters")?.addEventListener("click", () => applyRecordRoute({}));
    $("loadMore")?.addEventListener("click", () => { searchState.limit += 18; renderRecords(); });
    renderRecords();
  }

  function renderMethod() {
    $("methodGrid").innerHTML = data.methods.map((method, index) => `<article class="method-card"><strong>${String(index + 1).padStart(2, "0")} · ${escapeHtml(method.title)}</strong><p>${escapeHtml(method.summary)}</p></article>`).join("");
    $("sourceRegister").innerHTML = data.sources.map((source) => `<article class="source-item"><span class="badge ${sourceClasses[source.layer] || ""}">${escapeHtml(source.layer)}</span><h3>${escapeHtml(source.label)}</h3><p>${escapeHtml(source.useNote)}</p><a href="${escapeHtml(source.url)}" target="_blank" rel="noopener">Open source collection ↗</a></article>`).join("");
  }

  function initDelegatedActions() {
    document.addEventListener("click", (event) => {
      const recordButton = event.target.closest("[data-record-open]");
      if (recordButton) { openRecord(recordButton.dataset.recordOpen); return; }
      const queryButton = event.target.closest("[data-search-query]");
      if (queryButton) { runGlobalSearch(queryButton.dataset.searchQuery); return; }
      const milestoneButton = event.target.closest("[data-milestone-id]");
      if (milestoneButton) {
        const milestone = milestoneById.get(milestoneButton.dataset.milestoneId);
        if (milestone) { ledgerState.selectedId = milestone.id; ledgerState.year = milestone.year; renderLedger(); }
        return;
      }
      const lensButton = event.target.closest("[data-lens-theme]");
      if (lensButton) { applyRecordRoute({ theme: lensButton.dataset.lensTheme }); return; }
      const pathwayButton = event.target.closest("[data-pathway-era]");
      if (pathwayButton) { applyRecordRoute({ era: pathwayButton.dataset.pathwayEra, source: "FRUS" }); }
    });
    $("dialogClose")?.addEventListener("click", () => $("recordDialog").close());
    $("recordDialog")?.addEventListener("click", (event) => {
      if (event.target === $("recordDialog")) $("recordDialog").close();
    });
  }

  function init() {
    initTheme();
    initNavigation();
    renderMetrics();
    renderQuickLinks();
    initGlobalSearch();
    initLedger();
    renderLenses();
    initPeriods();
    renderTurningPoints();
    renderFeatured();
    renderStockpile();
    initAgreements();
    initStatements();
    renderPathways();
    initFrusIndex();
    initFoia();
    initNara();
    initRecords();
    renderMethod();
    initDelegatedActions();
    if (data.meta?.repository) $("repoLink").href = data.meta.repository;
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
