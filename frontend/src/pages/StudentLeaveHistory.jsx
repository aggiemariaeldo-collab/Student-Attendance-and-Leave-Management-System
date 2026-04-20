import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'

const API_BASE = 'http://127.0.0.1:5001'

export default function StudentLeaveHistory() {
  const { user } = useAuth()
  const studentId = user?.studentId
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState([])

  useEffect(() => {
    const load = async () => {
      if (!studentId) {
        setLoading(false)
        setRows([])
        return
      }
      setLoading(true)
      try {
        const params = new URLSearchParams({ student_id: studentId })
        const res = await fetch(`${API_BASE}/api/leave-applications?${params.toString()}`)
        if (!res.ok) throw new Error('Failed to load leave history')
        const data = await res.json()
        const arr = Array.isArray(data) ? data : []
        arr.sort((a, b) => {
          const da = new Date(a.application_date || a.start_date || 0)
          const db = new Date(b.application_date || b.start_date || 0)
          return db - da
        })
        setRows(arr)
      } catch (e) {
        console.error('StudentLeaveHistory load error', e)
        setRows([])
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [studentId])

  if (!user || (user.userType || '').toLowerCase() !== 'student') {
    return <div className="p-6">Leave history is available only for student users.</div>
  }

  const formatDate = (value) => {
    if (!value) return ''
    try {
      const d = new Date(value)
      if (Number.isNaN(d.getTime())) return value
      const day = String(d.getDate()).padStart(2, '0')
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      const month = monthNames[d.getMonth()] || ''
      const year = d.getFullYear()
      return `${day} ${month} ${year}`
    } catch (e) {
      return value
    }
  }

  const normalizeStatus = (status) => {
    const s = (status || '').toString().toLowerCase()
    if (s === 'approved') return 'Approved'
    if (s === 'rejected') return 'Rejected'
    return 'Pending'
  }

  const reviewedByLabel = (row) => {
    if (row.approved_by_name) return row.approved_by_name
    if (row.approved_by) return `ID ${row.approved_by}`
    return '-'
  }

  const reviewedDateValue = (row) => {
    return row.approval_date || row.reviewed_date || null
  }

  return (
    <div className="p-6">
      <div className="mb-4">
        <h1 className="text-2xl font-bold">Leave History</h1>
        <div className="text-gray-600 mt-1">All leave requests you have submitted.</div>
      </div>

      <div className="card p-4">
        {loading ? (
          <div>Loading...</div>
        ) : rows.length === 0 ? (
          <div>No leave history available.</div>
        ) : (
          <table className="class-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Date</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Leave Type</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Reason</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Status</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Reviewed By</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Reviewed Date</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const key = row.leave_application_id || `${row.student_id}-${row.start_date}-${row.leave_type}`
                const statusLabel = normalizeStatus(row.status)
                const reviewedBy = reviewedByLabel(row)
                const reviewedDate = reviewedDateValue(row)
                return (
                  <tr key={key}>
                    <td style={{ padding: '10px 16px' }}>{formatDate(row.start_date)}</td>
                    <td style={{ padding: '10px 16px' }}>{row.leave_type || '-'}</td>
                    <td style={{ padding: '10px 16px' }}>{row.reason || '-'}</td>
                    <td style={{ padding: '10px 16px' }}>{statusLabel}</td>
                    <td style={{ padding: '10px 16px' }}>{reviewedBy}</td>
                    <td style={{ padding: '10px 16px' }}>{reviewedDate ? formatDate(reviewedDate) : '-'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

