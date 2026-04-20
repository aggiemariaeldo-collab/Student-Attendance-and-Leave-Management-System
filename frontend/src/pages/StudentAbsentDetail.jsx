import React, { useEffect, useState } from 'react'
import { useParams, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function StudentAbsentDetail() {
  const { studentId } = useParams()
  const location = useLocation()
  const semesterId = location.state?.semester_id || ''
  const { user } = useAuth()
  const [student, setStudent] = useState(null)
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        // fetch student info
        const sres = await fetch(`/api/students/${studentId}`)
        if (sres.ok) setStudent(await sres.json())

        // fetch absent records for student (server should filter by attendance_status=A and semester)
        const params = { student_id: studentId, semester_id: semesterId }
        if ((user?.userType || '').toLowerCase() === 'staff' || (user?.userType || '').toLowerCase() === 'faculty') {
          params.faculty_id = user.faculty_id || user.facultyId || user.id || user.user_id
          if (user.isBatchCoordinator || user.is_batch_coordinator || user.is_batch_coordinator === true) {
            params.is_batch_coordinator = true
          }
        }
        const qs = new URLSearchParams(params).toString()
        const res = await fetch(`http://127.0.0.1:5001/api/reports/absent?${qs}`)
        if (!res.ok) throw new Error('Failed to fetch absent records')
        const data = await res.json()
        // expect array of { session_date, day_name, period_number, course_name }
        // normalize and filter just to be safe
        const absentOnly = (data || []).filter(r => (r.attendance_status || r.status || 'A') === 'A')
        setRecords(absentOnly)
      } catch (err) {
        console.error(err)
        setRecords([])
      } finally {
        setLoading(false)
      }
    }
    if (studentId) load()
  }, [studentId, semesterId])

  return (
    <div className="page-container">
      <div className="card" style={{ padding: 18 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>
          {(student?.name || `${student?.first_name || ''} ${student?.last_name || ''}`).toUpperCase() || 'STUDENT'} - Absent Report
        </h1>
        <div style={{ marginTop: 12 }}>
          {loading ? <div>Loading...</div> : (
            <table className="class-table">
              <thead>
                <tr>
                  <th>Date & Day</th>
                  <th>Period Number</th>
                  <th>Course Name</th>
                </tr>
              </thead>
              <tbody>
                {records.length === 0 && <tr><td colSpan={3}>No absent records found for the selected semester.</td></tr>}
                {records.map((r, idx) => {
                  const date = r.session_date || r.date || r.attendance_date || ''
                  const day = r.day_name || r.day || (date ? new Date(date).toLocaleString(undefined, { weekday: 'long' }) : '')
                  const period = r.period_number || r.period || r.period_name || ''
                  const course = r.subject_name || r.course_name || r.course_title || ''
                  return (
                    <tr key={idx}>
                      <td>{date} {day ? ` • ${day}` : ''}</td>
                      <td>{period}</td>
                      <td>{course}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}


