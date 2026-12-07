"""
SYNTHETIC development data for the patient portal. Nothing here is, or is derived from, a real person.

DEVELOPMENT ONLY. It refuses to run unless GEPER_DEV_SEED=disposable, the database host is the dev stack's own `db`,
and the database is empty. It never drops or truncates anything.

To build released reports it uses the backend's OWN test helpers, and so switches off, IN THIS SEED PROCESS ONLY, the
same production gates the backend's test suite switches off: staff second factor, password policy and the signed-final-
document release gate. The API server started afterwards runs with every production default.

Prints a JSON description of what it made (ids used by the integration, security and browser tests) to stdout.
"""

import datetime as dt
import hashlib
import json
import os
import pathlib
import sys
import tempfile
import uuid

import psycopg

DSN = os.environ.get("SEED_DSN", "")
if os.environ.get("GEPER_DEV_SEED") != "disposable" or "@db:" not in DSN:
    sys.exit("seed.py runs only inside the disposable dev stack (see stack.sh).")

# Development-only passwords for synthetic accounts.
PASSWORD = "synthetic-portal-passphrase-41"
TEMPORARY_PASSWORD = "temporary-synthetic-passphrase-52"

import clinical.data_access as data_access  # noqa: E402
import clinical.password_policy as password_policy  # noqa: E402
from clinical.bootstrap import apply_schema, ensure_roles  # noqa: E402
from clinical.tests import test_w136_trends_retraction as helpers  # noqa: E402

data_access._STAFF_MFA_MANDATORY = False
data_access.DataAccess._ENFORCE_FINAL_ARTIFACT_GATE = False
password_policy.PASSWORD_POLICY_ENFORCED = False


def main():
    role_password = os.environ["SEED_ROLE_PASSWORD"]
    conn = psycopg.connect(DSN, autocommit=False, connect_timeout=10)
    with conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")
        if cur.fetchone()[0]:
            sys.exit("seed.py: the database is not empty; refusing to touch it.")
    ensure_roles(
        conn,
        app_password=role_password,
        retention_password=role_password,
        bound_passwords={r: role_password for r in ("clinical_web", "clinical_auth", "clinical_worker")},
    )
    apply_schema(conn)
    conn.commit()
    dao = data_access.DataAccess(conn)

    handle, path = tempfile.mkstemp(suffix=".vcf")
    os.close(handle)
    pathlib.Path(path).write_text(helpers.VCF_TEXT, encoding="utf-8")
    vcf = (path, hashlib.sha256(pathlib.Path(path).read_bytes()).hexdigest())

    def catalogue(org_id, name):
        test_id = uuid.uuid4()
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO tests (test_id, org_id, name, assembly, status, created_at) VALUES (%s,%s,%s,%s,%s,%s)",
                (test_id, org_id, name, "GRCh38", "active", dt.datetime.now(dt.timezone.utc)),
            )
        conn.commit()
        return test_id

    orgs = {}
    for tag, name, phone, email in (
        ("north", "Synthetic North Hospital", "+00 000 000 100", "records@north.example.test"),
        ("south", "Synthetic South Hospital", None, None),
    ):
        org_id = dao.create_organisation(name)
        staff = helpers._staff(dao, conn, org_id, f"staff@{tag}.example.test")
        with conn.cursor() as cur:
            cur.execute("UPDATE organisations SET phone = %s, general_email = %s WHERE org_id = %s", (phone, email, org_id))
        conn.commit()
        orgs[tag] = {"org_id": org_id, "staff": staff, "name": name}

    def person(tag, name, email, password=PASSWORD, sex="F"):
        org = orgs[tag]
        patient_id = dao.create_patient(org["staff"], name, dt.date(1990, 4, 12), sex)
        login_id = dao.enrol_patient_login(org["staff"], patient_id, email, password)
        conn.commit()
        return patient_id, login_id

    def run(tag, patient_id, test_name, upto):
        org = dict(orgs[tag], test_id=catalogue(orgs[tag]["org_id"], test_name))
        out = helpers._pipeline(dao, org, patient_id, vcf, upto, tag="synthetic")
        conn.commit()
        # the second approver is created once per organisation and reused
        if "approver" in org:
            orgs[tag]["approver"] = org["approver"]
        return org, out

    def early(tag, patient_id, test_name, upto):
        """An order that stops before analysis."""
        staff = orgs[tag]["staff"]
        consent = dao.record_consent(staff, patient_id, "testing")
        order_id = dao.create_order(
            staff,
            patient_id=patient_id,
            test_id=catalogue(orgs[tag]["org_id"], test_name),
            required_scope="testing",
            consent_id=consent,
            priority="routine",
            clinical_indication="synthetic",
        )
        if upto != "created":
            dao.place_order(staff, order_id)
        if upto in ("received", "qc_failed"):
            sample = dao.receive_sample(staff, order_id, "blood")
            if upto == "qc_failed":
                dao.record_qc(staff, sample, "failed", "synthetic failure")
        if upto == "cancelled":
            dao.cancel_order(staff, order_id)
        conn.commit()
        return str(order_id)

    # ── Alex: one of everything ──
    alex, _ = person("north", "Alex Synthetic", "alex@example.test")
    org, amended = run("north", alex, "Hereditary Cancer Panel", "released")
    amendment_id = helpers._amend(dao, org, amended, reason="synthetic correction")
    conn.commit()
    org, withdrawn = run("north", alex, "Pharmacogenomic Panel", "released")
    helpers.T0 = dt.datetime.now(dt.timezone.utc)  # the helper stamps this as the withdrawal time
    helpers._tombstone(conn, orgs["north"]["org_id"], withdrawn["report_id"])
    _, under_review = run("north", alex, "Cardiac Gene Panel", "under_review")
    received = early("north", alex, "Carrier Screening", "received")
    failed = early("north", alex, "Metabolic Panel", "qc_failed")
    cancelled = early("north", alex, "Hearing Loss Panel", "cancelled")
    research = dao.record_consent(orgs["north"]["staff"], alex, "research")
    dao.withdraw_consent(orgs["north"]["staff"], research)
    conn.commit()

    # ── others ──
    person("north", "Blair Nothingyet", "blair@example.test", sex="M")
    sam_north, _ = person("north", "Sam Atnorth", "sam@example.test")
    sam_south, _ = person("south", "Sam Atsouth", "sam@example.test")
    _, south_run = run("south", sam_south, "Southern Panel", "released")
    casey, casey_login = person("north", "Casey Mustchange", "casey@example.test")
    dao.reset_patient_password(orgs["north"]["staff"], casey_login, TEMPORARY_PASSWORD)
    person("north", "Dana Changer", "dana@example.test")
    person("north", "Lee Locked", "lee@example.test")
    conn.commit()

    print(
        json.dumps(
            {
                "password": PASSWORD,
                "temporary_password": TEMPORARY_PASSWORD,
                "organisations": {k: {"org_id": str(v["org_id"]), "name": v["name"]} for k, v in orgs.items()},
                "alex": {
                    "amended_order_id": str(amended["order_id"]),
                    "original_report_id": str(amended["report_id"]),
                    "amendment_report_id": str(amendment_id),
                    "withdrawn_report_id": str(withdrawn["report_id"]),
                    "unreleased_report_id": str(under_review["report_id"]),
                    "received_order_id": received,
                    "failed_order_id": failed,
                    "cancelled_order_id": cancelled,
                },
                "south": {"report_id": str(south_run["report_id"]), "order_id": str(south_run["order_id"])},
            },
            indent=2,
        )
    )


main()
