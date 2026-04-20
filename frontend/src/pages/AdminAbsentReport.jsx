import React, { useEffect, useState } from 'react'

const API_BASE = 'http://127.0.0.1:5001'

export default function AdminAbsentReport() {
  const [departments, setDepartments] = useState([])
  const [programs, setPrograms] = useState([])
  const [semesters, setSemesters] = useState([])
  const [batches, setBatches] = useState([])
  const [filters, setFilters] = useState({
    department_id: '',
    program_id: '',
    semester_id: '',
    batch_id: '',
    date_from: '',
    date_to: ''
  })
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadMasters = async () => {
      try {
        const [d, p, s, b] = await Promise.all([
          fetch(`${API_BASE}/api/departments`),
          fetch(`${API_BASE}/api/programs`),
          fetch(`${API_BASE}/api/semesters`),
          fetch(`${API_BASE}/api/batches`)
        ])
        setDepartments(d.ok ? await d.json() : [])
        setPrograms(p.ok ? await p.json() : [])
        setSemesters(s.ok ? await s.json() : [])
        setBatches(b.ok ? await b.json() : [])
      } catch {
        setDepartments([]); setPrograms([]); setSemesters([]); setBatches([])
      }
    }
    loadMasters()
  }, [])

  const handleFilterChange = (e) => {
    const { name, value } = e.target
    setFilters(prev => ({ ...prev, [name]: value }))
  }

  const load = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filters.department_id) params.set('department_id', filters.department_id)
      if (filters.program_id) params.set('program_id', filters.program_id)
      if (filters.semester_id) params.set('semester_id', filters.semester_id)
      if (filters.batch_id) params.set('batch_id', filters.batch_id)
      if (filters.date_from) params.set('date_from', filters.date_from)
      if (filters.date_to) params.set('date_to', filters.date_to)
      const res = await fetch(`${API_BASE}/api/admin/absent-report?${params.toString()}`)
      if (!res.ok) throw new Error('Failed to load absent report')
      const data = await res.json()
      setRows(Array.isArray(data) ? data : [])
    } catch (e) {
      console.error('AdminAbsentReport load error', e)
      setRows([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const formatDateWithDay = (d) => {
    if (!d) return '-'
    const dt = new Date(d)
    if (Number.isNaN(dt.getTime())) return d
    const day = dt.toLocaleDateString(undefined, { weekday: 'short' })
    const date = dt.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
    return `${date} (${day})`
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Absent Report</h1>
        <div className="text-gray-600 mt-1">
          View absent sessions across batches using filters.
        </div>
      </div>

      <div className="card p-4 mb-4">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
          <select
            name="department_id"
            value={filters.department_id}
            onChange={handleFilterChange}
            className="filter-input"
          >
            <option value="">All Departments</option>
            {departments.map(d => (
              <option key={d.department_id || d.id} value={d.department_id || d.id}>
                {d.department_name || d.name}
              </option>
            ))}
          </select>
          <select
            name="program_id"
            value={filters.program_id}
            onChange={handleFilterChange}
            className="filter-input"
          >
            <option value="">All Programs</option>
            {programs.map(p => (
              <option key={p.program_id || p.id} value={p.program_id || p.id}>
                {p.program_name || p.name}
              </option>
            ))}
          </select>
          <select
            name="semester_id"
            value={filters.semester_id}
            onChange={handleFilterChange}
            className="filter-input"
          >
            <option value="">All Semesters</option>
            {semesters.map(s => (
              <option key={s.semester_id || s.id} value={s.semester_id || s.id}>
                {s.semester_name || s.name}
              </option>
            ))}
          </select>
          <select
            name="batch_id"
            value={filters.batch_id}
            onChange={handleFilterChange}
            className="filter-input"
          >
            <option value="">All Batches</option>
            {batches.map(b => (
              <option key={b.batch_id || b.id} value={b.batch_id || b.id}>
                {b.batch_name || b.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            name="date_from"
            value={filters.date_from}
            onChange={handleFilterChange}
            className="filter-input"
          />
          <input
            type="date"
            name="date_to"
            value={filters.date_to}
            onChange={handleFilterChange}
            className="filter-input"
          />
          <button onClick={load} className="btn-primary">
            Search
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
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Student</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Register No</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Course</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Date / Day</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Period</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ padding: '12px 16px' }}>
                    No absent records found.
                  </td>
                </tr>
              )}
              {rows.map((r, idx) => (
                <tr key={idx}>
                  <td style={{ padding: '10px 16px' }}>{r.student_name || 'Unknown'}</td>
                  <td style={{ padding: '10px 16px' }}>{r.enrollment_number || ''}</td>
                  <td style={{ padding: '10px 16px' }}>{r.course_name || 'Unknown'}</td>
                  <td style={{ padding: '10px 16px' }}>{formatDateWithDay(r.date)}</td>
                  <td style={{ padding: '10px 16px' }}>{r.period || '-'}</td>
                  <td style={{ padding: '10px 16px' }}>{r.status || 'A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

