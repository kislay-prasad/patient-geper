import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { Staff, Patient } from "./services/sessions";
import { PatientGate, StaffGate } from "./components/layouts";
import { PortalLogin, StaffLogin } from "./pages/Login";
import { Dashboard } from "./pages/hospital/Dashboard";
import { PatientDirectory } from "./pages/hospital/Patients";
import { RegisterPatient } from "./pages/hospital/Register";
import { PatientRoutes } from "./pages/hospital/PatientDetail";
import { Activate } from "./pages/Activate";
import { StaffDirectory, StaffProfile, Invitations } from "./pages/hospital/Staff";
import { OrganisationPage } from "./pages/hospital/Organisation";
import { ActivityPage, AuditPage } from "./pages/hospital/ActivityAudit";
import { LabOverview, IncomingOrders, SampleList, SampleDetail } from "./pages/hospital/Lab";
import { OrdersPage, OrderDetail } from "./pages/hospital/Orders";
import { ReportLookup, ReportWorkspace } from "./pages/hospital/Reports";
import { RequireCapability } from "./permissions";
import { StaffAccount } from "./pages/hospital/Account";
import { PortalDashboard, PortalHistory, PortalPrivacy, PortalProfile, PortalReportDetail, PortalReports, PortalSettings, PortalTestDetail, PortalTests } from "./pages/portal/Portal";

// Staff and patient session providers are scoped to their own route areas: a staff page never
// probes the portal session and a portal page never probes the staff session.
const StaffArea = () => <Staff.Provider><Outlet /></Staff.Provider>;
const PatientArea = () => <Patient.Provider><Outlet /></Patient.Provider>;

export function App() {
  return (
    <Routes>
      <Route element={<StaffArea />}>
        <Route path="/login" element={<StaffLogin />} />
        <Route path="/activate" element={<Activate />} />
        <Route path="/hospital" element={<StaffGate />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="patients" element={<PatientDirectory />} />
          <Route path="patients/register" element={<RegisterPatient />} />
          <Route path="patients/:patientId/*" element={<PatientRoutes />} />
          <Route path="account" element={<StaffAccount />} />
          <Route path="orders" element={<RequireCapability any={["order.read"]}><OrdersPage /></RequireCapability>} />
          <Route path="orders/:orderId" element={<RequireCapability any={["order.read"]}><OrderDetail /></RequireCapability>} />
          <Route path="lab" element={<RequireCapability any={["sample.read"]}><LabOverview /></RequireCapability>} />
          <Route path="lab/queue" element={<RequireCapability any={["order.read"]}><IncomingOrders /></RequireCapability>} />
          <Route path="lab/samples" element={<RequireCapability any={["sample.read"]}><SampleList /></RequireCapability>} />
          <Route path="lab/failed" element={<RequireCapability any={["sample.read"]}><SampleList failedOnly /></RequireCapability>} />
          <Route path="lab/samples/:sampleId" element={<RequireCapability any={["sample.read"]}><SampleDetail /></RequireCapability>} />
          <Route path="reports" element={<RequireCapability any={["report.read"]}><ReportLookup /></RequireCapability>} />
          <Route path="reports/:reportId" element={<RequireCapability any={["report.read"]}><ReportWorkspace /></RequireCapability>} />
          <Route path="staff" element={<RequireCapability any={["admin.staff"]}><StaffDirectory /></RequireCapability>} />
          <Route path="staff/invitations" element={<RequireCapability any={["admin.invitations"]}><Invitations /></RequireCapability>} />
          <Route path="staff/:userId" element={<RequireCapability any={["admin.staff"]}><StaffProfile /></RequireCapability>} />
          <Route path="organisation" element={<RequireCapability any={["admin.organisation"]}><OrganisationPage /></RequireCapability>} />
          <Route path="activity" element={<RequireCapability any={["admin.staff"]}><ActivityPage /></RequireCapability>} />
          <Route path="audit" element={<RequireCapability any={["audit.read"]}><AuditPage /></RequireCapability>} />
        </Route>
      </Route>

      <Route element={<PatientArea />}>
        <Route path="/portal/login" element={<PortalLogin />} />
        <Route path="/portal" element={<PatientGate />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<PortalDashboard />} />
          <Route path="profile" element={<PortalProfile />} />
          <Route path="tests" element={<PortalTests />} />
          <Route path="tests/:orderId" element={<PortalTestDetail />} />
          <Route path="reports" element={<PortalReports />} />
          <Route path="reports/:reportId" element={<PortalReportDetail />} />
          <Route path="timeline" element={<PortalHistory />} />
          <Route path="trends" element={<PortalHistory />} />
          <Route path="privacy" element={<PortalPrivacy />} />
          <Route path="settings" element={<PortalSettings />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
