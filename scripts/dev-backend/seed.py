#!/usr/bin/env python3
"""
Seed the local GEPER Clinical dev backend through the backend's OWN code paths:

  * organisations + first Administrator : `python -m clinical.provision`   (DataAccess.provision_organisation)
  * everything else                     : the real HTTP API of the running service (staff login, enrolment, admin, clinic, lab)
                                          -- so every row is created by the same DataAccess methods production uses,
                                          under the real role/tenant-bound DB roles. No raw SQL anywhere.

A second factor (TOTP) is MANDATORY for staff and cannot be switched off, so every staff account is genuinely enrolled
(Administrator issues a one-time code -> /auth/enrol-second-factor/begin + /complete). The TOTP secrets and backup codes are
saved to $DEV_ROOT/totp/<email>.json (throwaway dev material) so a test harness can log in; see totp_login.py.

Run:  <venv>/bin/python seed.py            (API + postgres must be up: start.sh)
Idempotent by state file: $DEV_ROOT/seed.json; a second run only prints the summary. To start over use reset.sh.
"""
from __future__ import annotations

import sys
sys.dont_write_bytecode = True
import http.client
import json
import os
import subprocess
import sys
import time
from pathlib import Path

import pyotp

DEV_ROOT = Path(os.environ.get("DEV_ROOT", "/home/user/geper-dev"))
GEPER_SRC = Path(os.environ.get("GEPER_SRC", "/home/user/kislay-prasad/geper"))
SECRETS = DEV_ROOT / "secrets"
TOTP_DIR = DEV_ROOT / "totp"
STATE = DEV_ROOT / "seed.json"
API_HOST = os.environ.get("API_HOST", "127.0.0.1")
API_PORT = int(os.environ.get("API_PORT", "8000"))

ADMIN_PW = {"A": "Geper-Dev-Admin-A-2026!", "B": "Geper-Dev-Admin-B-2026!"}
TEMP_PW = "Geper-Dev-Temp-Handover-2026!"  # hand-over password an Administrator sets; replaced at enrolment

# (key, role, full_name, registration_number)
STAFF_A = [
    ("orderer", "Orderer", "Dr Olivia Orderer", "REG-A-ORD-001"),
    ("lab", "Lab technician", "Liam Labtech", "REG-A-LAB-001"),
    ("interpreter", "Interpreter", "Dr Ines Interpreter", "REG-A-INT-001"),
    ("approver", "Approver", "Dr Arun Approver", "REG-A-APR-001"),
    ("auditor", "Auditor", "Aud Auditor", None),
]
STAFF_B = [("orderer", "Orderer", "Dr Beth Orderer", "REG-B-ORD-001")]
APPROVER_BASIS = "Consultant clinical geneticist, registration REG-A-APR-001 (dev seed)"


def pw(org: str, key: str) -> str:
    return f"Geper-Dev-{key.capitalize()}-{org}-2026!"


def email(org: str, key: str) -> str:
    return f"{key}@org-{org.lower()}.geper.test"


# ── tiny HTTP client with manual cookie handling (the cookies are Secure; we talk plain http to localhost) ──────────
class Http:
    def __init__(self):
        self.cookies: dict[str, str] = {}

    def call(self, method, path, body=None, expect=None):
        conn = http.client.HTTPConnection(API_HOST, API_PORT, timeout=60)
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        if self.cookies:
            headers["Cookie"] = "; ".join(f"{k}={v}" for k, v in self.cookies.items())
        conn.request(method, path, json.dumps(body) if body is not None else None, headers)
        r = conn.getresponse()
        raw = r.read()
        for h, v in r.getheaders():
            if h.lower() == "set-cookie":
                name, _, rest = v.partition("=")
                self.cookies[name] = rest.split(";", 1)[0]
        conn.close()
        try:
            data = json.loads(raw) if raw else None
        except ValueError:
            data = raw.decode(errors="replace")
        if expect is not None and r.status not in (expect if isinstance(expect, tuple) else (expect,)):
            sys.exit(f"FAILED {method} {path} -> {r.status} {data}  (body sent: { {k: ('***' if 'pass' in k else v) for k, v in (body or {}).items()} })")
        return r.status, data


# ── TOTP with the backend's replay guard in mind (a code is accepted once; steps must strictly increase; window +-1) ──
class Totp:
    def __init__(self, em: str, secret: str, last_step: int = -1):
        self.email, self.secret, self.last = em, secret, last_step

    def code(self) -> str:
        """A code for the earliest acceptable step (> last used, <= now+1); sleeps if every acceptable step is already used."""
        while True:
            now_step = int(time.time()) // 30
            step = max(now_step - 1, self.last + 1)
            if step <= now_step + 1:
                self.last = step
                return pyotp.TOTP(self.secret).at(step * 30)
            time.sleep(1)


def save_totp(em, secret, backup_codes, last_step):
    TOTP_DIR.mkdir(mode=0o700, exist_ok=True)
    p = TOTP_DIR / f"{em}.json"
    p.write_text(json.dumps({"email": em, "secret": secret, "backup_codes": backup_codes, "last_step_used": last_step}, indent=2))
    p.chmod(0o600)


def load_env_for_provision():
    env = dict(os.environ)
    env["CLINICAL_DSN"] = (SECRETS / "clinical_dsn").read_text().strip()
    env["PYTHONPYCACHEPREFIX"] = str(DEV_ROOT / "pycache")
    return env


def provision(org_key, org_name, admin_email, full_name):
    env = load_env_for_provision()
    env["CLINICAL_FIRST_ADMIN_PASSWORD"] = ADMIN_PW[org_key]
    r = subprocess.run(
        [sys.executable, "-m", "clinical.provision", "--org-name", org_name, "--admin-email", admin_email,
         "--full-name", full_name, "--hospital", org_name,
         "--operating-context", "local frontend integration-test seed (dev only)", "--yes"],
        cwd=GEPER_SRC, env=env, capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit(f"provision failed ({r.returncode}): {r.stderr.strip()}")
    org_id = next(l.split("=", 1)[1].strip() for l in r.stdout.splitlines() if l.startswith("org_id="))
    code = next(l.split("=", 1)[1].split()[0] for l in r.stderr.splitlines() if l.startswith("enrolment_code="))
    return org_id, code


def enrol(h: Http, org_id, em, password, code, new_password=None):
    _, b = h.call("POST", "/auth/enrol-second-factor/begin",
                  {"email": em, "org_id": org_id, "password": password, "enrolment_code": code}, expect=200)
    t = Totp(em, b["secret"])
    body = {"email": em, "org_id": org_id, "password": password, "enrolment_code": code, "ticket": b["ticket"], "totp_code": t.code()}
    if new_password:
        body["new_password"] = new_password
    h.call("POST", "/auth/enrol-second-factor/complete", body, expect=204)
    save_totp(em, b["secret"], b["backup_codes"], t.last)
    return t


def login(org_id, em, password, t: Totp) -> Http:
    h = Http()
    h.call("POST", "/auth/login", {"email": em, "org_id": org_id, "password": password, "totp_code": t.code()}, expect=204)
    save_totp(em, t.secret, json.loads((TOTP_DIR / f"{em}.json").read_text())["backup_codes"], t.last)
    return h


def main():
    if STATE.exists():
        print(f"already seeded ({STATE}); to start from scratch run reset.sh && setup.sh && start.sh && seed.py\n")
        print(json.dumps(json.loads(STATE.read_text()), indent=2))
        return
    st: dict = {"orgs": {}, "accounts": [], "portal": [], "data": {}}
    totps: dict[str, Totp] = {}

    # 1. organisations + first Administrators (provisioning CLI = DataAccess.provision_organisation)
    org_codes = {}
    for k, name in (("A", "Dev Hospital A"), ("B", "Dev Hospital B")):
        oid, code = provision(k, name, email(k, "admin"), f"Admin {k}")
        st["orgs"][k] = {"org_id": oid, "name": name}
        org_codes[k] = code
    print("orgs:", {k: v["org_id"] for k, v in st["orgs"].items()})

    # 2. enrol the two first admins (the one-time code printed by provisioning) and log them in
    sessions: dict[tuple[str, str], Http] = {}
    for k in ("A", "B"):
        oid = st["orgs"][k]["org_id"]
        em = email(k, "admin")
        h = Http()
        # the code goes through the same two public endpoints a person would use
        t = enrol(h, oid, em, ADMIN_PW[k], org_codes[k])
        totps[em] = t
        sessions[(k, "admin")] = h
        st["accounts"].append({"org": k, "org_id": oid, "email": em, "role": "Administrator", "password": ADMIN_PW[k]})

    # 3. staff: Administrator creates the account (hand-over password), grants the role, issues a one-time enrolment code;
    #    the person enrols their own authenticator and replaces the hand-over password.
    users: list[tuple[str, str, str, str, str, str]] = []  # org, key, role, full_name, reg, user_id
    for k, staff in (("A", STAFF_A), ("B", STAFF_B)):
        oid = st["orgs"][k]["org_id"]
        adm = sessions[(k, "admin")]
        for key, role, full_name, reg in staff:
            em = email(k, key)
            body = {"email": em, "password": TEMP_PW, "full_name": full_name, "hospital": st["orgs"][k]["name"]}
            if reg:
                body["registration_number"] = reg
            _, u = adm.call("POST", "/admin/users", body, expect=201)
            uid = u["user_id"]
            if role != "Approver":
                adm.call("POST", f"/admin/users/{uid}/roles", {"role": role}, expect=201)
            users.append((k, key, role, full_name, reg, uid))
    # Approver grant needs the granting Administrator's FRESH TOTP code (step-up); done last so a new 30 s step is available.
    for k, key, role, full_name, reg, uid in users:
        if role == "Approver":
            adm = sessions[(k, "admin")]
            adm.call("POST", f"/admin/users/{uid}/roles",
                     {"role": "Approver", "basis": APPROVER_BASIS, "totp_code": totps[email(k, "admin")].code()}, expect=201)
    for k, key, role, full_name, reg, uid in users:
        oid = st["orgs"][k]["org_id"]
        em = email(k, key)
        _, c = sessions[(k, "admin")].call("POST", f"/admin/users/{uid}/mfa-enrolment-code", expect=201)
        h = Http()
        totps[em] = enrol(h, oid, em, TEMP_PW, c["code"], new_password=pw(k, key))
        sessions[(k, key)] = h
        st["accounts"].append({"org": k, "org_id": oid, "email": em, "role": role, "password": pw(k, key), "user_id": uid})
        print(f"staff ok: {em} ({role})")
    for a in st["accounts"]:
        if a["role"] == "Administrator":
            _, me = sessions[(a["org"], "admin")].call("GET", "/auth/me", expect=200)
            a["user_id"] = me["user_id"]

    # 4. clinical data, org A (Administrator -> test catalogue; Orderer -> patients/consents/orders; Lab tech -> sample + QC)
    A = sessions[("A", "admin")]
    _, t1 = A.call("POST", "/admin/tests", {"name": "BRCA1/2 hereditary cancer panel", "assembly": "GRCh38", "genes": ["BRCA1", "BRCA2"]}, expect=201)
    _, t2 = A.call("POST", "/admin/tests", {"name": "Cardiomyopathy panel", "assembly": "GRCh38", "genes": ["MYH7", "MYBPC3", "TNNT2"]}, expect=201)
    O = sessions[("A", "orderer")]
    _, p1 = O.call("POST", "/clinic/patients", {"name": "Asha Verma", "dob": "1984-03-12", "sex": "F"}, expect=201)
    _, p2 = O.call("POST", "/clinic/patients", {"name": "Rohan Iyer", "dob": "1991-11-02", "sex": "M"}, expect=201)
    _, c1 = O.call("POST", f"/clinic/patients/{p1['patient_id']}/consents", {"scope": "testing"}, expect=201)
    _, c2 = O.call("POST", f"/clinic/patients/{p2['patient_id']}/consents", {"scope": "testing"}, expect=201)
    _, o1 = O.call("POST", "/clinic/orders", {"patient_id": p1["patient_id"], "test_id": t1["test_id"], "consent_id": c1["consent_id"],
                   "required_scope": "testing", "priority": "routine", "clinical_indication": "Family history of breast cancer"}, expect=201)
    O.call("POST", f"/clinic/orders/{o1['order_id']}/placement", expect=204)
    _, o2 = O.call("POST", "/clinic/orders", {"patient_id": p2["patient_id"], "test_id": t2["test_id"], "consent_id": c2["consent_id"],
                   "required_scope": "testing", "clinical_indication": "Unexplained left ventricular hypertrophy"}, expect=201)  # left as DRAFT
    L = sessions[("A", "lab")]
    _, s1 = L.call("POST", f"/lab/orders/{o1['order_id']}/samples", {"sample_type": "blood", "condition_on_receipt": "acceptable"}, expect=201)
    L.call("POST", f"/lab/samples/{s1['sample_id']}/qc", {"qc_status": "passed"}, expect=204)
    st["data"]["A"] = {"tests": [t1["test_id"], t2["test_id"]], "patients": {"Asha Verma": p1["patient_id"], "Rohan Iyer": p2["patient_id"]},
                       "consents": [c1["consent_id"], c2["consent_id"]],
                       "orders": {"placed (Asha, BRCA)": o1["order_id"], "draft (Rohan, cardio)": o2["order_id"]},
                       "samples": [s1["sample_id"]]}

    # 5. org B: a test, a patient + consent + order, so B is not empty (and cross-tenant tests have something to probe)
    BA, BO = sessions[("B", "admin")], sessions[("B", "orderer")]
    _, bt = BA.call("POST", "/admin/tests", {"name": "Org B exome panel", "assembly": "GRCh38", "genes": ["TP53"]}, expect=201)
    _, bp = BO.call("POST", "/clinic/patients", {"name": "Meera Nair", "dob": "1979-07-25", "sex": "F"}, expect=201)
    _, bc = BO.call("POST", f"/clinic/patients/{bp['patient_id']}/consents", {"scope": "testing"}, expect=201)
    _, bo = BO.call("POST", "/clinic/orders", {"patient_id": bp["patient_id"], "test_id": bt["test_id"], "consent_id": bc["consent_id"], "required_scope": "testing"}, expect=201)
    BO.call("POST", f"/clinic/orders/{bo['order_id']}/placement", expect=204)
    st["data"]["B"] = {"tests": [bt["test_id"]], "patients": {"Meera Nair": bp["patient_id"]}, "consents": [bc["consent_id"]], "orders": {"placed": bo["order_id"]}}

    # 6. patient portal logins (Administrator enrols them; a different patient in each org)
    for k, pname, pid, em in (("A", "Asha Verma", p1["patient_id"], "asha.verma@patient.geper.test"),
                              ("B", "Meera Nair", bp["patient_id"], "meera.nair@patient.geper.test")):
        password = f"Geper-Dev-Patient-{k}-2026!"
        _, pl = sessions[(k, "admin")].call("POST", f"/admin/patients/{pid}/logins", {"email": em, "password": password}, expect=201)
        st["portal"].append({"org": k, "org_id": st["orgs"][k]["org_id"], "patient": pname, "patient_id": pid, "email": em,
                             "password": password, "patient_login_id": pl["patient_login_id"]})

    for em, t in totps.items():  # persist the last TOTP step each account consumed (replay guard), incl. the Approver-grant step-up
        meta = json.loads((TOTP_DIR / f"{em}.json").read_text())
        save_totp(em, t.secret, meta["backup_codes"], t.last)
    STATE.write_text(json.dumps(st, indent=2))
    STATE.chmod(0o600)
    print(json.dumps(st, indent=2))


if __name__ == "__main__":
    main()
