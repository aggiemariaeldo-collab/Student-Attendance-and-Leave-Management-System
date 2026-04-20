import React, { useEffect, useState } from 'react'
import { useParams, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function StudentCourseAttendance() {
  const { studentId } = useParams()
  const location = useLocation()
  const semesterId = location.state?.semester_id || ''
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [subjects, setSubjects] = useState([])
  const [student, setStudent] = useState(null)

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        // fetch student basic info (best-effort)
        const sres = await fetch(`/api/students/${studentId}`)
        if (sres.ok) {
          const sdata = await sres.json()
          setStudent(sdata)
        }

        // fetch subject-wise attendance for the student for semester
        const params = { student_id: studentId, semester_id: semesterId }
        if ((user?.userType || '').toLowerCase() === 'staff' || (user?.userType || '').toLowerCase() === 'faculty') {
          params.faculty_id = user.faculty_id || user.facultyId || user.id || user.user_id
          if (user.isBatchCoordinator || user.is_batch_coordinator || user.is_batch_coordinator === true) {
            params.is_batch_coordinator = true
          }
        }
        const qs = new URLSearchParams(params).toString()
        const res = await fetch(`http://127.0.0.1:5001/api/student/subject-attendance?${qs}`)
        if (!res.ok) throw new Error('Failed')
        const data = await res.json()
        // expected data: [{ subject_name, attendance_percentage }]
        setSubjects(data)
      } catch (err) {
        console.error(err)
        setSubjects([])
      } finally {
        setLoading(false)
      }
    }
    if (studentId) load()
  }, [studentId, semesterId])

  const sendMail = async () => {
    if (!student || !student.email) return alert('Student email not available')
    const body = {
      to: student.email,
      subject: 'Attendance Shortage Alert',
      body: `Dear ${student.name || 'Student'},\n\nYour attendance percentage is below the required 75% for university exam eligibility.\n\nPlease improve your attendance to meet university requirements.\n\nRegards,\nAdmin\nRajagiri College of Management and Applied Sciences`
    }
    try {
      const res = await fetch('/api/send-email', { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify(body) })
      if (res.ok) {
        alert('Alert email sent')
      } else {
        const txt = await res.text()
        alert('Failed to send email: ' + txt)
      }
    } catch (err) {
      console.error(err)
      alert('Failed to send email')
    }
  }

  const overallLow = subjects.some(s => (s.attendance_percentage ?? s.percentage ?? 100) < 75)

  return (
    <div className="page-container">
      <div className="card" style={{ padding: 20 }}>
        {/* Student heading */}
        <div style={{ marginBottom: 16 }}>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: '#07203f' }}>
            { (student?.name || `${student?.first_name || ''} ${student?.last_name || ''}`).toUpperCase() || 'STUDENT' }
          </h1>
          <div style={{ color: '#475569', marginTop: 6 }}>
            {student?.department_name ? `${student.department_name} • ` : ''}{student?.program_name || ''}
          </div>
          {overallLow && (
            <div style={{ marginTop: 12, color: '#b91c1c', fontWeight: 600 }}>
              Warning: This student has attendance below 75% in one or more subjects.
            </div>
          )}
        </div>

        {/* Send Mail button */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
          {overallLow && <button onClick={sendMail} className="btn-primary">Send Mail Alert</button>}
        </div>

        <div style={{ marginTop: 8 }}>
          {loading ? <div>Loading...</div> : (
            <table className="class-table" style={{ marginTop: 8 }}>
              <thead>
                <tr>
                  <th style={{ width: '70%' }}>Courses</th>
                  <th style={{ width: '30%', textAlign: 'right' }}>Attendance %</th>
                </tr>
              </thead>
              <tbody>
                {subjects.length === 0 && <tr><td colSpan={2}>No subject attendance data.</td></tr>}
                {subjects.map((sub, idx) => {
                  const pct = (sub.attendance_percentage ?? sub.percentage ?? 0)
                  const isLow = pct < 75
                  return (
                    <tr key={idx} style={isLow ? { backgroundColor: 'rgba(254,226,226,0.6)' } : {}}>
                      <td style={{ padding: '12px 18px' }}>{sub.subject_name || sub.course_name || sub.course_title || 'Unnamed Course'}</td>
                      <td style={{ padding: '12px 18px', textAlign: 'right', fontWeight: isLow ? 700 : 600, color: isLow ? '#b91c1c' : '#0b4a8b' }}>
                        {Number.isFinite(pct) ? `${parseFloat(pct).toFixed(2)}%` : `${pct}%`}
                        {isLow && <span style={{ marginLeft: 8, color: '#b91c1c', fontWeight: 700, fontSize: 12 }}>Low Attendance</span>}
                      </td>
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


