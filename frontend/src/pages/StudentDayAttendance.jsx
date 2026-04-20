import React, { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { FiArrowLeft, FiCalendar } from 'react-icons/fi'
import { useAuth } from '../context/AuthContext'
import './DaySubjectAttendance.css'

const API_BASE = 'http://127.0.0.1:5001'

const formatDisplayDate = (ymd) => {
  if (!ymd) return '-'
  const [y, m, d] = ymd.split('-')
  return [d, m, y].join('/')
}

export default function StudentDayAttendance() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const params = new URLSearchParams(location.search)
  const studentId = params.get('student_id')
  const date = params.get('date')

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [studentName, setStudentName] = useState('')
  const [enrollmentNumber, setEnrollmentNumber] = useState('')
  const [rows, setRows] = useState([])

  useEffect(() => {
    const fetchData = async () => {
      if (!studentId || !date) {
        setError('Missing student or date information.')
        return
      }
      setLoading(true)
      setError('')
      try {
        const q = new URLSearchParams({ student_id: studentId, date })
        const res = await fetch(`${API_BASE}/api/student-day-attendance?${q.toString()}`)
        const json = await res.json()
        if (!res.ok) {
          throw new Error(json.error || 'Failed to load student day attendance.')
        }
        setStudentName(json.student?.student_name || '')
        setEnrollmentNumber(json.student?.enrollment_number || '')
        setRows(Array.isArray(json.records) ? json.records : [])
      } catch (e) {
        setError(e.message || 'Failed to load student day attendance.')
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [studentId, date])

  const renderStatusText = (s) => {
    if (s === 'P') return 'Present'
    if (s === 'A') return 'Absent'
    if (s === 'L') return 'Leave'
    if (s === 'H') return 'Holiday'
    return 'Not Marked'
  }

  return (
    <div className="day-subject-page">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center justify-center rounded-md border border-gray-300 px-2 py-1 text-sm text-gray-700 hover:bg-gray-50"
          >
            <FiArrowLeft className="mr-1" />
            Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
              <FiCalendar className="text-blue-600" />
              Student Day Attendance
            </h1>
            <p className="text-gray-600 mt-1 text-sm">
              Period-wise attendance for the selected day.
            </p>
          </div>
        </div>
      </div>

      <div className="filter-card" style={{ marginBottom: '16px' }}>
        <div className="filter-card-title">Student Information</div>
        <div className="filter-summary">
          <span><strong>Student:</strong> {studentName || '-'}</span>
          <span><strong>Enrollment No:</strong> {enrollmentNumber || '-'}</span>
          <span><strong>Date:</strong> {formatDisplayDate(date)}</span>
        </div>
      </div>

      <div className="attendance-table-card">
        {error && (
          <div className="table-error">{error}</div>
        )}
        <div className="table-wrap">
          <table className="day-subject-table">
            <thead>
              <tr>
                <th className="period-header">Course</th>
                <th className="period-header">Period</th>
                <th className="period-header">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={3} className="period-cell" style={{ textAlign: 'center', padding: '24px' }}>
                    Loading attendance...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="period-cell" style={{ textAlign: 'center', padding: '24px' }}>
                    No attendance data for this day.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={`${idx}-${r.course_name}-${r.period_name || ''}`}>
                    <td className="period-cell">
                      {r.course_name}
                    </td>
                    <td className="period-cell">
                      {r.period_name || r.period_label || '-'}
                    </td>
                    <td className="period-cell">
                      {renderStatusText(r.status)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

