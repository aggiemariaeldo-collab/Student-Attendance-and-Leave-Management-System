import React, { useEffect, useState } from 'react'
import { FiDownload, FiFileText } from 'react-icons/fi'
import { useAuth } from '../context/AuthContext'
import './Reports.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function HodDepartmentShortageSummary() {
  const { user } = useAuth()
  const facultyId = user?.facultyId || user?.faculty_id || user?.userId || user?.user_id || null

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const load = async () => {
      if (!facultyId) return
      setLoading(true)
      try {
        const params = new URLSearchParams({ faculty_id: facultyId })
        const res = await fetch(`${API_BASE}/api/hod/attendance-shortage?${params.toString()}`)
        if (!res.ok) throw new Error('Failed to load report')
        const data = await res.json()
        const withPct = (Array.isArray(data) ? data : []).map((r) => ({
          ...r,
          attendance_percentage: Number(r.attendance_percentage) || 0
        }))
        setRows(withPct)
      } catch (e) {
        console.error('Failed to load department shortage summary', e)
        setRows([])
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [facultyId])

  if (!user || (user.userType || '').toLowerCase() !== 'hod') {
    return <div className="p-6">This page is available only for HOD users.</div>
  }

  const formatCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

  const downloadExcel = () => {
        const headers = ['Student Name', 'Register Number', 'Program', 'Batch', 'Semester', 'Attendance %']
    const lines = [headers.map(formatCsv).join(',')]
    rows.forEach((r) => {
      lines.push(
        [
          r.student_name,
          r.register_number,
          r.program_name,
          r.batch_name,
          r.semester_name,
          r.attendance_percentage
        ]
          .map(formatCsv)
          .join(',')
      )
    })
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'hod-department-attendance-shortage-summary.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const downloadPdf = () => {
    const headers = ['Student Name', 'Register No', 'Program', 'Batch', 'Semester', 'Attendance %']
    const rowsHtml = rows
      .map(
        (r) => `
      <tr>
        <td style="border:1px solid #ccc;padding:6px;">${r.student_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.register_number}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.program_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.batch_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.semester_name}</td>
        <td style="border:1px solid #ccc;padding:6px;text-align:right;">${r.attendance_percentage}</td>
      </tr>
    `
      )
      .join('')
    const html = `
      <html><head><title>Department Attendance Shortage Summary</title>
      <style>body{font-family:Arial,sans-serif;margin:16px;} table{border-collapse:collapse;width:100%;} th,td{border:1px solid #ccc;padding:6px;text-align:left;}</style></head>
      <body><h2>Department Attendance Shortage Summary</h2><table><thead><tr>${headers
        .map((h) => `<th style="border:1px solid #ccc;padding:8px;">${h}</th>`)
        .join('')}</tr></thead><tbody>${rowsHtml || '<tr><td colspan="5">No data</td></tr>'}</tbody></table></body></html>
    `
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(html)
    win.document.close()
    win.focus()
    win.print()
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Department Attendance Shortage Summary</h1>
          <p className="text-gray-600 mt-1">
            Students in the department with attendance below the required 75% threshold.
          </p>
        </div>
        <div className="report-action-group">
          <button
            type="button"
            className="report-action-btn report-action-btn--excel"
            onClick={downloadExcel}
            aria-label="Download Excel"
          >
            <FiDownload />
          </button>
          <button
            type="button"
            className="report-action-btn report-action-btn--pdf"
            onClick={downloadPdf}
            aria-label="Download PDF"
          >
            <FiFileText />
          </button>
        </div>
      </div>

      <div className="card p-4">
        {loading ? (
          <div>Loading...</div>
        ) : (
          <table
            className="class-table attendance-report-table"
            style={{ width: '100%', borderCollapse: 'collapse' }}
          >
            <thead>
              <tr>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Student Name</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Register Number</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Program</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Batch</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Semester</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Attendance %</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    style={{ padding: '12px 16px', textAlign: 'center', color: '#6b7280' }}
                  >
                    No students found below the threshold.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.student_id}>
                    <td style={{ padding: '10px 16px' }}>{r.student_name}</td>
                    <td style={{ padding: '10px 16px' }}>{r.register_number}</td>
                    <td style={{ padding: '10px 16px' }}>{r.program_name}</td>
                    <td style={{ padding: '10px 16px' }}>{r.batch_name}</td>
                    <td style={{ padding: '10px 16px' }}>{r.semester_name}</td>
                    <td
                      style={{
                        padding: '10px 16px',
                        textAlign: 'right',
                        color:
                          r.attendance_percentage < 65
                            ? '#b91c1c'
                            : '#d97706'
                      }}
                    >
                      {r.attendance_percentage}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

