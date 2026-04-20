import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { FiDownload, FiFileText } from 'react-icons/fi'
import './Reports.css'

export default function AbsentReport() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [filters, setFilters] = useState({ department_id: '', program_id: '', batch_id: '', semester_id: '', subject_id: '' })
  const [students, setStudents] = useState([])
  const [loadingStudents, setLoadingStudents] = useState(false)
  const [subjects, setSubjects] = useState([])
  const [departments, setDepartments] = useState([])
  const [programs, setPrograms] = useState([])
  const [batches, setBatches] = useState([])
  const [semesters, setSemesters] = useState([])

  useEffect(() => {
    // load auxiliaries - use absolute backend URLs to avoid relative path issues
    const BASE = 'http://127.0.0.1:5001/api'
    fetch(`${BASE}/subjects`).then(r => r.ok ? r.json() : []).then(setSubjects).catch(() => { })
    fetch(`${BASE}/departments`).then(r => r.ok ? r.json() : []).then(setDepartments).catch(() => { })
    fetch(`${BASE}/programs`).then(r => r.ok ? r.json() : []).then(setPrograms).catch(() => { })
    fetch(`${BASE}/batches`).then(r => r.ok ? r.json() : []).then(setBatches).catch(() => { })
    fetch(`${BASE}/semesters`).then(r => r.ok ? r.json() : []).then(setSemesters).catch(() => { })
  }, [])

  const handle = (e) => setFilters(prev => ({ ...prev, [e.target.name]: e.target.value }))

  // Load students matching filters (for the student list)
  const loadStudents = async () => {
    setLoadingStudents(true)
    try {
      const params = {
        department_id: filters.department_id,
        program_id: filters.program_id,
        batch_id: filters.batch_id,
        semester_id: filters.semester_id
      }
      if ((user?.userType || '').toLowerCase() === 'staff' || (user?.userType || '').toLowerCase() === 'faculty') {
        params.faculty_id = user.faculty_id || user.facultyId || user.id || user.user_id
        if (user.isBatchCoordinator || user.is_batch_coordinator || user.is_batch_coordinator === true) {
          params.is_batch_coordinator = true
        }
      }
      const qs = new URLSearchParams(params).toString()
      const res = await fetch(`http://127.0.0.1:5001/api/students?${qs}`)
      if (!res.ok) throw new Error('Failed to fetch students')
      const data = await res.json()
      setStudents(data || [])
    } catch (err) {
      console.error(err)
      setStudents([])
    } finally {
      setLoadingStudents(false)
    }
  }

  const onStudentClick = (student) => {
    // navigate to student absent detail page, pass semester_id in state
    navigate(`/reports/absent/${student.student_id || student.id}`, { state: { semester_id: filters.semester_id } })
  }

  const getStudentName = (s) =>
    s.name || s.student_name || `${s.first_name || ''} ${s.last_name || ''}`.trim() || 'Unnamed'

  const getStudentRoll = (s) =>
    s.enrollment_number || s.roll_no || s.rollnumber || ''

  const downloadExcel = () => {
    if (!students || students.length === 0) return
    const headers = ['Student Name', 'Roll Number']
    const lines = [headers.join(',')]
    students.forEach((s) => {
      const row = [
        `"${String(getStudentName(s)).replace(/"/g, '""')}"`,
        `"${String(getStudentRoll(s)).replace(/"/g, '""')}"`
      ]
      lines.push(row.join(','))
    })
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'absent-report.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const downloadPdf = () => {
    if (!students || students.length === 0) return
    const rowsHtml = students
      .map((s) => {
        return `<tr>
  <td style="border:1px solid #ccc;padding:6px;">${getStudentName(s)}</td>
  <td style="border:1px solid #ccc;padding:6px;">${getStudentRoll(s)}</td>
</tr>`
      })
      .join('')

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Absent Report</title>
</head>
<body>
  <h2>Absent Report</h2>
  <table style="border-collapse:collapse;width:100%;font-size:12px;">
    <thead>
      <tr>
        <th style="border:1px solid #ccc;padding:6px;text-align:left;">Student Name</th>
        <th style="border:1px solid #ccc;padding:6px;text-align:left;">Roll Number</th>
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
    a.download = 'absent-report.odt'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="page-container">
      <div className="card" style={{ padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <h2 style={{ margin: 0 }}>Absent Report</h2>
          <div className="report-action-group">
            <button
              type="button"
              className="report-action-btn report-action-btn--excel"
              onClick={downloadExcel}
              aria-label="Download Excel"
              disabled={!students || students.length === 0}
            >
              <FiDownload />
            </button>
            <button
              type="button"
              className="report-action-btn report-action-btn--pdf"
              onClick={downloadPdf}
              aria-label="Download PDF"
              disabled={!students || students.length === 0}
            >
              <FiFileText />
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
          <select name="department_id" value={filters.department_id} onChange={handle} className="filter-input">
            <option value="">All Departments</option>
            {departments.map(d => <option key={d.department_id || d.id} value={d.department_id || d.id}>{d.department_name || d.name}</option>)}
          </select>
          <select name="program_id" value={filters.program_id} onChange={handle} className="filter-input">
            <option value="">All Programs</option>
            {programs.map(p => <option key={p.program_id || p.id} value={p.program_id || p.id}>{p.program_name || p.name}</option>)}
          </select>
          <select name="batch_id" value={filters.batch_id} onChange={handle} className="filter-input">
            <option value="">All Batches</option>
            {batches.map(b => <option key={b.batch_id || b.id} value={b.batch_id || b.id}>{b.batch_name || b.name}</option>)}
          </select>
          <select name="semester_id" value={filters.semester_id} onChange={handle} className="filter-input">
            <option value="">All Semesters</option>
            {semesters.map(s => <option key={s.semester_id || s.id} value={s.semester_id || s.id}>{s.semester_name || s.name}</option>)}
          </select>
          <button onClick={loadStudents} className="btn-primary">Search</button>
        </div>

        <div style={{ marginTop: 18 }}>
          {loadingStudents ? <div>Loading students...</div> : (
            <table className="class-table">
              <thead>
                <tr>
                  <th>Student Name</th>
                  <th>Roll Number</th>
                </tr>
              </thead>
              <tbody>
                {students.length === 0 && <tr><td colSpan={2}>No students found. Apply filters and click Search.</td></tr>}
                {students.map((s, idx) => (
                  <tr key={s.student_id || s.id || idx}>
                    <td>
                      <a href="#" onClick={(e) => { e.preventDefault(); onStudentClick(s) }}>
                        {getStudentName(s)}
                      </a>
                    </td>
                    <td>{getStudentRoll(s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}


