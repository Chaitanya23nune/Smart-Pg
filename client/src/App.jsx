import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import PrivateRoute from './components/PrivateRoute';
import RoleSelect from './pages/RoleSelect';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import ManagerDashboard from './pages/ManagerDashboard';
import ResidentDashboard from './pages/ResidentDashboard';
import ResidentPayments from './pages/ResidentPayments';
import { setAuthToken } from './api';

const stored = localStorage.getItem('smart_eb_auth');
if (stored) setAuthToken(stored);

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<RoleSelect />} />
        <Route path="/login/:role" element={<Login />} />
        <Route
          path="/admin"
          element={
            <PrivateRoute role="admin">
              <AdminDashboard />
            </PrivateRoute>
          }
        />
        <Route
          path="/manager"
          element={
            <PrivateRoute role="manager">
              <ManagerDashboard />
            </PrivateRoute>
          }
        />
        <Route
          path="/resident"
          element={
            <PrivateRoute role="resident">
              <ResidentDashboard />
            </PrivateRoute>
          }
        />
        <Route
          path="/resident/payments"
          element={
            <PrivateRoute role="resident">
              <ResidentPayments />
            </PrivateRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
