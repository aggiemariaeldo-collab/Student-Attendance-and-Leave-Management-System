import React, { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import './Reports.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function StaffSubjectWiseAttendance() {
  const { user } = useAuth()
  const facultyId = user?.facultyId || user?.faculty_id || user?.userId || user?.user_id || null
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [sendingId, setSendingId] = useState(null)

  useEffect(() => {
    const load = async () => {
      if (!facultyId) return
      setLoading(true)
      try {
        const params = new URLSearchParams({ faculty_id: facultyId })
        const res = await fetch(`${API_BASE}/api/staff/subject-wise-attendance?${params.toString()}`)
        if (!res.ok) throw new Error('Failed to load subject-wise attendance')
        const data = await res.json()
        setRows(Array.isArray(data) ? data : [])
      } catch (e) {
        console.error(e)
        setRows([])
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [facultyId])

  const students = useMemo(() => {
    const byId = {}
    rows.forEach(r => {
      const sid = r.student_id
      if (!byId[sid]) {
        byId[sid] = {
          student_id: sid,
          email: (r.email || '').trim() || null,
          student_name: r.student_name,
          register_number: r.register_number,
          program_name: r.program_name,
          batch_name: r.batch_name,
          courses: {}
        }
      }
      byId[sid].courses[r.course_id] = Number(r.attendance_percentage) || 0
    })
    return Object.values(byId)
  }, [rows])

  const courses = useMemo(() => {
    const map = new Map()
    rows.forEach(r => {
      if (!map.has(r.course_id)) {
        map.set(r.course_id, r.course_name)
      }
    })
    return Array.from(map.entries()).map(([course_id, course_name]) => ({ course_id, course_name }))
  }, [rows])

  const getColor = (pct) => {
    const v = Number(pct) || 0
    if (v > 85) return '#16a34a'
    if (v >= 75) return '#ea580c'
    return '#dc2626'
  }

  const sendAlert = async (student) => {
    const email = (student.email || '').trim()
    if (!email) {
      window.alert('Student email is not available.')
      return
    }
    const lowCourses = courses
      .filter(c => {
        const pct = student.courses[c.course_id] ?? 0
        return pct < 75
      })
      .map(c => `${c.course_name}: ${student.courses[c.course_id] ?? 0}%`)
    if (lowCourses.length === 0) return

    const subject = 'Subject-wise Attendance Warning'
    const body = `Dear ${student.student_name || 'Student'},

Your attendance is below 75% in the following subjects:

${lowCourses.join('\n')}

Please improve your attendance to meet the minimum requirement for university examinations.

Regards,
Batch Coordinator`
    const key = student.student_id
    setSendingId(key)
    try {
      const res = await fetch(`${API_BASE}/api/send-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: email, subject, body })
      })
      if (res.ok) {
        window.alert('Alert email sent successfully.')
      } else {
        const err = await res.json().catch(() => ({}))
        window.alert(err.error || 'Failed to send email.')
      }
    } catch (e) {
      console.error(e)
      window.alert('Failed to send email.')
    } finally {
      setSendingId(null)
    }
  }

  if (!user || (user.userType || '').toLowerCase() !== 'staff') {
    return <div className="p-6">This page is available only for staff users.</div>
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Subject Wise Attendance</h1>
          <p className="text-gray-600 mt-1">
            Subject-wise attendance overview for students in your coordinated batch, with alerts for courses below 75%.
          </p>
        </div>
      </div>

      <div className="card p-4">
        {loading ? (
          <div>Loading...</div>
        ) : (
          <table className="class-table attendance-report-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Student</th>
                {courses.map(c => (
                  <th key={c.course_id} style={{ padding: '10px 16px', textAlign: 'right' }}>{c.course_name}</th>
                ))}
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Alert</th>
              </tr>
            </thead>
            <tbody>
              {students.length === 0 && (
                <tr>
                  <td colSpan={courses.length + 2} style={{ padding: '12px 16px' }}>No data found.</td>
                </tr>
              )}
              {students.map(st => {
                const lowExists = courses.some(c => (st.courses[c.course_id] ?? 0) < 75)
                return (
                  <tr key={st.student_id}>
                    <td style={{ padding: '10px 16px' }}>
                      <div>{st.student_name}</div>
                      <div className="text-xs text-gray-500">{st.register_number}</div>
                    </td>
                    {courses.map(c => {
                      const pct = st.courses[c.course_id] ?? 0
                      return (
                        <td
                          key={c.course_id}
                          style={{
                            padding: '10px 16px',
                            textAlign: 'right',
                            color: getColor(pct),
                            fontWeight: 600
                          }}
                        >
                          {pct}%
                        </td>
                      )
                    })}
                    <td style={{ padding: '10px 16px' }}>
                      {lowExists ? (
                        <button
                          type="button"
                          disabled={sendingId === st.student_id}
                          onClick={() => sendAlert(st)}
                          className="px-3 py-1 rounded text-xs font-semibold"
                          style={{
                            backgroundColor: '#f97316',
                            color: '#ffffff',
                            cursor: sendingId === st.student_id ? 'wait' : 'pointer'
                          }}
                        >
                          {sendingId === st.student_id ? 'Sending...' : 'Send Alert'}
                        </button>
                      ) : (
                        <span className="text-xs text-gray-400">OK</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

