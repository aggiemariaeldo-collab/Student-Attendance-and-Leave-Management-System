import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { FiDownload, FiFileText } from 'react-icons/fi'
import './Reports.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function HodAttendanceShortage() {
  const { user } = useAuth()
  const facultyId = user?.facultyId || user?.faculty_id || user?.userId || user?.user_id || null
  const userType = (user?.userType || '').toLowerCase()
  const isHod = userType === 'hod'
  const isAdmin = userType === 'admin'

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

  useEffect(() => {
    const load = async () => {
      if (isHod) {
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
      } else if (isAdmin) {
        try {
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
        } catch (e) {
          console.error(e)
        }
      }
    }
    load()
  }, [facultyId, isHod, isAdmin])

  useEffect(() => {
    const load = async () => {
      if (!isHod && !isAdmin) return
      try {
        setLoading(true)
        const params = new URLSearchParams()
        if (isHod && facultyId) {
          params.set('faculty_id', facultyId)
        }
        if (isAdmin) {
          params.set('role', 'admin')
        }
        if (filters.department_id) params.set('department_id', filters.department_id)
        if (filters.program_id) params.set('program_id', filters.program_id)
        if (filters.batch_id) params.set('batch_id', filters.batch_id)
        if (filters.semester_id) params.set('semester_id', filters.semester_id)
        if (filters.class_id) params.set('class_id', filters.class_id)
        const res = await fetch(`${API_BASE}/api/hod/attendance-shortage?${params.toString()}`)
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
  }, [facultyId, isHod, isAdmin, filters.department_id, filters.program_id, filters.batch_id, filters.semester_id, filters.class_id])

  const handleFilterChange = (e) => {
    const { name, value } = e.target
    setFilters(prev => ({ ...prev, [name]: value }))
  }

  const formatCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const downloadExcel = () => {
    const headers = ['Student Name', 'Register Number', 'Program', 'Batch', 'Semester', 'Class', 'Total Classes', 'Total Present', 'Total Absent', 'Attendance %', 'Status']
    const lines = [headers.map(formatCsv).join(',')]
    rows.forEach(r => {
      lines.push([
        r.student_name,
        r.register_number,
        r.program_name,
        r.batch_name,
        r.semester_name,
        r.class_name,
        r.total_classes,
        r.total_present,
        r.total_absent,
        r.attendance_percentage,
        r.status
      ].map(formatCsv).join(','))
    })
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'hod-attendance-shortage.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const downloadPdf = () => {
    const headers = ['Student Name', 'Register No', 'Program', 'Batch', 'Sem', 'Class', 'Total Classes', 'Present', 'Absent', 'Attendance %', 'Status']
    const rowsHtml = rows.map(r => `
      <tr>
        <td style="border:1px solid #ccc;padding:6px;">${r.student_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.register_number}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.program_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.batch_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.semester_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.class_name || ''}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.total_classes}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.total_present}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.total_absent}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.attendance_percentage}</td>
        <td style="border:1px solid #ccc;padding:6px;color:#dc2626;">${r.status}</td>
      </tr>
    `).join('')
    const html = `
      <html><head><title>Attendance Shortage Report</title>
      <style>body{font-family:Arial,sans-serif;margin:16px;} table{border-collapse:collapse;width:100%;} th,td{border:1px solid #ccc;padding:6px;text-align:left;}</style></head>
      <body><h2>Attendance Shortage (Students &lt; 75%)</h2><table><thead><tr>${headers.map(h => `<th style="border:1px solid #ccc;padding:8px;">${h}</th>`).join('')}</tr></thead><tbody>${rowsHtml || '<tr><td colspan="10">No data</td></tr>'}</tbody></table></body></html>
    `
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(html)
    win.document.close()
    win.focus()
    win.print()
  }

  if (!user || (!isHod && !isAdmin)) {
    return <div className="p-6">This page is available only for authorized users.</div>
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
          <h1 className="text-2xl font-bold">Attendance Shortage</h1>
          <p className="text-gray-600 mt-1">Students whose attendance is below 75% in your department.</p>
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
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Total Present</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Total Absent</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Attendance %</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={10} style={{ padding: '12px 16px' }}>No data found.</td></tr>
              )}
              {rows.map((r, idx) => (
                <tr key={idx}>
                  <td style={{ padding: '10px 16px' }}>{r.student_name}</td>
                  <td style={{ padding: '10px 16px' }}>{r.register_number}</td>
                  <td style={{ padding: '10px 16px' }}>{r.program_name}</td>
                  <td style={{ padding: '10px 16px' }}>{r.batch_name}</td>
                  <td style={{ padding: '10px 16px' }}>{r.semester_name}</td>
                  <td style={{ padding: '10px 16px', textAlign: 'right' }}>{r.total_classes}</td>
                  <td style={{ padding: '10px 16px', textAlign: 'right' }}>{r.total_present}</td>
                  <td style={{ padding: '10px 16px', textAlign: 'right' }}>{r.total_absent}</td>
                  <td style={{ padding: '10px 16px', textAlign: 'right', color: '#dc2626', fontWeight: 600 }}>{r.attendance_percentage}%</td>
                  <td style={{ padding: '10px 16px', color: '#dc2626', fontWeight: 600 }}>{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
