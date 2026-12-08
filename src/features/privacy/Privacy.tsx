import { HospitalContact } from "../../components/common/HospitalContact";
import { Badge, Card, Gate, Notice, PageHeader } from "../../components/common/ui";
import { useLoad } from "../../hooks/useLoad";
import { patient as patientApi } from "../../services/patient";
import { privacy } from "../../services/privacy";
import { formatDate } from "../../utils/format";

const STATUS = { active: ["good", "Active"], withdrawn: ["warn", "Withdrawn"], replaced: ["neutral", "Replaced"] } as const;
export const scopeLabel = (scope: string) => scope.replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase());

export function Privacy() {
  const load = useLoad((s) => Promise.all([privacy.getConsents(s), patientApi.getAccount(s)]));
  return (
    <>
      <PageHeader art="privacy" eyebrow="Your account" title="Privacy & consent" intro="The consent your hospital has recorded for you, and how this portal handles your information." />
      <Gate load={load}>
        {([consents, account]) => (
          <div className="split">
            <Card title="Consent records">
              {consents.length === 0 ? <p className="muted">No consent records are shown for you.</p> : (
                <ul className="list">
                  {consents.map((c, i) => {
                    const [tone, label] = STATUS[c.status];
                    return (
                      <li key={i} className="row">
                        <div>
                          <p className="row-title">{scopeLabel(c.scope)}</p>
                          <p className="muted">Recorded {formatDate(c.recorded_at)}{c.withdrawn_at && <> · withdrawn {formatDate(c.withdrawn_at)}</>}</p>
                        </div>
                        <Badge tone={tone}>{label}</Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
            <Notice title="Changing or withdrawing consent">
              <p>You can't change consent online. Contact {account.organisation_name}, who will explain what withdrawing would mean for your testing and record your decision.</p>
              <HospitalContact account={account} />
            </Notice>
          </div>
        )}
      </Gate>
      <Card title="How this portal handles your information">
        <ul className="bullets">
          <li>You see only your own records, after signing in.</li>
          <li>The portal does not keep your records or password in your browser's storage, and asks the browser not to cache them.</li>
          <li>It contains no advertising or analytics.</li>
          <li>On a shared computer, sign out and close the browser when you finish.</li>
        </ul>
        <p className="muted">For your hospital's privacy notice, or to request access to or correction of your data, contact your hospital.</p>
      </Card>
    </>
  );
}
