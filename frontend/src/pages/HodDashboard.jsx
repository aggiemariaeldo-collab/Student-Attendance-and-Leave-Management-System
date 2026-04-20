import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import './StudentDashboard.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function HodDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const facultyId = user?.facultyId || user?.faculty_id || user?.id || user?.user_id || null
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)

  useEffect(() => {
    const load = async () => {
      if (!facultyId) {
        setLoading(false)
        setData({ error: 'No faculty mapping found for this HOD user.' })
        return
      }
      setLoading(true)
      try {
        const res = await fetch(`${API_BASE}/api/hod/dashboard-summary?faculty_id=${facultyId}`)
        if (!res.ok) throw new Error('Failed to load')
        const json = await res.json()
        setData(json)
      } catch (err) {
        console.error(err)
        setData({ error: err.message })
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [facultyId])

  if (!user || (user.userType || '').toLowerCase() !== 'hod') {
    return <div className="p-6">HOD dashboard is available only for HOD users.</div>
  }

  if (loading) return <div className="p-6">Loading...</div>
  if (!data) return <div className="p-6">No data</div>
  if (data.error) return <div className="p-6 text-red-600">{data.error}</div>

  return (
    <div className="student-dashboard p-6">
      <h1 className="text-2xl font-bold">HOD Dashboard</h1>
      <div className="summary-grid" style={{ marginTop: 12 }}>
        <div className="card">
          <div className="label">Total Programs</div>
          <div className="value">{data.total_programs}</div>
        </div>
        <div className="card">
          <div className="label">Total Staff</div>
          <div className="value">{data.total_staff}</div>
        </div>
        <div className="card">
          <div className="label">Total Students</div>
          <div className="value">{data.total_students}</div>
        </div>
        <div className="card">
          <div className="label">Total Courses</div>
          <div className="value">{data.total_courses}</div>
        </div>
        <div
          className="card"
          role="button"
          onClick={() => navigate('/hod/attendance-shortage')}
          style={{ cursor: 'pointer' }}
        >
          <div className="label">Students &lt; 75%</div>
          <div className="value" style={{ color: (data.students_below_75 || 0) > 0 ? '#dc2626' : undefined }}>
            {data.students_below_75 ?? 0}
          </div>
        </div>
      </div>
    </div>
  )
}

