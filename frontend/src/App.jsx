import { Routes, Route, Navigate } from 'react-router-dom';
import { ProtectedRoute, PlatformProtectedRoute, PublicRoute, LegacyRedirect } from './components/auth/ProtectedRoute';
import { HospitalProvider } from './context/HospitalContext';
import LandingPage from './pages/LandingPage';
import TenantLanding from './pages/TenantLanding';
import PlatformLoginPage from './pages/auth/PlatformLoginPage';
import TenantLoginPage from './pages/auth/TenantLoginPage';
import TenantRegisterPage from './pages/auth/TenantRegisterPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import PlatformForgotPasswordPage from './pages/auth/PlatformForgotPasswordPage';

// Patient
import PatientDashboard from './pages/patient/PatientDashboard';
import FindDoctors from './pages/patient/FindDoctors';
import DoctorDetail from './pages/patient/DoctorDetail';
import PatientAppointments, { PatientQueuePage } from './pages/patient/PatientAppointments';
import PatientPrescriptions, { PatientBills, PatientProfile } from './pages/patient/PatientRecords';

// Doctor
import DoctorDashboard, { DoctorQueuePage, DoctorSchedulePage, DoctorAnalyticsPage, DoctorReceptionistsPage, DoctorProfilePage, DoctorPatientsPage } from './pages/doctor/DoctorDashboard';
import DoctorPrescriptions from './pages/doctor/DoctorPrescriptions';
import DoctorBreaksPage from './pages/doctor/DoctorBreaksPage';

// Reception
import ReceptionDashboard, {
  WalkInPage, ReceptionBillingPage, ReceptionSearchPage,
  ReceptionAppointmentsPage, ReceptionQueuePage, AddPatientPage, ReceptionProfilePage,
} from './pages/reception/ReceptionDashboard';

// Hospital Admin
import AdminDashboard, { AdminSettingsPage, AdminDoctorsPage, AdminPatientsPage, AdminDepartmentsPage, AdminReceptionistsPage, AdminAnalyticsPage, CalendarPage } from './pages/admin/AdminDashboard';

// Platform
import PlatformDashboard, { PlatformHospitalsPage, PlatformHospitalAdminsPage, PlatformProfilePage } from './pages/platform/PlatformDashboard';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />

      {/* Platform */}
      <Route element={<PublicRoute platform />}>
        <Route path="/platform/login" element={<PlatformLoginPage />} />
        <Route path="/platform/forgot-password" element={<PlatformForgotPasswordPage />} />
      </Route>
      <Route element={<PlatformProtectedRoute />}>
        <Route path="/platform" element={<PlatformDashboard />} />
        <Route path="/platform/hospitals" element={<PlatformHospitalsPage />} />
        <Route path="/platform/hospital-admins" element={<PlatformHospitalAdminsPage />} />
        <Route path="/platform/profile" element={<PlatformProfilePage />} />
      </Route>

      {/* Tenant routes */}
      <Route path="/:hospitalSlug" element={<HospitalProvider />}>
        <Route index element={<TenantLanding />} />
        <Route element={<PublicRoute />}>
          <Route path="login" element={<TenantLoginPage />} />
          <Route path="register" element={<TenantRegisterPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['patient']} />}>
          <Route path="patient" element={<PatientDashboard />} />
          <Route path="patient/doctors" element={<FindDoctors />} />
          <Route path="patient/doctors/:id" element={<DoctorDetail />} />
          <Route path="patient/appointments" element={<PatientAppointments />} />
          <Route path="patient/queue" element={<PatientQueuePage />} />
          <Route path="patient/prescriptions" element={<PatientPrescriptions />} />
          <Route path="patient/bills" element={<PatientBills />} />
          <Route path="patient/profile" element={<PatientProfile />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['doctor']} />}>
          <Route path="doctor" element={<DoctorDashboard />} />
          <Route path="doctor/queue" element={<DoctorQueuePage />} />
          <Route path="doctor/schedule" element={<DoctorSchedulePage />} />
          <Route path="doctor/time-off" element={<DoctorBreaksPage />} />
          <Route path="doctor/profile" element={<DoctorProfilePage />} />
          <Route path="doctor/patients" element={<DoctorPatientsPage />} />
          <Route path="doctor/prescriptions" element={<DoctorPrescriptions />} />
          <Route path="doctor/receptionists" element={<DoctorReceptionistsPage />} />
          <Route path="doctor/analytics" element={<DoctorAnalyticsPage />} />
          <Route path="doctor/calendar" element={<CalendarPage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['receptionist']} />}>
          <Route path="reception" element={<ReceptionDashboard />} />
          <Route path="reception/walk-in" element={<WalkInPage />} />
          <Route path="reception/add-patient" element={<AddPatientPage />} />
          <Route path="reception/appointments" element={<ReceptionAppointmentsPage />} />
          <Route path="reception/queue" element={<ReceptionQueuePage />} />
          <Route path="reception/billing" element={<ReceptionBillingPage />} />
          <Route path="reception/payments" element={<ReceptionBillingPage />} />
          <Route path="reception/search" element={<ReceptionSearchPage />} />
          <Route path="reception/profile" element={<ReceptionProfilePage />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['hospital_admin', 'admin']} />}>
          <Route path="admin" element={<AdminDashboard />} />
          <Route path="admin/doctors" element={<AdminDoctorsPage />} />
          <Route path="admin/patients" element={<AdminPatientsPage />} />
          <Route path="admin/departments" element={<AdminDepartmentsPage />} />
          <Route path="admin/receptionists" element={<AdminReceptionistsPage />} />
          <Route path="admin/analytics" element={<AdminAnalyticsPage />} />
          <Route path="admin/settings" element={<AdminSettingsPage />} />
          <Route path="admin/calendar" element={<CalendarPage />} />
        </Route>
      </Route>

      {/* Legacy flat URL redirects */}
      <Route path="/login" element={<LegacyRedirect />} />
      <Route path="/register" element={<LegacyRedirect />} />
      <Route path="/patient/*" element={<LegacyRedirect />} />
      <Route path="/doctor/*" element={<LegacyRedirect />} />
      <Route path="/reception/*" element={<LegacyRedirect />} />
      <Route path="/admin/*" element={<LegacyRedirect />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
