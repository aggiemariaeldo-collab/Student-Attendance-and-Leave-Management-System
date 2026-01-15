import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import Layout from './components/Layout'
import Login from './components/Login'
import Attendance from './components/Attendance'
import { AuthProvider, useAuth } from './context/AuthContext'

// Import all page components
import Academic from './pages/Academic'
import Batch from './pages/Batch'
import Department from './pages/Department'
import Semester from './pages/Semester'
import Program from './pages/Program'
import Course from './pages/Course'
import Faculty from './pages/Faculty'
import Student from './pages/Student'
import Allocation from './pages/Allocation'
import FacultyCourseAllocation from './pages/FacultyCourseAllocation'
import BatchCoordinatorAllocation from './pages/BatchCoordinatorAllocation'
import Timetable from './pages/Timetable'
import Leave from './pages/Leave'
import Reports from './pages/Reports'
import Notification from './pages/Notification'

function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth()
  return isAuthenticated ? children : <Navigate to="/login" replace />
}

// Keep browser tab title in sync with current menu/page
function TitleUpdater() {
  const location = useLocation()

  useEffect(() => {
    const path = location.pathname

    const map = {
      '/login': 'Login',
      '/attendance': 'Attendance',
      '/batch': 'Batch',
      '/department': 'Department',
      '/semester': 'Semester',
      '/program': 'Program',
      '/course': 'Course',
      '/faculty': 'Faculty',
      '/student': 'Student',
      '/academic': 'Academic',
      '/allocation': 'Allocation',
      '/allocation/faculty-course': 'Faculty Course Allocation',
      '/allocation/batch-coordinator': 'Batch Coordinator Allocation',
      '/timetable': 'Timetable',
      '/leave': 'Leave',
      '/reports': 'Reports & Analytics',
      '/notification': 'Notification'
    }

    const baseTitle = 'Attendance Management System'
    const pageTitle = map[path] || 'Dashboard'
    document.title = `${pageTitle} | ${baseTitle}`
  }, [location.pathname])

  return null
}

function AppContent() {
  const { isAuthenticated, user } = useAuth()

  return (
    <Router>
      <TitleUpdater />
      <Routes>
        <Route path="/login" element={!isAuthenticated ? <Login /> : <Navigate to="/attendance" replace />} />
        
        {/* Main Module Routes */}
        <Route
          path="/academic"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Academic />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/batch"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Batch />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/department"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Department />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/semester"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Semester />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/program"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Program />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/course"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Course />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/faculty"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Faculty />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Student />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/allocation"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Allocation />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/allocation/faculty-course"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <FacultyCourseAllocation />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/allocation/batch-coordinator"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <BatchCoordinatorAllocation />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/timetable"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Timetable />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/attendance"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Attendance />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/leave"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Leave />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Reports />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/notification"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Notification />
              </Layout>
            </ProtectedRoute>
          }
        />
        
        {/* Default route */}
        <Route
          path="/"
          element={
            isAuthenticated ? (
              <Navigate to="/attendance" replace />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
      </Routes>
    </Router>
  )
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}

export default App
