import { Link } from "react-router-dom";
import { Empty, PageHeader } from "../../components/common/ui";

// No endpoint is called: the backend holds no longitudinal measurements. Its `/portal/me/trends` route is report
// amendment history (shown on the timeline), and is not drawn as a health graph. See docs/PATIENT_PORTAL_BACKEND_GAPS.md.
export function Trends() {
  return (
    <>
      <PageHeader title="Health trends" intro="Measurements over time." />
      <Empty title="Health trends are not available yet" icon="trend">
        <p>The portal does not receive any measurements that could be compared over time, so there is nothing to chart.</p>
        <p>This is not a statement about your health. For your test and report history, see your <Link to="/portal/timeline">timeline</Link>.</p>
      </Empty>
    </>
  );
}
