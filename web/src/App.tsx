import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Loading } from './components/ui';
import { AboutPage } from './pages/AboutPage';
import { LoginPage } from './pages/LoginPage';
import { MessagesPage } from './pages/MessagesPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PatientsPage } from './pages/PatientsPage';
import { RoleSelectPage } from './pages/RoleSelectPage';
import { SettingsPage } from './pages/SettingsPage';

// Тяжёлые страницы (recharts) — отдельными чанками.
const PrototypeApp = lazy(() =>
  import('./prototype/PrototypeApp').then((m) => ({ default: m.PrototypeApp })),
);

const PatientPage = lazy(() =>
  import('./pages/PatientPage').then((m) => ({ default: m.PatientPage })),
);
const PatientNewPage = lazy(() =>
  import('./pages/PatientNewPage').then((m) => ({ default: m.PatientNewPage })),
);
const PatientProgramPage = lazy(() =>
  import('./pages/PatientProgramPage').then((m) => ({ default: m.PatientProgramPage })),
);
const MedicalCardPage = lazy(() =>
  import('./pages/MedicalCardPage').then((m) => ({ default: m.MedicalCardPage })),
);
const PatientProgressPage = lazy(() =>
  import('./pages/PatientProgressPage').then((m) => ({ default: m.PatientProgressPage })),
);
const SessionPage = lazy(() =>
  import('./pages/SessionPage').then((m) => ({ default: m.SessionPage })),
);
const WorkoutDetailsPage = lazy(() =>
  import('./pages/WorkoutDetailsPage').then((m) => ({
    default: m.WorkoutDetailsPage,
  })),
);
const PatientDashboardPage = lazy(() =>
  import('./pages/PatientDashboardPage').then((m) => ({
    default: m.PatientDashboardPage,
  })),
);
const PatientWorkoutsPage = lazy(() =>
  import('./pages/PatientWorkoutsPage').then((m) => ({
    default: m.PatientWorkoutsPage,
  })),
);
const PatientCalendarPage = lazy(() =>
  import('./pages/PatientCalendarPage').then((m) => ({
    default: m.PatientCalendarPage,
  })),
);
const PatientWorkoutPage = lazy(() =>
  import('./pages/PatientWorkoutPage').then((m) => ({
    default: m.PatientWorkoutPage,
  })),
);
const PatientRunPage = lazy(() =>
  import('./pages/PatientRunPage').then((m) => ({
    default: m.PatientRunPage,
  })),
);
const SchedulePage = lazy(() =>
  import('./pages/SchedulePage').then((m) => ({ default: m.SchedulePage })),
);
const DoctorCalendarPage = lazy(() =>
  import('./pages/DoctorCalendarPage').then((m) => ({
    default: m.DoctorCalendarPage,
  })),
);

/**
 * Кабинет врача.
 *
 * Гвард двойной: без токена — на `/login`; с токеном роли `patient` —
 * в пациентский раздел (кабинет врача пациенту недоступен).
 */
function DoctorRoutes() {
  const { token, role } = useAuth();
  if (!token) return <Navigate to="/login" replace />;
  if (role !== null && role !== 'doctor') return <Navigate to="/patient" replace />;
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/patients" replace />} />
        <Route path="/patients" element={<PatientsPage />} />
        <Route path="/patients/new" element={<PatientNewPage />} />
        <Route path="/patients/:id" element={<PatientPage />} />
        <Route path="/patients/:id/program" element={<PatientProgramPage />} />
        <Route path="/patients/:id/history" element={<MedicalCardPage />} />
        <Route path="/patients/:id/progress" element={<PatientProgressPage />} />
        <Route
          path="/patients/:id/workouts/:plannedId"
          element={<WorkoutDetailsPage />}
        />
        <Route path="/sessions/:id" element={<SessionPage />} />
        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="/calendar" element={<DoctorCalendarPage />} />
        <Route path="/messages" element={<MessagesPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

/** Раздел пациента: только роль `patient`. */
function PatientRoutes() {
  const { token, role } = useAuth();
  if (!token) return <Navigate to="/login/patient" replace />;
  if (role !== null && role !== 'patient') return <Navigate to="/patients" replace />;
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<PatientDashboardPage />} />
        <Route path="workouts" element={<PatientWorkoutsPage />} />
        <Route path="calendar" element={<PatientCalendarPage />} />
        <Route path="workouts/:plannedId" element={<PatientWorkoutPage />} />
        <Route path="sessions/:id" element={<SessionPage />} />
        <Route path="run/:plannedId" element={<PatientRunPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

/** Старый кабинет: /legacy — выбор роли, /legacy/* — переход к старым путям. */
function LegacyRedirect() {
  const location = useLocation();
  const target = location.pathname.replace(/^\/legacy/, '') || '/legacy';
  return <Navigate to={target} replace />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Navigate to="/prototype" replace />} />
            <Route path="/legacy" element={<RoleSelectPage />} />
            <Route path="/legacy/*" element={<LegacyRedirect />} />
            <Route path="/login" element={<LoginPage role="doctor" />} />
            <Route path="/login/patient" element={<LoginPage role="patient" />} />
            <Route path="/prototype/*" element={<PrototypeApp />} />
            <Route path="/patient/*" element={<PatientRoutes />} />
            <Route path="/*" element={<DoctorRoutes />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </ErrorBoundary>
  );
}
