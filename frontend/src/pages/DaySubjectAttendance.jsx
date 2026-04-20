import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FiCalendar, FiSearch, FiX, FiDownload, FiFileText } from 'react-icons/fi'
import { useAuth } from '../context/AuthContext'
import './Reports.css'
import './DaySubjectAttendance.css'

const API_BASE = 'http://127.0.0.1:5001'

const toYMD = (d) => {
  if (!d) return ''
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const DaySubjectAttendance = () => {
  const { user } = useAuth()
  const userType = (user?.userType || '').toLowerCase()
  const isAdmin = userType === 'admin'
  const isStaff = userType === 'staff' || userType === 'faculty'
  const isHod = userType === 'hod'
  const facultyId = user?.facultyId || user?.faculty_id || user?.userId || user?.user_id || null

  const [departments, setDepartments] = useState([])
  const [programs, setPrograms] = useState([])
  const [batches, setBatches] = useState([])
  const [classes, setClasses] = useState([])
  const [semesters, setSemesters] = useState([])

  const [selectedDepartment, setSelectedDepartment] = useState('')
  const [selectedProgram, setSelectedProgram] = useState('')
  const [selectedBatch, setSelectedBatch] = useState('')
  const [selectedSemester, setSelectedSemester] = useState('')
  const [selectedClass, setSelectedClass] = useState('')
  const [selectedDate, setSelectedDate] = useState(toYMD(new Date()))

  const [subjectSummary, setSubjectSummary] = useState([])
  const [isHoliday, setIsHoliday] = useState(false)
  const [cellPopup, setCellPopup] = useState(null)

  const [coordinatorScope, setCoordinatorScope] = useState(null)
  const [students, setStudents] = useState([])
  const [subjects, setSubjects] = useState([])
  const [attendanceMap, setAttendanceMap] = useState({})
  const [timetableSessions, setTimetableSessions] = useState([])
  const [unmarkedPeriods, setUnmarkedPeriods] = useState([])
  const [isDayLocked, setIsDayLocked] = useState(false)
  const [hodEditedCells, setHodEditedCells] = useState({})
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [editingCell, setEditingCell] = useState(null)
  const [editingValue, setEditingValue] = useState('')
  const [requestingUnlockTid, setRequestingUnlockTid] = useState(null)

  // Load master data (admin/staff) or HOD filter options
  useEffect(() => {
    if (isHod && facultyId) {
      const loadHodFilters = async () => {
        try {
          const res = await fetch(`${API_BASE}/api/hod/filter-options?faculty_id=${facultyId}`)
          if (!res.ok) return
          const data = await res.json()
          setPrograms(data.programs || [])
          setBatches(data.batches || [])
          setSemesters(data.semesters || [])
          setClasses(data.classes || [])
          setDepartments([])
        } catch (e) {
          console.error('Failed to load HOD filter options', e)
        }
      }
      loadHodFilters()
      return
    }
    if (isHod) return

    const loadMeta = async () => {
      try {
        const [deptRes, progRes, batchRes, classRes] = await Promise.all([
          fetch(`${API_BASE}/api/departments`),
          fetch(`${API_BASE}/api/programs`),
          fetch(`${API_BASE}/api/batches`),
          fetch(`${API_BASE}/api/classes`)
        ])
        const [deptData, progData, batchData, classData] = await Promise.all([
          deptRes.json(),
          progRes.json(),
          batchRes.json(),
          classRes.json()
        ])
        setDepartments(Array.isArray(deptData) ? deptData.filter(d => d.status === 'active') : [])
        setPrograms(Array.isArray(progData) ? progData.filter(p => p.status !== 'inactive') : [])
        setBatches(Array.isArray(batchData) ? batchData : [])
        setClasses(Array.isArray(classData) ? classData : [])
      } catch (e) {
        console.error('Failed to load masters', e)
      }
    }

    loadMeta()
  }, [isHod, facultyId])

  // Load coordinator allocation for staff to restrict scope
  useEffect(() => {
    const loadScope = async () => {
      if (!isStaff || !facultyId) {
        setCoordinatorScope(null)
        return
      }
      try {
        const res = await fetch(`${API_BASE}/api/batch-coordinator-allocation`)
        if (!res.ok) {
          setCoordinatorScope(null)
          return
        }
        const all = await res.json()
        const allowedBatches = new Set()
        const allowedClasses = new Set()
        const allowedPrograms = new Set()
        const allowedDepartments = new Set()
        all.forEach((row) => {
          if (Number(row.faculty_id) === Number(facultyId) && row.status === 'active') {
            if (row.batch_id) allowedBatches.add(Number(row.batch_id))
            if (row.class_id) allowedClasses.add(Number(row.class_id))
            if (row.program_id) allowedPrograms.add(Number(row.program_id))
            if (row.department_id) allowedDepartments.add(Number(row.department_id))
          }
        })
        setCoordinatorScope({
          batches: allowedBatches,
          classes: allowedClasses,
          programs: allowedPrograms,
          departments: allowedDepartments
        })
      } catch (e) {
        console.error('Failed to load coordinator scope', e)
        setCoordinatorScope(null)
      }
    }

    loadScope()
  }, [isStaff, facultyId])

  // Filtered options based on coordinator scope (for staff)
  const filteredDepartments = useMemo(() => {
    if (!coordinatorScope || isAdmin) return departments
    if (!coordinatorScope.departments || coordinatorScope.departments.size === 0) return departments
    return departments.filter(d => coordinatorScope.departments.has(Number(d.department_id)))
  }, [departments, coordinatorScope, isAdmin])

  const filteredPrograms = useMemo(() => {
    let base = programs
    // When department is selected, show only programs belonging to that department
    if (selectedDepartment) {
      const deptId = Number(selectedDepartment)
      base = base.filter(p => p != null && Number(p.department_id) === deptId)
    }
    if (!isAdmin && coordinatorScope && coordinatorScope.programs && coordinatorScope.programs.size > 0) {
      base = base.filter(p => coordinatorScope.programs.has(Number(p.program_id)))
    }
    return base
  }, [programs, coordinatorScope, isAdmin, selectedDepartment])

  const filteredBatches = useMemo(() => {
    let base = batches
    if (selectedProgram) {
      base = base.filter(b => String(b.program_id) === String(selectedProgram))
    }
    if (!isAdmin && coordinatorScope && coordinatorScope.batches && coordinatorScope.batches.size > 0) {
      base = base.filter(b => coordinatorScope.batches.has(Number(b.batch_id)))
    }
    return base
  }, [batches, selectedProgram, coordinatorScope, isAdmin])

  const filteredClasses = useMemo(() => {
    let base = classes
    if (selectedBatch) {
      base = base.filter(c => String(c.batch_id) === String(selectedBatch))
    }
    if (!isAdmin && coordinatorScope && coordinatorScope.classes && coordinatorScope.classes.size > 0) {
      base = base.filter(c => coordinatorScope.classes.has(Number(c.class_id)))
    }
    return base
  }, [classes, selectedBatch, coordinatorScope, isAdmin])

  // Auto-select defaults when scope/masters are loaded
  useEffect(() => {
    if (isAdmin) return
    if (!coordinatorScope) return

    if (!selectedDepartment && filteredDepartments.length === 1) {
      setSelectedDepartment(String(filteredDepartments[0].department_id))
    }
    if (!selectedProgram && filteredPrograms.length === 1) {
      setSelectedProgram(String(filteredPrograms[0].program_id))
    }
    if (!selectedBatch && filteredBatches.length === 1) {
      setSelectedBatch(String(filteredBatches[0].batch_id))
    }
    if (!selectedClass && filteredClasses.length === 1) {
      setSelectedClass(String(filteredClasses[0].class_id))
    }
  }, [isAdmin, coordinatorScope, filteredDepartments, filteredPrograms, filteredBatches, filteredClasses, selectedDepartment, selectedProgram, selectedBatch, selectedClass])

  const dayLabel = useMemo(() => {
    if (!selectedDate) return ''
    const d = new Date(selectedDate)
    if (Number.isNaN(d.getTime())) return ''
    return weekdayNames[d.getDay()]
  }, [selectedDate])

  const todayYmd = toYMD(new Date())
  const daysDiff = useMemo(() => {
    if (!selectedDate) return null
    try {
      const sel = new Date(`${selectedDate}T00:00:00`)
      const today = new Date(`${todayYmd}T00:00:00`)
      const diffMs = today.getTime() - sel.getTime()
      return Math.floor(diffMs / (1000 * 60 * 60 * 24))
    } catch (e) {
      return null
    }
  }, [selectedDate, todayYmd])
  const isFutureDate = daysDiff !== null && daysDiff < 0
  const within10Days = daysDiff !== null && daysDiff >= 0 && daysDiff <= 10

  const fetchMatrix = async () => {
    if (!selectedBatch || !selectedClass || !selectedDate) {
      setStudents([])
      setSubjects([])
      setAttendanceMap({})
      return
    }
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({
        date: selectedDate,
        batch_id: selectedBatch,
        class_id: selectedClass
      })
      if (selectedDepartment) params.set('department_id', selectedDepartment)
      if (selectedProgram) params.set('program_id', selectedProgram)
      if (isStaff && facultyId) {
        params.set('faculty_id', facultyId)
        params.set('user_type', 'staff')
      } else if (isAdmin) {
        params.set('user_type', 'admin')
      } else if (isHod && facultyId) {
        params.set('faculty_id', facultyId)
        params.set('user_type', 'hod')
      }
      const res = await fetch(`${API_BASE}/api/day-subject-attendance?${params.toString()}`)
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'Failed to load day subject attendance')
      }
      const studs = Array.isArray(json.students) ? json.students : []
      const subs = Array.isArray(json.subjects) ? json.subjects : []
      const atts = Array.isArray(json.attendance) ? json.attendance : []
      const map = {}
      atts.forEach((row) => {
        const sid = row.student_id
        const tid = row.timetable_id
        if (!map[sid]) map[sid] = {}
        map[sid][tid] = row.status
      })
      setStudents(studs)
      setSubjects(subs)
      setAttendanceMap(map)
      setSubjectSummary(Array.isArray(json.subject_summary) ? json.subject_summary : [])
      setIsHoliday(Boolean(json.is_holiday))
      setTimetableSessions(Array.isArray(json.timetable_sessions) ? json.timetable_sessions : [])
      setUnmarkedPeriods(Array.isArray(json.unmarked_periods) ? json.unmarked_periods : [])
      setIsDayLocked(Boolean(json.is_locked_any))
      setHodEditedCells({})
      setCellPopup(null)
      setEditingCell(null)
    } catch (e) {
      console.error('fetchMatrix error', e)
      setError(e.message || 'Failed to load data')
      setStudents([])
      setSubjects([])
      setAttendanceMap({})
      setTimetableSessions([])
      setUnmarkedPeriods([])
      setIsDayLocked(false)
      setHodEditedCells({})
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchMatrix()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBatch, selectedClass, selectedDate, selectedProgram, selectedDepartment])

  const saveCellStatus = async (studentId, timetableId, newStatus) => {
    if (!selectedDate) return
    if (!newStatus) {
      setEditingCell(null)
      return
    }
    try {
      const res = await fetch(`${API_BASE}/api/attendance-record`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          timetable_id: timetableId,
          session_date: selectedDate,
          student_id: studentId,
          attendance_status: newStatus,
          user_type: userType
        })
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'Failed to update attendance')
      }
      setAttendanceMap((prev) => {
        const copy = { ...prev }
        const row = { ...(copy[studentId] || {}) }
        row[timetableId] = newStatus
        copy[studentId] = row
        return copy
      })
      if (isHod) {
        setHodEditedCells((prev) => {
          const copy = { ...prev }
          const row = { ...(copy[studentId] || {}) }
          row[timetableId] = true
          copy[studentId] = row
          return copy
        })
      }
      setEditingCell(null)
    } catch (e) {
      console.error('update attendance error', e)
      alert(e.message || 'Unable to update attendance')
    }
  }

  const handleStudentClick = (stu) => {
    if (!selectedDate) return
    const params = new URLSearchParams({
      student_id: stu.student_id,
      date: selectedDate
    })
    navigate(`/attendance/student-day-details?${params.toString()}`)
  }

  const handleRequestUnlock = async (sub) => {
    if (!isStaff || !facultyId || !selectedBatch || !selectedClass || !selectedDate || !sub?.timetable_id) return
    if (sub.unlock_request_status === 'unlock_requested') return
    const reason = window.prompt('Reason for unlock request (optional):')
    if (reason === null) return
    setRequestingUnlockTid(sub.timetable_id)
    try {
      const res = await fetch(`${API_BASE}/api/attendance/request-unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          timetable_id: sub.timetable_id,
          session_date: selectedDate,
          batch_id: selectedBatch,
          class_id: selectedClass,
          requested_by: facultyId,
          reason: (reason || '').trim()
        })
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'Failed to create unlock request')
      }
      fetchMatrix()
    } catch (e) {
      console.error('request unlock error', e)
      setError(e.message || 'Failed to create unlock request')
    } finally {
      setRequestingUnlockTid(null)
    }
  }

  const statusClass = (status) => {
    if (status === 'P') return 'attendance-badge present'
    if (status === 'A') return 'attendance-badge absent'
    if (status === 'L') return 'attendance-badge leave'
    if (status === 'H') return 'attendance-badge holiday'
    return ''
  }

  const badgeTitle = (status) => {
    if (status === 'P') return 'Present'
    if (status === 'A') return 'Absent'
    if (status === 'L') return 'Leave'
    if (status === 'H') return 'Holiday'
    return ''
  }

  const legendBadgeClass = (status) => {
    if (status === 'P') return 'badge badge-present'
    if (status === 'A') return 'badge badge-absent'
    if (status === 'L') return 'badge badge-leave'
    if (status === 'H') return 'badge badge-holiday'
    return 'badge'
  }

  const formatDisplayDate = (ymd) => {
    if (!ymd) return '-'
    const [y, m, d] = ymd.split('-')
    return [d, m, y].join('/')
  }

  const programName = selectedProgram ? (programs.find(p => String(p.program_id) === String(selectedProgram))?.program_name || '-') : 'All'
  const batchName = batches.find(b => String(b.batch_id) === String(selectedBatch))?.batch_name || '-'
  const className = classes.find(c => String(c.class_id) === String(selectedClass))?.class_name || '-'
  const departmentName = departments.find(d => String(d.department_id) === String(selectedDepartment))?.department_name || '-'
  const semesterName = semesters.find(s => String(s.semester_id) === String(selectedSemester))?.semester_name || '-'

  // 10-day auto-lock: Staff cannot edit dates older than 10 days without approved unlock. Admin/HOD can always edit.
  const hodCanEditBase = isHod && !isHoliday && !isFutureDate
  const lockInfoMessage = isDayLocked ? 'Attendance older than 10 days is locked for staff. Use Request Unlock to edit.' : ''
  let hodRestrictionMessage = ''
  if (isHod && isFutureDate) {
    hodRestrictionMessage = 'Attendance cannot be marked for future dates.'
  }

  const sessionMetaByTid = useMemo(() => {
    const map = {}
    timetableSessions.forEach((s) => {
      if (!s || !s.timetable_id) return
      map[s.timetable_id] = s
    })
    return map
  }, [timetableSessions])

  const formatCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

  const downloadExcel = () => {
    const headers = [
      'Student Name',
      'Register Number',
      ...subjects.map(
        (sub) =>
          `${sub.period_name || `Period ${sub.period_index || ''}`} - ${(sub.course_title || sub.course_code || '').trim()}`
      )
    ]
    const lines = [headers.map(formatCsv).join(',')]

    students.forEach((stu) => {
      const base = [stu.student_name, stu.register_number || '']
      const cells = subjects.map((sub) => {
        const status = isHoliday ? 'H' : (attendanceMap[stu.student_id]?.[sub.timetable_id] || '')
        return status || '-'
      })
      lines.push([...base, ...cells].map(formatCsv).join(','))
    })

    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'day-subject-attendance.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const downloadOdf = () => {
    const headers = [
      'Student Name',
      'Register Number',
      ...subjects.map(
        (sub) =>
          `${sub.period_name || `Period ${sub.period_index || ''}`} - ${(sub.course_title || sub.course_code || '').trim()}`
      )
    ]
    const headerHtml = headers
      .map((h) => `<th style="border:1px solid #ccc;padding:6px;">${h}</th>`)
      .join('')

    const rowsHtml = students
      .map((stu) => {
        const baseCells = [
          `<td style="border:1px solid #ccc;padding:6px;">${stu.student_name}</td>`,
          `<td style="border:1px solid #ccc;padding:6px;">${stu.register_number || ''}</td>`
        ]
        const statusCells = subjects.map((sub) => {
          const status = isHoliday ? 'H' : (attendanceMap[stu.student_id]?.[sub.timetable_id] || '')
          return `<td style="border:1px solid #ccc;padding:6px;text-align:center;">${status || '-'}</td>`
        })
        return `<tr>${[...baseCells, ...statusCells].join('')}</tr>`
      })
      .join('')

    const html = `
      <html>
        <head>
          <title>Day Subject Attendance</title>
          <style>
            body{font-family:Arial,sans-serif;margin:16px;}
            table{border-collapse:collapse;width:100%;}
            th,td{border:1px solid #ccc;padding:6px;text-align:left;}
          </style>
        </head>
        <body>
          <h2>Day Subject Attendance</h2>
          <p>Program: ${programName || '-'} | Batch: ${batchName || '-'} | Class: ${className || '-'} | Date: ${formatDisplayDate(selectedDate) || '-'}</p>
          <table>
            <thead><tr>${headerHtml}</tr></thead>
            <tbody>${rowsHtml || '<tr><td colspan="${headers.length}">No data</td></tr>'}</tbody>
          </table>
        </body>
      </html>
    `
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(html)
    win.document.close()
    win.focus()
  }

  return (
    <div className="day-subject-page">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 flex items-center gap-3">
            <FiCalendar className="text-blue-600" />
            Day Subject Attendance
          </h1>
          <p className="text-gray-600 mt-1">
            View and manage subject-wise attendance for a specific day.
          </p>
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
            onClick={downloadOdf}
            aria-label="Download ODF"
          >
            <FiFileText />
          </button>
        </div>
      </div>

      {/* 1. Filter Information Card */}
      <div className="filter-card" style={{ marginTop: '32px' }}>
        <div className="filter-card-title">Filter Information</div>
        <div className="filter-row">
          {!isHod && (
            <div className="filter-field">
              <label>Department</label>
              <select
                value={selectedDepartment}
                onChange={(e) => {
                  setSelectedDepartment(e.target.value)
                  setSelectedProgram('')
                  setSelectedBatch('')
                  setSelectedClass('')
                }}
              >
                <option value="">All</option>
                {filteredDepartments.map((d) => (
                  <option key={d.department_id} value={d.department_id}>
                    {d.department_name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="filter-field">
            <label>Program</label>
            <select
              value={selectedProgram}
              onChange={(e) => {
                setSelectedProgram(e.target.value)
                setSelectedBatch('')
                setSelectedClass('')
              }}
            >
              <option value="">{isHod ? 'Select' : 'All'}</option>
              {filteredPrograms.map((p) => (
                <option key={p.program_id} value={p.program_id}>
                  {p.program_name}
                </option>
              ))}
            </select>
          </div>
          <div className="filter-field">
            <label>Batch</label>
            <select
              value={selectedBatch}
              onChange={(e) => {
                setSelectedBatch(e.target.value)
                setSelectedClass('')
              }}
            >
              <option value="">Select</option>
              {filteredBatches.map((b) => (
                <option key={b.batch_id} value={b.batch_id}>
                  {b.batch_name}
                </option>
              ))}
            </select>
          </div>
          {isHod && semesters.length > 0 && (
            <div className="filter-field">
              <label>Semester</label>
              <select
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(e.target.value)}
              >
                <option value="">All</option>
                {semesters.map((s) => (
                  <option key={s.semester_id} value={s.semester_id}>
                    {s.semester_name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="filter-field">
            <label>Class</label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
            >
              <option value="">Select</option>
              {filteredClasses.map((c) => (
                <option key={c.class_id} value={c.class_id}>
                  {c.class_name}
                </option>
              ))}
            </select>
          </div>
          <div className="filter-field">
            <label>Date</label>
            <input
              type="date"
              value={selectedDate}
              max={todayYmd}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
        </div>
        <div className="filter-summary">
          {!isHod && (
            <span><strong>Department:</strong> {departmentName}</span>
          )}
          <span><strong>Program:</strong> {programName}</span>
          <span><strong>Batch:</strong> {batchName}</span>
          {isHod && semesters.length > 0 && (
            <span><strong>Semester:</strong> {semesterName}</span>
          )}
          <span><strong>Class:</strong> {className}</span>
          <span><strong>Date:</strong> {formatDisplayDate(selectedDate)}</span>
          <button type="button" className="btn-refresh" onClick={fetchMatrix}>
            <FiSearch size={16} />
            Refresh
          </button>
        </div>
      </div>

      {selectedBatch && selectedClass && !loading && students.length === 0 && !error && (
        <div className="filter-card" style={{ background: '#fffbeb', borderColor: '#fde68a' }}>
          <div className="filter-card-title" style={{ color: '#92400e' }}>No records for this selection</div>
          <p className="text-gray-700 mt-2">
            No students or timetable entries found for <strong>{batchName}</strong> / <strong>{className}</strong> on <strong>{formatDisplayDate(selectedDate)}</strong>.
          </p>
          <p className="text-gray-600 mt-1 text-sm">
            Check that the batch has students, the class is linked to the batch, and there are timetable entries for this batch/class.
          </p>
        </div>
      )}

      {/* 2. Subject Attendance Summary Cards */}
      {subjectSummary.length > 0 && (
        <div className="subject-summary-card">
          <div className="subject-summary-title">Subject Attendance</div>
          <div className="subject-grid">
            {subjectSummary.map((s) => {
              const present = s.present_count ?? 0
              const absent = s.absent_count ?? 0
              const leave = s.leave_count ?? 0
              const marked = s.percentage !== null && typeof s.percentage !== 'undefined' && s.is_marked !== false
              return (
                <div key={s.timetable_id} className="subject-card">
                  <span className="subject-name">{s.course_title || 'Subject'}</span>
                  <div style={{ fontSize: '12px', color: '#4b5563', marginBottom: 4 }}>
                    <span style={{ marginRight: 8 }}><strong>Present:</strong> {present}</span>
                    <span style={{ marginRight: 8 }}><strong>Absent:</strong> {absent}</span>
                    <span><strong>Leave:</strong> {leave}</span>
                  </div>
                  <span className="subject-percent">
                    {marked ? `${s.percentage}%` : 'Attendance Not Marked'}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Attendance not marked alert for HOD */}
      {isHod && unmarkedPeriods.length > 0 && (
        <div style={{ marginBottom: '16px' }}>
          <div
            className="table-error"
            style={{
              background: '#fffbeb',
              color: '#92400e',
              borderColor: '#fed7aa'
            }}
          >
            <div className="font-semibold mb-1">Attendance not marked</div>
            <ul className="list-disc ml-5 text-sm">
              {unmarkedPeriods.map((p) => (
                <li key={p.timetable_id}>
                  Attendance not marked for {p.period_name || 'Period'} – {p.course_title}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Student Attendance Table */}
      <div className="attendance-table-card">
        {(lockInfoMessage || hodRestrictionMessage) && (
          <div className="table-footer-note" style={{ borderTop: 'none', paddingTop: '12px' }}>
            {lockInfoMessage || hodRestrictionMessage}
          </div>
        )}
        {error && (
          <div className="table-error">{error}</div>
        )}
        {(isHod || isAdmin || isStaff) && isDayLocked && isStaff && (
          <div className="px-4 pt-3 pb-1">
            <div className="attendance-locked-badge">
              Attendance older than 10 days — Use &quot;Request Unlock&quot; below to request edit access
            </div>
          </div>
        )}
        <div className="table-wrap">
          <table className="day-subject-table">
            <thead>
              <tr>
                <th className="student-header">Student Name</th>
                {subjects.map((sub) => (
                  <th key={sub.timetable_id} className="period-header">
                    <div className="text-xs text-gray-500 font-medium">{sub.period_name || 'Period ' + (sub.period_index || '')}</div>
                    <div>{sub.course_title || sub.course_code}</div>
                    <div className="text-[11px] text-gray-400 mt-1">
                      {sessionMetaByTid[sub.timetable_id] && sessionMetaByTid[sub.timetable_id].marked_by_name
                        ? `Marked by ${sessionMetaByTid[sub.timetable_id].marked_by_name}${sessionMetaByTid[sub.timetable_id].marked_at ? ` at ${sessionMetaByTid[sub.timetable_id].marked_at}` : ''}`
                        : 'Attendance not marked'}
                    </div>
                    {isStaff && sub.is_editable === false && (
                      <div className="mt-2">
                        {sub.unlock_request_status === 'unlock_requested' ? (
                          <span className="text-xs font-medium text-amber-600">Unlock Requested</span>
                        ) : (
                          <button
                            type="button"
                            disabled={requestingUnlockTid === sub.timetable_id}
                            onClick={() => handleRequestUnlock(sub)}
                            className="text-xs px-2 py-1 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            {requestingUnlockTid === sub.timetable_id ? 'Requesting…' : 'Request Unlock'}
                          </button>
                        )}
                      </div>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={1 + subjects.length} className="period-cell" style={{ textAlign: 'center', padding: '24px' }}>
                    Loading attendance...
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={1 + subjects.length} className="period-cell" style={{ textAlign: 'center', padding: '24px' }}>
                    No students for selected filters.
                  </td>
                </tr>
              ) : (
                students.map((stu) => (
                  <tr key={stu.student_id}>
                    <td className="student-cell">
                      <button
                        type="button"
                        onClick={() => handleStudentClick(stu)}
                        className="font-medium text-blue-600 hover:underline"
                        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                      >
                        {stu.student_name}
                      </button>
                      {stu.register_number && (
                        <div className="text-xs text-gray-500">{stu.register_number}</div>
                      )}
                    </td>
                    {subjects.map((sub) => {
                      const status = isHoliday ? 'H' : (attendanceMap[stu.student_id]?.[sub.timetable_id] || '')
                      const isEditing =
                        editingCell &&
                        editingCell.studentId === stu.student_id &&
                        editingCell.timetableId === sub.timetable_id
                      const displayStatus = status || '-'
                      const handleCellClick = () => {
                        if (isEditing) return
                        const canEditAsHod = hodCanEditBase
                        const canEditAsStaff = isAdmin || (isStaff && sub.is_editable)
                        if (isHod) {
                          if (canEditAsHod) {
                            setEditingCell({ studentId: stu.student_id, timetableId: sub.timetable_id })
                            setEditingValue(attendanceMap[stu.student_id]?.[sub.timetable_id] || '')
                          } else {
                            const meta = sessionMetaByTid[sub.timetable_id]
                            setCellPopup({
                              studentName: stu.student_name,
                              courseTitle: sub.course_title || sub.course_code,
                              periodName: sub.period_name || ('Period ' + (sub.period_index || '')),
                              status: displayStatus,
                              markedBy: meta?.marked_by_name || '',
                              markedAt: meta?.marked_at || ''
                            })
                            return
                          }
                        }
                        if (!isHod && canEditAsStaff) {
                          setEditingCell({ studentId: stu.student_id, timetableId: sub.timetable_id })
                          setEditingValue(attendanceMap[stu.student_id]?.[sub.timetable_id] || '')
                        }
                      }
                      return (
                        <td
                          key={sub.timetable_id}
                          className="period-cell"
                          onClick={handleCellClick}
                        >
                          {isEditing ? (
                            <select
                              value={editingValue}
                              onChange={(e) => {
                                const val = e.target.value
                                setEditingValue(val)
                                if (val) {
                                  saveCellStatus(stu.student_id, sub.timetable_id, val)
                                }
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className="border border-gray-300 rounded-md px-2 py-1 text-xs"
                            >
                              <option value="">Select</option>
                              <option value="P">Present (P)</option>
                              <option value="A">Absent (A)</option>
                              <option value="L">Leave (L)</option>
                            </select>
                          ) : (
                            <>
                              <div className="period-subject">{sub.course_title || sub.course_code}</div>
                              <div className="period-badge-wrap">
                                {displayStatus !== '-' ? (
                                  <span
                                    className={statusClass(displayStatus)}
                                    title={badgeTitle(displayStatus)}
                                  >
                                    {displayStatus}
                                  </span>
                                ) : (
                                  <span className="text-gray-400">-</span>
                                )}
                              </div>
                              {isHod && hodEditedCells[stu.student_id]?.[sub.timetable_id] && (
                                <div className="mt-1 text-[10px] font-semibold text-indigo-600">
                                  Edited by HOD
                                </div>
                              )}
                            </>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!isHod && (
          <div className="table-footer-note">
            Click a cell to change attendance (P / A / L)
          </div>
        )}
      </div>

      {/* Cell detail popup */}
      {cellPopup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={() => setCellPopup(null)}
        >
          <div
            className="bg-white rounded-lg shadow-xl p-5 max-w-sm w-full mx-4 border border-gray-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-lg font-semibold text-gray-800">Attendance Detail</h3>
              <button
                type="button"
                onClick={() => setCellPopup(null)}
                className="p-1 rounded hover:bg-gray-100"
                aria-label="Close"
              >
                <FiX size={20} />
              </button>
            </div>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-gray-500 font-medium">Student Name</dt>
                <dd className="text-gray-900">{cellPopup.studentName}</dd>
              </div>
              <div>
                <dt className="text-gray-500 font-medium">Course</dt>
                <dd className="text-gray-900">{cellPopup.courseTitle}</dd>
              </div>
              <div>
                <dt className="text-gray-500 font-medium">Period</dt>
                <dd className="text-gray-900">{cellPopup.periodName}</dd>
              </div>
              <div>
                <dt className="text-gray-500 font-medium">Attendance Status</dt>
                <dd>
                  <span className={statusClass(cellPopup.status)} title={badgeTitle(cellPopup.status)}>
                    {cellPopup.status}
                  </span>
                </dd>
              </div>
              {(cellPopup.markedBy || cellPopup.markedAt) && (
                <div>
                  <dt className="text-gray-500 font-medium">Marked By</dt>
                  <dd className="text-gray-900 text-sm">
                    {cellPopup.markedBy || '—'}
                    {cellPopup.markedAt ? ` at ${cellPopup.markedAt}` : ''}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}

    </div>
  )
}

export default DaySubjectAttendance

