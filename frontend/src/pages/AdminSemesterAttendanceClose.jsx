import React, { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import './AdminPages.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function AdminSemesterAttendanceClose() {
  const { user } = useAuth()
  const userType = (user?.userType || '').toLowerCase()
  const isAdmin = userType === 'admin'

  const [semesters, setSemesters] = useState([])
  const [loading, setLoading] = useState(false)
  const [savingId, setSavingId] = useState(null)
  const [error, setError] = useState('')
  const [confirmTarget, setConfirmTarget] = useState(null)
  const [filterYear, setFilterYear] = useState('')
  const [filterSemester, setFilterSemester] = useState('')

  const loadSemesters = async () => {
    if (!isAdmin) return
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`${API_BASE}/api/batches`)
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load batches')
      }
      setSemesters(Array.isArray(data) ? data : [])
    } catch (e) {
      console.error(e)
      setError(e.message || 'Failed to load batches')
      setSemesters([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSemesters()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin])

  const updateAttendanceStatus = async (semesterId, close) => {
    if (!isAdmin || !semesterId) return
    setSavingId(semesterId)
    setError('')
    try {
      const url = close
        ? `${API_BASE}/api/admin/semesters/${semesterId}/close-attendance`
        : `${API_BASE}/api/admin/semesters/${semesterId}/open-attendance`
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_type: 'admin' })
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update semester attendance status')
      }
      await loadSemesters()
    } catch (e) {
      console.error(e)
      setError(e.message || 'Failed to update semester attendance status')
    } finally {
      setSavingId(null)
    }
  }

  if (!isAdmin) {
    return <div className="p-6">Only Admin users can manage semester attendance closing.</div>
  }

  const years = Array.from(
    new Set(
      semesters
        .map((b) => b.start_year)
        .filter((y) => y != null && y !== '')
    )
  ).sort()

  const semestersList = Array.from(
    new Set(
      semesters
        .map((b) => b.current_semester)
        .filter((s) => s != null && s !== '')
    )
  ).sort((a, b) => Number(a) - Number(b))

  const filteredBatches = semesters.filter((b) => {
    const matchYear = filterYear ? String(b.start_year) === String(filterYear) : true
    const matchSem = filterSemester ? String(b.current_semester) === String(filterSemester) : true
    return matchYear && matchSem
  })

  const handleBulkUpdate = async (close) => {
    if (!filteredBatches.length) return
    const label = close ? 'close' : 'reopen'
    if (
      !window.confirm(
        `Are you sure you want to ${label} attendance for ${filteredBatches.length} filtered batch(es)?`
      )
    ) {
      return
    }
    setSavingId(-1) // special flag for bulk
    setError('')
    try {
      // run sequentially to keep load reasonable
      for (const b of filteredBatches) {
        // eslint-disable-next-line no-await-in-loop
        await updateAttendanceStatus(b.batch_id, close)
      }
    } finally {
      setSavingId(null)
    }
  }

  return (
    <div className="p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Batch Attendance Control</h1>
          <p className="text-gray-600 mt-1">
            Close or reopen attendance for each batch / academic year after the exams are completed.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Start Year</label>
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="filter-input text-sm"
            >
              <option value="">All Years</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Current Semester</label>
            <select
              value={filterSemester}
              onChange={(e) => setFilterSemester(e.target.value)}
              className="filter-input text-sm"
            >
              <option value="">All</option>
              {semestersList.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-danger text-xs md:text-sm px-4 py-2"
              disabled={!filteredBatches.length || savingId === -1}
              onClick={() => handleBulkUpdate(true)}
            >
              Close Filtered
            </button>
            <button
              type="button"
              className="btn-primary text-xs md:text-sm px-4 py-2"
              disabled={!filteredBatches.length || savingId === -1}
              onClick={() => handleBulkUpdate(false)}
            >
              Reopen Filtered
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="card p-4 mt-4">
        {loading ? (
          <div>Loading semesters...</div>
        ) : (
          <table className="class-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Batch</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Years</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Current Semester</th>
                <th style={{ padding: '10px 16px', textAlign: 'left' }}>Attendance Status</th>
                <th style={{ padding: '10px 16px', textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredBatches.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ padding: '12px 16px' }}>
                    No batches found for current filters.
                  </td>
                </tr>
              )}
              {filteredBatches.map((s) => {
                const isClosed = Boolean(s.attendance_closed)
                return (
                  <tr key={s.batch_id}>
                    <td style={{ padding: '10px 16px' }}>
                      {s.batch_name}
                    </td>
                    <td style={{ padding: '10px 16px' }}>
                      {s.start_year} - {s.expected_end_year || (s.start_year ? s.start_year + 3 : '')}
                    </td>
                    <td style={{ padding: '10px 16px' }}>
                      {s.current_semester || '—'}
                    </td>
                    <td style={{ padding: '10px 16px' }}>
                      <span
                        className={
                          isClosed ? 'px-2 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-700'
                          : 'px-2 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700'
                        }
                      >
                        {isClosed ? 'Closed' : 'Open'}
                      </span>
                    </td>
                    <td style={{ padding: '10px 16px', textAlign: 'right' }}>
                      {isClosed ? (
                        <button
                          type="button"
                          onClick={() => updateAttendanceStatus(s.batch_id, false)}
                          disabled={savingId === s.batch_id}
                          className="btn-primary"
                        >
                          {savingId === s.batch_id ? 'Updating...' : 'Reopen Attendance'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmTarget(s)}
                          disabled={savingId === s.batch_id}
                          className="btn-danger"
                        >
                          {savingId === s.batch_id ? 'Updating...' : 'Close Attendance'}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
          onClick={() => setConfirmTarget(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl max-w-md w-full mx-4 border border-gray-200"
            style={{
              boxShadow: '0 20px 45px rgba(15,23,42,0.35)',
              borderRadius: '18px',
              overflow: 'hidden'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between px-5 py-4 border-b border-blue-100"
              style={{
                background: 'linear-gradient(135deg, #1d4ed8, #3b82f6)'
              }}
            >
              <div className="flex items-center gap-3">
                <span
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white text-lg font-semibold"
                  aria-hidden="true"
                >
                  !
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Close Semester Attendance
                  </h2>
                  <p className="text-[11px] text-blue-100">
                    This action can be reversed, but blocks all further edits.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="text-blue-100 hover:text-white text-lg leading-none px-1"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="px-5 py-4 bg-white">
              <p className="text-sm text-gray-700 mb-2">
                You are about to close attendance for{' '}
                <span className="font-semibold">{confirmTarget.batch_name}</span>.
              </p>
              <p className="text-xs text-gray-500 mb-4 leading-relaxed">
                After closing, staff will not be able to add or edit attendance for any courses
                in this semester. You can reopen it later from this screen if required.
              </p>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  className="px-4 py-2 text-xs md:text-sm rounded border border-gray-300 text-gray-700 hover:bg-gray-50"
                  onClick={() => setConfirmTarget(null)}
                  disabled={savingId === confirmTarget.batch_id}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="px-4 py-2 text-xs md:text-sm rounded bg-red-600 text-white hover:bg-red-700 disabled:opacity-60 shadow-sm"
                  onClick={async () => {
                    const target = confirmTarget
                    setConfirmTarget(null)
                    await updateAttendanceStatus(target.batch_id, true)
                  }}
                  disabled={savingId === confirmTarget.batch_id}
                >
                  Confirm Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

