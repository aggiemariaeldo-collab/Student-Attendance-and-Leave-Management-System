import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import Layout from './components/Layout'
import Login from './components/Login'
import HodLogin from './components/HodLogin'
import Attendance from './components/Attendance'
import AttendanceMark from './components/AttendanceMark'
import { AuthProvider, useAuth } from './context/AuthContext'

// Import all page components
import Academic from './pages/Academic'
import Batch from './pages/Batch'
import Class from './pages/Class'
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
import CoCurricularLeave from './pages/CoCurricularLeave'
import Reports from './pages/Reports'
import Notification from './pages/Notification'
import LandingPage from './pages/LandingPage'
import SubjectWiseAttendance from './pages/SubjectWiseAttendance'
import StudentCourseAttendance from './pages/StudentCourseAttendance'
import StudentSubjectAttendance from './pages/StudentSubjectAttendance'
import StudentLeaveHistory from './pages/StudentLeaveHistory'
import StudentAbsentSelfReport from './pages/StudentAbsentSelfReport'
import AbsentReport from './pages/AbsentReport'
import AdminAbsentReport from './pages/AdminAbsentReport'
import StaffAbsentReport from './pages/StaffAbsentReport'
import StudentAbsentDetail from './pages/StudentAbsentDetail'
import StudentDashboard from './pages/StudentDashboard'
import StaffDashboard from './pages/StaffDashboard'
import StaffTodayLeaveRequests from './pages/StaffTodayLeaveRequests'
import StaffAttendanceShortage from './pages/StaffAttendanceShortage'
import StaffSemesterAttendanceReport from './pages/StaffSemesterAttendanceReport'
import StaffSemesterAbsentReport from './pages/StaffSemesterAbsentReport'
import StaffSubjectWiseAttendance from './pages/StaffSubjectWiseAttendance'
import StaffBatchAttendanceDefaulters from './pages/StaffBatchAttendanceDefaulters'
import HodDashboard from './pages/HodDashboard'
import HodAttendanceShortage from './pages/HodAttendanceShortage'
import HodSemesterAttendanceReport from './pages/HodSemesterAttendanceReport'
import AdminSemesterAttendanceReport from './pages/AdminSemesterAttendanceReport'
import AdminSemesterAbsentReport from './pages/AdminSemesterAbsentReport'
import AdminDepartmentAttendanceComparison from './pages/AdminDepartmentAttendanceComparison'
import HodSemesterAbsentReport from './pages/HodSemesterAbsentReport'
import HodStudentAbsenceDetails from './pages/HodStudentAbsenceDetails'
import HodDepartmentShortageSummary from './pages/HodDepartmentShortageSummary'
import AdminCompensatory from './pages/AdminCompensatory'
import CompDetail from './pages/CompDetail'
import AdminDashboard from './pages/AdminDashboard'
import AdminSessions from './pages/AdminSessions'
import UnlockRequests from './pages/UnlockRequests'
import DaySubjectAttendance from './pages/DaySubjectAttendance'
import StudentDayAttendance from './pages/StudentDayAttendance'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import SubjectWiseAttendanceMonitoring from './pages/SubjectWiseAttendanceMonitoring'
import AdminSemesterAttendanceClose from './pages/AdminSemesterAttendanceClose'

function ProtectedRoute({ children }) {
  const { isAuthenticated, authChecked } = useAuth()
  if (!authChecked) {
    return null
  }
  return isAuthenticated ? children : <Navigate to="/login" replace />
}

// Keep browser tab title in sync with current menu/page
function TitleUpdater() {
  const location = useLocation()

  useEffect(() => {
    const path = location.pathname

    const map = {
      '/login': 'Login',
      '/hod/login': 'HOD Login',
      '/forgot-password': 'Forgot Password',
      '/reset-password': 'Reset Password',
      '/attendance': 'My Periods',
      '/my-periods': 'My Periods',
      '/attendance/mark': 'Attendance',
      '/attendance/day-subject-attendance': 'Day Subject Attendance',
      '/attendance/unlock-requests': 'Unlock Requests',
      '/attendance/student-day-details': 'Student Day Attendance',
      '/batch': 'Batch',
      '/class': 'Classes',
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
      '/hod/reports/department-shortage-summary': 'Department Attendance Shortage Summary',
      '/staff/dashboard': 'Batch Coordinator Dashboard',
      '/staff/reports/today-leave-requests': 'Leave Requests Today',
      '/staff/reports/attendance-shortage': 'Attendance Shortage',
      '/notification': 'Notification'
      ,
      '/admin/attendance/semester-close': 'Semester Attendance Control'
    }

    const baseTitle = 'Attendance Management System'
    const pageTitle = map[path] || 'Dashboard'
    document.title = `${pageTitle} | ${baseTitle}`
  }, [location.pathname])

  return null
}

function AppContent() {
  const { isAuthenticated, user, authChecked } = useAuth()

  return (
    <Router>
      <TitleUpdater />
      <Routes>
        <Route
          path="/login"
          element={
            authChecked
              ? !isAuthenticated
                ? <Login />
                : (() => {
                    const utype = (user?.userType || '').toLowerCase()
                    if (utype === 'admin') {
                      return <Navigate to="/admin/dashboard" replace />
                    }
                    if (utype === 'student') {
                      return <Navigate to="/student/dashboard" replace />
                    }
                    if (utype === 'hod') {
                      return <Navigate to="/hod/dashboard" replace />
                    }
                    // staff / faculty / batch coordinator and similar roles
                    return <Navigate to="/staff/dashboard" replace />
                  })()
              : null
          }
        />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route
          path="/hod/login"
          element={<HodLogin />}
        />
        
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
          path="/class"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Class />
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
          path="/admin/compensatory"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <AdminCompensatory />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/sessions"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <AdminSessions />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/attendance/unlock-requests"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <UnlockRequests />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <AdminDashboard />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/compdetail"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <CompDetail />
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
          path="/my-periods"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Attendance />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/attendance/mark"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <AttendanceMark />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/attendance/day-subject-attendance"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <DaySubjectAttendance />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/attendance/student-day-details"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StudentDayAttendance />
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
          path="/leave/co-curricular"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <CoCurricularLeave />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={<Navigate to="/reports/attendance" replace />}
        />
        <Route
          path="/reports/attendance"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <Reports.Attendance />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports/subject-wise"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <SubjectWiseAttendance />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports/subject-wise/:studentId"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StudentCourseAttendance />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports/absent"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <AbsentReport />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports/absent/:studentId"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StudentAbsentDetail />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/dashboard"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StudentDashboard />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/subject-attendance"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StudentSubjectAttendance />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/leave-history"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StudentLeaveHistory />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/absent-report"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StudentAbsentSelfReport />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/absent-report"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <AdminAbsentReport />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/absent-report"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StaffAbsentReport />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/dashboard"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StaffDashboard />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/reports/today-leave-requests"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StaffTodayLeaveRequests />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/reports/attendance-shortage"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StaffAttendanceShortage />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/reports/semester-attendance"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StaffSemesterAttendanceReport />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/reports/semester-absent"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StaffSemesterAbsentReport />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/reports/subject-wise-attendance"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StaffSubjectWiseAttendance />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff/reports/batch-attendance-defaulters/:threshold"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <StaffBatchAttendanceDefaulters />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/hod/dashboard"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <HodDashboard />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/hod/attendance-shortage"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <HodAttendanceShortage />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/attendance/subject-wise-attendance"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <SubjectWiseAttendanceMonitoring />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/hod/reports/semester-attendance"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <HodSemesterAttendanceReport />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/reports/semester-attendance"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <AdminSemesterAttendanceReport />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/attendance/semester-close"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <AdminSemesterAttendanceClose />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/hod/reports/semester-absent"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <HodSemesterAbsentReport />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/reports/semester-attendance"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <AdminSemesterAttendanceReport />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/reports/semester-wise-absent"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <AdminSemesterAbsentReport />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/reports/department-attendance-comparison"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <AdminDepartmentAttendanceComparison />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/reports/semester-wise-absent"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <AdminSemesterAbsentReport />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/hod/reports/department-shortage-summary"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <HodDepartmentShortageSummary />
              </Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/hod/reports/student-absence-details"
          element={
            <ProtectedRoute>
              <Layout userName={user?.name || user?.username || 'User'}>
                <HodStudentAbsenceDetails />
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
        
        {/* Home / Landing page as default */}
        <Route
          path="/"
          element={<LandingPage />}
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
