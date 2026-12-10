import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './layouts/AppLayout.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { Loading } from './components/ui.jsx';

const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const DrivesPage = lazy(() => import('./pages/DrivesPage.jsx'));
const ApplicationsPage = lazy(() => import('./pages/ApplicationsPage.jsx'));
const ResumeAnalyzerPage = lazy(() => import('./pages/ResumeAnalyzerPage.jsx'));
const AgentPage = lazy(() => import('./pages/AgentPage.jsx'));
const ApprovalsPage = lazy(() => import('./pages/ApprovalsPage.jsx'));
const EmailsPage = lazy(() => import('./pages/EmailsPage.jsx'));
const LogsPage = lazy(() => import('./pages/LogsPage.jsx'));
const ReportsPage = lazy(() => import('./pages/ReportsPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));

function PageSuspense({ children }) {
  return <Suspense fallback={<Loading label="Loading workspace page..." />}>{children}</Suspense>;
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading label="Restoring your secure session…" />;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <PageSuspense><LoginPage /></PageSuspense>} />
      <Route path="/" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
        <Route index element={<PageSuspense><DashboardPage /></PageSuspense>} />
        <Route path="drives" element={<PageSuspense><DrivesPage /></PageSuspense>} />
        <Route path="applications" element={<PageSuspense><ApplicationsPage /></PageSuspense>} />
        <Route path="resumes" element={<PageSuspense><ResumeAnalyzerPage /></PageSuspense>} />
        <Route path="agent" element={<PageSuspense><AgentPage /></PageSuspense>} />
        <Route path="approvals" element={<PageSuspense><ApprovalsPage /></PageSuspense>} />
        <Route path="emails" element={<PageSuspense><EmailsPage /></PageSuspense>} />
        <Route path="logs" element={<PageSuspense><LogsPage /></PageSuspense>} />
        <Route path="reports" element={<PageSuspense><ReportsPage /></PageSuspense>} />
        <Route path="settings" element={<PageSuspense><SettingsPage /></PageSuspense>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
