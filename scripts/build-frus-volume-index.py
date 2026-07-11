#!/usr/bin/env python3
"""Build the browser-ready FRUS volume index from the official TEI source.

The generated artifact deliberately preserves official document titles, dates,
chapter headings, and History.state.gov URLs without adding document-level
editorial summaries. Narrative interpretation remains in data/site-data.js.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path


SOURCE_COMMIT = "23c6cc0cbe5e65ba8d87e4f994fe66a52c40f5e6"
SNAPSHOT_DATE = "2026-07-11"
RAW_ROOT = f"https://raw.githubusercontent.com/HistoryAtState/frus/{SOURCE_COMMIT}/volumes"
HISTORY_ROOT = "https://history.state.gov/historicaldocuments"

VOLUMES = [
    {"id": "frus1949v01", "collection": "National Security Policy", "selection": "manifest"},
    {"id": "frus1950v01", "collection": "National Security Policy", "selection": "manifest"},
    {"id": "frus1951v01", "collection": "National Security Policy", "selection": "manifest"},
    {"id": "frus1952-54v02p1", "collection": "National Security Policy", "selection": "manifest"},
    {"id": "frus1952-54v02p2", "collection": "National Security Policy", "selection": "manifest"},
    {"id": "frus1955-57v19", "collection": "National Security Policy", "selection": "manifest"},
    {"id": "frus1955-57v20", "collection": "Nuclear arms control", "selection": "complete"},
    {"id": "frus1958-60v03", "collection": "National Security Policy and arms control", "selection": "manifest"},
    {"id": "frus1961-63v07", "collection": "Nuclear arms control", "selection": "complete"},
    {"id": "frus1961-63v08", "collection": "National Security Policy", "selection": "manifest"},
    {"id": "frus1964-68v10", "collection": "National Security Policy", "selection": "manifest"},
    {"id": "frus1964-68v11", "collection": "Nuclear arms control", "selection": "complete"},
    {"id": "frus1969-76v32", "collection": "Nuclear arms control", "selection": "exclude", "excludeDocumentIds": ["d294"], "auditNote": "All numbered SALT I documents are included except Document 294, an incidental press-coordination message centered on the space agreement without substantive strategic-arms policy."},
    {"id": "frus1969-76v33", "collection": "Nuclear arms control", "selection": "complete"},
    {"id": "frus1969-76v34", "collection": "National Security Policy", "selection": "manifest"},
    {"id": "frus1969-76v35", "collection": "National Security Policy", "selection": "manifest"},
    {"id": "frus1977-80v04", "collection": "National Security Policy", "selection": "manifest"},
    {"id": "frus1977-80v26", "collection": "Nuclear arms control", "selection": "chapters", "includeDivisionIds": ["ch1", "ch3", "ch5", "ch6", "ch7"], "auditNote": "Includes the ASAT, comprehensive-test-ban, peaceful-nuclear-explosions, nonproliferation, safeguards, nuclear-fuel-cycle, Latin American nonproliferation, and UN disarmament chapters; chemical/biological-only and conventional-arms-transfer chapters are excluded."},
    {"id": "frus1981-88v11", "collection": "Nuclear arms control", "selection": "complete"},
    {"id": "frus1981-88v44p1", "collection": "National Security Policy", "selection": "manifest"},
    {"id": "frus1989-92v31", "collection": "Nuclear arms control", "selection": "complete"},
]

UNAVAILABLE_VOLUMES = [
    {
        "id": "frus1981-88v12",
        "title": "Foreign Relations of the United States, 1981–1988, Volume XII, INF, 1984–1988",
        "note": "History.state.gov currently provides a publication stub but no numbered documents.",
    },
    {
        "id": "frus1981-88v43",
        "title": "Foreign Relations of the United States, 1981–1988, Volume XLIII, National Security Policy, 1981–1984",
        "note": "History.state.gov currently provides a publication stub but no numbered documents.",
    },
    {
        "id": "frus1981-88v44p2",
        "title": "Foreign Relations of the United States, 1981–1988, Volume XLIV, Part 2, National Security Policy, 1985–1988",
        "note": "History.state.gov currently provides a publication stub but no numbered documents.",
    },
]

TEI = "{http://www.tei-c.org/ns/1.0}"
FRUS = "{http://history.state.gov/frus/ns/1.0}"
XML = "{http://www.w3.org/XML/1998/namespace}"
NS = {"t": "http://www.tei-c.org/ns/1.0"}


def normalize(value: str) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


def text_without_notes(element: ET.Element | None) -> str:
    if element is None:
        return ""
    parts: list[str] = []

    def walk(node: ET.Element) -> None:
        if node.text:
            parts.append(node.text)
        for child in node:
            if child.tag != f"{TEI}note":
                walk(child)
            if child.tail:
                parts.append(child.tail)

    walk(element)
    return normalize("".join(parts))


def first_title(root: ET.Element, kind: str) -> str:
    return text_without_notes(root.find(f'.//t:title[@type="{kind}"]', NS))


def safe_date(value: str, fallback: str) -> str:
    match = re.search(r"\b(19\d{2})-(\d{2})-(\d{2})\b", value or "")
    if match and 1945 <= int(match.group(1)) <= 1992:
        return match.group(0)
    year_match = re.search(r"\b(19\d{2})\b", value or "")
    if year_match and 1945 <= int(year_match.group(1)) <= 1992:
        return f"{year_match.group(1)}-01-01"
    return fallback


def date_parts(document: ET.Element, fallback: str) -> tuple[str, str]:
    minimum = document.get(f"{FRUS}doc-dateTime-min", "")
    maximum = document.get(f"{FRUS}doc-dateTime-max", "")
    date_node = document.find(".//t:opener//t:date", NS)
    if date_node is None:
        date_node = document.find(".//t:dateline//t:date", NS)
    machine = ""
    if date_node is not None:
        machine = next(
            (
                date_node.get(attribute, "")
                for attribute in ("when", "from", "notBefore", "to", "notAfter")
                if date_node.get(attribute)
            ),
            "",
        )
    date = safe_date(machine, safe_date(minimum, fallback))
    display = text_without_notes(date_node).strip("[] ") if date_node is not None else ""
    if not display:
        min_date = re.search(r"\b19\d{2}-\d{2}-\d{2}\b", minimum or "")
        max_date = re.search(r"\b19\d{2}-\d{2}-\d{2}\b", maximum or "")
        if min_date and max_date and min_date.group(0) != max_date.group(0):
            display = f"{min_date.group(0)}–{max_date.group(0)}"
        elif min_date:
            display = min_date.group(0)
        else:
            display = date[:4]
    return date, normalize(display.rstrip("."))


def era_for(date: str) -> str:
    year = int(date[:4])
    if year <= 1949:
        return "atomic-monopoly"
    if year <= 1957:
        return "thermonuclear-race"
    if year <= 1963:
        return "crisis-and-control"
    if year <= 1972:
        return "parity-and-salt"
    if year <= 1979:
        return "detente-and-salt2"
    if year <= 1985:
        return "renewed-competition"
    return "reductions-and-end"


def administration_for(date: str) -> str:
    if date < "1953-01-20":
        return "Truman"
    if date < "1961-01-20":
        return "Eisenhower"
    if date < "1963-11-22":
        return "Kennedy"
    if date < "1969-01-20":
        return "Johnson"
    if date < "1974-08-09":
        return "Nixon"
    if date < "1977-01-20":
        return "Ford"
    if date < "1981-01-20":
        return "Carter"
    if date < "1989-01-20":
        return "Reagan"
    return "George H. W. Bush"


THEME_RULES = [
    ("nuclear testing", ("nuclear test", "test ban", "test moratorium", "fallout", "fall-out", "peaceful nuclear explosion")),
    ("missile defense", ("anti-ballistic", "abm", "safeguard", "strategic defense", "sdi", "missile defense")),
    ("verification", ("verification", "inspection", "national technical means", "telemetry", "monitoring")),
    ("nuclear doctrine", ("deterr", "retaliat", "nuclear employment", "targeting", "first strike", "second strike")),
    ("strategic forces", ("strategic force", "icbm", "slbm", "mirv", "bomber", "cruise missile", "ballistic missile")),
    ("command and control", ("command and control", "readiness", "alert", "continuity of government")),
    ("nonproliferation", ("nonprolifer", "non-prolifer", "atomic energy agency", "nuclear fuel cycle", "safeguards")),
    ("outer space", ("anti-satellite", "asat", "outer space", "space weapons")),
    ("arms control", ("arms control", "disarmament", "salt", "start", "arms limitation", "arms reduction")),
    ("Reykjavik", ("reykjavik",)),
    ("summit diplomacy", ("summit meeting", "summit discussions", "at the summit")),
    ("MIRV", ("mirv", "multiple independently targetable")),
    ("cruise missiles", ("cruise missile", "alcm", "glcm")),
    ("mobile missiles", ("mobile missile", "mobile icbm")),
    ("strategic force limits", ("central limits", "counting rules", "throw-weight", "heavy missile")),
    ("ratification", ("ratification", "senate advice and consent")),
    ("compliance", ("compliance", "noncompliance")),
    ("chemical and biological weapons", ("chemical weapon", "biological weapon", "sverdlovsk")),
    ("conventional arms", ("conventional arms", "arms transfer")),
]


def themes_for(volume_id: str, collection: str, title: str, chapter: str, document_text: str) -> list[str]:
    themes: list[str] = []
    if volume_id == "frus1969-76v32":
        themes.extend(["SALT I", "arms control"])
    elif volume_id == "frus1969-76v33":
        themes.extend(["SALT II", "arms control"])
    elif volume_id in {"frus1981-88v11", "frus1989-92v31"}:
        themes.extend(["START I", "arms reduction"])
    elif "National Security Policy" in collection:
        themes.append("national security policy")
    else:
        themes.append("arms control")
    haystack = f"{title} {chapter} {document_text}".lower()
    for theme, needles in THEME_RULES:
        if any(needle in haystack for needle in needles) and theme not in themes:
            themes.append(theme)
    return themes[:6]


def download(volume_id: str, cache_dir: Path, refresh: bool) -> Path:
    cache_dir.mkdir(parents=True, exist_ok=True)
    path = cache_dir / f"{volume_id}.xml"
    if path.exists() and not refresh:
        return path
    request = urllib.request.Request(
        f"{RAW_ROOT}/{volume_id}.xml",
        headers={"User-Agent": "nuclear-arms-competition-frus-index/1.0"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        path.write_bytes(response.read())
    return path


def document_rows(root: ET.Element, volume: dict[str, object], manifest_document_ids: set[str]) -> list[list[object]]:
    rows: list[list[object]] = []
    content_date = root.find('.//t:date[@type="content-date"]', NS)
    fallback = safe_date(content_date.get("notBefore", "") if content_date is not None else "", "1945-01-01")

    def walk(node: ET.Element, context_heading: str = "", context_divisions: tuple[str, ...] = ()) -> None:
        node_type = node.get("type", "")
        heading = context_heading
        divisions = context_divisions
        node_id = node.get(f"{XML}id", "")
        if node.tag == f"{TEI}div" and node_id:
            divisions = (*context_divisions, node_id)
        if node_type in {"compilation", "chapter"}:
            own_heading = text_without_notes(node.find("t:head", NS))
            if own_heading:
                heading = own_heading
        if node_type == "document":
            document_id = "appendix" if node_id == "appA" and "appendix" in divisions else node_id
            selection = str(volume.get("selection", "complete"))
            if selection == "manifest" and document_id not in manifest_document_ids:
                return
            if selection == "exclude" and document_id in set(volume.get("excludeDocumentIds", [])):
                return
            if selection == "chapters" and not set(volume.get("includeDivisionIds", [])).intersection(divisions):
                return
            document_number = node.get("n") or re.sub(r"^d", "", document_id)
            title = text_without_notes(node.find("t:head", NS))
            title = normalize(re.sub(rf"^{re.escape(str(document_number))}\.\s*", "", title))
            title = normalize(re.sub(r"^[A-Z]\.\s+", "", title))
            date, date_display = date_parts(node, fallback)
            document_text = text_without_notes(node)
            rows.append([
                volume["id"],
                document_id,
                str(document_number),
                date,
                date_display,
                title or f"Document {document_number}",
                heading,
                era_for(date),
                administration_for(date),
                themes_for(str(volume["id"]), str(volume["collection"]), title, heading, document_text),
            ])
            return
        for child in node:
            if child.tag in {f"{TEI}front", f"{TEI}body", f"{TEI}back", f"{TEI}div"}:
                walk(child, heading, divisions)

    text_root = root.find("t:text", NS)
    if text_root is not None:
        walk(text_root)
    return rows


def js(value: object, *, pretty: bool = False) -> str:
    return json.dumps(value, ensure_ascii=False, indent=2 if pretty else None, separators=None if pretty else (",", ":"))


def build(cache_dir: Path, output: Path, refresh: bool, relevance_scope: Path) -> tuple[int, int]:
    scope = json.loads(relevance_scope.read_text(encoding="utf-8"))
    scope_by_volume = {item["volumeId"]: item for item in scope.get("volumes", [])}
    volume_metadata: list[dict[str, object]] = []
    rows: list[list[object]] = []
    for config in VOLUMES:
        path = download(str(config["id"]), cache_dir, refresh)
        root = ET.parse(path).getroot()
        complete_title = first_title(root, "complete")
        volume_title = first_title(root, "volume")
        selection = str(config.get("selection", "complete"))
        audit = scope_by_volume.get(config["id"], {})
        coverage = {
            "complete": "complete published volume",
            "manifest": "document-level relevance audit",
            "exclude": "document-level relevance audit",
            "chapters": "nuclear-relevant chapters",
        }[selection]
        volume = {
            "id": config["id"],
            "collection": config["collection"],
            "selection": selection,
            "completeTitle": complete_title,
            "volumeTitle": volume_title,
            "coverage": coverage,
            "officialUrl": f"{HISTORY_ROOT}/{config['id']}",
            "sourceTeiUrl": f"{RAW_ROOT}/{config['id']}.xml",
            "auditNote": audit.get("auditNote") or config.get("auditNote", "Every numbered document in this dedicated volume is included."),
        }
        manifest_document_ids = set(audit.get("documentIds", []))
        volume_rows = document_rows(root, config, manifest_document_ids)
        source_count = len(root.findall('.//t:div[@type="document"]', NS))
        if selection == "manifest" and len(volume_rows) != int(audit.get("includedCount", -1)):
            raise ValueError(f"{config['id']} manifest expected {audit.get('includedCount')} documents, found {len(volume_rows)}")
        volume["sourceDocumentCount"] = source_count
        volume["documentCount"] = len(volume_rows)
        volume["excludedDocumentCount"] = source_count - len(volume_rows)
        if len(volume_rows) == source_count:
            volume["coverage"] = "complete published volume"
        volume_metadata.append(volume)
        rows.extend(volume_rows)

    meta = {
        "snapshotDate": SNAPSHOT_DATE,
        "sourceRepository": "https://github.com/HistoryAtState/frus",
        "sourceCommit": SOURCE_COMMIT,
        "documentCount": len(rows),
        "volumeCount": len(volume_metadata),
        "reviewedDocumentCount": sum(int(volume["sourceDocumentCount"]) for volume in volume_metadata),
        "auditDate": scope.get("auditDate", SNAPSHOT_DATE),
        "coverageRule": "Dedicated nuclear arms-control volumes are indexed complete except one audited incidental SALT I item; mixed National Security Policy volumes use a document-level relevance audit; chemical/biological-only and conventional-arms-only chapters are excluded.",
    }
    unavailable = [
        {**item, "officialUrl": f"{HISTORY_ROOT}/{item['id']}"}
        for item in UNAVAILABLE_VOLUMES
    ]
    lines = [
        "// Generated by scripts/build-frus-volume-index.py from the official HistoryAtState/frus TEI repository.",
        "// Do not hand-edit. Rebuild with: npm run build:frus-index",
        "window.NUCLEAR_ARMS_FRUS_VOLUME_INDEX = (() => {",
        f"  const meta = {js(meta, pretty=True)};",
        f"  const volumes = {js(volume_metadata, pretty=True)};",
        f"  const unavailableVolumes = {js(unavailable, pretty=True)};",
        "  const rows = [",
    ]
    lines.extend(f"    {js(row)}," for row in rows)
    lines.extend(
        [
            "  ];",
            "  const volumeById = new Map(volumes.map((volume) => [volume.id, volume]));",
            "  const documents = rows.map(([volumeId, documentId, documentNumber, date, dateDisplay, title, chapter, eraId, administration, themes]) => {",
            "    const volume = volumeById.get(volumeId);",
            "    return {",
            "      id: `frus-index-${volumeId}-${documentId}`,",
            "      date, dateDisplay, year: Number(date.slice(0, 4)), title, shortTitle: title, chapter, eraId, administration, themes,",
            "      publisher: \"Foreign Relations of the United States\",",
            "      series: volume.completeTitle,",
            "      citation: `${volume.volumeTitle}, Document ${documentNumber}` ,",
            "      summary: chapter ? `Official FRUS document indexed under “${chapter}.”` : `Official FRUS document in ${volume.volumeTitle}.`,",
            "      url: `https://history.state.gov/historicaldocuments/${volumeId}/${documentId}` ,",
            "      volumeId, documentId, documentNumber, collection: volume.collection, coverage: volume.coverage,",
            "      editorialStatus: \"official-volume-index\", sourceCommit: meta.sourceCommit",
            "    };",
            "  });",
            "  return { meta, volumes, unavailableVolumes, documents };",
            "})();",
            "",
        ]
    )
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text("\n".join(lines), encoding="utf-8")
    return len(volume_metadata), len(rows)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--cache-dir", type=Path, default=Path(".cache/frus-tei"))
    parser.add_argument("--output", type=Path, default=Path("data/frus-volume-index.js"))
    parser.add_argument("--scope", type=Path, default=Path("data/frus-relevance-scope.json"))
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    try:
        volumes, documents = build(args.cache_dir, args.output, args.refresh, args.scope)
    except Exception as error:  # pragma: no cover - command-line diagnostic
        print(f"FRUS index build failed: {error}", file=sys.stderr)
        return 1
    print(f"Built {documents:,} official FRUS document entries from {volumes} published volumes.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
