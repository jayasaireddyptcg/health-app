import React, { useEffect } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import "./styles/globals.css";

import { Navbar, AppBar } from "./components/Shared";
import ScrollEffects from "./components/ScrollEffects";
import useAuthStore from "./context/AuthStore";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import Subscribe from "./pages/Subscribe";
import Dashboard from "./pages/Dashboard";
import Schedule from "./pages/Schedule";
import LabDashboard from "./pages/LabDashboard";
import LabInfo from "./pages/LabInfo";
import Reports from "./pages/Reports";
import LabReports from "./pages/LabReports";
import ReportDetail from "./pages/ReportDetail";
import LabReportDetail from "./pages/LabReportDetail";
import Orders from "./pages/Orders";
import OrderDetail from "./pages/OrderDetail";
import Profile from "./pages/Profile";
import AdminDashboard from "./pages/AdminDashboard";

function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center px-6" style={{ background: "var(--milk)" }}>
      <div className="max-w-md text-center">
        <div className="text-2xl font-bold mb-2">404</div>
        <div style={{ color: "var(--plum-mid)" }}>Page not found.</div>
      </div>
    </div>
  );
}

function ProtectedRoute({ children, role }) {
  const { isAuthenticated, user } = useAuthStore();
  if (!isAuthenticated) return <Navigate to="/auth" replace />;
  if (user?.role === "admin" && role && role !== "admin") {
    return <Navigate to="/admin" replace />;
  }
  if (role && user?.role !== role) {
    if (user?.role === "admin") return <Navigate to="/admin" replace />;
    return <Navigate to="/" replace />;
  }
  return children;
}

function SessionHydrate() {
  const hydrateSession = useAuthStore((s) => s.hydrateSession);
  useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);
  return null;
}

/** Keeps subscription state fresh for patients after cold load (avoids null / inactive flicker). */
function PatientSubscriptionBootstrap() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const fetchSubscription = useAuthStore((s) => s.fetchSubscription);

  useEffect(() => {
    if (!isAuthenticated || !user || user.role !== "patient") return;
    fetchSubscription();
  }, [isAuthenticated, user?.id, user?.role, fetchSubscription]);

  return null;
}

const MARKETING_PATHS = ["/", "/lab-info"];

function AppRoutes() {
  const { isAuthenticated } = useAuthStore();
  const location = useLocation();
  const isMarketing = MARKETING_PATHS.includes(location.pathname);
  const isMinimal = ["/auth", "/subscribe", "/admin"].includes(location.pathname);

  return (
    <>
      <ScrollEffects />
      <SessionHydrate />
      <PatientSubscriptionBootstrap />
      {isMarketing && <Navbar />}
      {!isMarketing && !isMinimal && isAuthenticated && <AppBar />}
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/lab-info" element={<LabInfo />} />
        <Route
          path="/subscribe"
          element={
            <ProtectedRoute role="patient">
              <Subscribe />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute role="patient">
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/schedule"
          element={
            <ProtectedRoute role="patient">
              <Schedule />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute role="patient">
              <Profile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/lab"
          element={
            <ProtectedRoute role="lab">
              <LabDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute role="patient">
              <Reports />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports/:reportId"
          element={
            <ProtectedRoute role="patient">
              <ReportDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/lab/reports"
          element={
            <ProtectedRoute role="lab">
              <LabReports />
            </ProtectedRoute>
          }
        />
        <Route
          path="/lab/reports/:reportId"
          element={
            <ProtectedRoute role="lab">
              <LabReportDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders"
          element={
            <ProtectedRoute role="patient">
              <Orders />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders/:orderId"
          element={
            <ProtectedRoute role="patient">
              <OrderDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute role="admin">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
