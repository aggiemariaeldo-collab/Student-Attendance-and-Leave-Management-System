import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { FiDownload, FiFileText } from 'react-icons/fi'
import './Reports.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function StudentAbsentSelfReport() {
  const { user } = useAuth()
  const studentId = user?.studentId
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = async () => {
      if (!studentId) {
        setLoading(false)
        return
      }
      setLoading(true)
      try {
        // fetch student info to get batch
        const sres = await fetch(`${API_BASE}/api/students/${studentId}`)
        let sData = null
        if (sres.ok) {
          sData = await sres.json()
        }
        const batchId = sData?.batch_id || sData?.batchId || null
        const params = new URLSearchParams({ student_id: studentId })
        if (batchId) params.set('batch_id', batchId)
        const res = await fetch(`${API_BASE}/api/student/absent-report?${params.toString()}`)
        if (!res.ok) throw new Error('Failed to load absent report')
        const data = await res.json()
        setRows(Array.isArray(data) ? data : [])
      } catch (e) {
        console.error('StudentAbsentSelfReport load error', e)
        setRows([])
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [studentId])

  if (!user || (user.userType || '').toLowerCase() !== 'student') {
    return <div className="p-6">Absent report is available only for student users.</div>
  }

  const formatDateWithDay = (d) => {
    if (!d) return '-'
    const dt = new Date(d)
    if (Number.isNaN(dt.getTime())) return d
    const day = dt.toLocaleDateString(undefined, { weekday: 'short' })
    const date = dt.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
    return `${date} (${day})`
  }

  const handleDownloadExcel = () => {
    if (!rows || rows.length === 0) return
    const headers = ['Date / Day', 'Course', 'Period', 'Leave Type']
    const lines = [headers.join(',')]
    rows.forEach((r) => {
      const row = [
        `"${String(formatDateWithDay(r.date)).replace(/"/g, '""')}"`,
        `"${String(r.course_name || 'Unknown').replace(/"/g, '""')}"`,
        `"${String(r.period || '-').replace(/"/g, '""')}"`,
        `"${String(r.leave_type || 'Uninformed').replace(/"/g, '""')}"`
      ]
      lines.push(row.join(','))
    })
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'student-absent-report.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleDownloadPdf = () => {
    if (!rows || rows.length === 0) return
    const rowsHtml = rows
      .map((r) => {
        return `<tr>
  <td style="border:1px solid #ccc;padding:6px;">${formatDateWithDay(r.date)}</td>
  <td style="border:1px solid #ccc;padding:6px;">${r.course_name || 'Unknown'}</td>
  <td style="border:1px solid #ccc;padding:6px;">${r.period || '-'}</td>
  <td style="border:1px solid #ccc;padding:6px;">${r.leave_type || 'Uninformed'}</td>
</tr>`
      })
      .join('')

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Student Absent Report</title>
</head>
<body>
  <h2>Student Absent Report</h2>
  <table style="border-collapse:collapse;width:100%;font-size:12px;">
    <thead>
      <tr>
        <th style="border:1px solid #ccc;padding:6px;text-align:left;">Date / Day</th>
        <th style="border:1px solid #ccc;padding:6px;text-align:left;">Course</th>
        <th style="border:1px solid #ccc;padding:6px;text-align:left;">Period</th>
        <th style="border:1px solid #ccc;padding:6px;text-align:left;">Leave Type</th>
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
    a.download = 'student-absent-report.odt'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="p-6">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Absent Report</h1>
          <div className="text-gray-600 mt-1">
            List of days and periods where you were marked absent (only courses from your batch).
          </div>
        </div>
        <div className="report-action-group">
          <button
            type="button"
            className="report-action-btn report-action-btn--excel"
            onClick={handleDownloadExcel}
            aria-label="Download Excel"
            disabled={!rows || rows.length === 0}
          >
            <FiDownload />
          </button>
          <button
            type="button"
            className="report-action-btn report-action-btn--pdf"
            onClick={handleDownloadPdf}
            aria-label="Download PDF"
            disabled={!rows || rows.length === 0}
          >
            <FiFileText />
          </button>
        </div>
      </div>

      <div className="card p-4">
        {loading ? (
          <div>Loading...</div>
        ) : (
          <table className="class-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Date / Day</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Course</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Period</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Leave Type</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: '12px 16px' }}>
                    No absent records found.
                  </td>
                </tr>
              )}
              {rows.map((r, idx) => (
                <tr key={idx}>
                  <td style={{ padding: '10px 16px' }}>{formatDateWithDay(r.date)}</td>
                  <td style={{ padding: '10px 16px' }}>{r.course_name || 'Unknown'}</td>
                  <td style={{ padding: '10px 16px' }}>{r.period || '-'}</td>
                  <td style={{ padding: '10px 16px' }}>{r.leave_type || 'Uninformed'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
