import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import './Reports.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function SubjectWiseAttendanceMonitoring() {
  const { user } = useAuth()
  const userType = (user?.userType || '').toLowerCase()
  const isAdmin = userType === 'admin'
  const isHod = userType === 'hod'
  const facultyId = user?.facultyId || user?.faculty_id || user?.userId || user?.user_id || null

  const [departments, setDepartments] = useState([])
  const [programs, setPrograms] = useState([])
  const [batches, setBatches] = useState([])
  const [semesters, setSemesters] = useState([])
  const [classes, setClasses] = useState([])
  const [filters, setFilters] = useState({
    department_id: '',
    program_id: '',
    batch_id: '',
    semester_id: '',
    class_id: ''
  })
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [sendingId, setSendingId] = useState(null)
  const [alertSentIds, setAlertSentIds] = useState(new Set())

  useEffect(() => {
    if (!isAdmin && !isHod) return
    const loadFilters = async () => {
      try {
        if (isHod) {
          if (!facultyId) return
          const res = await fetch(`${API_BASE}/api/hod/filter-options?faculty_id=${facultyId}`)
          if (!res.ok) throw new Error('Failed to load filter options')
          const data = await res.json()
          setPrograms(data.programs || [])
          setBatches(data.batches || [])
          setSemesters(data.semesters || [])
          setClasses(data.classes || [])
        } else if (isAdmin) {
          const [deptRes, progRes, batchRes, classRes, semRes] = await Promise.all([
            fetch(`${API_BASE}/api/departments`),
            fetch(`${API_BASE}/api/programs`),
            fetch(`${API_BASE}/api/batches`),
            fetch(`${API_BASE}/api/classes`),
            fetch(`${API_BASE}/api/semesters`)
          ])
          if (!deptRes.ok || !progRes.ok || !batchRes.ok || !classRes.ok || !semRes.ok) {
            throw new Error('Failed to load filter options')
          }
          const [deptData, progData, batchData, classData, semData] = await Promise.all([
            deptRes.json(),
            progRes.json(),
            batchRes.json(),
            classRes.json(),
            semRes.json()
          ])
          setDepartments(deptData || [])
          setPrograms(progData || [])
          setBatches(batchData || [])
          setClasses(classData || [])
          setSemesters(semData || [])
        }
      } catch (e) {
        console.error(e)
      }
    }
    loadFilters()
  }, [isAdmin, isHod, facultyId])

  useEffect(() => {
    if (!isAdmin && !isHod) return
    const loadData = async () => {
      try {
        setLoading(true)
        const params = new URLSearchParams()
        if (isHod && facultyId) {
          params.set('faculty_id', facultyId)
        }
        if (isAdmin && filters.department_id) {
          params.set('department_id', filters.department_id)
        }
        if (filters.program_id) params.set('program_id', filters.program_id)
        if (filters.batch_id) params.set('batch_id', filters.batch_id)
        if (filters.semester_id) params.set('semester_id', filters.semester_id)
        if (filters.class_id) params.set('class_id', filters.class_id)
        const endpoint = isAdmin
          ? `${API_BASE}/api/admin/subject-wise-attendance`
          : `${API_BASE}/api/hod/subject-wise-attendance`
        const res = await fetch(`${endpoint}?${params.toString()}`)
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
    loadData()
  }, [isAdmin, isHod, facultyId, filters.department_id, filters.program_id, filters.batch_id, filters.semester_id, filters.class_id])

  const handleFilterChange = (e) => {
    const { name, value } = e.target
    setFilters(prev => ({ ...prev, [name]: value }))
  }

  const availablePrograms = isAdmin && filters.department_id
    ? programs.filter(p => String(p.department_id) === filters.department_id)
    : programs
  const availableBatches = filters.program_id
    ? batches.filter(b => String(b.program_id) === filters.program_id)
    : batches
  const availableClasses = filters.batch_id
    ? classes.filter(c => String(c.batch_id) === filters.batch_id)
    : classes

  const selectedProgramName = programs.find(p => String(p.program_id) === filters.program_id)?.program_name || 'All'
  const selectedBatchName = batches.find(b => String(b.batch_id) === filters.batch_id)?.batch_name || 'All'
  const selectedClassName = classes.find(c => String(c.class_id) === filters.class_id)?.class_name || 'All'

  // Group rows by student so student details show only once
  const groupedByStudent = React.useMemo(() => {
    const map = new Map()
    for (const r of rows) {
      const key = `${r.student_id ?? r.student_name}-${r.register_number ?? ''}-${r.program_name ?? ''}-${r.batch_name ?? ''}`
      if (!map.has(key)) {
        map.set(key, {
          student_name: r.student_name,
          register_number: r.register_number,
          program_name: r.program_name,
          batch_name: r.batch_name,
          student_id: r.student_id,
          courses: []
        })
      }
      map.get(key).courses.push({
        course_name: r.course_name,
        course_id: r.course_id,
        attendance_percentage: r.attendance_percentage,
        email: r.email,
        ...r
      })
    }
    return Array.from(map.values())
  }, [rows])

  const getAttendanceColor = (pct) => {
    const v = Number(pct) || 0
    if (v > 85) return '#16a34a'       // green
    if (v >= 75) return '#ea580c'      // orange
    return '#dc2626'                   // red
  }

  const formatCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

  const downloadExcel = () => {
    const headers = ['Student Name', 'Register Number', 'Course Name', 'Program', 'Batch', 'Attendance %']
    const lines = [headers.map(formatCsv).join(',')]
    rows.forEach(r => {
      lines.push([
        r.student_name,
        r.register_number,
        r.course_name,
        r.program_name,
        r.batch_name,
        r.attendance_percentage
      ].map(formatCsv).join(','))
    })
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'subject-wise-attendance-monitoring.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const downloadPdf = () => {
    const headers = ['Student Name', 'Register No', 'Course Name', 'Program', 'Batch', 'Attendance %']
    const rowsHtml = rows.map(r => `
      <tr>
        <td style="border:1px solid #ccc;padding:6px;">${r.student_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.register_number}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.course_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.program_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.batch_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.attendance_percentage}</td>
      </tr>
    `).join('')
    const html = `
      <html><head><title>Subject Wise Attendance Monitoring</title>
      <style>
        body{font-family:Arial,sans-serif;margin:16px;}
        table{border-collapse:collapse;width:100%;}
        th,td{border:1px solid #ccc;padding:6px;text-align:left;}
      </style></head>
      <body>
        <h2>Subject Wise Attendance Monitoring</h2>
        <p>Track subject-wise attendance of students and send alerts when attendance approaches the 75% requirement.</p>
        <table>
          <thead>
            <tr>${headers.map(h => `<th style="border:1px solid #ccc;padding:8px;">${h}</th>`).join('')}</tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="6">No data</td></tr>'}</tbody>
        </table>
      </body></html>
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
    const subject = 'Attendance Warning Notice'
    const body = `Dear ${row.student_name || 'Student'},

Your attendance for the subject "${row.course_name}" is currently ${pct}%.
Please note that a minimum of 75% attendance is required to be eligible to write the university examinations.

Kindly improve your attendance to avoid any shortage issues.

Regards,
Department Office`
    setSendingId(`${row.student_id}-${row.course_id}`)
    try {
      const res = await fetch(`${API_BASE}/api/send-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: email, subject, body })
      })
      if (res.ok) {
        setAlertSentIds(prev => {
          const next = new Set(prev)
          next.add(`${row.student_id}-${row.course_id}`)
          return next
        })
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

  if (!isAdmin && !isHod) {
    return <div className="p-6">This page is available only for Admin and HOD users.</div>
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Subject Wise Attendance Monitoring</h1>
          <p className="text-gray-600 mt-1">
            Track subject-wise attendance of students and send alerts when attendance approaches the 75% requirement.
          </p>
        </div>
        <div className="report-action-group">
          <button
            type="button"
            className="report-action-btn report-action-btn--excel"
            onClick={downloadExcel}
            aria-label="Download Excel"
          >
            <span className="sr-only">Download Excel</span>⬇
          </button>
          <button
            type="button"
            className="report-action-btn report-action-btn--pdf"
            onClick={downloadPdf}
            aria-label="Download ODF"
          >
            <span className="sr-only">Download ODF</span>📝
          </button>
        </div>
      </div>

      <div className="attendance-report-filters mt-8">
        {isAdmin && (
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Department</label>
            <select
              name="department_id"
              value={filters.department_id}
              onChange={handleFilterChange}
              className="w-full border border-gray-300 rounded-md px-3 py-2"
            >
              <option value="">All Departments</option>
              {departments.map(d => (
                <option key={d.department_id} value={d.department_id}>{d.department_name}</option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Program</label>
          <select
            name="program_id"
            value={filters.program_id}
            onChange={handleFilterChange}
            className="w-full border border-gray-300 rounded-md px-3 py-2"
          >
            <option value="">All Programs</option>
            {availablePrograms.map(p => (
              <option key={p.program_id} value={p.program_id}>{p.program_name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Batch</label>
          <select
            name="batch_id"
            value={filters.batch_id}
            onChange={handleFilterChange}
            className="w-full border border-gray-300 rounded-md px-3 py-2"
          >
            <option value="">All Batches</option>
            {availableBatches.map(b => (
              <option key={b.batch_id} value={b.batch_id}>{b.batch_name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Semester</label>
          <select
            name="semester_id"
            value={filters.semester_id}
            onChange={handleFilterChange}
            className="w-full border border-gray-300 rounded-md px-3 py-2"
          >
            <option value="">All Semesters</option>
            {semesters.map(s => (
              <option key={s.semester_id} value={s.semester_id}>{s.semester_name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Class</label>
          <select
            name="class_id"
            value={filters.class_id}
            onChange={handleFilterChange}
            className="w-full border border-gray-300 rounded-md px-3 py-2"
          >
            <option value="">All Classes</option>
            {availableClasses.map(c => (
              <option key={c.class_id} value={c.class_id}>{c.class_name}</option>
            ))}
          </select>
        </div>
      </div>

      {(filters.program_id || filters.batch_id || filters.class_id) && (
        <p className="text-sm text-gray-600 mt-6 mb-4">
          Program: <strong>{selectedProgramName}</strong> | Batch: <strong>{selectedBatchName}</strong> | Class: <strong>{selectedClassName}</strong>
        </p>
      )}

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
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Register No</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Course</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Attendance %</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Send Alert</th>
              </tr>
            </thead>
            <tbody>
              {groupedByStudent.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ padding: '12px 16px' }}>No data found.</td>
                </tr>
              )}
              {groupedByStudent.map((group, groupIdx) =>
                group.courses.map((r, courseIdx) => {
                  const pct = Number(r.attendance_percentage) || 0
                  const color = getAttendanceColor(pct)
                  const key = `${r.student_id}-${r.course_id}`
                  const canAlert = pct < 80
                  const alreadySent = alertSentIds.has(key)
                  const isFirstRow = courseIdx === 0
                  return (
                    <tr key={`${groupIdx}-${courseIdx}`}>
                      {isFirstRow ? (
                        <>
                          <td style={{ padding: '10px 16px', verticalAlign: 'top' }} rowSpan={group.courses.length}>
                            {group.student_name}
                          </td>
                          <td style={{ padding: '10px 16px', verticalAlign: 'top' }} rowSpan={group.courses.length}>
                            {group.register_number}
                          </td>
                        </>
                      ) : null}
                      <td style={{ padding: '10px 16px' }}>{r.course_name}</td>
                      <td style={{ padding: '10px 16px', textAlign: 'right', color, fontWeight: 600 }}>
                        {pct}%
                      </td>
                      <td style={{ padding: '10px 16px' }}>
                        {canAlert ? (
                          <button
                            type="button"
                            disabled={sendingId === key || alreadySent}
                            onClick={() => sendAlert(r)}
                            className="px-3 py-1 rounded text-xs font-semibold"
                            style={{
                              backgroundColor: alreadySent ? '#e5e7eb' : '#f97316',
                              color: alreadySent ? '#4b5563' : '#ffffff',
                              cursor: sendingId === key ? 'wait' : 'pointer'
                            }}
                          >
                            {alreadySent ? 'Alert Sent' : sendingId === key ? 'Sending...' : 'Send Alert'}
                          </button>
                        ) : (
                          <span className="text-xs text-gray-400">Not required</span>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

