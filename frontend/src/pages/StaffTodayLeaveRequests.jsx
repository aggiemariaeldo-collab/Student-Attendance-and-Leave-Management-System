import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import './StudentDashboard.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function StaffTodayLeaveRequests() {
  const { user } = useAuth()
  const facultyId = user?.facultyId || user?.faculty_id || user?.id || user?.user_id
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [leaves, setLeaves] = useState([])

  useEffect(() => {
    const load = async () => {
      if (!facultyId) return
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`${API_BASE}/api/staff/reports/today-leave-requests?faculty_id=${facultyId}`)
        if (!res.ok) throw new Error('Unable to load leave requests')
        const json = await res.json()
        setLeaves(json || [])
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

  if (loading) return <div className="p-6">Loading leave requests...</div>
  if (error) return <div className="p-6 text-red-500">{error}</div>

  return (
    <div className="student-dashboard p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Student Leave Requests Today</h1>
        <Link to="/staff/dashboard" className="text-blue-600 hover:text-blue-800 text-sm">← Back to Dashboard</Link>
      </div>
      <div className="card" style={{ marginTop: '20px' }}>
        {leaves.length === 0 ? (
          <div style={{ color: '#4b5563' }}>No leave requests recorded for today.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="class-table" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th>Student Name</th>
                  <th>Register Number</th>
                  <th>Leave Type</th>
                  <th>Reason</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {leaves.map((leave) => (
                  <tr key={leave.leave_application_id}>
                    <td>{leave.student_name}</td>
                    <td>{leave.register_number}</td>
                    <td>{leave.leave_type}</td>
                    <td>{leave.reason}</td>
                    <td>{leave.status}</td>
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
