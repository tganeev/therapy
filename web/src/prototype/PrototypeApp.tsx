import { Navigate, Route, Routes } from 'react-router-dom';
import { PrototypeProvider } from './store';
import { PrototypeModeProvider } from './mode';
import { PrototypeLayout } from './PrototypeLayout';
import { PatientsPage } from './PatientsPage';
import { OverviewPage } from './OverviewPage';
import { ProgramPage } from './ProgramPage';
import { SessionEditorPage } from './SessionEditorPage';
import { SchedulePage } from './SchedulePage';
import { PatientHomePage } from './PatientHomePage';
import { BeforePage } from './BeforePage';
import { RunPage } from './RunPage';
import { AfterPage } from './AfterPage';
import { ProgressPage } from './ProgressPage';

export function PrototypeApp() {
  return (
    <PrototypeModeProvider>
      <PrototypeProvider>
        <Routes>
        <Route element={<PrototypeLayout />}>
          <Route index element={<Navigate to="patients" replace />} />
          <Route path="patients" element={<PatientsPage />} />
          <Route path="patients/:id" element={<OverviewPage />} />
          <Route path="patients/:id/program" element={<ProgramPage />} />
          <Route path="patients/:id/program/session" element={<SessionEditorPage />} />
          <Route path="schedule" element={<SchedulePage />} />
          <Route path="patient" element={<PatientHomePage />} />
          <Route path="patient/before" element={<BeforePage />} />
          <Route path="patient/run" element={<RunPage />} />
          <Route path="patient/after" element={<AfterPage />} />
          <Route path="patient/progress" element={<ProgressPage />} />
          <Route path="*" element={<Navigate to="patients" replace />} />
        </Route>
        </Routes>
      </PrototypeProvider>
    </PrototypeModeProvider>
  );
}
