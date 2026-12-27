import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import PatientsPage from './pages/PatientsPage'
import PatientDetailPage from './pages/PatientDetailPage'
import AnalyzePage from './pages/AnalyzePage'
import SizeAnalysisPage from './pages/SizeAnalysisPage'
import ScanDetailPage from './pages/ScanDetailPage'
import ComparePage from './pages/ComparePage'
import ReportsPage from './pages/ReportsPage'
import ProfilePage from './pages/ProfilePage'
import SystemInfoPage from './pages/SystemInfoPage'

function ProtectedLayout({ children }) {
  return (
    <ProtectedRoute>
      <Layout>{children}</Layout>
    </ProtectedRoute>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/dashboard"
        element={
          <ProtectedLayout>
            <DashboardPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/patients"
        element={
          <ProtectedLayout>
            <PatientsPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/patients/:id"
        element={
          <ProtectedLayout>
            <PatientDetailPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/analyze"
        element={
          <ProtectedLayout>
            <AnalyzePage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/size-analysis"
        element={
          <ProtectedLayout>
            <SizeAnalysisPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/scans/:id"
        element={
          <ProtectedLayout>
            <ScanDetailPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/compare"
        element={
          <ProtectedLayout>
            <ComparePage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/reports"
        element={
          <ProtectedLayout>
            <ReportsPage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedLayout>
            <ProfilePage />
          </ProtectedLayout>
        }
      />
      <Route
        path="/system"
        element={
          <ProtectedLayout>
            <SystemInfoPage />
          </ProtectedLayout>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
