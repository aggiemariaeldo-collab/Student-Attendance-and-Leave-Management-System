import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { FiCheckSquare } from 'react-icons/fi'
import { useAuth } from '../context/AuthContext'
import './Attendance.css'

const TIMETABLE_API = 'http://127.0.0.1:5001/api/timetable'
const API_BASE = 'http://127.0.0.1:5001'
const DAY_TABS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const getTodayDayName = () => {
    const weekday = new Date().getDay()
    if (weekday === 0) return DAY_TABS[0]
    return DAY_TABS[weekday - 1] || DAY_TABS[0]
}

const getDateForDay = (dayName) => {
    const targetIndex = DAY_TABS.indexOf(dayName)
    if (targetIndex === -1) return new Date()
    const today = new Date()
    const shiftedTodayIndex = (today.getDay() + 6) % 7
    let diff = targetIndex - shiftedTodayIndex
    if (diff < 0) diff += 7
    const nextDate = new Date(today)
    nextDate.setDate(today.getDate() + diff)
    return nextDate
}

const toLocalDateInput = (value) => {
    if (!value) return ''
    const date = value instanceof Date ? value : new Date(value)
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    return localDate.toISOString().split('T')[0]
}

const Attendance = () => {
    const { user } = useAuth()
    const userType = (user?.userType || '').toLowerCase()
    const isStudent = userType === 'student'
    const isStaff = userType === 'staff'
    const isHod = userType === 'hod'
    const isStaffLike = isStaff || isHod
    const facultyId = user?.facultyId || user?.user_id || null
    const [attendanceMonth, setAttendanceMonth] = useState(() => new Date().toISOString().slice(0, 7))
    const [studentMonthlyData, setStudentMonthlyData] = useState({ dates: [], statuses: {}, monthLabel: '', overall: null })
    const [studentLoading, setStudentLoading] = useState(false)
    const todayName = useMemo(() => getTodayDayName(), [])
    const [selectedDay, setSelectedDay] = useState(() => todayName)
    const [selectedDate, setSelectedDate] = useState(() => toLocalDateInput(getDateForDay(getTodayDayName())))
    const [dayData, setDayData] = useState({})
    const [timetable, setTimetable] = useState([])
    const [departments, setDepartments] = useState([])
    const [programs, setPrograms] = useState([])
    const [batchesList, setBatchesList] = useState([])
    const [classesList, setClassesList] = useState([])
    const [selectedDepartmentFilter, setSelectedDepartmentFilter] = useState('')
    const [selectedProgramFilter, setSelectedProgramFilter] = useState('')
    const [selectedBatchFilter, setSelectedBatchFilter] = useState('')
    const [selectedClassFilter, setSelectedClassFilter] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const navigate = useNavigate()
    const location = useLocation()
    const isMyPeriodsPage = location.pathname === '/my-periods'

    useEffect(() => {
        if (!isStudent || !user?.studentId) return
        const controller = new AbortController()
        const loadStudentMonthlyAttendance = async () => {
            setStudentLoading(true)
            try {
                const params = new URLSearchParams({
                    student_id: user.studentId,
                    month: attendanceMonth
                })
                const response = await fetch(`http://127.0.0.1:5001/api/attendance/student-records?${params.toString()}`, {
                    signal: controller.signal
                })
                const result = await response.json()
                if (response.ok) {
                    setStudentMonthlyData({
                        dates: result.dates || [],
                        statuses: result.statuses || {},
                        monthLabel: result.month_label || '',
                        overall: result.overall || null
                    })
                } else {
                    console.error('Failed to load student attendance', result)
                }
            } catch (err) {
                if (err.name !== 'AbortError') console.error('Student attendance fetch failed', err)
            } finally {
                setStudentLoading(false)
            }
        }
        loadStudentMonthlyAttendance()
        return () => controller.abort()
    }, [attendanceMonth, isStudent, user?.studentId])

    useEffect(() => {
        if (isStudent) return
        const controller = new AbortController()
        const loadTimetable = async () => {
            setLoading(true)
            setError('')
            try {
                // Staff/HOD: pass faculty_id so backend returns only their assigned periods
                let url = TIMETABLE_API
                if (isStaffLike && facultyId) {
                    url += `?faculty_id=${facultyId}`
                }
                const response = await fetch(url, { signal: controller.signal })
                if (!response.ok) throw new Error('Failed to load timetable data.')
                const data = await response.json()

                const grouped = data.reduce((acc, entry) => {
                    const dayKey = entry.day_of_week?.trim()
                    if (!dayKey) return acc
                    const normalized = dayKey.charAt(0).toUpperCase() + dayKey.slice(1).toLowerCase()
                    if (!acc[normalized]) acc[normalized] = []
                    acc[normalized].push(entry)
                    return acc
                }, {})
                const sorted = Object.fromEntries(
                    Object.entries(grouped).map(([key, values]) => [key, values.sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''))])
                )
                setDayData(sorted)
            } catch (err) {
                if (err.name !== 'AbortError') {
                    console.error('Timetable fetch error', err)
                    setError(err.message || 'Unable to load timetable.')
                    setDayData({})
                }
            } finally {
                setLoading(false)
            }
        }
        loadTimetable()
        return () => controller.abort()
    }, [isStudent, isStaffLike, facultyId])

    useEffect(() => {
        if (!isStudent && Object.keys(dayData || {}).length > 0) setSelectedDay(getTodayDayName())
    }, [isStudent, dayData])

    useEffect(() => {
        if (isStudent) return
        const controller = new AbortController()
        const loadFilters = async () => {
            try {
                const deptRes = await fetch('http://127.0.0.1:5001/api/departments', { signal: controller.signal })
                const progRes = await fetch('http://127.0.0.1:5001/api/programs', { signal: controller.signal })
                const batchRes = await fetch('http://127.0.0.1:5001/api/batches', { signal: controller.signal })

                let deptData = []
                let progData = []
                let batchData = []

                if (deptRes.ok) {
                    try {
                        deptData = await deptRes.json()
                    } catch (parseErr) {
                        console.error('Departments JSON parse error', parseErr)
                        deptData = []
                    }
                } else {
                    console.error('Departments fetch failed', deptRes.status)
                }

                if (progRes.ok) {
                    try {
                        progData = await progRes.json()
                    } catch (parseErr) {
                        console.error('Programs JSON parse error', parseErr)
                        progData = []
                    }
                } else {
                    console.error('Programs fetch failed', progRes.status)
                }

                if (batchRes.ok) {
                    try {
                        batchData = await batchRes.json()
                    } catch (parseErr) {
                        console.error('Batches JSON parse error', parseErr)
                        batchData = []
                    }
                } else {
                    console.error('Batches fetch failed', batchRes.status)
                }

                setDepartments(Array.isArray(deptData) ? deptData.filter(d => d.status === 'active') : [])
                setPrograms(Array.isArray(progData) ? progData.filter(p => p.status === 'active') : [])
                setBatchesList(Array.isArray(batchData) ? batchData : [])
            } catch (err) {
                if (err && err.name === 'AbortError') {
                    // fetch was aborted due to unmount or navigation — ignore silently
                    return
                }
                console.error('Failed to load programs/batches', err)
                setPrograms([])
                setBatchesList([])
            }
        }
        loadFilters()
        return () => controller.abort()
    }, [isStudent])

    useEffect(() => {
        if (isStudent) return
        const controller = new AbortController()
        const loadClasses = async () => {
            try {
                const url = selectedBatchFilter
                    ? `http://127.0.0.1:5001/api/classes?batch_id=${selectedBatchFilter}`
                    : 'http://127.0.0.1:5001/api/classes'
                const res = await fetch(url, { signal: controller.signal })
                if (!res.ok) {
                    setClassesList([])
                    return
                }
                const data = await res.json().catch(() => [])
                setClassesList(Array.isArray(data) ? data : [])
            } catch (err) {
                if (err?.name === 'AbortError') return
                console.error('Failed to load classes', err)
                setClassesList([])
            }
        }
        loadClasses()
        return () => controller.abort()
    }, [isStudent, selectedBatchFilter])

    useEffect(() => {
        const nextDate = toLocalDateInput(getDateForDay(selectedDay))
        setSelectedDate(nextDate)
        setTimetable(dayData[selectedDay] || [])
    }, [selectedDay, dayData])

    const filterEntry = (entry) => {
        const matchesDepartment = selectedDepartmentFilter ? String(entry.department_id || '') === selectedDepartmentFilter : true
        const matchesProgram = selectedProgramFilter ? String(entry.program_id || '') === selectedProgramFilter : true

        let matchesBatch = true
        if (selectedBatchFilter) {
            const selectedBatch = batchesList.find(b => String(b.batch_id) === String(selectedBatchFilter))
            const selectedBatchName = selectedBatch?.batch_name
            const entryBatchId = entry.batch_id != null ? String(entry.batch_id) : ''
            const entryBatchName = entry.batch_name || ''

            matchesBatch =
                // direct id match when available
                (entryBatchId && entryBatchId === String(selectedBatchFilter)) ||
                // or fallback to comparing batch names when ids are missing/mismatched
                (selectedBatchName && entryBatchName && selectedBatchName === entryBatchName)
        }

        const matchesClass = selectedClassFilter ? String(entry.class_id || '') === selectedClassFilter : true

        return matchesDepartment && matchesProgram && matchesBatch && matchesClass
    }

    const filteredTimetableEntries = useMemo(() => {
        const filtered = timetable.filter(filterEntry)
        const getPeriodOrder = (entry) => {
            const name = (entry.period_name || '').trim()
            const match = name.match(/period\s*(\d+)/i) || name.match(/(\d+)/)
            return match ? parseInt(match[1], 10) : 999
        }
        return [...filtered].sort((a, b) => getPeriodOrder(a) - getPeriodOrder(b))
    }, [timetable, selectedDepartmentFilter, selectedProgramFilter, selectedBatchFilter, selectedClassFilter])

    const studentDateHeaders = (studentMonthlyData.dates || []).map((date) => (
        <th key={date} className="border-b px-2 py-2 text-center">
            {new Date(date).getDate()}
        </th>
    ))

    const studentStatusCells = (studentMonthlyData.dates || []).map((date) => {
        const status = (studentMonthlyData.statuses || {})[date] || ''
        const cellStyle =
            status === 'P'
                ? 'bg-emerald-50 text-emerald-700'
                : status === 'A'
                    ? 'bg-rose-50 text-rose-700'
                    : status === 'L'
                        ? 'bg-orange-50 text-orange-700'
                        : 'bg-white text-gray-400'
        return (
            <td key={`${date}-${status}`} className={`border-b px-2 py-2 text-center font-semibold ${cellStyle}`}>
                {status || '-'}
            </td>
        )
    })

    const handlePeriodClick = (entry) => {
        navigate('/attendance/mark', {
            state: {
                timetable_id: entry.timetable_id,
                period: entry,
                selectedDate,
                selectedDay,
                selectedBatchFilter: selectedBatchFilter || null
            }
        })
    }

    if (isStudent) {
        const computedOverallPct = useMemo(() => {
            const overallPct = studentMonthlyData?.overall?.attendance_percentage
            if (overallPct != null && overallPct !== '') return Number(overallPct)
            const statuses = studentMonthlyData?.statuses || {}
            const vals = Object.values(statuses).filter(Boolean)
            if (!vals.length) return null
            const present = vals.filter(v => v === 'P').length
            return (present / vals.length) * 100
        }, [studentMonthlyData])
        return (
            <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh', padding: '0' }}>
                <div className="mb-6 p-5">
                    <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-2">
                        <FiCheckSquare className="text-blue-600" size={24} />
                        Mark Attendance
                    </h1>
                    <p className="text-sm text-gray-500">
                        Select a class period from the timetable to record student attendance
                    </p>
                </div>
                <div className="mx-auto max-w-5xl">
                    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm" style={{ minHeight: '260px' }}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-xl font-semibold text-gray-900">Monthly Attendance · {studentMonthlyData.monthLabel || ''}</h2>
                                <p className="text-xs uppercase tracking-wide text-gray-500">
                                    Current month status
                                    {computedOverallPct != null ? ` · Overall: ${Number.isFinite(computedOverallPct) ? computedOverallPct.toFixed(2) : computedOverallPct}%` : ''}
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <label htmlFor="student-attendance-month" className="text-sm font-semibold text-gray-500">Month</label>
                                <input
                                    id="student-attendance-month"
                                    type="month"
                                    value={attendanceMonth}
                                    onChange={(e) => setAttendanceMonth(e.target.value)}
                                    className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                                />
                            </div>
                        </div>

                        <div className="mt-6 overflow-x-auto">
                            <table className="min-w-full text-sm border border-gray-100">
                                <thead>
                                    <tr className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                                        <th className="border-b px-2 py-2 text-left">Date</th>
                                        {studentDateHeaders}
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr>
                                        <td className="border-b px-2 py-3 font-semibold text-gray-700">Status</td>
                                        {studentStatusCells}
                                    </tr>
                                </tbody>
                            </table>
                            {!studentLoading && !studentMonthlyData.dates.length && (
                                <p className="mt-3 text-sm text-gray-500">No attendance data available for this month.</p>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="w-full min-h-screen bg-gray-50" style={{ padding: 24 }}>
            <div className="mx-auto max-w-6xl" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                <div className="flex flex-col gap-4 attendance-top-block">
                    <div className="flex items-start justify-between attendance-heading-block" style={{ gap: '16px', alignItems: 'flex-start' }}>
                        <div className="attendance-heading" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <FiCheckSquare className="text-blue-600" size={28} />
                            <div>
                                <h1 className="text-3xl font-bold text-gray-900">
                                    {isMyPeriodsPage ? 'My Periods' : 'Mark Attendance'}
                                </h1>
                                <p className="text-sm text-gray-500" style={{ marginTop: 4 }}>
                                    {isMyPeriodsPage
                                        ? 'View your scheduled teaching periods grouped by day.'
                                        : 'Select a class period from the timetable to record student attendance'}
                                </p>
                            </div>
                        </div>
                        {!isMyPeriodsPage && (
                            <div className="attendance-days-block" style={{ minWidth: 320 }}>
                                {/* Tabs Card */}
                                <div className="card tabs-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                                    <div style={{ width: '100%', display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
                                        <span className="attendance-date-label">Selected date: {selectedDate}</span>
                                    </div>
                                    <div className="attendance-tab-panel" style={{ padding: 8 }}>
                                        <div className="attendance-tab-group" style={{ display: 'flex', gap: 8 }}>
                                            {DAY_TABS.map((day) => (
                                                <button
                                                    key={day}
                                                    type="button"
                                                    className={`attendance-day-button ${selectedDay === day ? 'selected' : ''} ${day === todayName ? 'current-day' : ''}`}
                                                    onClick={() => setSelectedDay(day)}
                                                >
                                                    {day}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Filters Card + Records Card */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {/* Filters Card */}
                    <div className="timetable-filter-bar" style={{ width: '100%' }}>
                        <div className="filter-group">
                            <label>Department</label>
                            <select
                                className="filter-input"
                                value={selectedDepartmentFilter}
                                onChange={e => {
                                    setSelectedDepartmentFilter(e.target.value)
                                    setSelectedProgramFilter('')
                                    setSelectedBatchFilter('')
                                    setSelectedClassFilter('')
                                }}
                            >
                                <option value="">All Departments</option>
                                {departments.map(d => (
                                    <option key={d.department_id} value={d.department_id}>{d.department_name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="filter-group">
                            <label>Program</label>
                            <select
                                className="filter-input"
                                value={selectedProgramFilter}
                                onChange={e => {
                                    setSelectedProgramFilter(e.target.value)
                                    setSelectedBatchFilter('')
                                    setSelectedClassFilter('')
                                }}
                            >
                                <option value="">All Programs</option>
                                {programs
                                    .filter(p =>
                                        selectedDepartmentFilter
                                            ? String(p.department_id) === selectedDepartmentFilter
                                            : true
                                    )
                                    .map(p => (
                                        <option key={p.program_id} value={p.program_id}>
                                            {p.program_code || p.program_name}
                                        </option>
                                    ))}
                            </select>
                        </div>
                        <div className="filter-group">
                            <label>Batch</label>
                            <select
                                className="filter-input"
                                value={selectedBatchFilter}
                                onChange={e => {
                                    setSelectedBatchFilter(e.target.value)
                                    setSelectedClassFilter('')
                                }}
                            >
                                <option value="">All Batches</option>
                                {batchesList
                                    .filter(b =>
                                        selectedProgramFilter
                                            ? String(b.program_id) === selectedProgramFilter
                                            : selectedDepartmentFilter
                                                ? String(b.department_id) === selectedDepartmentFilter
                                                : true
                                    )
                                    .map(b => (
                                        <option key={b.batch_id} value={b.batch_id}>
                                            {b.batch_name}
                                        </option>
                                    ))}
                            </select>
                        </div>
                        <div className="filter-group">
                            <label>Class</label>
                            <select
                                className="filter-input"
                                value={selectedClassFilter}
                                onChange={e => setSelectedClassFilter(e.target.value)}
                            >
                                <option value="">All Classes</option>
                                {classesList.map(c => (
                                    <option key={c.class_id} value={c.class_id}>
                                        {c.class_name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Records Card */}
                    <div className="card records-card" style={{ width: '100%' }}>
                        <div className="overflow-x-auto">
                            {loading ? (
                                <div className="px-6 py-8 text-center text-sm text-gray-500">Loading timetable...</div>
                            ) : error ? (
                                <div className="px-6 py-8 text-center text-sm text-red-500">{error}</div>
                            ) : (
                                <div style={{ padding: '8px 0' }}>
                                    {isMyPeriodsPage ? (() => {
                                        const dayBlocks = DAY_TABS.map((day) => {
                                            const entriesForDay = (dayData[day] || []).filter(filterEntry)
                                            if (!entriesForDay.length) return null
                                            return (
                                                <div key={day} style={{ marginBottom: 16 }}>
                                                    <h2 className="attendance-period-heading" style={{ marginBottom: 8 }}>
                                                        {day}
                                                    </h2>
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                                        {entriesForDay.map((entry) => (
                                                            <div
                                                                key={entry.timetable_id}
                                                                className="record-card"
                                                                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                                                            >
                                                                <div style={{ display: 'flex', gap: 16, alignItems: 'center', minWidth: 0 }}>
                                                                    <div style={{ minWidth: 160 }}>
                                                                        <div className="font-medium text-gray-800">
                                                                            {entry.period_name || `Period ${entry.timetable_id}`}
                                                                        </div>
                                                                    </div>
                                                                    <div style={{ minWidth: 220 }}>
                                                                        <div className="text-gray-800">
                                                                            {entry.course_title || entry.course_code || 'N/A'}
                                                                        </div>
                                                                        <div className="text-xs text-gray-500">
                                                                            {entry.batch_name || '-'} {entry.class_name ? ` · ${entry.class_name}` : ''}
                                                                        </div>
                                                                    </div>
                                                                    <div style={{ minWidth: 160 }} className="text-gray-700">
                                                                        {(entry.start_time || 'TBD') + ' - ' + (entry.end_time || 'TBD')}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )
                                        })
                                        const hasAny = dayBlocks.some(b => b !== null)
                                        return hasAny ? dayBlocks : (
                                            <div className="px-6 py-8 text-center text-sm text-gray-500">
                                                No periods assigned for this day.
                                            </div>
                                        )
                                    })() : filteredTimetableEntries.length ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                            <h2 className="attendance-period-heading" style={{ marginBottom: 8 }}>
                                                Periods for {selectedDay}
                                            </h2>
                                            {filteredTimetableEntries.map((entry) => (
                                                <div
                                                    key={entry.timetable_id}
                                                    className="record-card"
                                                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                                                >
                                                    <div style={{ display: 'flex', gap: 16, alignItems: 'center', minWidth: 0 }}>
                                                        <div style={{ minWidth: 160 }}>
                                                            <div className="font-medium text-gray-800">
                                                                {entry.period_name || `Period ${entry.timetable_id}`}
                                                            </div>
                                                        </div>
                                                        <div style={{ minWidth: 220 }}>
                                                            <div className="text-gray-800">
                                                                {entry.course_title || entry.course_code || 'N/A'}
                                                            </div>
                                                            <div className="text-xs text-gray-500">
                                                                {entry.room_number ? `Room ${entry.room_number}` : ''}
                                                            </div>
                                                        </div>
                                                        <div style={{ minWidth: 140 }} className="text-gray-700">
                                                            {(entry.start_time || 'TBD') + ' - ' + (entry.end_time || 'TBD')}
                                                        </div>
                                                        <div style={{ minWidth: 120 }} className="text-gray-700">
                                                            {entry.batch_name || '-'}
                                                        </div>
                                                    </div>
                                                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                                        <a
                                                            role="button"
                                                            onClick={() => handlePeriodClick(entry)}
                                                            className="attendance-link"
                                                        >
                                                            VIEW
                                                        </a>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="px-6 py-8 text-center text-sm text-gray-500">
                                            No periods scheduled for {selectedDay}.
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default Attendance

