import React, { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { FiDownload, FiFileText, FiArrowLeft } from 'react-icons/fi'
import './Reports.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function HodStudentAbsenceDetails() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const facultyId = user?.facultyId || user?.faculty_id || user?.userId || user?.user_id || null
  const state = location.state || {}
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState({
    program_id: state.program_id || '',
    batch_id: state.batch_id || '',
    semester_id: state.semester_id || '',
    class_id: state.class_id || ''
  })
  const [programs, setPrograms] = useState([])
  const [batches, setBatches] = useState([])
  const [semesters, setSemesters] = useState([])
  const [classes, setClasses] = useState([])
  const studentId = state.student_id || new URLSearchParams(location.search).get('student_id')

  useEffect(() => {
    if (!facultyId) return
    fetch(`${API_BASE}/api/hod/filter-options?faculty_id=${facultyId}`)
      .then(r => r.ok ? r.json() : {})
      .then(d => {
        setPrograms(d.programs || [])
        setBatches(d.batches || [])
        setSemesters(d.semesters || [])
        setClasses(d.classes || [])
      })
      .catch(() => {})
  }, [facultyId])

  useEffect(() => {
    if (!facultyId || !studentId) {
      setLoading(false)
      return
    }
    setLoading(true)
    const params = new URLSearchParams({ faculty_id: facultyId, student_id: studentId })
    if (filters.semester_id) params.set('semester_id', filters.semester_id)
    if (filters.batch_id) params.set('batch_id', filters.batch_id)
    if (filters.class_id) params.set('class_id', filters.class_id)
    fetch(`${API_BASE}/api/hod/reports/student-absence-details?${params.toString()}`)
      .then(r => {
        if (!r.ok) throw new Error('Failed to load')
        return r.json()
      })
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [facultyId, studentId, filters.semester_id, filters.batch_id, filters.class_id])

  const handleFilterChange = (e) => {
    const { name, value } = e.target
    setFilters(prev => ({ ...prev, [name]: value }))
  }

  const formatCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const downloadExcel = () => {
    if (!data || !data.rows) return
    const headers = ['Date', 'Day', 'Course / Subject', 'Period', 'Attendance Status']
    const lines = [headers.map(formatCsv).join(',')]
    data.rows.forEach(r => {
      lines.push([r.date, r.day, r.course_name, r.period, r.status].map(formatCsv).join(','))
    })
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `student-absence-details-${studentId}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const downloadPdf = () => {
    if (!data) return
    const headers = ['Date', 'Day', 'Course / Subject', 'Period', 'Status']
    const rowsHtml = (data.rows || []).map(r => `
      <tr>
        <td style="border:1px solid #ccc;padding:6px;">${r.date}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.day}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.course_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.period}</td>
        <td style="border:1px solid #ccc;padding:6px;color:red;">${r.status}</td>
      </tr>
    `).join('')
    const html = `
      <html><head><title>Student Absence Details</title>
      <style>body{font-family:Arial,sans-serif;margin:16px;} table{border-collapse:collapse;width:100%;} th,td{border:1px solid #ccc;padding:6px;text-align:left;}</style></head>
      <body>
        <h2>Student Absence Details</h2>
        <p><strong>Student:</strong> ${data.student?.student_name || ''} | <strong>Register No:</strong> ${data.student?.register_number || ''} | <strong>Program:</strong> ${data.student?.program_name || ''} | <strong>Batch:</strong> ${data.student?.batch_name || ''} | <strong>Semester:</strong> ${data.student?.semester_name || ''}</p>
        <p><strong>Total Absent Days: ${data.total_absent_days ?? 0}</strong></p>
        <table><thead><tr>${headers.map(h => `<th style="border:1px solid #ccc;padding:8px;">${h}</th>`).join('')}</tr></thead><tbody>${rowsHtml || '<tr><td colspan="5">No records</td></tr>'}</tbody></table>
      </body></html>
    `
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(html)
    win.document.close()
    win.focus()
    win.print()
  }

  const availableBatches = filters.program_id ? batches.filter(b => String(b.program_id) === filters.program_id) : batches
  const availableClasses = filters.batch_id ? classes.filter(c => String(c.batch_id) === filters.batch_id) : classes

  if (!user || (user.userType || '').toLowerCase() !== 'hod') {
    return <div className="p-6">This page is available only for HOD users.</div>
  }

  const student = data?.student || {}

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/hod/reports/semester-absent')}
            className="flex items-center gap-2 px-3 py-2 rounded border border-gray-300 bg-white hover:bg-gray-50"
          >
            <FiArrowLeft size={18} />
            Back to Semester Wise Absent Report
          </button>
        </div>
      </div>

      <div className="mb-6">
        <h1 className="text-2xl font-bold">Student Absence Details</h1>
        <p className="text-gray-600 mt-1">Exact days and courses the student was absent.</p>
      </div>

      <div className="attendance-report-filters mb-4">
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

      {loading ? (
        <div>Loading...</div>
      ) : data ? (
        <>
          <div className="card p-4 mb-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
              <div><span className="text-gray-500">Student Name:</span> <strong>{student.student_name}</strong></div>
              <div><span className="text-gray-500">Register Number:</span> <strong>{student.register_number}</strong></div>
              <div><span className="text-gray-500">Program:</span> <strong>{student.program_name}</strong></div>
              <div><span className="text-gray-500">Batch:</span> <strong>{student.batch_name}</strong></div>
              <div><span className="text-gray-500">Semester:</span> <strong>{student.semester_name}</strong></div>
            </div>
            <div className="mt-3 pt-3 border-t border-gray-200">
              <strong className="text-red-600">Total Absent Days: {data.total_absent_days ?? 0}</strong>
            </div>
          </div>

          <div className="mb-4 flex gap-2">
            <button type="button" className="report-action-btn report-action-btn--excel" onClick={downloadExcel}>
              <FiDownload /> Download Excel
            </button>
            <button type="button" className="report-action-btn report-action-btn--pdf" onClick={downloadPdf}>
              <FiFileText /> Download PDF
            </button>
          </div>

          <div className="card p-4">
            <table className="class-table attendance-report-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ padding: '10px 16px', textAlign: 'left' }}>Date</th>
                  <th style={{ padding: '10px 16px', textAlign: 'left' }}>Day</th>
                  <th style={{ padding: '10px 16px', textAlign: 'left' }}>Course / Subject</th>
                  <th style={{ padding: '10px 16px', textAlign: 'left' }}>Period</th>
                  <th style={{ padding: '10px 16px', textAlign: 'left' }}>Attendance Status</th>
                </tr>
              </thead>
              <tbody>
                {(!data.rows || data.rows.length === 0) && (
                  <tr><td colSpan={5} style={{ padding: '12px 16px' }}>No absence records found.</td></tr>
                )}
                {(data.rows || []).map((r, idx) => (
                  <tr key={idx}>
                    <td style={{ padding: '10px 16px' }}>{r.date}</td>
                    <td style={{ padding: '10px 16px' }}>{r.day}</td>
                    <td style={{ padding: '10px 16px' }}>{r.course_name}</td>
                    <td style={{ padding: '10px 16px' }}>{r.period}</td>
                    <td style={{ padding: '10px 16px', color: '#dc2626', fontWeight: 600 }}>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="card p-4 text-gray-500">No data. Go back and select a student from the Semester Wise Absent Report.</div>
      )}
    </div>
  )
}
