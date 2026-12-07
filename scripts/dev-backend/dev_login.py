#!/usr/bin/env python3
"""
Log a seeded dev account in and print its session cookie, handling the mandatory TOTP and the backend's replay guard.

  dev_login.py admin@org-a.geper.test            -> prints JSON {"cookie_name","cookie_value","user_id"...} for the staff session
  dev_login.py --portal asha.verma@patient.geper.test
  dev_login.py --code admin@org-a.geper.test     -> prints just a currently-valid TOTP code (and records it as used)

Replay guard: a TOTP code is accepted ONCE and steps must strictly increase (window +-1 step of 30 s). Two logins of the SAME
staff account therefore need two different 30 s steps; this script waits when it has to. The last step it used is persisted in
$DEV_ROOT/totp/<email>.json ("last_step_used"). A harness that computes codes itself must do the same, or log in once per role
and reuse the session cookie / Playwright storageState. The 8 backup codes in the same file are an alternative (each works once).
"""
import json
import sys
sys.dont_write_bytecode = True
from seed import STATE, TOTP_DIR, Http, Totp, save_totp


def main(argv):
    portal = "--portal" in argv
    code_only = "--code" in argv
    args = [a for a in argv if not a.startswith("--")]
    if len(args) != 1:
        sys.exit(__doc__)
    em = args[0]
    st = json.loads(STATE.read_text())
    if portal:
        acct = next(a for a in st["portal"] if a["email"] == em)
        h = Http()
        h.call("POST", "/portal/login", {"email": em, "org_id": acct["org_id"], "password": acct["password"]}, expect=204)
        _, me = h.call("GET", "/portal/me", expect=200)
        print(json.dumps({"cookie_name": "clinical_patient_session", "cookie_value": h.cookies["clinical_patient_session"], "me": me}))
        return
    f = TOTP_DIR / f"{em}.json"
    meta = json.loads(f.read_text())
    t = Totp(em, meta["secret"], meta.get("last_step_used", -1))
    if code_only:
        c = t.code()
        save_totp(em, meta["secret"], meta["backup_codes"], t.last)
        print(c)
        return
    acct = next(a for a in st["accounts"] if a["email"] == em)
    h = Http()
    c = t.code()
    save_totp(em, meta["secret"], meta["backup_codes"], t.last)
    h.call("POST", "/auth/login", {"email": em, "org_id": acct["org_id"], "password": acct["password"], "totp_code": c}, expect=204)
    _, me = h.call("GET", "/auth/me", expect=200)
    print(json.dumps({"cookie_name": "clinical_session", "cookie_value": h.cookies["clinical_session"], "role": acct["role"], "me": me}))


if __name__ == "__main__":
    main(sys.argv[1:])
