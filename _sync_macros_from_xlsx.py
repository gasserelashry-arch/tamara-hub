# -*- coding: utf-8 -*-
"""
Sync Tamara Macro Library from Macros.xlsx (Downloads master sheet).

Safe merge rules:
- Keep every existing hub macro
- Update EN/AR body + issueType from sheet when name matches (do not wipe topic)
- Add new sheet macros with best-effort topic mapping
- Never invent issue types: use sheet Issue type as-is (:: -> >)
"""
from __future__ import annotations

import json
import os
import re
import time
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STORE = ROOT / "hub_store.json"
DEFAULT_XLSX = Path(r"C:\Users\gasser.elashry\Downloads\Macros .xlsx")
XLSX = Path(os.environ.get("MACROS_XLSX_PATH", str(DEFAULT_XLSX)))

ISSUE_ID_VERIFICATION = "Account > N/A > ID verification"
ISSUE_FRAUD_ADS = "Other > Fraudulent / Misleading Ads > Fraud Ads"
TOPIC_FRAUD_ADS = "Topic 08: Fraudulent / Misleading Ads"
TOPIC_REVOKE = "Topic 39: Revoke ID Verification"
TOPIC_FEEDBACK = "Topic NEW: Feedback about Tamara"
TOPIC_ABOUT = "Topic NEW: About Tamara (General) — App Issues"
TOPIC_GENERAL = "General / Call Handling & Wrap-Up"
TOPIC_PIF = "Topic 17: Can't see split payment options (only PIF)"
TOPIC_DUE = "Topic 01: Due Date Preference"
TOPIC_PAYMENT = "Topic 30: Payment Methods"
TOPIC_UNABLE = "Topic 11: Postpone Payment + Unable to Pay Pending Dues"
TOPIC_DISPUTE = "Topic 42: Dispute & Claims Handling"
TOPIC_PREAPPROVED = "Topic 58: Pre-Approved Amount"
TOPIC_SMART = "Topic 36: Smart Membership"
TOPIC_MANAGER = "Topic 46: Manager Escalation Policy"
TOPIC_MERCHANT_FRAUD = "Topic 10: Merchant Fraud"

# High-confidence sheet issue -> topic (issue text itself stays from sheet unless override below)
ISSUE_TOPIC = {
    "Order::Placing an Order::Declined order": "Topic 22: Declined Order",
    "Order::Placing an Order::Maximum/minimum purchase limit": "Topic 26: Maximum / Minimum Purchase Limit",
    "Order::Placing an Order::Maximum / minimum purchase limit": "Topic 26: Maximum / Minimum Purchase Limit",
    "Refunds and Cancellations::How to return or cancel an order or item": "Topic 35: Refunds and Cancellations",
    "Payment::Autocharge::Other": "Topic 29: Autocharge",
    "Payment::Customer Processing Fees": "Topic 49: Processing Fees (CPF)",
    "Payment::Postpone payment": "Topic 11: Postpone Payment + Unable to Pay Pending Dues",
    "Payment::Unrecognized charge::Suspected fraud": "Topic 31: Unrecognized Charge",
    "Payment::Unrecognized charge::Explained to customer (no issue)": "Topic 31: Unrecognized Charge",
    "Account::Update Account::Change phone number": "Topic 04: Change Phone Number (SOP & CS Panel)",
    "Account::Update Account::Change Email": "Topic 03: Change Email",
    "Account::Update Account::Delete account": "Topic 05: Delete Account",
    "Account::Update Account::Reactivate account": "Topic 06: Reactivate Account",
    "Account::Passcode": "Topic NEW: Account Passcode",
    "Account::Account Security::National ID Fraud": "Topic 13: National ID Fraud",
    "Legal and Government::Shariah compliance": "Topic 12: Shariah Compliance",
    "Other::Vulnerable Customer::Deceased Customer Case": "Topic 53: Deceased Customer",
    "Other::Vulnerable Customer::Customer with total physical disability": "Topic 28: Vulnerable Customer",
    "Other::Related to Collection agency": "Topic 45: Collection Process",
    "Other::Contact from merchant": "Topic 07: Contact from Merchant",
    "Other::Fraudulent / Misleading Ads": TOPIC_FRAUD_ADS,
    "Other::Fraudulent / Misleading Ads::Fraud Ads": TOPIC_FRAUD_ADS,
    "Payment::High Downpayment": TOPIC_PREAPPROVED,
}


def norm_name(s: str) -> str:
    s = (s or "").strip().lower().replace("—", "-").replace("–", "-")
    return re.sub(r"\s+", " ", s)


def issue_to_hub(issue: str) -> str:
    return " > ".join(p.strip() for p in (issue or "").split("::") if p.strip())


def next_id(macros):
    n = 0
    for m in macros:
        mm = re.match(r"MAC_(\d+)$", str(m.get("id") or ""), re.I)
        if mm:
            n = max(n, int(mm.group(1)))
    return f"MAC_{n + 1:03d}"


def load_sheet(path: Path):
    import openpyxl

    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb[wb.sheetnames[0]]
    by_title = {}
    for row in ws.iter_rows(min_row=2, values_only=True):
        if not any(row[:6] if row else []):
            continue
        title_zd, title, lob, issue, ar, en = row[0], row[1], row[2], row[3], row[4], row[5]
        title = (title or "").strip()
        if not title:
            continue
        e = by_title.setdefault(
            title,
            {"title": title, "lobs": set(), "issues": [], "issues_set": set(), "ar": "", "en": ""},
        )
        if lob:
            e["lobs"].add(str(lob).strip())
        iss = (issue or "").strip()
        if iss and iss not in e["issues_set"]:
            e["issues_set"].add(iss)
            e["issues"].append(iss)

        def ok(x):
            return bool(x) and str(x).strip().upper() not in ("N/A", "NA", "NONE", "")

        zd = str(title_zd or "")
        if "[AR]" in zd.upper() and ok(ar):
            e["ar"] = str(ar).strip()
        if "[EN]" in zd.upper() and ok(en):
            e["en"] = str(en).strip()
        if ok(ar) and not e["ar"]:
            e["ar"] = str(ar).strip()
        if ok(en) and not e["en"]:
            e["en"] = str(en).strip()
    return by_title


def apply_issue_overrides(title: str, sheet_issues: list[str]) -> tuple[str, list[str]]:
    """User-confirmed overrides for specific families. Returns (primary, all)."""
    tl = title.lower()
    paths = [issue_to_hub(i) for i in sheet_issues]

    # 5) ID verification family -> Account > N/A > ID verification
    if any(
        i.lower().replace(" ", "") in ("account::idverification", "account>idverification", "account>n/a>idverification")
        or i == "Account::ID verification"
        or "ID verification" in issue_to_hub(i)
        for i in sheet_issues
    ) or any(k in tl for k in ("id verification", "ocr capture", "id is unmatching")):
        return ISSUE_ID_VERIFICATION, [ISSUE_ID_VERIFICATION]

    # 6) Privacy / security / WhatsApp advisory family -> Fraud Ads (user confirm)
    if any(
        "Data Security & Privacy" in i or "Data Security" in i
        for i in sheet_issues
    ) or any(k in tl for k in ("privacy escalation", "security & verification", "tamara whatsapp", "security & privacy")):
        # Keep app-review security under fraud ads issue as user directed for group 6
        return ISSUE_FRAUD_ADS, [ISSUE_FRAUD_ADS]

    if not paths:
        return "", []
    return paths[0], paths


def resolve_topic(title: str, sheet_issues: list[str], en: str, ar: str, existing_topic: str | None) -> str:
    if existing_topic:
        return existing_topic
    tl = title.lower()
    if tl == "can i change the payment plan?":
        return TOPIC_DUE
    if any(i.startswith("Other::Feedback::") for i in sheet_issues) or tl.startswith("app review") or tl.startswith("positive comment") or tl.startswith("negative comments"):
        if "smart" in tl and "membership" in tl:
            return TOPIC_SMART
        return TOPIC_FEEDBACK
    if "revok" in tl and "id" in tl:
        return TOPIC_REVOKE
    if any("ID verification" in i for i in sheet_issues):
        return TOPIC_GENERAL if "revok" not in tl else TOPIC_REVOKE
    if any("Data Security" in i for i in sheet_issues) or any(k in tl for k in ("privacy", "whatsapp number", "security & verification")):
        return TOPIC_FRAUD_ADS
    if any(i == "Other::Fraudulent / Misleading Ads" or i.startswith("Other::Fraudulent") for i in sheet_issues):
        return TOPIC_FRAUD_ADS
    if any(i == "Other::About Tamara (General)" for i in sheet_issues):
        return TOPIC_ABOUT
    if any(i == "Payment::Other" for i in sheet_issues) or "pif" in tl or "pay in full" in tl:
        if "pif" in tl or "pay in full" in f"{tl} {en} {ar}".lower():
            return TOPIC_PIF
        if "how can i pay" in tl:
            blob = f"{en} {ar}".lower()
            if "unable" in blob or "pending dues" in blob:
                return TOPIC_UNABLE
            return TOPIC_PAYMENT
        return TOPIC_PAYMENT
    if any(i == "Payment::High Downpayment" for i in sheet_issues):
        return TOPIC_PREAPPROVED
    if "de-escalation" in tl:
        return TOPIC_MANAGER
    if any("fraud" in i.lower() and "merchant" in i.lower() for i in sheet_issues) or "fraudulent merchant" in tl:
        return TOPIC_MERCHANT_FRAUD
    for iss in sheet_issues:
        if iss in ISSUE_TOPIC:
            return ISSUE_TOPIC[iss]
        if iss.startswith("Refunds and Cancellations::"):
            return "Topic 35: Refunds and Cancellations"
        if iss.startswith("Smart Membership::"):
            return TOPIC_SMART
        if iss.startswith("Order::Dispute::"):
            return TOPIC_DISPUTE
        if iss.startswith("Promotions & Cashback::"):
            return "Topic 34: Promotions & Cashback"
    if not sheet_issues:
        if any(k in tl for k in ("dispute", "claim", "buyer protection")):
            return TOPIC_DISPUTE
        return TOPIC_GENERAL
    # Merchant-only
    return TOPIC_GENERAL


def map_lob(lobs: set[str]) -> str:
    if lobs == {"Merchant"}:
        return "Partner Care"
    return "Customer Care"


def sync(xlsx_path: Path | None = None) -> dict:
    path = Path(xlsx_path) if xlsx_path else XLSX
    if not path.exists():
        return {"ok": False, "error": f"Macros sheet not found: {path}"}

    store = json.loads(STORE.read_text(encoding="utf-8"))
    macros = list(store.get("masterMacros") or [])
    by_norm = defaultdict(list)
    for m in macros:
        by_norm[norm_name(m.get("name"))].append(m)

    sheet = load_sheet(path)
    updated = 0
    added = 0
    issue_fixed = 0

    # Ensure official taxonomy contains user-confirmed paths
    oit = store.setdefault("cmsData", {}).setdefault("officialIssueTypes", [])
    for path_issue in (ISSUE_ID_VERIFICATION, ISSUE_FRAUD_ADS):
        if path_issue not in oit:
            oit.append(path_issue)
            oit.sort()

    # Rename feedback topic if needed
    for t in store["cmsData"].get("topics") or []:
        if t.get("id") == "feedback_jailbroken" and t.get("name") != "Feedback about Tamara":
            t["name"] = "Feedback about Tamara"

    for title, e in sheet.items():
        issues = list(e.get("issues") or [])
        primary, all_issues = apply_issue_overrides(title, issues)
        hits = by_norm.get(norm_name(title), [])

        if hits:
            for m in hits:
                changed = False
                if e.get("en") and e["en"] != (m.get("en") or ""):
                    m["en"] = e["en"]
                    changed = True
                if e.get("ar") and e["ar"] != (m.get("ar") or ""):
                    m["ar"] = e["ar"]
                    changed = True
                if primary and m.get("issueType") != primary:
                    m["issueType"] = primary
                    m["issueTypes"] = all_issues
                    changed = True
                    issue_fixed += 1
                elif all_issues and not m.get("issueType"):
                    m["issueType"] = primary
                    m["issueTypes"] = all_issues
                    changed = True
                # Topic corrections for ID / Fraud Ads families only when missing or wrong family
                tl = title.lower()
                if primary == ISSUE_ID_VERIFICATION:
                    if "revok" in tl:
                        if m.get("topic") != TOPIC_REVOKE:
                            m["topic"] = TOPIC_REVOKE
                            changed = True
                if primary == ISSUE_FRAUD_ADS:
                    if m.get("topic") != TOPIC_FRAUD_ADS and not str(m.get("topic") or "").startswith("Topic 48"):
                        # don't steal Payment Link macros if somehow matched
                        if "payment link" not in tl:
                            m["topic"] = TOPIC_FRAUD_ADS
                            changed = True
                if changed:
                    m["_synced_from"] = "Macros.xlsx"
                    updated += 1
            continue

        # New macro
        if not (e.get("en") or e.get("ar")):
            continue
        topic = resolve_topic(title, issues, e.get("en") or "", e.get("ar") or "", None)
        if primary == ISSUE_FRAUD_ADS:
            topic = TOPIC_FRAUD_ADS
        if primary == ISSUE_ID_VERIFICATION and "revok" in title.lower():
            topic = TOPIC_REVOKE
        new_m = {
            "id": next_id(macros),
            "name": title,
            "topic": topic,
            "lob": map_lob(set(e.get("lobs") or [])),
            "channel": "Email;Phone;Messaging",
            "en": e.get("en") or "",
            "ar": e.get("ar") or "",
            "_source": "Macros.xlsx",
            "_synced_from": "Macros.xlsx",
        }
        if primary:
            new_m["issueType"] = primary
            new_m["issueTypes"] = all_issues
        macros.append(new_m)
        by_norm[norm_name(title)].append(new_m)
        added += 1

    # Explicit pass: force the 5/6 user corrections even if sheet issue text differs
    for m in macros:
        name = m.get("name") or ""
        tl = name.lower()
        if name in {
            "App review - ID Verification",
            "ID is unmatching with the mobile number",
            "ID Verification Revoked",
            "Improving OCR Capture Quality - UAE",
            "UAE & KW ID Verification",
        } or (m.get("issueType") or "") in {"Account > ID verification", "Account > N/A > ID verification"}:
            if m.get("issueType") != ISSUE_ID_VERIFICATION:
                m["issueType"] = ISSUE_ID_VERIFICATION
                m["issueTypes"] = [ISSUE_ID_VERIFICATION]
                issue_fixed += 1
            if "revok" in tl:
                m["topic"] = TOPIC_REVOKE
            elif tl.startswith("app review"):
                m["topic"] = TOPIC_FEEDBACK
            elif m.get("topic") not in {TOPIC_REVOKE, TOPIC_FEEDBACK}:
                m["topic"] = TOPIC_GENERAL

        if name in {
            "App review - Security & Privacy",
            "Can't edit names and gender",
            "Privacy Escalation",
            "Security & Verification",
            "Tamara WhatsApp number",
        }:
            if m.get("issueType") != ISSUE_FRAUD_ADS:
                m["issueType"] = ISSUE_FRAUD_ADS
                m["issueTypes"] = [ISSUE_FRAUD_ADS]
                issue_fixed += 1
            m["topic"] = TOPIC_FEEDBACK if tl.startswith("app review") else TOPIC_FRAUD_ADS

    store["masterMacros"] = macros
    store["revision"] = str(int(time.time() * 1000))
    STORE.write_text(json.dumps(store, ensure_ascii=False, indent=2), encoding="utf-8")
    return {
        "ok": True,
        "path": str(path),
        "sheet_titles": len(sheet),
        "macros_total": len(macros),
        "updated": updated,
        "added": added,
        "issue_fixed": issue_fixed,
        "revision": store["revision"],
    }


if __name__ == "__main__":
    result = sync()
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if not result.get("ok"):
        raise SystemExit(1)
