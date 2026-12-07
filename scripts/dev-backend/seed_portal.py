#!/usr/bin/env python3
"""
Extra dev fixtures for exercising the PATIENT PORTAL against the real backend. Throwaway data, local database only.

WHAT IS REAL AND WHAT IS NOT (stated plainly, and repeated in docs/PATIENT_PORTAL_TESTING.md):
  * Orders, placement, cancellation, sample accession and QC are created through the REAL HTTP API with real staff sessions.
  * "Released" reports are NOT created through the API: releasing needs the S3 artefact store and a two-person approval flow that
    this dev backend does not have. Their rows (sequencing run, vcf, interpretation, report, release event, amendment, retraction) are
    INSERTED BY SQL as the database owner, with the same column values the backend's own writers produce. The portal READ path under
    test -- every /portal/me* route, its joins, its withdrawal rules, its tenant binding -- is the real, unmodified backend code.
  * The run document is an empty stub: nothing clinical is invented, and the portal never reads it.

Needs: the dev backend running and seeded (seed.py), and live staff sessions from `npm run test:integration` (it caches them in
tests/integration/.session-cache.json; that file is git-ignored). Idempotent: state in $DEV_ROOT/seed_portal.json.
"""
import hashlib, http.client, json, os, sys, uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
import psycopg

DEV = Path(os.environ.get("DEV_ROOT", "/home/user/geper-dev")); ROOT = Path(__file__).resolve().parents[2]
STATE = DEV / "seed_portal.json"; SEED = json.loads((DEV / "seed.json").read_text())
API = ("127.0.0.1", int(os.environ.get("API_PORT", "8000")))
if STATE.exists(): print("already seeded:", STATE); sys.exit(0)
cache = json.loads((ROOT / "tests/integration/.session-cache.json").read_text())

def call(who, method, path, body=None, expect=None):
    c = http.client.HTTPConnection(*API, timeout=60)
    c.request(method, path, json.dumps(body) if body is not None else None, {"Content-Type": "application/json", "Cookie": cache[who]})
    r = c.getresponse(); raw = r.read(); c.close()
    data = json.loads(raw) if raw else None
    if expect and r.status not in expect: sys.exit(f"FAILED {method} {path} -> {r.status} {data}")
    return data

A, B = SEED["data"]["A"], SEED["data"]["B"]
asha = A["patients"]["Asha Verma"]; test_a = A["tests"][0]; consent_a = A["consents"][0]
def order(place=True):
    o = call("ordererA", "POST", "/clinic/orders", {"patient_id": asha, "test_id": test_a, "consent_id": consent_a, "required_scope": "testing", "priority": "routine"}, (200, 201))["order_id"]
    if place: call("ordererA", "POST", f"/clinic/orders/{o}/placement", expect=(200, 204))
    return o
def sample(o, qc):
    s = call("labA", "POST", f"/lab/orders/{o}/samples", {"sample_type": "saliva", "condition_on_receipt": "acceptable"}, (200, 201))["sample_id"]
    call("labA", "POST", f"/lab/samples/{s}/qc", {"qc_status": qc, **({"qc_reason": "Insufficient DNA yield (dev fixture)"} if qc == "failed" else {})}, (200, 204)); return s

o_qcfail = order();             s_qcfail = sample(o_qcfail, "failed")
o_cancel = order(place=False);  call("ordererA", "POST", f"/clinic/orders/{o_cancel}/cancellation", expect=(200, 204))
o_wip = order();                s_wip = sample(o_wip, "passed")                      # analysis / review / report not yet
o_ret = order();                s_ret = sample(o_ret, "passed")                      # report released then withdrawn
o1, s1 = A["orders"]["placed (Asha, BRCA)"], A["samples"][0]                          # original + amendment

users = {a["email"]: a["user_id"] for a in SEED["accounts"]}
interp, approver = users["interpreter@org-a.geper.test"], users["approver@org-a.geper.test"]
now = datetime.now(timezone.utc); H = lambda s: hashlib.sha256(s.encode()).hexdigest()
out = {"asha_orders": {"amended": o1, "qc_failed": o_qcfail, "cancelled": o_cancel, "in_progress": o_wip, "withdrawn": o_ret}}

with psycopg.connect((DEV / "secrets/clinical_bootstrap_dsn").read_text().strip()) as c:
    def chain(org, sample_id, creator, key):
        run = c.execute("INSERT INTO sequencing_runs (org_id, sample_id, created_at, created_by) VALUES (%s,%s,%s,%s) RETURNING id", (org, sample_id, now - timedelta(days=40), creator)).fetchone()[0]
        vcf = c.execute("INSERT INTO vcfs (org_id, sequencing_run_id, vcf_path, content_hash, created_at, created_by) VALUES (%s,%s,%s,%s,%s,%s) RETURNING id", (org, run, f"dev-fixture/{key}.vcf", H("vcf" + key), now - timedelta(days=40), creator)).fetchone()[0]
        return c.execute("INSERT INTO interpretations (org_id, vcf_id, run_document, submission_key, created_at, created_by) VALUES (%s,%s,%s,%s,%s,%s) RETURNING id", (org, vcf, json.dumps({"variants": [], "run_complete": True}), "devfx-" + key, now - timedelta(days=40), creator)).fetchone()[0]
    def report(org, interpretation, creator, appr, released_days_ago, key):
        t = now - timedelta(days=released_days_ago)
        rid = c.execute("INSERT INTO reports (org_id, interpretation_id, created_at, created_by, state, approver_id, approved_at, content_hash) VALUES (%s,%s,%s,%s,'released',%s,%s,%s) RETURNING id", (org, interpretation, t - timedelta(days=1), creator, appr, t - timedelta(hours=2), H("rep" + key))).fetchone()[0]
        c.execute("INSERT INTO release_events (org_id, report_id, consumer, released_at, released_by, content_hash) VALUES (%s,%s,'patient_portal',%s,%s,%s)", (org, rid, t, appr, H("rep" + key))); return rid
    org_a, org_b = SEED["orgs"]["A"]["org_id"], SEED["orgs"]["B"]["org_id"]
    i1 = chain(org_a, s1, interp, "a1"); r1 = report(org_a, i1, interp, approver, 21, "r1"); r2 = report(org_a, i1, interp, approver, 7, "r2")
    c.execute("INSERT INTO amendments (org_id, original_report_id, amendment_report_id, reason, created_at, created_by) VALUES (%s,%s,%s,%s,%s,%s)", (org_a, r1, r2, "dev fixture amendment", now - timedelta(days=8), interp))
    i3 = chain(org_a, s_ret, interp, "a3"); r3 = report(org_a, i3, interp, approver, 35, "r3")
    c.execute("INSERT INTO report_retractions (org_id, report_id, retracted_at, retracted_by, reason, retracted_from_state) VALUES (%s,%s,%s,%s,%s,'released')", (org_a, r3, now - timedelta(days=30), approver, "dev fixture retraction (internal reason, must never reach the patient)"))
    # Organisation B: one released report for Meera, so cross-patient / cross-organisation denial is tested against REAL report ids.
    bo = B["orders"]["placed"]; bu = next(a["user_id"] for a in SEED["accounts"] if a["email"] == "orderer@org-b.geper.test")
    bs = c.execute("INSERT INTO samples (order_id, org_id, type, collected_at, collected_by, received_at, received_by, qc_status, qc_recorded_by, qc_recorded_at) VALUES (%s,%s,'blood',%s,%s,%s,%s,'passed',%s,%s) RETURNING sample_id", (bo, org_b, now - timedelta(days=20), bu, now - timedelta(days=19), bu, bu, now - timedelta(days=18))).fetchone()[0]
    ib = chain(org_b, bs, bu, "b1"); rb = report(org_b, ib, bu, bu, 10, "rb")
    out["reports"] = {"A_original_superseded": r1, "A_amendment": r2, "A_withdrawn": r3, "B_meera": rb}
    c.commit()
STATE.write_text(json.dumps(out, indent=2, default=str)); print(json.dumps(out, indent=2, default=str))
