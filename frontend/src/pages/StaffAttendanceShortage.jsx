import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import './StudentDashboard.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function StaffAttendanceShortage() {
  const { user } = useAuth()
  const facultyId = user?.facultyId || user?.faculty_id || user?.id || user?.user_id
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [rows, setRows] = useState([])

  useEffect(() => {
    const load = async () => {
      if (!facultyId) return
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`${API_BASE}/api/staff/reports/attendance-shortage?faculty_id=${facultyId}`)
        if (!res.ok) throw new Error('Unable to load attendance shortage')
        const json = await res.json()
        setRows(json || [])
      } catch (err) {
        console.error(err)
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [facultyId])

  if (!user || (user.userType || '').toLowerCase() !== 'staff') {
    return <div className="p-6">Only staff users can access this page.</div>
  }

  if (loading) return <div className="p-6">Loading attendance shortage...</div>
  if (error) return <div className="p-6 text-red-500">{error}</div>

  return (
    <div className="student-dashboard p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Students Below 75% Attendance</h1>
        <Link to="/staff/dashboard" className="text-blue-600 hover:text-blue-800 text-sm">← Back to Dashboard</Link>
      </div>
      <div className="card" style={{ marginTop: '20px' }}>
        {rows.length === 0 ? (
          <div style={{ color: '#4b5563' }}>No attendance shortage found for your batch.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="class-table" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th>Student Name</th>
                  <th>Register Number</th>
                  <th>Course Name</th>
                  <th>Attendance %</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={`${row.student_id}-${row.course_name}-${row.attendance_percentage}`}>
                    <td>{row.student_name}</td>
                    <td>{row.register_number}</td>
                    <td>{row.course_name || '—'}</td>
                    <td>{typeof row.attendance_percentage === 'number' ? row.attendance_percentage.toFixed(2) : row.attendance_percentage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
