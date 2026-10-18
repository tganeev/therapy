import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { Loading } from './components/ui';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PatientsPage } from './pages/PatientsPage';

// Тяжёлые страницы (recharts) — отдельными чанками.
const PatientPage = lazy(() =>
  import('./pages/PatientPage').then((m) => ({ default: m.PatientPage })),
);
const PatientNewPage = lazy(() =>
  import('./pages/PatientNewPage').then((m) => ({ default: m.PatientNewPage })),
);
const PatientProgramPage = lazy(() =>
  import('./pages/PatientProgramPage').then((m) => ({ default: m.PatientProgramPage })),
);
const PatientHistoryPage = lazy(() =>
  import('./pages/PatientHistoryPage').then((m) => ({ default: m.PatientHistoryPage })),
);
const PatientProgressPage = lazy(() =>
  import('./pages/PatientProgressPage').then((m) => ({ default: m.PatientProgressPage })),
);
const SessionPage = lazy(() =>
  import('./pages/SessionPage').then((m) => ({ default: m.SessionPage })),
);

/**
 * Защищённые маршруты кабинета.
 *
 * Гвард двойной: без токена — на `/login`; с токеном роли `patient` —
 * тоже на `/login` (кабинет врача пациенту недоступен).
 */
function CabinetRoutes() {
  const { token, role } = useAuth();
  if (!token) return <Navigate to="/login" replace />;
  if (role !== null && role !== 'doctor') return <Navigate to="/login" replace />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/patients" replace />} />
        <Route path="/patients" element={<PatientsPage />} />
        <Route path="/patients/new" element={<PatientNewPage />} />
        <Route path="/patients/:id" element={<PatientPage />} />
        <Route path="/patients/:id/program" element={<PatientProgramPage />} />
        <Route path="/patients/:id/history" element={<PatientHistoryPage />} />
        <Route path="/patients/:id/progress" element={<PatientProgressPage />} />
        <Route path="/sessions/:id" element={<SessionPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/*" element={<CabinetRoutes />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </ErrorBoundary>
  );
}