import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { FiDownload, FiFileText } from 'react-icons/fi'

const API_BASE = 'http://127.0.0.1:5001'

export default function StudentSubjectAttendance() {
  const { user } = useAuth()
  const studentId = user?.studentId
  const [loading, setLoading] = useState(true)
  const [subjects, setSubjects] = useState([])
  const [student, setStudent] = useState(null)

  useEffect(() => {
    const load = async () => {
      if (!studentId) {
        setLoading(false)
        return
      }
      setLoading(true)
      try {
        // fetch student info
        const sres = await fetch(`${API_BASE}/api/students/${studentId}`)
        let sData = null
        if (sres.ok) {
          sData = await sres.json()
          setStudent(sData)
        }

        const semesterId = sData?.current_semester || sData?.currentSemester || sData?.semester_id || null
        const batchId = sData?.batch_id || sData?.batchId || null
        const params = new URLSearchParams({ student_id: studentId })
        if (semesterId) params.set('semester_id', semesterId)
        if (batchId) params.set('batch_id', batchId)
        const res = await fetch(`${API_BASE}/api/student/subject-attendance?${params.toString()}`)
        if (!res.ok) throw new Error('Failed to load subject-wise attendance')
        const data = await res.json()
        setSubjects(Array.isArray(data) ? data : [])
      } catch (e) {
        console.error('StudentSubjectAttendance load error', e)
        setSubjects([])
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [studentId])

  if (!user || (user.userType || '').toLowerCase() !== 'student') {
    return <div className="p-6">Subject-wise attendance is available only for student users.</div>
  }

  const displayName =
    (student?.name ||
      `${student?.first_name || ''} ${student?.last_name || ''}`.trim() ||
      user.name ||
      '').toString()

  const handleDownloadExcel = () => {
    if (!subjects || subjects.length === 0) return
    const headers = ['Course', 'Attendance %']
    const lines = [headers.join(',')]
    subjects.forEach((sub) => {
      const pct = sub.attendance_percentage ?? sub.percentage ?? 0
      const courseName =
        sub.subject_name ||
        sub.course_name ||
        sub.course_title ||
        sub.course_code ||
        'Unnamed Course'
      const row = [
        `"${String(courseName).replace(/"/g, '""')}"`,
        `"${Number.isFinite(pct) ? parseFloat(pct).toFixed(2) : pct}"`
      ]
      lines.push(row.join(','))
    })
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'student-subject-attendance.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleDownloadPdf = () => {
    if (!subjects || subjects.length === 0) return
    const rowsHtml = subjects
      .map((sub) => {
        const pct = sub.attendance_percentage ?? sub.percentage ?? 0
        const courseName =
          sub.subject_name ||
          sub.course_name ||
          sub.course_title ||
          sub.course_code ||
          'Unnamed Course'
        const pctText = Number.isFinite(pct) ? `${parseFloat(pct).toFixed(2)}%` : `${pct}%`
        return `<tr>
  <td style="border:1px solid #ccc;padding:6px;">${courseName}</td>
  <td style="border:1px solid #ccc;padding:6px;text-align:right;">${pctText}</td>
</tr>`
      })
      .join('')

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Student Subject-wise Attendance</title>
</head>
<body>
  <h2>Student Subject-wise Attendance</h2>
  <table style="border-collapse:collapse;width:100%;font-size:12px;">
    <thead>
      <tr>
        <th style="border:1px solid #ccc;padding:6px;text-align:left;">Course</th>
        <th style="border:1px solid #ccc;padding:6px;text-align:right;">Attendance %</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
</body>
</html>`

    const blob = new Blob([html], { type: 'application/vnd.oasis.opendocument.text' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'student-subject-attendance.odt'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="p-6">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Subject-wise Attendance</h1>
          <div className="text-gray-600 mt-1">
            Overview of your attendance percentage in each course.
          </div>
        </div>
        <div className="report-action-group">
          <button
            type="button"
            className="report-action-btn report-action-btn--excel"
            onClick={handleDownloadExcel}
            aria-label="Download Excel"
            disabled={!subjects || subjects.length === 0}
          >
            <FiDownload />
          </button>
          <button
            type="button"
            className="report-action-btn report-action-btn--pdf"
            onClick={handleDownloadPdf}
            aria-label="Download PDF"
            disabled={!subjects || subjects.length === 0}
          >
            <FiFileText />
          </button>
        </div>
      </div>

      {displayName && (
        <div className="mb-3 text-sm text-gray-800">
          <strong>Student:</strong> {displayName}
        </div>
      )}

      <div className="card p-4">
        {loading ? (
          <div>Loading...</div>
        ) : (
          <table className="class-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Course</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Attendance %</th>
              </tr>
            </thead>
            <tbody>
              {subjects.length === 0 && (
                <tr>
                  <td colSpan={2} style={{ padding: '12px 16px' }}>
                    No subject attendance data.
                  </td>
                </tr>
              )}
              {subjects.map((sub, idx) => {
                const pct = sub.attendance_percentage ?? sub.percentage ?? 0
                const courseName =
                  sub.subject_name ||
                  sub.course_name ||
                  sub.course_title ||
                  sub.course_code ||
                  'Unnamed Course'
                return (
                  <tr key={idx}>
                    <td style={{ padding: '10px 16px' }}>{courseName}</td>
                    <td
                      style={{
                        padding: '10px 16px',
                        textAlign: 'right',
                        fontWeight: 600,
                        color: '#0b4a8b'
                      }}
                    >
                      {Number.isFinite(pct) ? `${parseFloat(pct).toFixed(2)}%` : `${pct}%`}
                    </td>
                  </tr>
                )
              })}
              {subjects.length > 0 && (() => {
                const sumPct = subjects.reduce((acc, s) => {
                  const p = s.attendance_percentage ?? s.percentage ?? 0
                  const num = parseFloat(p)
                  return acc + (!Number.isNaN(num) ? num : 0)
                }, 0)
                const divisor = subjects.length || 1
                const overallPct = sumPct / divisor
                return (
                  <tr>
                    <td
                      style={{
                        padding: '12px 16px',
                        textAlign: 'left',
                        fontWeight: 600,
                        borderTop: '1px solid #e5e7eb'
                      }}
                    >
                      Total Subjects: {subjects.length}
                    </td>
                    <td
                      style={{
                        padding: '12px 16px',
                        textAlign: 'right',
                        fontWeight: 700,
                        color: '#0b4a8b',
                        borderTop: '1px solid #e5e7eb'
                      }}
                    >
                      Overall Attendance: {Math.round(overallPct)}%
                    </td>
                  </tr>
                )
              })()}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

