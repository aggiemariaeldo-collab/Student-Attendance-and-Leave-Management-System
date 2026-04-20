import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { FiDownload, FiFileText } from 'react-icons/fi'
import './Reports.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function HodSemesterAttendanceReport() {
  const { user } = useAuth()
  const facultyId = user?.facultyId || user?.faculty_id || user?.userId || user?.user_id || null
  const [programs, setPrograms] = useState([])
  const [batches, setBatches] = useState([])
  const [semesters, setSemesters] = useState([])
  const [classes, setClasses] = useState([])
  const [filters, setFilters] = useState({
    program_id: '',
    batch_id: '',
    semester_id: '',
    class_id: ''
  })
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [alertSentIds, setAlertSentIds] = useState(new Set())
  const [sendingId, setSendingId] = useState(null)

  useEffect(() => {
    const load = async () => {
      if (!facultyId) return
      try {
        const res = await fetch(`${API_BASE}/api/hod/filter-options?faculty_id=${facultyId}`)
        if (!res.ok) throw new Error('Failed to load filter options')
        const data = await res.json()
        setPrograms(data.programs || [])
        setBatches(data.batches || [])
        setSemesters(data.semesters || [])
        setClasses(data.classes || [])
      } catch (e) {
        console.error(e)
      }
    }
    load()
  }, [facultyId])

  useEffect(() => {
    const load = async () => {
      if (!facultyId) return
      setLoading(true)
      try {
        const params = new URLSearchParams({ faculty_id: facultyId })
        if (filters.program_id) params.set('program_id', filters.program_id)
        if (filters.batch_id) params.set('batch_id', filters.batch_id)
        if (filters.semester_id) params.set('semester_id', filters.semester_id)
        if (filters.class_id) params.set('class_id', filters.class_id)
        const res = await fetch(`${API_BASE}/api/hod/reports/semester-attendance?${params.toString()}`)
        if (!res.ok) throw new Error('Failed to load report')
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
  }, [facultyId, filters.program_id, filters.batch_id, filters.semester_id, filters.class_id])

  const handleFilterChange = (e) => {
    const { name, value } = e.target
    setFilters(prev => ({ ...prev, [name]: value }))
  }

  const getAttendanceStatus = (attendancePercentage) => {
    const pct = Number(attendancePercentage) || 0
    if (pct >= 85) return { label: 'Good', badgeClass: 'badge-success' }
    if (pct >= 75) return { label: 'Warning', badgeClass: 'badge-warning' }
    return { label: 'Shortage', badgeClass: 'badge-danger' }
  }

  const sendAlertEmail = async (r) => {
    const email = (r.email || '').trim()
    if (!email) {
      alert('Student email is not available.')
      return
    }
    const pct = Number(r.attendance_percentage) ?? 0
    const subject = 'Attendance Warning Notice'
    const body = `Dear Student,

Your attendance percentage has dropped below 80%.
Please improve your attendance to avoid shortage issues.

Current Attendance: ${pct}%

Regards,
Department Office`
    setSendingId(r.student_id)
    try {
      const res = await fetch(`${API_BASE}/api/send-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: email, subject, body })
      })
      if (res.ok) {
        setAlertSentIds(prev => new Set(prev).add(r.student_id))
      } else {
        const err = await res.json().catch(() => ({}))
        alert(err.error || 'Failed to send email.')
      }
    } catch (e) {
      console.error(e)
      alert('Failed to send email.')
    } finally {
      setSendingId(null)
    }
  }

  const formatCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const downloadExcel = () => {
    const headers = ['Student Name', 'Register Number', 'Program', 'Batch', 'Semester', 'Total Classes', 'Present Days', 'Absent Days', 'Attendance %', 'Attendance Status']
    const lines = [headers.map(formatCsv).join(',')]
    rows.forEach(r => {
      const status = getAttendanceStatus(r.attendance_percentage)
      lines.push([
        r.student_name,
        r.register_number,
        r.program_name,
        r.batch_name,
        r.semester_name,
        r.total_classes,
        r.present_days,
        r.absent_days,
        r.attendance_percentage,
        status.label
      ].map(formatCsv).join(','))
    })
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'hod-semester-attendance-report.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const downloadPdf = () => {
    const headers = ['Student Name', 'Register No', 'Program', 'Batch', 'Semester', 'Total Classes', 'Present', 'Absent', 'Attendance %', 'Attendance Status']
    const rowsHtml = rows.map(r => {
      const status = getAttendanceStatus(r.attendance_percentage)
      return `
      <tr>
        <td style="border:1px solid #ccc;padding:6px;">${r.student_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.register_number}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.program_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.batch_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.semester_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.total_classes}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.present_days}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.absent_days}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.attendance_percentage}%</td>
        <td style="border:1px solid #ccc;padding:6px;">${status.label}</td>
      </tr>
    `
    }).join('')
    const html = `
      <html><head><title>Semester Wise Attendance Report</title>
      <style>body{font-family:Arial,sans-serif;margin:16px;} table{border-collapse:collapse;width:100%;} th,td{border:1px solid #ccc;padding:6px;text-align:left;}</style></head>
      <body><h2>Semester Wise Attendance Report</h2><table><thead><tr>${headers.map(h => `<th style="border:1px solid #ccc;padding:8px;">${h}</th>`).join('')}</tr></thead><tbody>${rowsHtml || '<tr><td colspan="10">No data</td></tr>'}</tbody></table></body></html>
    `
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(html)
    win.document.close()
    win.focus()
    win.print()
  }

  if (!user || (user.userType || '').toLowerCase() !== 'hod') {
    return <div className="p-6">This report is available only for HOD users.</div>
  }

  const availableBatches = filters.program_id
    ? batches.filter(b => String(b.program_id) === filters.program_id)
    : batches
  const availableClasses = filters.batch_id
    ? classes.filter(c => String(c.batch_id) === filters.batch_id)
    : classes

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Semester Wise Attendance Report</h1>
          <p className="text-gray-600 mt-1">Attendance summary for students in your department.</p>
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

      <div className="attendance-report-filters">
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Program</label>
          <select name="program_id" value={filters.program_id} onChange={handleFilterChange} className="w-full border border-gray-300 rounded-md px-3 py-2">
            <option value="">All Programs</option>
            {programs.map(p => <option key={p.program_id} value={p.program_id}>{p.program_name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Batch</label>
          <select name="batch_id" value={filters.batch_id} onChange={handleFilterChange} className="w-full border border-gray-300 rounded-md px-3 py-2">
            <option value="">All Batches</option>
            {availableBatches.map(b => <option key={b.batch_id} value={b.batch_id}>{b.batch_name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Semester</label>
          <select name="semester_id" value={filters.semester_id} onChange={handleFilterChange} className="w-full border border-gray-300 rounded-md px-3 py-2">
            <option value="">All Semesters</option>
            {semesters.map(s => <option key={s.semester_id} value={s.semester_id}>{s.semester_name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Class</label>
          <select name="class_id" value={filters.class_id} onChange={handleFilterChange} className="w-full border border-gray-300 rounded-md px-3 py-2">
            <option value="">All Classes</option>
            {availableClasses.map(c => <option key={c.class_id} value={c.class_id}>{c.class_name}</option>)}
          </select>
        </div>
      </div>

      <div className="card p-4">
        {loading ? <div>Loading...</div> : (
          <table className="class-table attendance-report-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Student Name</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Register Number</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Program</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Batch</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Semester</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Total Classes</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Present Days</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Absent Days</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Attendance %</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Alert</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Attendance Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={11} style={{ padding: '12px 16px' }}>No data found.</td></tr>
              )}
              {rows.map((r, idx) => {
                const status = getAttendanceStatus(r.attendance_percentage)
                const pct = Number(r.attendance_percentage) || 0
                const showAlertButton = pct < 80
                const sent = r.student_id && alertSentIds.has(r.student_id)
                const sending = sendingId === r.student_id
                return (
                <tr key={idx}>
                  <td style={{ padding: '10px 16px' }}>{r.student_name}</td>
                  <td style={{ padding: '10px 16px' }}>{r.register_number}</td>
                  <td style={{ padding: '10px 16px' }}>{r.program_name}</td>
                  <td style={{ padding: '10px 16px' }}>{r.batch_name}</td>
                  <td style={{ padding: '10px 16px' }}>{r.semester_name}</td>
                  <td style={{ padding: '10px 16px', textAlign: 'right' }}>{r.total_classes}</td>
                  <td style={{ padding: '10px 16px', textAlign: 'right' }}>{r.present_days}</td>
                  <td style={{ padding: '10px 16px', textAlign: 'right' }}>{r.absent_days}</td>
                  <td style={{ padding: '10px 16px', textAlign: 'right' }}>{r.attendance_percentage}%</td>
                  <td style={{ padding: '10px 16px' }}>
                    {showAlertButton && (
                      sent
                        ? <span className="report-mail-btn--sent">Alert Sent</span>
                        : (
                            <button
                              type="button"
                              className="report-mail-btn"
                              disabled={sending}
                              onClick={() => sendAlertEmail(r)}
                            >
                              {sending ? 'Sending...' : 'Send Alert'}
                            </button>
                          )
                    )}
                  </td>
                  <td style={{ padding: '10px 16px' }}>
                    <span className={status.badgeClass}>{status.label}</span>
                  </td>
                </tr>
              )})}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
