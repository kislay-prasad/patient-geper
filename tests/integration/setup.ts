// Negative-credential tests (wrong password etc.) are REAL and count toward the backend's lockout, and the backend
// caps live sessions per patient login. So before each file the fixture patient logins are made usable through the
// real Administrator API (unlock; and, only if a probe login still fails, disable+enable which revokes sessions),
// and every session a test opens is closed afterwards. No database access.
import { afterAll, beforeAll } from "vitest";
import { call, closePatientSessions, patientLogin, SEED, staffCookie } from "./helpers";

beforeAll(async () => {
  const admins: Record<string, string> = { A: await staffCookie("adminA"), B: await staffCookie("adminB") };
  for (const p of SEED.portal as { org: string; org_id: string; email: string; password: string; patient_login_id: string }[]) {
    const cookie = admins[p.org]; const id = p.patient_login_id;
    await call("POST", `/admin/patient-logins/${id}/unlock`, { cookie, body: {} });
    const probe = await patientLogin(p.email, p.org_id, p.password);
    if (probe.status !== 204) {
      await call("POST", `/admin/patient-logins/${id}/disabled`, { cookie, body: { disabled: true } });
      await call("POST", `/admin/patient-logins/${id}/disabled`, { cookie, body: { disabled: false } });
    }
  }
  await closePatientSessions();
});
afterAll(closePatientSessions);
