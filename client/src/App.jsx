import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import Ticker from './components/Ticker';
import VerifyBanner from './components/VerifyBanner';
import Dashboard from './pages/Dashboard';
import Analytics from './pages/Analytics';
const AdminDashboard = lazy(() => import('./pages/AdminDashboard')); // Recharts only loads for admins
import CreateDecision from './pages/CreateDecision';
import DecisionDetails from './pages/DecisionDetails';
import CompareDecision from './pages/CompareDecision';
import ReviewDecision from './pages/ReviewDecision';
import Login from './pages/Login';
import Register from './pages/Register';
import VerifyEmail from './pages/VerifyEmail';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import PublicReport from './pages/PublicReport';

function Protected() {
  const { user, loading } = useAuth();
  if (loading) return <p className="page-note">Loading your account…</p>;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

// Role-based route: only admins get through. The server enforces this too, this just hides the page.
function AdminOnly() {
  const { user } = useAuth();
  return user?.role === 'admin' ? <Outlet /> : <Navigate to="/dashboard" replace />;
}

function GuestOnly() {
  const { user, loading } = useAuth();
  if (loading) return <p className="page-note">Loading…</p>;
  return user ? <Navigate to="/dashboard" replace /> : <Outlet />;
}

export default function App() {
  const { user } = useAuth();
  return (
    <>
      <div className="no-print"><Navbar />{user && <Ticker />}{user && <VerifyBanner />}</div>
      <main className="container">
        <Routes>
          {/* open to everyone */}
          <Route path="/report/:token" element={<PublicReport />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          <Route element={<GuestOnly />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>
          <Route element={<Protected />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route element={<AdminOnly />}>
              <Route path="/admin" element={<Suspense fallback={<p className="page-note">Loading admin tools…</p>}><AdminDashboard /></Suspense>} />
            </Route>
            <Route path="/decisions/new" element={<CreateDecision />} />
            <Route path="/decisions/:id" element={<DecisionDetails />} />
            <Route path="/decisions/:id/compare" element={<CompareDecision />} />
            <Route path="/decisions/:id/review" element={<ReviewDecision />} />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
    </>
  );
}
