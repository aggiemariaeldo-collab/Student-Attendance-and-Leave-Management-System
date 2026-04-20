import React, { useEffect, useState } from 'react'
import { FiDownload, FiFileText } from 'react-icons/fi'
import { useAuth } from '../context/AuthContext'
import './Reports.css'

const API_BASE = 'http://127.0.0.1:5001'

// Simple SVG bar chart (no external chart library needed)
function DepartmentBarChart({ data }) {
  if (!data || data.length === 0) {
    return <div className="text-gray-500 text-sm">No data to display.</div>
  }
  const maxValue = Math.max(...data.map(d => Number(d.average_attendance) || 0), 100)
  // Increase chart height for better readability of rotated labels
  const chartHeight = 260
  const barWidth = 40
  const gap = 24
  const width = data.length * (barWidth + gap) + gap

  return (
    <svg width={width} height={400}>
      {/* Y-axis labels (0, 25, 50, 75, 100) */}
      {[0, 25, 50, 75, 100].map((tick) => {
        const y = chartHeight - (tick / maxValue) * chartHeight
        return (
          <g key={tick}>
            <line
              x1={0}
              y1={y}
              x2={width}
              y2={y}
              stroke="#e5e7eb"
              strokeWidth="1"
            />
            <text
              x={0}
              y={y - 2}
              fontSize="10"
              fill="#6b7280"
            >
              {tick}%
            </text>
          </g>
        )
      })}

      {data.map((d, index) => {
        const value = Number(d.average_attendance) || 0
        const barHeight = (value / maxValue) * chartHeight
        const x = gap + index * (barWidth + gap)
        const y = chartHeight - barHeight
        return (
          <g key={d.department_id || d.department_name}>
            <rect
              x={x}
              y={y}
              width={barWidth}
              height={barHeight}
              rx={4}
              fill="#2563eb"
            />
            <text
              x={x + barWidth / 2}
              y={y - 6}
              textAnchor="middle"
              fontSize="10"
              fill="#111827"
            >
              {value.toFixed(1)}%
            </text>
            <text
              x={x + barWidth / 2}
              y={chartHeight + 40}
              textAnchor="end"
              fontSize="10"
              fill="#374151"
              transform={`rotate(-45 ${x + barWidth / 2} ${chartHeight + 40})`}
            >
              {d.department_name}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export default function AdminDepartmentAttendanceComparison() {
  const { user } = useAuth()
  const userType = (user?.userType || '').toLowerCase()
  const isAdmin = userType === 'admin'

  const [programs, setPrograms] = useState([])
  const [batches, setBatches] = useState([])
  const [semesters, setSemesters] = useState([])
  const [filters, setFilters] = useState({
    program_id: '',
    batch_id: '',
    semester_id: ''
  })
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!isAdmin) return
    const loadFilters = async () => {
      try {
        const [progRes, batchRes, semRes] = await Promise.all([
          fetch(`${API_BASE}/api/programs`),
          fetch(`${API_BASE}/api/batches`),
          fetch(`${API_BASE}/api/semesters`)
        ])
        if (!progRes.ok || !batchRes.ok || !semRes.ok) {
          throw new Error('Failed to load filter options')
        }
        const [progData, batchData, semData] = await Promise.all([
          progRes.json(),
          batchRes.json(),
          semRes.json()
        ])
        setPrograms(progData || [])
        setBatches(batchData || [])
        setSemesters(semData || [])
      } catch (e) {
        console.error(e)
      }
    }
    loadFilters()
  }, [isAdmin])

  useEffect(() => {
    if (!isAdmin) return
    const loadData = async () => {
      try {
        setLoading(true)
        const params = new URLSearchParams()
        if (filters.program_id) params.set('program_id', filters.program_id)
        if (filters.batch_id) params.set('batch_id', filters.batch_id)
        if (filters.semester_id) params.set('semester_id', filters.semester_id)
        const res = await fetch(`${API_BASE}/api/admin/department-attendance-comparison?${params.toString()}`)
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
    loadData()
  }, [isAdmin, filters.program_id, filters.batch_id, filters.semester_id])

  const handleFilterChange = (e) => {
    const { name, value } = e.target
    setFilters(prev => ({ ...prev, [name]: value }))
  }

  const availableBatches = filters.program_id
    ? batches.filter(b => String(b.program_id) === filters.program_id)
    : batches

  const formatCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

  const downloadExcel = () => {
    const headers = ['Department Name', 'Total Students', 'Average Attendance %']
    const lines = [headers.map(formatCsv).join(',')]
    rows.forEach(r => {
      lines.push([
        r.department_name,
        r.total_students,
        r.average_attendance
      ].map(formatCsv).join(','))
    })
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'department-attendance-comparison.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const downloadPdf = () => {
    const headers = ['Department Name', 'Total Students', 'Average Attendance %']
    const rowsHtml = rows.map(r => `
      <tr>
        <td style="border:1px solid #ccc;padding:6px;">${r.department_name}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.total_students}</td>
        <td style="border:1px solid #ccc;padding:6px;">${r.average_attendance}</td>
      </tr>
    `).join('')
    const html = `
      <html><head><title>Department Attendance Comparison</title>
      <style>
        body{font-family:Arial,sans-serif;margin:16px;}
        table{border-collapse:collapse;width:100%;}
        th,td{border:1px solid #ccc;padding:6px;text-align:left;}
      </style></head>
      <body>
        <h2>Department Attendance Comparison</h2>
        <p>Compare average attendance percentages across departments.</p>
        <table>
          <thead>
            <tr>${headers.map(h => `<th style="border:1px solid #ccc;padding:8px;">${h}</th>`).join('')}</tr>
          </thead>
          <tbody>${rowsHtml || '<tr><td colspan="3">No data</td></tr>'}</tbody>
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

  if (!isAdmin) {
    return <div className="p-6">This report is available only for Admin users.</div>
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Department Attendance Comparison</h1>
          <p className="text-gray-600 mt-1">Compare average attendance percentages across departments.</p>
        </div>
        <div className="report-action-group">
          <button
            type="button"
            className="report-action-btn report-action-btn--excel"
            onClick={downloadExcel}
            aria-label="Download Excel"
          >
            <FiDownload />
          </button>
          <button
            type="button"
            className="report-action-btn report-action-btn--pdf"
            onClick={downloadPdf}
            aria-label="Download ODS"
          >
            <FiFileText />
          </button>
        </div>
      </div>

      <div className="attendance-report-filters">
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">Program</label>
          <select
            name="program_id"
            value={filters.program_id}
            onChange={handleFilterChange}
            className="w-full border border-gray-300 rounded-md px-3 py-2"
          >
            <option value="">All Programs</option>
            {programs.map(p => (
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
      </div>

      <div className="card p-4 mb-6">
        <h2 className="text-lg font-semibold mb-4">Average Attendance by Department</h2>
        {loading ? <div>Loading chart...</div> : <DepartmentBarChart data={rows} />}
      </div>

      <div className="card p-4">
        <h2 className="text-lg font-semibold mb-4">Department Summary</h2>
        {loading ? (
          <div>Loading table...</div>
        ) : (
          <table
            className="class-table attendance-report-table"
            style={{ width: '100%', borderCollapse: 'collapse' }}
          >
            <thead>
              <tr>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Department Name</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Total Students</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Average Attendance %</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={3} style={{ padding: '12px 16px' }}>No data found.</td>
                </tr>
              )}
              {rows.map((r, idx) => (
                <tr key={idx}>
                  <td style={{ padding: '10px 16px' }}>{r.department_name}</td>
                  <td style={{ padding: '10px 16px', textAlign: 'right' }}>{r.total_students}</td>
                  <td style={{ padding: '10px 16px', textAlign: 'right' }}>{r.average_attendance}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

