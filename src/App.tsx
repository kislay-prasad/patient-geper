import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { Staff, Patient } from "./services/sessions";
import { PatientGate, StaffGate } from "./components/layouts";
import { PortalLogin, StaffLogin } from "./pages/Login";
import { Dashboard } from "./pages/hospital/Dashboard";
import { PatientDirectory } from "./pages/hospital/Patients";
import { RegisterPatient } from "./pages/hospital/Register";
import { PatientRoutes } from "./pages/hospital/PatientDetail";
import { StaffAccount } from "./pages/hospital/Account";
import { PortalDashboard, PortalProfile, PortalReportDetail, PortalReports, PortalSettings, PortalTests, PortalTimeline } from "./pages/portal/Portal";

// Staff and patient session providers are scoped to their own route areas: a staff page never
// probes the portal session and a portal page never probes the staff session.
const StaffArea = () => <Staff.Provider><Outlet /></Staff.Provider>;
const PatientArea = () => <Patient.Provider><Outlet /></Patient.Provider>;

export function App() {
  return (
    <Routes>
      <Route element={<StaffArea />}>
        <Route path="/login" element={<StaffLogin />} />
        <Route path="/hospital" element={<StaffGate />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="patients" element={<PatientDirectory />} />
          <Route path="patients/register" element={<RegisterPatient />} />
          <Route path="patients/:patientId/*" element={<PatientRoutes />} />
          <Route path="account" element={<StaffAccount />} />
        </Route>
      </Route>

      <Route element={<PatientArea />}>
        <Route path="/portal/login" element={<PortalLogin />} />
        <Route path="/portal" element={<PatientGate />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<PortalDashboard />} />
          <Route path="profile" element={<PortalProfile />} />
          <Route path="tests" element={<PortalTests />} />
          <Route path="reports" element={<PortalReports />} />
          <Route path="reports/:reportId" element={<PortalReportDetail />} />
          <Route path="timeline" element={<PortalTimeline />} />
          <Route path="settings" element={<PortalSettings />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
