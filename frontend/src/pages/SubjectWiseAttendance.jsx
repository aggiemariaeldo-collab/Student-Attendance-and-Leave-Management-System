import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import './AdminPages.css'

export default function SubjectWiseAttendance() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [departments, setDepartments] = useState([])
  const [programs, setPrograms] = useState([])
  const [batches, setBatches] = useState([])
  const [semesters, setSemesters] = useState([])
  const [filters, setFilters] = useState({ department_id: '', program_id: '', batch_id: '', semester_id: '' })
  const [students, setStudents] = useState([])

  useEffect(() => {
    // fetch filter options (best-effort)
    async function loadOptions() {
      try {
        const [dres, pres, bres, sres] = await Promise.all([
          fetch('http://127.0.0.1:5001/api/departments').then(r => r.ok ? r.json() : []),
          fetch('http://127.0.0.1:5001/api/programs').then(r => r.ok ? r.json() : []),
          fetch('http://127.0.0.1:5001/api/batches').then(r => r.ok ? r.json() : []),
          fetch('http://127.0.0.1:5001/api/semesters').then(r => r.ok ? r.json() : [])
        ])
        setDepartments(dres || [])
        setPrograms(pres || [])
        setBatches(bres || [])
        setSemesters(sres || [])
      } catch (e) {
        console.error('Failed to load filter options', e)
      }
    }
    loadOptions()
  }, [])

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }))
  }

  const loadStudents = async () => {
    try {
      const params = {}
      Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v })
      // If staff, include faculty_id so backend can restrict to allocations
      if ((user?.userType || '').toLowerCase() === 'staff' || (user?.userType || '').toLowerCase() === 'faculty') {
        params.faculty_id = user.faculty_id || user.facultyId || user.id || user.user_id
        // include coordinator flag if present
        if (user.isBatchCoordinator || user.is_batch_coordinator || user.is_batch_coordinator === true) {
          params.is_batch_coordinator = true
        }
      }
      const q = new URLSearchParams(params).toString()
      const res = await fetch(`http://127.0.0.1:5001/api/students?${q}`)
      if (!res.ok) throw new Error('Failed to fetch students')
      const data = await res.json()
      setStudents(data || [])
    } catch (e) {
      console.error(e)
      setStudents([])
    }
  }

  return (
    <div className="admin-page">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Subject Wise Attendance Report</h1>
      </div>
      <div className="filters-panel">
        <div className="filter-group">
          <label>Department</label>
          <select value={filters.department_id} onChange={e=>handleFilterChange('department_id', e.target.value)} className="filter-input">
            <option value="">All</option>
            {departments.map(d=> <option key={d.department_id} value={d.department_id}>{d.department_name}</option>)}
          </select>
        </div>
        <div className="filter-group">
          <label>Program</label>
          <select value={filters.program_id} onChange={e=>handleFilterChange('program_id', e.target.value)} className="filter-input">
            <option value="">All</option>
            {programs.map(p=> <option key={p.program_id} value={p.program_id}>{p.program_name}</option>)}
          </select>
        </div>
        <div className="filter-group">
          <label>Batch</label>
          <select value={filters.batch_id} onChange={e=>handleFilterChange('batch_id', e.target.value)} className="filter-input">
            <option value="">All</option>
            {batches.map(b=> <option key={b.batch_id} value={b.batch_id}>{b.batch_name}</option>)}
          </select>
        </div>
        <div className="filter-group">
          <label>Semester</label>
          <select value={filters.semester_id} onChange={e=>handleFilterChange('semester_id', e.target.value)} className="filter-input">
            <option value="">All</option>
            {semesters.map(s=> <option key={s.semester_id} value={s.semester_id}>{s.semester_name}</option>)}
          </select>
        </div>
        <div className="filter-group" style={{ alignSelf: 'end', marginTop: 20 }}>
          <button className="btn-primary" onClick={loadStudents}>Filter</button>
        </div>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <table className="class-table">
          <thead>
            <tr>
              <th>Student Name</th>
              <th>Enrollment Number</th>
            </tr>
          </thead>
          <tbody>
            {students.length === 0 && (
              <tr><td colSpan="2">No students found. Apply filters and click Filter.</td></tr>
            )}
                {students.map(st => {
                  const displayName = st.name || st.student_name || st.full_name || ((st.first_name || st.last_name) ? `${st.first_name || ''} ${st.last_name || ''}`.trim() : '')
                  const enrollment = st.enrollment_number || st.roll_no || st.rollnumber || st.roll || ''
                  return (
                    <tr key={st.student_id || st.id}>
                      <td>
                        <a href="#" onClick={(e)=>{ e.preventDefault(); navigate(`/reports/subject-wise/${st.student_id || st.id}`, { state: { semester_id: filters.semester_id || '' } }) }}>
                          {displayName || 'Unnamed Student'}
                        </a>
                      </td>
                      <td>{enrollment}</td>
                    </tr>
                  )
                })}
          </tbody>
        </table>
      </div>
    </div>
  )
}