import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useParams } from 'react-router-dom'
import { FiFileText, FiDownload } from 'react-icons/fi'
import './Reports.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function StaffBatchAttendanceDefaulters() {
  const { user } = useAuth()
  const { threshold } = useParams()
  const facultyId = user?.facultyId || user?.faculty_id || user?.userId || user?.user_id || null
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [sendingId, setSendingId] = useState(null)

  const numericThreshold = Number(threshold || '75') || 75

  useEffect(() => {
    const load = async () => {
      if (!facultyId) return
      setLoading(true)
      try {
        const params = new URLSearchParams({ faculty_id: facultyId, threshold: String(numericThreshold) })
        const res = await fetch(`${API_BASE}/api/staff/reports/batch-attendance-defaulters?${params.toString()}`)
        if (!res.ok) throw new Error('Failed to load defaulters')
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
  }, [facultyId, numericThreshold])

  const formatCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

  const downloadExcel = () => {
    const headers = ['Student Name', 'Register Number', 'Program', 'Batch', 'Attendance %']
    const lines = [headers.map(formatCsv).join(',')]
    rows.forEach(r => {
      lines.push([
        r.student_name,
        r.register_number,
        r.program_name,
        r.batch_name,
        r.attendance_percentage
      ].map(formatCsv).join(','))
    })
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `batch-attendance-defaulters-below-${numericThreshold}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const downloadPdf = () => {
    const headers = ['Student Name', 'Register No', 'Program', 'Batch', 'Attendance %']
    const rowsHtml = rows.map(r => `
      <tr>
        <td style="border:1px solid #ccc;padding:6px;">${r.student_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.register_number}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.program_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.batch_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.attendance_percentage}</td>
      </tr>
    `).join('')
    const html = `
      <html><head><title>Batch Attendance Defaulters</title>
      <style>body{font-family:Arial,sans-serif;margin:16px;} table{border-collapse:collapse;width:100%;} th,td{border:1px solid #ccc;padding:6px;text-align:left;}</style></head>
      <body><h2>Batch Attendance Defaulters (Below ${numericThreshold}%)</h2><table><thead><tr>${headers.map(h => `<th style="border:1px solid #ccc;padding:8px;">${h}</th>`).join('')}</tr></thead><tbody>${rowsHtml || '<tr><td colspan="5">No data</td></tr>'}</tbody></table></body></html>
    `
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(html)
    win.document.close()
    win.focus()
    win.print()
  }

  const sendAlert = async (row) => {
    const email = (row.email || '').trim()
    if (!email) {
      window.alert('Student email is not available.')
      return
    }
    const pct = Number(row.attendance_percentage) || 0
    const subject = 'Low Attendance Warning'
    const body = `Dear ${row.student_name || 'Student'},

Your overall attendance is currently ${pct}%, which is below the required ${numericThreshold}% threshold.
Please improve your attendance to avoid academic consequences.

Regards,
Batch Coordinator`
    const key = row.student_id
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
          <h1 className="text-2xl font-bold">Batch Attendance Defaulters</h1>
          <p className="text-gray-600 mt-1">
            Students in your batch whose attendance is below {numericThreshold}%.
          </p>
        </div>
        <div className="report-action-group">
          <button type="button" className="report-action-btn report-action-btn--excel" onClick={downloadExcel} aria-label="Download Excel">
            <FiDownload />
          </button>
          <button type="button" className="report-action-btn report-action-btn--pdf" onClick={downloadPdf} aria-label="Download PDF">
            <FiFileText />
          </button>
        </div>
      </div>

      <div className="card p-4">
        {loading ? (
          <div>Loading...</div>
        ) : (
          <table className="class-table attendance-report-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Student Name</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Register Number</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Program</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Batch</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Attendance %</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Alert</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={6} style={{ padding: '12px 16px' }}>No data found.</td></tr>
              )}
              {rows.map((r, idx) => (
                <tr key={idx}>
                  <td style={{ padding: '10px 16px' }}>{r.student_name}</td>
                  <td style={{ padding: '10px 16px' }}>{r.register_number}</td>
                  <td style={{ padding: '10px 16px' }}>{r.program_name}</td>
                  <td style={{ padding: '10px 16px' }}>{r.batch_name}</td>
                  <td style={{ padding: '10px 16px', textAlign: 'right' }}>{r.attendance_percentage}%</td>
                  <td style={{ padding: '10px 16px' }}>
                    <button
                      type="button"
                      disabled={sendingId === r.student_id}
                      onClick={() => sendAlert(r)}
                      className="px-3 py-1 rounded text-xs font-semibold"
                      style={{
                        backgroundColor: '#f97316',
                        color: '#ffffff',
                        cursor: sendingId === r.student_id ? 'wait' : 'pointer'
                      }}
                    >
                      {sendingId === r.student_id ? 'Sending...' : 'Send Alert'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

