import { Card, Gate, Notice, PageHeader } from "../../components/common/ui";
import { useLoad } from "../../hooks/useLoad";
import { patient as patientApi } from "../../services/patient";
import { dialable } from "../../utils/format";

// Contact details are the signed-in patient's own hospital's, as it recorded them. There is no booking service, so
// nothing here books, sends or confirms anything. See docs/MY_GE_FILE_PATIENT_JOURNEY_PLAN.md.
export function HospitalSupport() {
  const load = useLoad((s) => patientApi.getAccount(s));
  return (
    <>
      <PageHeader art="support" eyebrow="Your account" title="Support" intro="Get in touch with your hospital." />
      <Gate load={load}>
        {({ organisation_name: name, organisation_phone: phone, organisation_email: email }) => {
          const number = phone ? dialable(phone) : null;
          return (
            <div className="split">
              <div className="stack">
                <Card title="Not sure which test is right for you?">
                  <p>Our healthcare team can help you understand your options.</p>
                  <p><strong>{name}</strong></p>
                  {phone && <p>Phone: {phone}</p>}
                  {email && <p className="break">Email: {email}</p>}
                  {!phone && !email && <p>Your hospital has not recorded a phone number or email address here. Use the contact details they gave you.</p>}
                  {(number || email) && (
                    <p className="contact-actions">
                      {number && <a className="btn btn-primary" href={`tel:${number}`}>Call your hospital</a>}
                      {email && <a className="btn" href={`mailto:${email}`}>Email your hospital</a>}
                    </p>
                  )}
                </Card>
                <Card title="Doctor appointment">
                  <p id="booking-note">Online booking is not available yet. Contact your hospital to arrange an appointment.</p>
                  <button type="button" className="btn" disabled aria-describedby="booking-note">Book a doctor appointment</button>
                </Card>
              </div>
              <Notice title="Medical concerns">
                <p>This portal cannot give medical advice. Speak to your doctor. In an emergency, call your local emergency number.</p>
              </Notice>
            </div>
          );
        }}
      </Gate>
    </>
  );
}
