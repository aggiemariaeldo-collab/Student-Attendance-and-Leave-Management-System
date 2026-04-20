import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'

const API_BASE = 'http://127.0.0.1:5001'

export default function StaffAbsentReport() {
  const { user } = useAuth()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [searchTerm, setSearchTerm] = useState('')

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams()
        const fid =
          user?.faculty_id ||
          user?.facultyId ||
          user?.id ||
          user?.user_id
        if (fid) {
          params.set('faculty_id', fid)
        }
        const res = await fetch(`${API_BASE}/api/staff/absent-report?${params.toString()}`)
        if (!res.ok) throw new Error('Failed to load absent report')
        const data = await res.json()
        setRows(Array.isArray(data) ? data : [])
      } catch (e) {
        console.error('StaffAbsentReport load error', e)
        setRows([])
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [user])

  const formatDateWithDay = (d) => {
    if (!d) return '-'
    const dt = new Date(d)
    if (Number.isNaN(dt.getTime())) return d
    const day = dt.toLocaleDateString(undefined, { weekday: 'short' })
    const date = dt.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
    return `${date} (${day})`
  }

  // Apply simple student filter first (by name or register number)
  const filteredRowsByStudent = React.useMemo(() => {
    const term = (searchTerm || '').trim().toLowerCase()
    if (!term) return rows
    return rows.filter(r => {
      const name = (r.student_name || '').toLowerCase()
      const reg = (r.enrollment_number || '').toLowerCase()
      return name.includes(term) || reg.includes(term)
    })
  }, [rows, searchTerm])

  // Group absent records by student (name + enrollment number), after student filter
  const groupedByStudent = React.useMemo(() => {
    const groups = []
    const index = {}
    filteredRowsByStudent.forEach((r) => {
      const name = r.student_name || 'Unknown'
      const reg = r.enrollment_number || ''
      const key = `${name}__${reg}`
      if (index[key] === undefined) {
        index[key] = groups.length
        groups.push({
          student_name: name,
          enrollment_number: reg,
          records: [r]
        })
      } else {
        groups[index[key]].records.push(r)
      }
    })
    return groups
  }, [filteredRowsByStudent])

  const filteredGroups = React.useMemo(() => {
    if (!fromDate && !toDate) return groupedByStudent
    const inRange = (raw) => {
      const d = (raw || '').slice(0, 10) // assume YYYY-MM-DD from API
      if (fromDate && d < fromDate) return false
      if (toDate && d > toDate) return false
      return true
    }
    return groupedByStudent
      .map(group => ({
        ...group,
        records: group.records.filter(r => inRange(r.date))
      }))
      .filter(group => group.records.length > 0)
  }, [groupedByStudent, fromDate, toDate])

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Absent Report</h1>
        <div className="text-gray-600 mt-1">
          Absent sessions for students in your coordinated batch.
        </div>
      </div>

      <div className="card p-4">
        {loading ? (
          <div>Loading...</div>
        ) : (
          <>
          <div className="mb-3 flex flex-wrap gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1">From Date</label>
              <input
                type="date"
                className="filter-input text-sm"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1">To Date</label>
              <input
                type="date"
                className="filter-input text-sm"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
            <div style={{ minWidth: 220 }}>
              <label className="block text-xs font-semibold text-gray-500 mb-1">Search Student / Register No</label>
              <input
                type="text"
                className="filter-input text-sm"
                placeholder="Type name or register no..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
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
              {filteredGroups.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ padding: '12px 16px' }}>
                    No absent records found.
                  </td>
                </tr>
              )}
              {filteredGroups.map((group, gIdx) =>
                group.records.map((r, idx) => (
                  <tr key={`${gIdx}-${idx}`}>
                    {idx === 0 && (
                      <>
                        <td rowSpan={group.records.length} style={{ padding: '10px 16px', verticalAlign: 'top' }}>
                          {group.student_name}
                        </td>
                        <td rowSpan={group.records.length} style={{ padding: '10px 16px', verticalAlign: 'top' }}>
                          {group.enrollment_number}
                        </td>
                      </>
                    )}
                    <td style={{ padding: '10px 16px' }}>{r.course_name || 'Unknown'}</td>
                    <td style={{ padding: '10px 16px' }}>{formatDateWithDay(r.date)}</td>
                    <td style={{ padding: '10px 16px' }}>{r.period || '-'}</td>
                    <td style={{ padding: '10px 16px' }}>
                      <span style={{ color: '#dc2626', fontWeight: 600 }}>
                        {r.status || 'A'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </>
        )}
      </div>
    </div>
  )
}

