import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { FiDownload, FiFileText } from 'react-icons/fi'
import './Reports.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function HodSemesterAbsentReport() {
  const { user } = useAuth()
  const navigate = useNavigate()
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
        const res = await fetch(`${API_BASE}/api/hod/reports/semester-absent?${params.toString()}`)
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

  const formatCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const downloadExcel = () => {
    const headers = ['Student Name', 'Register Number', 'Program', 'Batch', 'Semester', 'Total Classes', 'Total Absent Days']
    const lines = [headers.map(formatCsv).join(',')]
    rows.forEach(r => {
      lines.push([
        r.student_name,
        r.register_number,
        r.program_name,
        r.batch_name,
        r.semester_name,
        r.total_classes,
        r.total_absent_days
      ].map(formatCsv).join(','))
    })
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'hod-semester-absent-report.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const downloadPdf = () => {
    const headers = ['Student Name', 'Register No', 'Program', 'Batch', 'Semester', 'Total Classes', 'Total Absent Days']
    const rowsHtml = rows.map(r => `
      <tr>
        <td style="border:1px solid #ccc;padding:6px;">${r.student_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.register_number}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.program_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.batch_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.semester_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.total_classes}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.total_absent_days}</td>
      </tr>
    `).join('')
    const html = `
      <html><head><title>Semester Wise Absent Report</title>
      <style>body{font-family:Arial,sans-serif;margin:16px;} table{border-collapse:collapse;width:100%;} th,td{border:1px solid #ccc;padding:6px;text-align:left;}</style></head>
      <body><h2>Semester Wise Absent Report</h2><table><thead><tr>${headers.map(h => `<th style="border:1px solid #ccc;padding:8px;">${h}</th>`).join('')}</tr></thead><tbody>${rowsHtml || '<tr><td colspan="7">No data</td></tr>'}</tbody></table></body></html>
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

  const openAbsenceDetails = (r) => {
    if (!r.student_id) return
    navigate('/hod/reports/student-absence-details', {
      state: {
        student_id: r.student_id,
        student_name: r.student_name,
        register_number: r.register_number,
        program_name: r.program_name,
        batch_name: r.batch_name,
        semester_name: r.semester_name,
        program_id: filters.program_id,
        batch_id: filters.batch_id,
        semester_id: filters.semester_id,
        class_id: filters.class_id
      }
    })
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Semester Wise Absent Report</h1>
          <p className="text-gray-600 mt-1">Absent statistics for students in your department.</p>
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
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Total Absent Days</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={7} style={{ padding: '12px 16px' }}>No data found.</td></tr>
              )}
              {rows.map((r, idx) => (
                <tr key={idx}>
                  <td
                    style={{ padding: '10px 16px', cursor: r.student_id ? 'pointer' : 'default', textDecoration: r.student_id ? 'underline' : 'none', color: r.student_id ? '#2563eb' : 'inherit' }}
                    onClick={() => r.student_id && openAbsenceDetails(r)}
                    role={r.student_id ? 'button' : undefined}
                  >
                    {r.student_name}
                  </td>
                  <td style={{ padding: '10px 16px' }}>{r.register_number}</td>
                  <td style={{ padding: '10px 16px' }}>{r.program_name}</td>
                  <td style={{ padding: '10px 16px' }}>{r.batch_name}</td>
                  <td style={{ padding: '10px 16px' }}>{r.semester_name}</td>
                  <td style={{ padding: '10px 16px', textAlign: 'right' }}>{r.total_classes}</td>
                  <td
                    style={{ padding: '10px 16px', textAlign: 'right', cursor: r.student_id ? 'pointer' : 'default', textDecoration: r.student_id ? 'underline' : 'none', color: r.student_id ? '#dc2626' : 'inherit', fontWeight: r.student_id ? 600 : 400 }}
                    onClick={() => r.student_id && openAbsenceDetails(r)}
                    role={r.student_id ? 'button' : undefined}
                  >
                    {r.total_absent_days}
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
