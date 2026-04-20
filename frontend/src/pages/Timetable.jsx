import { useState, useEffect, useMemo } from 'react'
import { FiClock, FiPlus, FiX } from 'react-icons/fi'
import { useAuth } from '../context/AuthContext'
import './Timetable.css'

const DEPT_API = 'http://127.0.0.1:5001/api/departments'
const PROG_API = 'http://127.0.0.1:5001/api/programs'
const BATCHES_API = 'http://127.0.0.1:5001/api/batches'
const CLASSES_API = 'http://127.0.0.1:5001/api/classes'
const ALLOCATIONS_API = 'http://127.0.0.1:5001/api/faculty-course-allocation'
const TIMETABLE_API = 'http://127.0.0.1:5001/api/timetable'
const PERIOD_API = 'http://127.0.0.1:5001/api/period'

const SESSION_TYPES = ['lecture', 'lab', 'tutorial', 'seminar', 'practical']

const Timetable = () => {
    const [departments, setDepartments] = useState([])
    const [programs, setPrograms] = useState([])
    const [batches, setBatches] = useState([])
    const [classes, setClasses] = useState([])
    const [allocations, setAllocations] = useState([])
    const [timetable, setTimetable] = useState([])
    const [timetableLoading, setTimetableLoading] = useState(true)
    const [timetableError, setTimetableError] = useState('')
    const [selectedDepartment, setSelectedDepartment] = useState('')
    const [selectedProgram, setSelectedProgram] = useState('')
    const [selectedBatch, setSelectedBatch] = useState('')
    const [selectedClass, setSelectedClass] = useState('')
    const [selectedDay, setSelectedDay] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false)
    const { user } = useAuth()
    const isAdmin = user?.userType === 'admin'
    const isStaff = (user?.userType || '').toLowerCase() === 'staff'
    const canManagePeriods = isAdmin || isStaff
    const isStudent = (user?.userType || '').toLowerCase() === 'student'

    const [showModal, setShowModal] = useState(false)
    const [editModalEntry, setEditModalEntry] = useState(null)
    const [switchModalEntry, setSwitchModalEntry] = useState(null)
    const [cancelModalEntry, setCancelModalEntry] = useState(null)
    const [cancelReason, setCancelReason] = useState('')
    const [cancelDate, setCancelDate] = useState('')
    const [cancelledDatesList, setCancelledDatesList] = useState([])
    const [switchTargetId, setSwitchTargetId] = useState('')
    const [formData, setFormData] = useState({
        department_id: '',
        program_id: '',
        batch_id: '',
        class_id: '',
        allocation_id: '',
        course_id: '',
        day: '',
        start_time: '',
        end_time: '',
        period_name: '',
        room_number: '',
        building: '',
        session_type: 'lecture'
    })

    // Generate time options (8:00 AM to 8:00 PM in 1-hour intervals)
    const generateTimeOptions = () => {
        const times = []
        const startMinutes = 8 * 60
        const endMinutes = 20 * 60
        for (let total = startMinutes; total <= endMinutes; total += 15) {
            const hours24 = Math.floor(total / 60)
            const minutes = total % 60
            const period = hours24 >= 12 ? 'PM' : 'AM'
            const displayHour = hours24 % 12 === 0 ? 12 : hours24 % 12
            const paddedMinutes = minutes.toString().padStart(2, '0')
            const label = `${displayHour}:${paddedMinutes} ${period}`
            const value = `${hours24.toString().padStart(2, '0')}:${paddedMinutes}:00`
            times.push({ label, value })
        }
        return times
    }

    const timeOptions = generateTimeOptions()
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

    const authHeaders = () => ({
        'Content-Type': 'application/json',
        'X-User-Type': (user?.userType || '').toLowerCase()
    })

    const openEditModal = (entry) => setEditModalEntry(entry)
    const closeEditModal = () => setEditModalEntry(null)
    const openSwitchModal = (entry) => { setSwitchModalEntry(entry); setSwitchTargetId('') }
    const closeSwitchModal = () => { setSwitchModalEntry(null); setSwitchTargetId('') }
    const openCancelModal = (entry) => {
        setCancelModalEntry(entry)
        setCancelReason('')
        const today = new Date()
        setCancelDate(today.toISOString().slice(0, 10))
        setCancelledDatesList([])
        if (entry?.timetable_id) {
            fetch(`${PERIOD_API}/${entry.timetable_id}/cancelled-dates`)
                .then((r) => r.json())
                .then((data) => Array.isArray(data) && setCancelledDatesList(data))
                .catch(() => {})
        }
    }
    const closeCancelModal = () => {
        setCancelModalEntry(null)
        setCancelReason('')
        setCancelDate('')
        setCancelledDatesList([])
    }

    const handlePeriodUpdate = async (e) => {
        e.preventDefault()
        if (!editModalEntry || isSubmitting) return
        const sameClassDay = timetable.filter(
            (entry) =>
                String(entry.batch_id) === String(editModalEntry.batch_id) &&
                String(entry.class_id) === String(editModalEntry.class_id) &&
                entry.day_of_week === editModalEntry.day_of_week &&
                entry.status !== 'cancelled' &&
                entry.timetable_id !== editModalEntry.timetable_id
        )
        const hasConflict = sameClassDay.some((entry) =>
            timesOverlap(editModalEntry.start_time, editModalEntry.end_time, entry.start_time, entry.end_time)
        )
        if (hasConflict) {
            alert('Time conflict detected. Another period already exists for this class during the selected time.')
            return
        }
        const payload = {
            period_name: editModalEntry.period_name,
            allocation_id: editModalEntry.allocation_id,
            start_time: editModalEntry.start_time,
            end_time: editModalEntry.end_time,
            session_type: editModalEntry.session_type || 'lecture'
        }
        try {
            setIsSubmitting(true)
            const res = await fetch(`${PERIOD_API}/update/${editModalEntry.timetable_id}`, {
                method: 'PUT',
                headers: authHeaders(),
                body: JSON.stringify(payload)
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'Update failed')
            closeEditModal()
            await loadTimetable()
        } catch (err) {
            alert(err.message || 'Failed to update period.')
        } finally {
            setIsSubmitting(false)
        }
    }

    const handlePeriodSwitch = async () => {
        if (!switchModalEntry || !switchTargetId || isSubmitting) return
        try {
            setIsSubmitting(true)
            const res = await fetch(`${PERIOD_API}/switch`, {
                method: 'POST',
                headers: authHeaders(),
                body: JSON.stringify({
                    timetable_id_a: switchModalEntry.timetable_id,
                    timetable_id_b: parseInt(switchTargetId, 10)
                })
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'Switch failed')
            closeSwitchModal()
            await loadTimetable()
        } catch (err) {
            alert(err.message || 'Failed to switch periods.')
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleReconductClass = async (entry) => {
        if (!entry?.timetable_id || isSubmitting) return
        if (!window.confirm('Reconduct this class? The period will be active again and can be edited or used for attendance.')) return
        try {
            setIsSubmitting(true)
            const res = await fetch(`${PERIOD_API}/uncancel/${entry.timetable_id}`, {
                method: 'PUT',
                headers: authHeaders(),
                body: JSON.stringify({})
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'Failed to reconduct')
            await loadTimetable()
        } catch (err) {
            alert(err.message || 'Failed to reconduct class.')
        } finally {
            setIsSubmitting(false)
        }
    }

    const handlePeriodCancel = async () => {
        if (!cancelModalEntry || isSubmitting) return
        if (!cancelDate) {
            alert('Please select the date to cancel.')
            return
        }
        try {
            setIsSubmitting(true)
            const res = await fetch(`${PERIOD_API}/cancel/${cancelModalEntry.timetable_id}`, {
                method: 'PUT',
                headers: authHeaders(),
                body: JSON.stringify({ cancelled_date: cancelDate, cancellation_reason: cancelReason })
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'Cancel failed')
            const list = await fetch(`${PERIOD_API}/${cancelModalEntry.timetable_id}/cancelled-dates`).then((r) => r.json())
            if (Array.isArray(list)) setCancelledDatesList(list)
            setCancelReason('')
            setCancelDate(new Date().toISOString().slice(0, 10))
        } catch (err) {
            alert(err.message || 'Failed to cancel period.')
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleReconductDate = async (cancelledDate) => {
        if (!cancelModalEntry?.timetable_id || isSubmitting) return
        const d = typeof cancelledDate === 'string' ? cancelledDate : cancelledDate?.cancelled_date
        if (!d) return
        try {
            setIsSubmitting(true)
            const res = await fetch(`${PERIOD_API}/uncancel/${cancelModalEntry.timetable_id}`, {
                method: 'PUT',
                headers: authHeaders(),
                body: JSON.stringify({ cancelled_date: d })
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'Failed to reconduct')
            setCancelledDatesList((prev) => prev.filter((x) => x.cancelled_date !== d))
        } catch (err) {
            alert(err.message || 'Failed to reconduct.')
        } finally {
            setIsSubmitting(false)
        }
    }

    useEffect(() => {
        const loadFilters = async () => {
            try {
                const [deptRes, progRes, batchRes, classRes, allocationRes] = await Promise.all([
                    fetch(DEPT_API),
                    fetch(PROG_API),
                    fetch(BATCHES_API),
                    fetch(CLASSES_API),
                    fetch(ALLOCATIONS_API)
                ])
                const [deptData, progData, batchData, classData, allocationData] = await Promise.all([
                    deptRes.json(),
                    progRes.json(),
                    batchRes.json(),
                    classRes.json(),
                    allocationRes.json()
                ])

                setDepartments(Array.isArray(deptData) ? deptData.filter((d) => d.status === 'active') : [])
                setPrograms(Array.isArray(progData) ? progData.filter((p) => p.status === 'active') : [])
                setBatches(Array.isArray(batchData) ? batchData : [])
                setClasses(Array.isArray(classData) ? classData : [])
                setAllocations(Array.isArray(allocationData) ? allocationData : [])
            } catch (error) {
                console.error('Error loading timetable filters:', error)
                setDepartments([])
                setPrograms([])
                setBatches([])
                setClasses([])
                setAllocations([])
            } finally {
                // filters loaded
            }
        }

        loadFilters()
        loadTimetable()
    }, [])

    // If logged-in user is a student, default filters to their batch/class/program so they see only their periods.
    useEffect(() => {
        if (!user) return
        const userType = (user.userType || '').toLowerCase()
        if (userType === 'student') {
            const studentBatch = user.batchId || user.batch_id || user.batch || user.batchId
            const studentClass = user.classId || user.class_id || user.class
            const studentProgram = user.programId || user.program_id || user.program
            if (studentProgram && !selectedProgram) setSelectedProgram(String(studentProgram))
            if (studentBatch && !selectedBatch) setSelectedBatch(String(studentBatch))
            if (studentClass && !selectedClass) setSelectedClass(String(studentClass))
        }
    }, [user])

    const handleCreate = () => {
        setFormData({
            department_id: '',
            program_id: '',
            batch_id: '',
            class_id: '',
            allocation_id: '',
            course_id: '',
            day: '',
            start_time: '',
            end_time: '',
            period_name: '',
            room_number: '',
            building: '',
            session_type: 'lecture'
        })
        setShowModal(true)
    }

    const loadTimetable = async () => {
        setTimetableLoading(true)
        try {
            const response = await fetch(TIMETABLE_API)
            const result = await response.json()
            if (!response.ok) {
                throw new Error(result.error || 'Failed to load timetable')
            }
            setTimetable(Array.isArray(result) ? result : [])
            setTimetableError('')
        } catch (error) {
            console.error('Error loading timetable entries:', error)
            setTimetable([])
            setTimetableError(error.message || 'Unable to load timetable entries.')
        } finally {
            setTimetableLoading(false)
        }
    }

    const formatTimeDisplay = (value) => {
        if (!value) {
            return '-'
        }
        return value.substring(0, 5)
    }

    const timeToMinutes = (t) => {
        if (!t) return null
        const s = String(t).trim()
        const parts = s.replace('.', ':').split(':').map((x) => parseInt(x, 10) || 0)
        const h = parts[0] || 0
        const m = parts[1] || 0
        const sec = parts[2] || 0
        return h * 60 + m + sec / 60
    }

    const timesOverlap = (startA, endA, startB, endB) => {
        const s1 = timeToMinutes(startA)
        const e1 = timeToMinutes(endA)
        const s2 = timeToMinutes(startB)
        const e2 = timeToMinutes(endB)
        if (s1 == null || e1 == null || s2 == null || e2 == null) return false
        return s1 < e2 && s2 < e1
    }

    const filteredTimetable = useMemo(() => {
        return timetable.filter((entry) => {
            const matchesDepartment = selectedDepartment
                ? String(entry.department_id || '') === selectedDepartment
                : true
            const matchesProgram = selectedProgram ? String(entry.program_id || '') === selectedProgram : true
            const matchesBatch = selectedBatch ? String(entry.batch_id || '') === selectedBatch : true
            const matchesClass = selectedClass ? String(entry.class_id || '') === selectedClass : true
            const matchesDay = selectedDay ? String(entry.day_of_week || '') === selectedDay : true
            return matchesDepartment && matchesProgram && matchesBatch && matchesClass && matchesDay
        })
    }, [timetable, selectedDepartment, selectedProgram, selectedBatch, selectedClass, selectedDay])

    // For Switch Period modal: show all periods for this batch (all days), not filtered by selected day
    const swapTargetOptions = useMemo(() => {
        return timetable.filter((entry) => {
            const matchesDepartment = selectedDepartment
                ? String(entry.department_id || '') === selectedDepartment
                : true
            const matchesProgram = selectedProgram ? String(entry.program_id || '') === selectedProgram : true
            const matchesBatch = selectedBatch ? String(entry.batch_id || '') === selectedBatch : true
            const matchesClass = selectedClass ? String(entry.class_id || '') === selectedClass : true
            return matchesDepartment && matchesProgram && matchesBatch && matchesClass && entry.status !== 'cancelled'
        })
    }, [timetable, selectedDepartment, selectedProgram, selectedBatch, selectedClass])

    const handleAllocationSelect = (event) => {
        const allocationId = event.target.value
        const selected = allocations.find(
            (allocation) => String(allocation.allocation_id) === allocationId
        )
        const nextBatch = selected?.batch_id ? String(selected.batch_id) : ''
        setFormData((prev) => ({
            ...prev,
            allocation_id: allocationId,
            course_id: selected?.course_id ? String(selected.course_id) : prev.course_id,
            batch_id: nextBatch,
            class_id: nextBatch !== prev.batch_id ? '' : prev.class_id
        }))
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (isSubmitting) {
            return
        }

        if (
            !formData.allocation_id ||
            !formData.batch_id ||
            !formData.class_id ||
            !formData.course_id ||
            !formData.day ||
            !formData.start_time ||
            !formData.end_time
        ) {
            alert('Please fill all required fields before saving the timetable.')
            return
        }
        const selectedClass = classes.find((c) => String(c.class_id) === String(formData.class_id))
        if (selectedClass && String(selectedClass.batch_id) !== String(formData.batch_id)) {
            alert('Selected class does not belong to the selected batch. Please choose a class that belongs to this batch.')
            return
        }

        const sameClassDay = timetable.filter(
            (e) =>
                String(e.batch_id) === String(formData.batch_id) &&
                String(e.class_id) === String(formData.class_id) &&
                e.day_of_week === formData.day &&
                e.status !== 'cancelled'
        )
        const hasConflict = sameClassDay.some((e) =>
            timesOverlap(formData.start_time, formData.end_time, e.start_time, e.end_time)
        )
        if (hasConflict) {
            alert('Time conflict detected. Another period already exists for this class during the selected time.')
            return
        }

        const payload = {
            allocation_id: Number(formData.allocation_id),
            day_of_week: formData.day,
            start_time: formData.start_time,
            end_time: formData.end_time,
            batch_id: Number(formData.batch_id),
            class_id: Number(formData.class_id),
            course_id: Number(formData.course_id),
            period_name: formData.period_name || null,
            room_number: formData.room_number || null,
            building: formData.building || null,
            session_type: formData.session_type || 'lecture',
            status: 'active'
        }

        try {
            setIsSubmitting(true)
            const response = await fetch(TIMETABLE_API, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            })
            const result = await response.json()
            if (!response.ok) {
                throw new Error(result.error || 'Unable to save timetable.')
            }
            alert('Timetable entry saved successfully.')
            setShowModal(false)
            await loadTimetable()
        } catch (error) {
            console.error('Error saving timetable entry:', error)
            alert(error.message || 'Failed to save timetable entry. Please try again.')
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <div className="timetable-page">
            <div className="px-4 lg:px-8 py-6">
                <div className="timetable-header">
                    <div className="flex items-center gap-2">
                        <FiClock className="text-blue-600" size={24} />
                        <h1>Timetable</h1>
                    </div>
                    {isAdmin && (
                        <button
                            type="button"
                            onClick={handleCreate}
                            className="timetable-add-btn inline-flex items-center justify-center text-sm font-semibold text-white"
                            style={{ color: '#ffffff' }}
                        >
                            <FiPlus size={16} color="#ffffff" />
                            Add Period
                        </button>
                    )}
                </div>

                {!isStudent && (
                <div className="timetable-filter-bar">
                    <div className="filter-group">
                        <label>Department</label>
                        <select
                            value={selectedDepartment}
                            onChange={(e) => {
                                setSelectedDepartment(e.target.value)
                                setSelectedProgram('')
                                setSelectedBatch('')
                            }}
                        >
                            <option value="">All Departments</option>
                            {departments.map((dept) => (
                                <option key={dept.department_id} value={dept.department_id}>
                                    {dept.department_name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="filter-group">
                        <label>Program</label>
                        <select 
                            value={selectedProgram} 
                            onChange={(e) => {
                                setSelectedProgram(e.target.value)
                                setSelectedBatch('')
                            }}
                        >
                            <option value="">All Programs</option>
                            {programs
                                .filter((p) =>
                                    selectedDepartment ? p.department_id === Number(selectedDepartment) : true
                                )
                                .map((prog) => (
                                    <option key={prog.program_id} value={prog.program_id}>
                                        {prog.program_name}
                                    </option>
                                ))}
                        </select>
                    </div>
                    <div className="filter-group">
                        <label>Batch</label>
                        <select 
                            value={selectedBatch} 
                            onChange={(e) => setSelectedBatch(e.target.value)}
                        >
                            <option value="">All Batches</option>
                            {batches
                                .filter((b) => {
                                    if (selectedProgram) return b.program_id === Number(selectedProgram)
                                    if (selectedDepartment) return b.department_id === Number(selectedDepartment)
                                    return true
                                })
                                .map((batch) => (
                                    <option key={batch.batch_id} value={batch.batch_id}>
                                        {batch.batch_name}
                                    </option>
                                ))}
                        </select>
                    </div>
                    <div className="filter-group">
                        <label>Class</label>
                        <select 
                            value={selectedClass} 
                            onChange={(e) => setSelectedClass(e.target.value)}
                        >
                            <option value="">All Classes</option>
                            {classes
                                .filter((c) => {
                                    if (selectedBatch) return c.batch_id === Number(selectedBatch)
                                    return true
                                })
                                .map((cls) => (
                                    <option key={cls.class_id} value={cls.class_id}>
                                        {cls.class_name}
                                    </option>
                                ))}
                        </select>
                    </div>
                    <div className="filter-group">
                        <label>Day</label>
                        <select 
                            value={selectedDay} 
                            onChange={(e) => setSelectedDay(e.target.value)}
                        >
                            <option value="">All Days</option>
                            {days.map((day) => (
                                <option key={day} value={day}>
                                    {day}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
                )}

                <div className="timetable-table-wrapper">
                <div className="px-6 py-4 flex items-center justify-end border-b border-gray-100">
                    <div className="text-sm text-gray-500">{filteredTimetable.length} records</div>
                </div>
                    {timetableLoading ? (
                        <div className="px-6 py-8 text-sm text-gray-500 text-center">Loading timetable entries...</div>
                    ) : timetableError ? (
                        <div className="px-6 py-8 text-sm text-red-600 text-center">{timetableError}</div>
                    ) : filteredTimetable.length === 0 ? (
                        <div className="px-6 py-8 text-sm text-gray-500 text-center">
                            No periods match the selected filters.
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            {Array.from(
                                filteredTimetable.reduce((map, entry) => {
                                    const day = entry.day_of_week || 'Unknown'
                                    if (!map.has(day)) map.set(day, [])
                                    map.get(day).push(entry)
                                    return map
                                }, new Map())
                            ).map(([day, entries]) => (
                                <div key={day} style={{ marginBottom: '24px' }}>
                                    <h2 className="text-lg font-semibold px-6 pt-4 pb-2">{day}</h2>
                                    <hr className="mx-6 mb-2" />
                                    <table className="timetable-table">
                                        <thead>
                                            <tr>
                                                <th>Period</th>
                                                <th>Subject</th>
                                                <th>Faculty</th>
                                                <th>Batch</th>
                                                <th>Class</th>
                                                <th>Session Type</th>
                                                <th>Duration</th>
                                                {canManagePeriods && <th>Action</th>}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {entries.map((entry) => (
                                                <tr key={entry.timetable_id} className={entry.status === 'cancelled' ? 'timetable-row-cancelled' : ''}>
                                                    <td>
                                                        {entry.status === 'cancelled'
                                                            ? `Cancelled${entry.cancellation_reason ? ` (${entry.cancellation_reason})` : ''}`
                                                            : (entry.period_name || '—')}
                                                    </td>
                                                    <td>{entry.course_title || entry.course_code || '—'}</td>
                                                    <td>{entry.faculty_name || '—'}</td>
                                                    <td>{entry.batch_name || '—'}</td>
                                                    <td>{entry.class_name || '—'}</td>
                                                    <td>{entry.session_type || '—'}</td>
                                                    <td>
                                                        {entry.status === 'cancelled'
                                                            ? '—'
                                                            : `${formatTimeDisplay(entry.start_time)} - ${formatTimeDisplay(entry.end_time)}`}
                                                    </td>
                                                    {canManagePeriods && (
                                                        <td>
                                                            {entry.status === 'cancelled' ? (
                                                                <div className="timetable-action-buttons">
                                                                    <button
                                                                        type="button"
                                                                        className="timetable-action-btn timetable-action-edit"
                                                                        onClick={() => handleReconductClass(entry)}
                                                                        disabled={isSubmitting}
                                                                    >
                                                                        Reconduct Class
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <div className="timetable-action-buttons">
                                                                    <button
                                                                        type="button"
                                                                        className="timetable-action-btn timetable-action-edit"
                                                                        onClick={() => openEditModal({ ...entry })}
                                                                    >
                                                                        Edit
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className="timetable-action-btn timetable-action-switch"
                                                                        onClick={() => openSwitchModal(entry)}
                                                                    >
                                                                        Switch Period
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className="timetable-action-btn timetable-action-cancel"
                                                                        onClick={() => openCancelModal(entry)}
                                                                    >
                                                                        Cancel Class
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </td>
                                                    )}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Add Period Modal */}
            {showModal && (
                <div
                    className="modal-overlay"
                    onClick={(e) => e.target === e.currentTarget && setShowModal(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.45)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999,
                        padding: '16px'
                    }}
                >
                    <div
                        className="modal-content"
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            width: '100%',
                            maxWidth: '720px',
                            borderRadius: '12px',
                            backgroundColor: '#ffffff',
                            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.35)',
                            overflow: 'hidden',
                            animation: 'fadeIn 0.2s ease-out',
                            maxHeight: 'calc(100vh - 80px)'
                        }}
                    >
                        {/* Blue Header Bar */}
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '12px 24px',
                                backgroundColor: '#2563EB'
                            }}
                        >
                            <h2
                                style={{
                                    fontSize: '18px',
                                    fontWeight: 600,
                                    color: '#ffffff'
                                }}
                            >
                                Add Period
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowModal(false)}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: '28px',
                                    height: '28px',
                                    borderRadius: '999px',
                                    border: 'none',
                                    background: 'transparent',
                                    color: '#ffffff',
                                    cursor: 'pointer'
                                }}
                            >
                                <FiX size={18} />
                            </button>
                        </div>

                        {/* Form Body */}
                        <div style={{ maxHeight: 'calc(100vh - 200px)', overflowY: 'auto' }}>
                            <form onSubmit={handleSubmit} style={{ padding: '20px 24px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Department <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <select
                                        required
                                        value={formData.department_id}
                                        onChange={(e) =>
                                            setFormData({
                                                ...formData,
                                                department_id: e.target.value,
                                                program_id: ''
                                            })
                                        }
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
                                            border: '1px solid #d1d5db',
                                            borderRadius: '6px',
                                            fontSize: '14px',
                                            height: '44px',
                                            backgroundColor: '#ffffff',
                                            outline: 'none',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s ease'
                                        }}
                                    >
                                        <option value="">Select Department</option>
                                        {departments.map((dept) => (
                                            <option key={dept.department_id} value={dept.department_id}>
                                                {dept.department_name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Program <span style={{ color: '#ef4444' }}>*</span>
                                    </label>
                                    <select
                                        required
                                        value={formData.program_id}
                                        onChange={(e) => setFormData({
                                            ...formData,
                                            program_id: e.target.value,
                                            batch_id: '',
                                            class_id: '',
                                            allocation_id: '',
                                            course_id: ''
                                        })}
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
                                            border: '1px solid #d1d5db',
                                            borderRadius: '6px',
                                            fontSize: '14px',
                                            height: '44px',
                                            backgroundColor: '#ffffff',
                                            outline: 'none',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s ease'
                                        }}
                                    >
                                        <option value="">Select Program</option>
                                        {programs
                                            .filter((p) =>
                                                formData.department_id
                                                    ? p.department_id === Number(formData.department_id)
                                                    : true
                                            )
                                            .map((prog) => (
                                                <option key={prog.program_id} value={prog.program_id}>
                                                    {prog.program_name}
                                                </option>
                                            ))}
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Batch
                                    </label>
                                    <select
                                        required
                                        value={formData.batch_id}
                                        onChange={(e) => setFormData({
                                            ...formData,
                                            batch_id: e.target.value,
                                            class_id: ''
                                        })}
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
                                            border: '1px solid #d1d5db',
                                            borderRadius: '6px',
                                            fontSize: '14px',
                                            height: '44px',
                                            backgroundColor: '#ffffff',
                                            outline: 'none',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s ease'
                                        }}
                                    >
                                        <option value="">Select Batch</option>
                                        {batches
                                            .filter((b) =>
                                                formData.program_id ? String(b.program_id) === String(formData.program_id) : true
                                            )
                                            .map((batch) => (
                                                <option key={batch.batch_id} value={batch.batch_id}>
                                                    {batch.batch_name}
                                                </option>
                                            ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Class
                                    </label>
                                    <select
                                        required
                                        value={formData.class_id}
                                        onChange={(e) => setFormData({ ...formData, class_id: e.target.value })}
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
                                            border: '1px solid #d1d5db',
                                            borderRadius: '6px',
                                            fontSize: '14px',
                                            height: '44px',
                                            backgroundColor: '#ffffff',
                                            outline: 'none',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s ease'
                                        }}
                                    >
                                        <option value="">Select Class</option>
                                        {classes
                                            .filter((c) =>
                                                formData.batch_id ? String(c.batch_id) === String(formData.batch_id) : true
                                            )
                                            .map((cls) => (
                                                <option key={cls.class_id} value={cls.class_id}>
                                                    {cls.class_name}
                                                </option>
                                            ))}
                                    </select>
                                </div>
                            </div>

                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Course Allocation <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <select
                                    required
                                    value={formData.allocation_id}
                                    onChange={handleAllocationSelect}
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        border: '1px solid #d1d5db',
                                        borderRadius: '6px',
                                        fontSize: '14px',
                                        height: '44px',
                                        backgroundColor: '#ffffff',
                                        outline: 'none',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease'
                                    }}
                                >
                                    <option value="">Select Allocation</option>
                                    {allocations
                                        .filter((a) =>
                                            formData.program_id ? String(a.program_id) === String(formData.program_id) : true
                                        )
                                        .map((allocation) => (
                                            <option key={allocation.allocation_id} value={allocation.allocation_id}>
                                                {`${allocation.course_code || ''} ${allocation.course_title || ''} (${allocation.batch_name || ''})`}
                                            </option>
                                        ))}
                                </select>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                {/* Left Column */}
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Day
                                    </label>
                                    <select
                                        required
                                        value={formData.day}
                                        onChange={(e) => setFormData({ ...formData, day: e.target.value })}
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
                                            border: '1px solid #d1d5db',
                                            borderRadius: '6px',
                                            fontSize: '14px',
                                            height: '44px',
                                            backgroundColor: '#ffffff',
                                            outline: 'none',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s ease'
                                        }}
                                        onFocus={(e) => {
                                            e.target.style.borderColor = '#2563eb'
                                            e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.1)'
                                        }}
                                        onBlur={(e) => {
                                            e.target.style.borderColor = '#d1d5db'
                                            e.target.style.boxShadow = 'none'
                                        }}
                                    >
                                        <option value="">Select Day</option>
                                        {days.map((day) => (
                                            <option key={day} value={day}>
                                                {day}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {/* Right Column - Empty space to match layout */}
                                <div></div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
                                {/* Left Column */}
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Start Time
                                    </label>
                                    <select
                                        required
                                        value={formData.start_time}
                                        onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
                                            border: '1px solid #d1d5db',
                                            borderRadius: '6px',
                                            fontSize: '14px',
                                            height: '44px',
                                            backgroundColor: '#ffffff',
                                            outline: 'none',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s ease'
                                        }}
                                        onFocus={(e) => {
                                            e.target.style.borderColor = '#2563eb'
                                            e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.1)'
                                        }}
                                        onBlur={(e) => {
                                            e.target.style.borderColor = '#d1d5db'
                                            e.target.style.boxShadow = 'none'
                                        }}
                                    >
                                        <option value="">Select Start Time</option>
                                        {timeOptions.map((time) => (
                                            <option key={time.value} value={time.value}>
                                                {time.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {/* Right Column */}
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        End Time
                                    </label>
                                    <select
                                        required
                                        value={formData.end_time}
                                        onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
                                            border: '1px solid #d1d5db',
                                            borderRadius: '6px',
                                            fontSize: '14px',
                                            height: '44px',
                                            backgroundColor: '#ffffff',
                                            outline: 'none',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s ease'
                                        }}
                                        onFocus={(e) => {
                                            e.target.style.borderColor = '#2563eb'
                                            e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.1)'
                                        }}
                                        onBlur={(e) => {
                                            e.target.style.borderColor = '#d1d5db'
                                            e.target.style.boxShadow = 'none'
                                        }}
                                    >
                                        <option value="">Select End Time</option>
                                        {timeOptions.map((time) => (
                                            <option key={time.value} value={time.value}>
                                                {time.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div style={{ marginBottom: '24px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Period Name
                                </label>
                                <input
                                    value={formData.period_name}
                                    onChange={(e) => setFormData({ ...formData, period_name: e.target.value })}
                                    placeholder="e.g., P1 - Mathematics"
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        border: '1px solid #d1d5db',
                                        borderRadius: '6px',
                                        fontSize: '14px',
                                        height: '44px',
                                        backgroundColor: '#ffffff',
                                        outline: 'none',
                                        cursor: 'text',
                                        transition: 'all 0.2s ease'
                                    }}
                                />
                            </div>

                            <div style={{ marginBottom: '24px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Session Type
                                </label>
                                <select
                                    value={formData.session_type}
                                    onChange={(e) => setFormData({ ...formData, session_type: e.target.value })}
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        border: '1px solid #d1d5db',
                                        borderRadius: '6px',
                                        fontSize: '14px',
                                        height: '44px',
                                        backgroundColor: '#ffffff',
                                        outline: 'none',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease'
                                    }}
                                >
                                    {SESSION_TYPES.map((type) => (
                                        <option key={type} value={type}>
                                            {type.charAt(0).toUpperCase() + type.slice(1)}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Action Buttons */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', paddingTop: '16px' }}>
                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    style={{
                                        padding: '10px 20px',
                                        backgroundColor: '#ffffff',
                                        color: '#374151',
                                        borderRadius: '6px',
                                        fontSize: '14px',
                                        fontWeight: '500',
                                        border: '1px solid #d1d5db',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease'
                                    }}
                                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f9fafb')}
                                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#ffffff')}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    style={{
                                        padding: '10px 24px',
                                        backgroundColor: '#2563EB',
                                        color: '#FFFFFF',
                                        borderRadius: '6px',
                                        fontSize: '15px',
                                        fontWeight: '500',
                                        minWidth: '140px',
                                        height: '40px',
                                        border: 'none',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease',
                                        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                                    }}
                                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
                                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                                >
                                    Add Period
                                </button>
                            </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
            {/* Edit Period Modal */}
            {editModalEntry && (
                <div
                    className="modal-overlay"
                    onClick={(e) => e.target === e.currentTarget && closeEditModal()}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.45)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999,
                        padding: '16px'
                    }}
                >
                    <div
                        className="modal-content"
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            width: '100%',
                            maxWidth: '520px',
                            borderRadius: '12px',
                            backgroundColor: '#ffffff',
                            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.35)',
                            overflow: 'hidden',
                            maxHeight: 'calc(100vh - 80px)'
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 24px', backgroundColor: '#2563EB' }}>
                            <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#ffffff' }}>Edit Period</h2>
                            <button type="button" onClick={closeEditModal} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}>
                                <FiX size={18} />
                            </button>
                        </div>
                        <form onSubmit={handlePeriodUpdate} style={{ padding: '20px 24px' }}>
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Period Name</label>
                                <input
                                    value={editModalEntry.period_name || ''}
                                    onChange={(e) => setEditModalEntry({ ...editModalEntry, period_name: e.target.value })}
                                    placeholder="e.g. P1 - Mathematics"
                                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px' }}
                                />
                            </div>
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Course Allocation</label>
                                <select
                                    value={editModalEntry.allocation_id || ''}
                                    onChange={(e) => {
                                        const id = e.target.value
                                        const sel = allocations.find((a) => String(a.allocation_id) === id)
                                        setEditModalEntry({
                                            ...editModalEntry,
                                            allocation_id: id ? Number(id) : null,
                                            course_id: sel?.course_id ?? editModalEntry.course_id
                                        })
                                    }}
                                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px', height: '44px' }}
                                >
                                    <option value="">Select allocation</option>
                                    {allocations.map((a) => (
                                        <option key={a.allocation_id} value={a.allocation_id}>
                                            {[a.course_code, a.course_title].filter(Boolean).join(' ')} ({a.batch_name || ''})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Start Time</label>
                                    <select
                                        value={editModalEntry.start_time || ''}
                                        onChange={(e) => setEditModalEntry({ ...editModalEntry, start_time: e.target.value })}
                                        style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px', height: '44px' }}
                                    >
                                        {timeOptions.map((t) => (
                                            <option key={t.value} value={t.value}>{t.label}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">End Time</label>
                                    <select
                                        value={editModalEntry.end_time || ''}
                                        onChange={(e) => setEditModalEntry({ ...editModalEntry, end_time: e.target.value })}
                                        style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px', height: '44px' }}
                                    >
                                        {timeOptions.map((t) => (
                                            <option key={t.value} value={t.value}>{t.label}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div style={{ marginBottom: '20px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Session Type</label>
                                <select
                                    value={editModalEntry.session_type || 'lecture'}
                                    onChange={(e) => setEditModalEntry({ ...editModalEntry, session_type: e.target.value })}
                                    style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px', height: '44px' }}
                                >
                                    {SESSION_TYPES.map((t) => (
                                        <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
                                    ))}
                                </select>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                                <button type="button" onClick={closeEditModal} style={{ padding: '10px 20px', border: '1px solid #d1d5db', borderRadius: '6px', cursor: 'pointer' }}>Cancel</button>
                                <button type="submit" disabled={isSubmitting} style={{ padding: '10px 24px', backgroundColor: '#2563EB', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}>Update</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {/* Switch Period Modal */}
            {switchModalEntry && (
                <div
                    className="modal-overlay"
                    onClick={(e) => e.target === e.currentTarget && closeSwitchModal()}
                    style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px' }}
                >
                    <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '440px', borderRadius: '12px', backgroundColor: '#fff', boxShadow: '0 18px 40px rgba(15, 23, 42, 0.35)', padding: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 24px', backgroundColor: '#2563EB' }}>
                            <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#fff' }}>Switch Period</h2>
                            <button type="button" onClick={closeSwitchModal} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><FiX size={18} /></button>
                        </div>
                        <div style={{ padding: '20px 24px' }}>
                            <p style={{ marginBottom: '12px', fontSize: '14px', color: '#374151' }}>
                                Select another period assigned to this batch to swap time slots with <strong>{switchModalEntry.period_name || 'this period'}</strong>. You can choose a period on any day.
                            </p>
                            <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Period to swap with</label>
                            <select
                                value={switchTargetId}
                                onChange={(e) => setSwitchTargetId(e.target.value)}
                                style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px', height: '44px' }}
                            >
                                <option value="">Select period</option>
                                {swapTargetOptions
                                    .filter((e) => e.timetable_id !== switchModalEntry.timetable_id)
                                    .map((entry) => (
                                        <option key={entry.timetable_id} value={entry.timetable_id}>
                                            {entry.course_title || entry.course_code || '—'}
                                        </option>
                                    ))}
                            </select>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '20px' }}>
                                <button type="button" onClick={closeSwitchModal} style={{ padding: '10px 20px', border: '1px solid #d1d5db', borderRadius: '6px', cursor: 'pointer' }}>Cancel</button>
                                <button type="button" onClick={handlePeriodSwitch} disabled={!switchTargetId || isSubmitting} style={{ padding: '10px 24px', backgroundColor: '#2563EB', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}>Switch</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {/* Cancel Class Modal */}
            {cancelModalEntry && (
                <div
                    className="modal-overlay"
                    onClick={(e) => e.target === e.currentTarget && closeCancelModal()}
                    style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px' }}
                >
                    <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '440px', borderRadius: '12px', backgroundColor: '#fff', boxShadow: '0 18px 40px rgba(15, 23, 42, 0.35)', padding: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 24px', backgroundColor: '#dc2626' }}>
                            <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#fff' }}>Cancel Class</h2>
                            <button type="button" onClick={closeCancelModal} style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer' }}><FiX size={18} /></button>
                        </div>
                        <div style={{ padding: '20px 24px' }}>
                            <p style={{ marginBottom: '12px', fontSize: '14px', color: '#374151' }}>
                                Cancel <strong>{cancelModalEntry.period_name || cancelModalEntry.course_title || 'this period'}</strong> for <strong>one date only</strong>. Other Mondays (or other days) are unaffected.
                            </p>
                            <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Date to cancel</label>
                            <input
                                type="date"
                                value={cancelDate}
                                onChange={(e) => setCancelDate(e.target.value)}
                                style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px', marginBottom: '12px' }}
                            />
                            <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Cancellation reason</label>
                            <input
                                value={cancelReason}
                                onChange={(e) => setCancelReason(e.target.value)}
                                placeholder="e.g. Faculty unavailable"
                                style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px' }}
                            />
                            {cancelledDatesList.length > 0 && (
                                <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #e5e7eb' }}>
                                    <p className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Already cancelled on</p>
                                    <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                                        {cancelledDatesList.map((item) => (
                                            <li key={item.cancelled_date} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', fontSize: '14px' }}>
                                                <span>{item.cancelled_date}{item.cancellation_reason ? ` — ${item.cancellation_reason}` : ''}</span>
                                                <button type="button" onClick={() => handleReconductDate(item.cancelled_date)} disabled={isSubmitting} style={{ padding: '4px 10px', fontSize: '12px', backgroundColor: '#2563EB', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>Reconduct</button>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '20px' }}>
                                <button type="button" onClick={closeCancelModal} style={{ padding: '10px 20px', border: '1px solid #d1d5db', borderRadius: '6px', cursor: 'pointer' }}>Back</button>
                                <button type="button" onClick={handlePeriodCancel} disabled={isSubmitting} style={{ padding: '10px 24px', backgroundColor: '#dc2626', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}>Confirm Cancel</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

export default Timetable

