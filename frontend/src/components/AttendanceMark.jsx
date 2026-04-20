import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import './AttendanceMark.css'

const DAY_TABS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const toLocalDateInput = (date) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

const getDateForDay = (dayName) => {
    const targetIndex = DAY_TABS.indexOf(dayName)
    const today = new Date()
    if (targetIndex === -1) {
        return today
    }
    const targetDay = targetIndex + 1
    const currentDay = today.getDay() === 0 ? 7 : today.getDay()
    const offset = (targetDay - currentDay + 7) % 7
    const result = new Date(today)
    result.setDate(today.getDate() + offset)
    return result
}

const API_BASE = 'http://127.0.0.1:5001'
const STUDENTS_API = `${API_BASE}/api/students`
const ATTENDANCE_API = `${API_BASE}/api/attendance-sessions`
const ATTENDANCE_RECORDS_API = `${API_BASE}/api/attendance-records`

const formatTime = (value) => {
    if (!value && value !== 0) {
        return '--'
    }
    let hours = 0
    let minutes = 0
    if (typeof value === 'number') {
        hours = Math.floor(value / 60)
        minutes = value % 60
    } else {
        const str = String(value)
        const parts = str.split(':')
        hours = Number(parts[0] || 0)
        minutes = Number(parts[1] || 0)
    }
    const date = new Date()
    date.setHours(hours || 0, minutes || 0)
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

const AttendanceMark = () => {
    const navigate = useNavigate()
    const location = useLocation()
    const state = location.state || {}
    const { period: periodFromState, selectedDate, selectedDay, sessionId: sessionIdFromState, compensatoryId, selectedBatchFilter: selectedBatchFilterFromState } = state
    const [periodOverride, setPeriodOverride] = useState(null)
    const period = periodFromState || periodOverride
    const [students, setStudents] = useState([])
    const [attendanceMap, setAttendanceMap] = useState({})
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const { user } = useAuth()
    const computeInitialDate = () => {
        if (selectedDate) return selectedDate
        if (selectedDay) {
            return toLocalDateInput(getDateForDay(selectedDay))
        }
        return toLocalDateInput(new Date())
    }
    const [attendanceDate, setAttendanceDate] = useState(computeInitialDate)

    const [sessionId, setSessionId] = useState(sessionIdFromState || null)
    const [sessionMeta, setSessionMeta] = useState(null)
    // allocations / substitute class removed per request

    useEffect(() => {
        if (selectedDate) {
            return
        }
        if (!selectedDay) {
            setAttendanceDate(toLocalDateInput(new Date()))
            return
        }
        setAttendanceDate(toLocalDateInput(getDateForDay(selectedDay)))
    }, [selectedDay, selectedDate])

const parseLocalDate = (value) => {
    const [year, month, day] = (value || '').split('-').map(Number)
    if (!year || !month || !day) {
        return null
    }
    return new Date(year, month - 1, day)
}

const selectedDateLabel = useMemo(() => {
    if (!attendanceDate) return 'Date not selected'
    const parsed = parseLocalDate(attendanceDate)
    if (!parsed) return 'Invalid date'
    const weekday = parsed.toLocaleDateString('en-US', { weekday: 'long' })
    const formatted = parsed.toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    })
    return `${weekday}, ${formatted}`
}, [attendanceDate])

    // Date validation for staff: no future dates, no edits for dates older than 10 days
    const todayStr = useMemo(() => toLocalDateInput(new Date()), [])
    const dateToValidate = compensatoryId && sessionMeta?.session_date ? sessionMeta.session_date : attendanceDate
    const isStaff = user?.userType === 'staff' || user?.userType === 'faculty'
    const dateValidation = useMemo(() => {
        // For compensatory classes, allow marking without 10‑day or future‑date restrictions.
        if (compensatoryId) {
            return { restrictMarking: false, message: null, isLockedBy10DayRule: false, isFutureDate: false }
        }
        if (!isStaff || !dateToValidate) return { restrictMarking: false, message: null, isLockedBy10DayRule: false, isFutureDate: false }
        const isFutureDate = dateToValidate > todayStr
        if (isFutureDate) return { restrictMarking: true, message: 'Attendance cannot be marked for future dates.', isLockedBy10DayRule: false, isFutureDate: true }
        const today = new Date(todayStr)
        const sel = new Date(dateToValidate)
        const daysDiff = Math.floor((today - sel) / (24 * 60 * 60 * 1000))
        const isLockedBy10DayRule = daysDiff > 10
        if (isLockedBy10DayRule) return { restrictMarking: true, message: 'Attendance for this date is locked. Please request unlock from Admin/HOD.', isLockedBy10DayRule: true, isFutureDate: false }
        return { restrictMarking: false, message: null, isLockedBy10DayRule: false, isFutureDate: false }
    }, [isStaff, dateToValidate, todayStr, compensatoryId])
    const { restrictMarking, message: dateValidationMessage, isLockedBy10DayRule } = dateValidation

    const [unlockRequestStatus, setUnlockRequestStatus] = useState(null)
    const [requestingUnlock, setRequestingUnlock] = useState(false)

    // Fetch unlock status when staff and date is locked by 10-day rule
    useEffect(() => {
        if (!isStaff || !isLockedBy10DayRule || !dateToValidate) {
            setUnlockRequestStatus(null)
            return
        }
        const timetableId = period?.timetable_id
        const allocationId = compensatoryId ? period?.allocation_id : null
        if (!timetableId && !allocationId) {
            setUnlockRequestStatus(null)
            return
        }
        const params = new URLSearchParams({ session_date: dateToValidate })
        if (timetableId) params.set('timetable_id', timetableId)
        if (allocationId) params.set('allocation_id', allocationId)
        let active = true
        fetch(`${API_BASE}/api/attendance/unlock-status?${params.toString()}`)
            .then((r) => r.json())
            .then((data) => { if (active) setUnlockRequestStatus(data.status || null) })
            .catch(() => { if (active) setUnlockRequestStatus(null) })
        return () => { active = false }
    }, [isStaff, isLockedBy10DayRule, dateToValidate, period?.timetable_id, period?.allocation_id, compensatoryId])

    const effectiveRestrictMarking = restrictMarking && unlockRequestStatus !== 'approved'

    // If navigated from a compensatory class, load students and comp details
    useEffect(() => {
        if (!compensatoryId) return
        let active = true
        const controller = new AbortController()
        const loadCompStudents = async () => {
            setLoading(true)
            try {
                const [compRes, studentsRes] = await Promise.all([
                    fetch(`http://127.0.0.1:5001/api/compensatory/${compensatoryId}`),
                    fetch(`http://127.0.0.1:5001/api/compensatory/${compensatoryId}/students`, { signal: controller.signal })
                ])
                if (!compRes.ok) throw new Error('Failed to load compensatory details')
                const compData = await compRes.json()
                const studentsData = studentsRes.ok ? await studentsRes.json() : []
                if (!active) return
                // set a period-like object so rest of the UI can use it
                const compPeriod = {
                    timetable_id: null,
                    allocation_id: compData.allocation_id,
                    course_id: compData.course_id,
                    course_title: compData.course_title || '',
                    batch_id: compData.batch_id,
                    class_id: compData.class_id,
                    start_time: compData.start_time,
                    end_time: compData.end_time,
                    period_name: compData.period_name || ''
                }
                // set period used by other hooks
                // we assign to the local variable 'period' by using state override via history state is not possible,
                // so we set a local state by calling setPeriod-like variable — reuse the existing 'period' param if available by populating periodFromState is read-only.
                // Instead, overwrite via navigation state: set a local ref `periodLocal`
                // Simpler: use setStudents and attendanceMap directly for comp mode
                // normalize students to expected shape (first_name, last_name, enrollment_number)
                const normStudents = (Array.isArray(studentsData) ? studentsData : []).map(s=>{
                    const name = s.student_name || ''
                    const parts = name.split(' ')
                    const first = parts.shift() || ''
                    const last = parts.join(' ') || ''
                    return {
                        student_id: s.student_id,
                        first_name: first,
                        last_name: last,
                        enrollment_number: s.enrollment_number || s.roll_number || ''
                    }
                })
                setStudents(normStudents)
                const defaults = {}
                normStudents.forEach(s => { defaults[s.student_id] = 'P' })
                setAttendanceMap(defaults)
                setAttendanceDate(compData.compensatory_date || attendanceDate)
                setSessionMeta({
                    timetable_id: null,
                    allocation_id: compData.allocation_id,
                    course_id: compData.course_id,
                    batch_id: compData.batch_id,
                    class_id: compData.class_id,
                    session_date: compData.compensatory_date,
                    start_time: compData.start_time,
                    end_time: compData.end_time,
                    session_type: compData.session_type || 'co-curricular'
                })
                // set override period so other hooks pick it up
                setPeriodOverride(compPeriod)
                // load existing attendance for session if exists
                try {
                    const sessionRes = await fetch(`http://127.0.0.1:5001/api/compensatory/${compensatoryId}/session`)
                    if (sessionRes.ok) {
                        const s = await sessionRes.json()
                        if (s && s.session_id) {
                            const recRes = await fetch(`${ATTENDANCE_RECORDS_API}?session_id=${s.session_id}`)
                            if (recRes.ok) {
                                const recs = await recRes.json()
                                const map = {}
                                recs.forEach(r => { map[r.student_id] = r.attendance_status })
                                setAttendanceMap(prev => ({...prev, ...map}))
                                setSessionId(s.session_id)
                            }
                        }
                    }
                } catch (e) {
                    // ignore
                }
            } catch (err) {
                if (err && err.name === 'AbortError') {
                    // fetch was cancelled due to unmount or dependency change; ignore
                    return
                }
                console.error(err)
                setError(err.message || 'Failed to load compensatory students')
            } finally {
                if (active) setLoading(false)
            }
        }
        loadCompStudents()
        return () => { active = false; controller.abort() }
    }, [compensatoryId])

    useEffect(() => {
        if (!period?.timetable_id) {
            return
        }

        // allocations/substitute option removed

        const loadSavedAttendance = async () => {
            try {
                const params = sessionId
                    ? `session_id=${sessionId}`
                    : `timetable_id=${period.timetable_id}&session_date=${attendanceDate}`
                const response = await fetch(`${ATTENDANCE_RECORDS_API}?${params}`)
                if (!response.ok) {
                    throw new Error('Unable to load saved attendance.')
                }
                const data = await response.json()
                if (Array.isArray(data)) {
                    setAttendanceMap((prev) => {
                        const updated = { ...prev }
                        data.forEach((record) => {
                            if (record.student_id && record.attendance_status) {
                                updated[record.student_id] = record.attendance_status
                            }
                        })
                        return updated
                    })
                }
            } catch (fetchError) {
                console.error('Saved attendance load error:', fetchError)
            }
        }

        loadSavedAttendance()
    }, [period, attendanceDate, sessionId, students.length])

    useEffect(() => {
        if (!period?.timetable_id) {
            return
        }

        const fetchSession = async () => {
            try {
                const params = new URLSearchParams({ timetable_id: period.timetable_id })
                if (selectedDate) {
                    params.append('session_date', selectedDate)
                }
                const response = await fetch(`${ATTENDANCE_API}?${params.toString()}`)
                if (!response.ok) {
                    throw new Error('Unable to load attendance session metadata.')
                }
                const data = await response.json()
                if (Array.isArray(data) && data.length > 0) {
                    const session = data[0]
                    if (session.session_date) {
                        setAttendanceDate(session.session_date)
                    }
                    if (session.session_id) {
                        setSessionId(session.session_id)
                    }
                    setSessionMeta(session)
                }
            } catch (metaError) {
                console.error('Attendance session metadata error:', metaError)
            }
        }

        fetchSession()
    }, [period, selectedDate])

    // If a timetable_id was provided (from Attendance page), fetch the timetable entry to obtain batch/class
    useEffect(() => {
        const timetableId = (period && period.timetable_id) || (location.state && location.state.timetable_id)
        if (!timetableId) return
        let active = true
        const controller = new AbortController()
        const loadTimetableEntry = async () => {
            setLoading(true)
            try {
                const url = `http://127.0.0.1:5001/api/timetable?timetable_id=${timetableId}`
                const res = await fetch(url, { signal: controller.signal })
                if (!res.ok) throw new Error('Failed to load timetable entry')
                const data = await res.json()
                // API may return array or single object
                const entry = Array.isArray(data) ? data[0] : data
                if (!entry) throw new Error('Timetable entry not found')
                // set sessionMeta and override period for UI
                setSessionMeta({
                    timetable_id: entry.timetable_id,
                    allocation_id: entry.allocation_id,
                    course_id: entry.course_id,
                    batch_id: entry.batch_id,
                    class_id: entry.class_id,
                    start_time: entry.start_time,
                    end_time: entry.end_time,
                    session_type: entry.session_type || 'lecture'
                })
                setPeriodOverride({
                    timetable_id: entry.timetable_id,
                    allocation_id: entry.allocation_id,
                    course_id: entry.course_id,
                    course_title: entry.course_title || entry.course_code || '',
                    batch_id: entry.batch_id,
                    class_id: entry.class_id,
                    start_time: entry.start_time,
                    end_time: entry.end_time,
                    period_name: entry.period_name || ''
                })
            } catch (e) {
                console.error('Failed to load timetable entry', e)
            } finally {
                if (active) setLoading(false)
            }
        }
        loadTimetableEntry()
        return () => { active = false; controller.abort() }
    }, [period, location.state])

    // If no students loaded (non-compensatory flow), fetch students for the batch (and optionally class)
    // Prefer batch from the filter selected on the Attendance page (selectedBatchFilterFromState) so it matches what the user filtered by; else use period/sessionMeta
    useEffect(() => {
        const batchFromFilter = selectedBatchFilterFromState != null && selectedBatchFilterFromState !== '' ? String(selectedBatchFilterFromState) : null
        let maybeBatch = batchFromFilter || sessionMeta?.batch_id || period?.batch_id || period?.batchId
        const maybeClass = sessionMeta?.class_id || period?.class_id || period?.classId
        if (compensatoryId) return
        if (students.length > 0) return

        let active = true
        const controller = new AbortController()
        const loadStudentsForBatch = async () => {
            let batchToUse = maybeBatch
            if (!batchToUse && maybeClass) {
                try {
                    const classRes = await fetch(`${API_BASE}/api/classes/${maybeClass}`, { signal: controller.signal })
                    if (classRes.ok) {
                        const classData = await classRes.json()
                        batchToUse = classData?.batch_id ?? null
                    }
                } catch (e) {
                    if (e?.name !== 'AbortError') console.error('Class fetch for batch_id', e)
                }
            }
            if (!batchToUse) return
            setLoading(true)
            try {
                const url = new URL(STUDENTS_API.replace('127.0.0.1', '127.0.0.1'), window.location.origin)
                url.pathname = '/api/students'
                url.searchParams.append('batch_id', String(batchToUse))
                if (maybeClass) {
                    url.searchParams.append('class_id', String(maybeClass))
                }
                const res = await fetch(url.toString(), { signal: controller.signal })
                if (!res.ok) throw new Error('Failed to load students for batch')
                const data = await res.json()
                const list = Array.isArray(data) ? data : []
                const norm = list.map(s => ({
                    student_id: s.student_id || s.studentId || s.id,
                    first_name: s.first_name || s.firstName || (s.student_name ? s.student_name.split(' ')[0] : ''),
                    last_name: s.last_name || s.lastName || (s.student_name ? s.student_name.split(' ').slice(1).join(' ') : ''),
                    enrollment_number: s.enrollment_number || s.enrollmentNumber || s.roll_number || ''
                }))
                if (!active) return
                setStudents(norm)
                const defaults = {}
                norm.forEach(s => { defaults[s.student_id] = 'P' })
                setAttendanceMap(prev => ({ ...defaults, ...prev }))
            } catch (e) {
                if (e?.name !== 'AbortError') console.error('Batch students load error', e)
            } finally {
                if (active) setLoading(false)
            }
        }
        loadStudentsForBatch()
        return () => { active = false; controller.abort() }
    }, [sessionMeta, period, students.length, compensatoryId, selectedBatchFilterFromState])

    useEffect(() => {
        if (!period?.timetable_id) {
            return
        }

        const fetchSession = async () => {
            try {
                const params = new URLSearchParams({ timetable_id: period.timetable_id })
                if (selectedDate) {
                    params.append('session_date', selectedDate)
                }
                const response = await fetch(`${ATTENDANCE_API}?${params.toString()}`)
                if (!response.ok) {
                    throw new Error('Unable to load attendance session metadata.')
                }
                const data = await response.json()
                if (Array.isArray(data) && data.length > 0) {
                    const session = data[0]
                    if (session.session_date) {
                        setAttendanceDate(session.session_date)
                    }
                    setSessionMeta(session)
                }
            } catch (metaError) {
                console.error('Attendance session metadata error:', metaError)
            }
        }

        fetchSession()
    }, [period, selectedDate])

    const handleStatusChange = (studentId, status) => {
        setAttendanceMap((prev) => ({ ...prev, [studentId]: status }))
    }

    const handleRequestUnlock = async () => {
        if (!isStaff || !(user?.user_id || user?.facultyId) || !period) return
        const timetableId = period?.timetable_id
        const allocationId = compensatoryId ? period?.allocation_id : null
        if (!timetableId && !allocationId) return
        const reason = window.prompt('Reason for unlock request (optional):')
        if (reason === null) return
        setRequestingUnlock(true)
        setError('')
        try {
            const payload = {
                session_date: dateToValidate,
                batch_id: period?.batch_id || sessionMeta?.batch_id,
                class_id: period?.class_id ?? sessionMeta?.class_id ?? 0,
                requested_by: user?.user_id || user?.facultyId,
                reason: (reason || '').trim()
            }
            if (allocationId) payload.allocation_id = allocationId
            else payload.timetable_id = timetableId
            const res = await fetch(`${API_BASE}/api/attendance/request-unlock`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || 'Failed to create unlock request')
            setUnlockRequestStatus('unlock_requested')
        } catch (e) {
            setError(e.message || 'Failed to create unlock request')
        } finally {
            setRequestingUnlock(false)
        }
    }

    const handleSave = async () => {
        if (!period && !compensatoryId) {
            setError('Select a period first.')
            return
        }
        if (!students.length) {
            setError('No students to mark.')
            return
        }
        if (effectiveRestrictMarking) {
            setError(dateValidationMessage || 'Cannot mark attendance for this date.')
            return
        }

        setSaving(true)
        setError('')

        try {
            const records = students.map((student) => ({
                student_id: student.student_id,
                status: attendanceMap[student.student_id] || 'A'
            }))
            if (compensatoryId) {
                const response = await fetch(`http://127.0.0.1:5001/api/compensatory/${compensatoryId}/attendance`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ attendance_records: records, marked_by: user?.facultyId ?? user?.user_id ?? null })
                })
                const data = await response.json().catch(()=> ({}))
                if (!response.ok) throw new Error(data.error || 'Failed to save attendance.')
                if (data.session_id) setSessionId(data.session_id)
            } else {
                const payload = {
                    timetable_id: period.timetable_id,
                    session_date: attendanceDate,
                    attendance_records: students.map((student) => ({
                        student_id: student.student_id,
                        attendance_status: attendanceMap[student.student_id] || 'A'
                    })),
                    marked_by: user?.facultyId ?? user?.user_id ?? null
                }
                // substitute allocation removed; payload remains as-is
                const response = await fetch(ATTENDANCE_API, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                })
                const data = await response.json().catch(() => ({}))
                if (!response.ok) throw new Error(data.error || 'Failed to save attendance.')
                if (data.session_id) setSessionId(data.session_id)
            }
            alert('Attendance saved successfully.')
            navigate('/attendance', { replace: true })
        } catch (saveError) {
            setError(saveError.message || 'Failed to save attendance.')
        } finally {
            setSaving(false)
        }
    }

    const handleBack = () => {
        navigate('/attendance')
    }

    // For regular timetable flows we require a selected period.
    // For compensatory classes (identified by compensatoryId), we allow rendering
    // even before a synthetic `period` object is populated.
    if (!period && !compensatoryId) {
        return (
            <div className="w-full min-h-screen bg-gray-100 p-6">
                <div className="mx-auto max-w-4xl rounded-lg bg-white p-8 shadow">
                    <p className="text-lg font-semibold text-gray-900">Select a period from the timetable to mark attendance.</p>
                    <button
                        type="button"
                        onClick={handleBack}
                        className="mt-4 rounded border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:border-gray-400"
                    >
                        Back to Timetable
                    </button>
                </div>
            </div>
        )
    }

    const periodLabel = period?.period_name?.trim() || 'Period'

    return (
        <div className="w-full min-h-screen bg-gray-50 px-4 py-6 _attendance-mark-wrapper">
            <div className="mx-auto max-w-5xl space-y-6 rounded-lg bg-white p-6 shadow">
                <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-4">
                        <div>
                            <h1 className="text-2xl font-bold text-gray-800">Attendance</h1>
                        </div>
                        <div className="attendance-actions">
                            <div className="attendance-date-filter">
                                <label htmlFor="attendance-date" className="text-xs font-semibold text-gray-500 tracking-wide">
                                    Date
                                </label>
                                <input
                                    id="attendance-date"
                                    type="date"
                                    value={attendanceDate}
                                    max={isStaff ? todayStr : undefined}
                                onChange={(e) => {
                                    setAttendanceDate(e.target.value)
                                    setSessionId(null)
                                }}
                                />
                            </div>
                            
                            {sessionMeta && sessionMeta.is_locked ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <div className="text-sm text-red-600">Attendance is locked for this session.</div>
                                    <button
                                        type="button"
                                        onClick={async ()=>{
                                            const reason = window.prompt('Enter reason for reopen request:')
                                            if(!reason) return
                                            try{
                                                const payload = {
                                                    teacher_id: user?.user_id,
                                                    course_id: sessionMeta.course_id,
                                                    attendance_date: sessionMeta.session_date,
                                                    period: sessionMeta.period || null,
                                                    reason
                                                }
                                                const res = await fetch('http://127.0.0.1:5001/api/attendance-reopen-requests', {
                                                    method: 'POST',
                                                    headers: { 'Content-Type': 'application/json' },
                                                    body: JSON.stringify(payload)
                                                })
                                                if(!res.ok) throw new Error('Failed to create request')
                                                alert('Reopen request submitted.')
                                            }catch(e){
                                                alert(e.message || 'Failed to submit request')
                                            }
                                        }}
                                        className="btn-primary"
                                    >
                                        Request Reopen
                                    </button>
                                </div>
                            ) : isLockedBy10DayRule && unlockRequestStatus === 'unlock_requested' ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span className="text-sm text-amber-600">Unlock Requested</span>
                                </div>
                            ) : isLockedBy10DayRule ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <button
                                        type="button"
                                        onClick={handleRequestUnlock}
                                        disabled={requestingUnlock}
                                        className="btn-primary"
                                    >
                                        {requestingUnlock ? 'Requesting...' : 'Request Unlock'}
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={handleSave}
                                    disabled={saving || loading || students.length === 0 || effectiveRestrictMarking}
                                    className={`btn-primary ${saving || loading || students.length === 0 || effectiveRestrictMarking ? 'opacity-60 cursor-not-allowed' : ''}`}
                                >
                                    {saving ? 'Saving...' : 'Mark Attendance'}
                                </button>
                            )}
                            <a
                                role="button"
                                tabIndex={0}
                                onClick={handleBack}
                                onKeyPress={(e) => { if (e.key === 'Enter') handleBack() }}
                                className="back-link"
                            >
                                Back
                            </a>
                            <span className="text-xs text-gray-500">{selectedDateLabel}</span>
                        </div>
                    </div>
                    <div className="attendance-period-details">
                        <p className="period-label text-3xl font-normal text-gray-900">{periodLabel}</p>
                        <p className="text-sm text-gray-600">
                            {period?.course_title || period?.course_code || 'Course not assigned'} ·{' '}
                            {formatTime(period?.start_time)} – {formatTime(period?.end_time)}
                        </p>
                    </div>
                </div>

                {dateValidationMessage && effectiveRestrictMarking ? (
                    <div className="rounded border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                        {dateValidationMessage}
                        {isLockedBy10DayRule && unlockRequestStatus === 'unlock_requested' && (
                            <span className="block mt-1">Your request has been sent to Admin/HOD. You will be notified once approved.</span>
                        )}
                    </div>
                ) : null}
                {loading ? (
                    <div className="py-10 text-center text-sm text-gray-500">Loading students...</div>
                ) : error ? (
                    <div className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
                ) : (
                    <div className="students-list-card">
                        <div className="students-list">
                            {students.map((student) => {
                                const status = attendanceMap[student.student_id] || 'A'
                                return (
                                    <div key={student.student_id} className="student-row record-card">
                                        <div className="student-info" style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                                            <div className="text-gray-900 font-medium">{student.first_name} {student.last_name}</div>
                                        </div>
                                        <div className="student-actions">
                                            <div className="status-checkboxes">
                                                <button
                                                    type="button"
                                                    onClick={() => !effectiveRestrictMarking && handleStatusChange(student.student_id, 'P')}
                                                    disabled={effectiveRestrictMarking}
                                                    className={`present ${status === 'P' ? 'active' : ''} ${effectiveRestrictMarking ? 'opacity-60 cursor-not-allowed' : ''}`}
                                                    aria-pressed={status === 'P'}
                                                    aria-label="Mark as Present"
                                                >
                                                    <span className="status-icon" aria-hidden="true">✓</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => !effectiveRestrictMarking && handleStatusChange(student.student_id, 'A')}
                                                    disabled={effectiveRestrictMarking}
                                                    className={`absent ${status === 'A' ? 'active' : ''} ${effectiveRestrictMarking ? 'opacity-60 cursor-not-allowed' : ''}`}
                                                    aria-pressed={status === 'A'}
                                                    aria-label="Mark as Absent"
                                                >
                                                    <span className="status-icon" aria-hidden="true">✕</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                )}

            </div>
        </div>
    )
}

export default AttendanceMark

