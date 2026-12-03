import json
import re
from pathlib import Path

root = Path(__file__).resolve().parent
store_path = root / "hub_store.json"
html_path = root / "index.html"
pending_path = root / "macros_pending.json"


def _ts(m):
    try:
        return int(m.get("_updatedAt") or 0)
    except (TypeError, ValueError):
        return 0


def merge_macros(base, incoming):
    """Merge macros by id then name; newer _updatedAt / _toolSaved wins."""
    by_id = {}
    by_name = {}

    def ingest(lst):
        for m in lst or []:
            if not isinstance(m, dict):
                continue
            if not m.get("id") and not m.get("name"):
                continue
            prev = None
            if m.get("id") and m["id"] in by_id:
                prev = by_id[m["id"]]
            elif m.get("name") and m["name"] in by_name:
                prev = by_name[m["name"]]
            if not prev:
                merged = dict(m)
            else:
                prefer_new = _ts(m) > _ts(prev) or (
                    _ts(m) == _ts(prev) and m.get("_toolSaved") and not prev.get("_toolSaved")
                )
                a, b = (prev, m) if prefer_new else (m, prev)
                merged = {
                    "id": b.get("id") or a.get("id"),
                    "name": b.get("name") or a.get("name"),
                    "topic": b.get("topic") or a.get("topic"),
                    "lob": b.get("lob") or a.get("lob"),
                    "channel": b.get("channel") or a.get("channel"),
                    "en": b.get("en") if str(b.get("en") or "").strip() else (a.get("en") or ""),
                    "ar": b.get("ar") if str(b.get("ar") or "").strip() else (a.get("ar") or ""),
                    "issueType": b.get("issueType") or a.get("issueType") or "",
                }
                if b.get("issueTypes") or a.get("issueTypes"):
                    merged["issueTypes"] = b.get("issueTypes") or a.get("issueTypes")
                if prefer_new or a.get("_updatedAt") or b.get("_updatedAt"):
                    merged["_updatedAt"] = max(_ts(a), _ts(b)) or None
                if a.get("_toolSaved") or b.get("_toolSaved"):
                    merged["_toolSaved"] = True
                # drop nullish helper keys
                if not merged.get("_updatedAt"):
                    merged.pop("_updatedAt", None)
            if merged.get("id"):
                by_id[merged["id"]] = merged
            if merged.get("name"):
                by_name[merged["name"]] = merged

    ingest(base)
    ingest(incoming)
    seen = set()
    out = []
    for m in list(by_id.values()) + list(by_name.values()):
        key = m.get("id") or m.get("name")
        if key in seen:
            continue
        seen.add(key)
        out.append(m)
    return out


def load_pending_macros():
    if not pending_path.is_file():
        return []
    try:
        raw = json.loads(pending_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        print("WARN: macros_pending.json unreadable — skipped")
        return []
    if isinstance(raw, list):
        return raw
    if isinstance(raw, dict):
        return raw.get("masterMacros") or raw.get("macros") or []
    return []


if not store_path.exists():
    print("no hub_store.json — keeping existing embed")
    raise SystemExit(0)

store = json.loads(store_path.read_text(encoding="utf-8"))
pending = load_pending_macros()
if pending:
    before = len(store.get("masterMacros") or [])
    store["masterMacros"] = merge_macros(store.get("masterMacros") or [], pending)
    after = len(store["masterMacros"])
    store_path.write_text(json.dumps(store, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    # Consume pending so it is not re-merged forever
    consumed = pending_path.with_name("macros_pending.consumed.json")
    try:
        pending_path.replace(consumed)
    except OSError:
        pass
    print(f"merged macros_pending.json into hub_store ({before} -> {after})")

html = html_path.read_text(encoding="utf-8")
mac = json.dumps(store.get("masterMacros") or [], ensure_ascii=False, separators=(",", ":"))
db = json.dumps(store.get("cmsData") or {}, ensure_ascii=False, indent=2)
html2, n1 = re.subn(
    r'(<script id="tamara-macros-data" type="application\/json">\s*)([\s\S]*?)(\s*<\/script>)',
    lambda m: m.group(1) + mac + m.group(3),
    html,
    count=1,
)
html3, n2 = re.subn(
    r'(<script id="tamara-db-data" type="application\/json">\s*)([\s\S]*?)(\s*<\/script>)',
    lambda m: m.group(1) + db + m.group(3),
    html2,
    count=1,
)
html_path.write_text(html3, encoding="utf-8")
print("embedded macros", n1, "db", n2, "count", len(store.get("masterMacros") or []))
