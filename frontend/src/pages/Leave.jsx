import { useState, useEffect, useCallback, useMemo } from 'react'
import { FiPlus, FiSearch } from 'react-icons/fi'
import { useAuth } from '../context/AuthContext'
import './Leave.css'

const API_BASE = 'http://127.0.0.1:5001'
const LEAVE_API = `${API_BASE}/api/leave-applications`

const dummyLeaveData = [
    {
        leave_id: 101,
        student_name: 'Dhanya Ramesh',
        enrollment_number: 'dhanya',
        program_name: 'BSc Computer Science',
        department_name: 'Computer Science',
        reason: 'Medical Leave',
        start_date: '2025-02-01',
        end_date: '2025-02-03',
        total_days: 3,
        status: 'pending'
    },
    {
        leave_id: 102,
        student_name: 'Amrita Rao',
        enrollment_number: 'ENR2024007',
        program_name: 'BSc Mathematics',
        department_name: 'Mathematics',
        reason: 'Family Emergency',
        start_date: '2025-02-10',
        end_date: '2025-02-11',
        total_days: 2,
        status: 'approved'
    },
    {
        leave_id: 103,
        student_name: 'Rahul Kumar',
        enrollment_number: 'ENR2024008',
        program_name: 'BCom Finance',
        department_name: 'Commerce',
        reason: 'Conference Leave',
        start_date: '2025-01-20',
        end_date: '2025-01-22',
        total_days: 3,
        status: 'rejected'
    }
]

const initialFormState = {
    from_date: '',
    to_date: '',
    leave_type: '',
    reason: ''
}

const Leave = () => {
    const { user } = useAuth()
    const userType = (user?.userType || '').toLowerCase()
    const isStudent = userType === 'student'
    // Treat both 'staff' and 'faculty' as staff for leave approval permissions
    const isStaff = userType === 'staff' || userType === 'faculty'
    // tolerate multiple possible shapes for the auth user object
    const studentId = user?.studentId || user?.student_id || user?.id || null
    const enrollmentNumber = user?.enrollmentNumber || user?.enrollment_number || ''
    const staffFacultyId = user?.facultyId || user?.faculty_id || user?.userId || user?.user_id || null

    const [data, setData] = useState([])
    const [allData, setAllData] = useState([])
    const [loading, setLoading] = useState(true)
    const [showApplyModal, setShowApplyModal] = useState(false)
    const [searchTerm, setSearchTerm] = useState('')
    const [filterDept, setFilterDept] = useState('')
    const [filterProg, setFilterProg] = useState('')
    const [filterBatch, setFilterBatch] = useState('')
    const [filterClass, setFilterClass] = useState('')
    const [leaveFormData, setLeaveFormData] = useState(initialFormState)
    const [approvingId, setApprovingId] = useState(null)
    const [coordinatorBatches, setCoordinatorBatches] = useState(new Set())
    const [departments, setDepartments] = useState([])
    const [programs, setPrograms] = useState([])
    const [batches, setBatches] = useState([])
    const [classes, setClasses] = useState([])

    // Restrict student leave types to only the allowed options
    const leaveTypes = ['Sink Leave', 'Medical Leave']

    // load coordinator allocations for staff to determine approval permission
    useEffect(() => {
        const loadCoordinatorAllocations = async () => {
            if (!isStaff || !staffFacultyId) return
            try {
                const res = await fetch('http://127.0.0.1:5001/api/batch-coordinator-allocation')
                if (!res.ok) return
                const all = await res.json()
                const batches = new Set()
                all.forEach((row) => {
                    if (Number(row.faculty_id) === Number(staffFacultyId) && row.status === 'active') {
                        if (row.batch_id) batches.add(Number(row.batch_id))
                    }
                })
                setCoordinatorBatches(batches)
            } catch (e) {
                console.error('Failed to load coordinator allocations', e)
            }
        }
        loadCoordinatorAllocations()
    }, [isStaff, staffFacultyId])

    useEffect(() => {
        fetchLeaveData()
    }, [studentId, isStudent, isStaff, staffFacultyId])

    useEffect(() => {
        if (!isStaff) return
        const load = async () => {
            try {
                const [d, p, b, c] = await Promise.all([
                    fetch(`${API_BASE}/api/departments`).then(r => r.json()),
                    fetch(`${API_BASE}/api/programs`).then(r => r.json()),
                    fetch(`${API_BASE}/api/batches`).then(r => r.json()),
                    fetch(`${API_BASE}/api/classes`).then(r => r.json())
                ])
                setDepartments(Array.isArray(d) ? d : [])
                setPrograms(Array.isArray(p) ? p : [])
                setBatches(Array.isArray(b) ? b : [])
                setClasses(Array.isArray(c) ? c : [])
            } catch (e) {
                console.error('Failed to load filter options', e)
            }
        }
        load()
    }, [isStaff])

    useEffect(() => {
        filterData()
    }, [searchTerm, filterDept, filterProg, filterBatch, filterClass, allData])

    const normalizeLeave = (item) => {
        const name =
            item.student_name ||
            `${item.first_name || ''} ${item.last_name || ''}`.trim() ||
            'Unknown Student'
        return {
            leave_id: item.leave_id || item.leave_application_id,
            student_name: name,
            enrollment_number: item.enrollment_number || '',
            program_name: item.program_name || '',
            department_name: item.department_name || '',
            department_id: item.department_id ?? null,
            program_id: item.program_id ?? null,
            batch_id: item.batch_id ?? item.batch ?? null,
            class_id: item.class_id ?? null,
            class_name: item.class_name || '',
            reason: item.reason || item.leave_type || 'Leave Request',
            start_date: item.start_date || item.from_date,
            end_date: item.end_date || item.to_date,
            total_days: item.total_days || item.number_of_days || 0,
            leave_type: item.leave_type || '',
            status: item.status || 'pending',
            application_date: item.application_date || item.applied_date || item.applicationDate || null,
            approved_by_name: item.approved_by_name || null
        }
    }

    const fetchLeaveData = async () => {
        setLoading(true)
        let normalized = []
        try {
            const params = new URLSearchParams()
            // Build query params robustly based on available IDs
            if (isStudent && studentId) {
                params.set('student_id', studentId)
            } else if (!isStudent && isStaff && staffFacultyId) {
                params.set('faculty_id', staffFacultyId)
            }
            const url = `${LEAVE_API}${params.toString() ? `?${params}` : ''}`
            console.debug('Fetching leave data from', url)
            const response = await fetch(url)
            if (response.ok) {
            const result = await response.json()
                normalized = Array.isArray(result) ? result.map(normalizeLeave) : []
            }
        } catch (error) {
            console.error('Error fetching leave data:', error)
        } finally {
            setLoading(false)
        }

        // Always use API response (normalized). If empty, show empty table rather than fallback dummy data.
        setAllData(normalized)
    }

    const filterData = () => {
        const term = (searchTerm || '').toLowerCase()
        let filtered = term
            ? allData.filter(
                  (item) =>
                      item.student_name?.toLowerCase().includes(term) ||
                      item.enrollment_number?.toLowerCase().includes(term)
              )
            : [...allData]
        if (filterDept) filtered = filtered.filter((item) => String(item.department_id) === String(filterDept))
        if (filterProg) filtered = filtered.filter((item) => String(item.program_id) === String(filterProg))
        if (filterBatch) filtered = filtered.filter((item) => String(item.batch_id) === String(filterBatch))
        if (filterClass) filtered = filtered.filter((item) => String(item.class_id) === String(filterClass))
        setData(filtered)
    }

    // Group leave records by student for staff table: one row per leave, student info only on first row per student
    const groupedByStudent = useMemo(() => {
        if (!data.length) return []
        const map = new Map()
        for (const item of data) {
            const key = item.enrollment_number || item.student_name || 'unknown'
            if (!map.has(key)) map.set(key, [])
            map.get(key).push(item)
        }
        return Array.from(map.entries()).map(([_, leaves]) => ({ student: leaves[0], leaves }))
    }, [data])

    

    const resetForm = () => {
        setLeaveFormData({ ...initialFormState })
    }

    const handleLeaveSubmit = async (e) => {
        e.preventDefault()
        if (!leaveFormData.from_date || !leaveFormData.to_date) {
            alert('Please select both from and to dates')
            return
        }

        const fromDate = new Date(leaveFormData.from_date)
        const toDate = new Date(leaveFormData.to_date)
        if (toDate < fromDate) {
            alert('To date must be after or equal to from date')
            return
        }
        try {
            const payload = {
                student_id: Number(studentId),
                batch_id: Number(user?.batchId) || null,
                // program_id is now derived on the backend from the student record,
                // so we intentionally do NOT send it from the frontend.
                leave_type: leaveFormData.leave_type,
                reason: leaveFormData.reason,
                start_date: leaveFormData.from_date,
                end_date: leaveFormData.to_date,
                status: 'pending'
            }
            const response = await fetch(LEAVE_API, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            })
            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.message || 'Unable to save leave application')
            }
            alert('Leave application submitted successfully!')
            setShowApplyModal(false)
            resetForm()
            fetchLeaveData()
        } catch (error) {
            console.error('Error submitting leave application:', error)
            alert(error.message || 'Failed to submit leave application')
        }
    }

    const handleLeaveAction = async (leaveId, action) => {
        if (!staffFacultyId) {
            alert('Unable to determine your faculty ID for this action.')
            return
        }

        setApprovingId(leaveId)
        try {
            const response = await fetch(`${LEAVE_API}/${leaveId}/approve`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ faculty_id: staffFacultyId, action })
            })
            const result = await response.json()
            if (!response.ok) {
                throw new Error(result.error || 'Failed to update leave request')
            }
            alert(`Leave ${action === 'approve' ? 'approved' : 'rejected'} successfully.`)
            fetchLeaveData()
        } catch (error) {
            console.error('Error updating leave:', error)
            alert(error.message || 'Unable to update leave at this time.')
        } finally {
            setApprovingId(null)
        }
    }

    const formatDate = (dateString) => {
        if (!dateString) return '-'
        const date = new Date(dateString)
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        })
    }

    

    return (
        <div className="leave-page">
            <div className="leave-header">
                <div>
                    <h1>Leave Applications</h1>
                    <p>{isStudent ? 'Showing leaves you have applied for.' : 'Manage leave applications for all students.'}</p>
                </div>
                {isStudent && (
                    <button type="button" onClick={() => setShowApplyModal(true)} className="leave-action-btn">
                        <FiPlus size={16} />
                        Apply Leave
                    </button>
                )}
            </div>

            {/* Filters for staff/admin view */}
            {!isStudent && (
                <div className="leave-filters-bar">
                    <div className="leave-filter" style={{ minWidth: '200px' }}>
                        <span className="filter-label">Department</span>
                        <select
                            value={filterDept}
                            onChange={(e) => setFilterDept(e.target.value)}
                            className="filter-select"
                        >
                            <option value="">All</option>
                            {departments.map((d) => (
                                <option key={d.department_id} value={d.department_id}>{d.department_name || d.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="leave-filter" style={{ minWidth: '200px' }}>
                        <span className="filter-label">Program</span>
                        <select
                            value={filterProg}
                            onChange={(e) => setFilterProg(e.target.value)}
                            className="filter-select"
                        >
                            <option value="">All</option>
                            {programs.map((p) => (
                                <option key={p.program_id} value={p.program_id}>{p.program_name || p.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="leave-filter" style={{ minWidth: '160px' }}>
                        <span className="filter-label">Batch</span>
                        <select
                            value={filterBatch}
                            onChange={(e) => setFilterBatch(e.target.value)}
                            className="filter-select"
                        >
                            <option value="">All</option>
                            {batches.map((b) => (
                                <option key={b.batch_id} value={b.batch_id}>{b.batch_name || b.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="leave-filter" style={{ minWidth: '160px' }}>
                        <span className="filter-label">Class</span>
                        <select
                            value={filterClass}
                            onChange={(e) => setFilterClass(e.target.value)}
                            className="filter-select"
                        >
                            <option value="">All</option>
                            {classes.map((c) => (
                                <option key={c.class_id} value={c.class_id}>{c.class_name || c.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="leave-filter" style={{ minWidth: '220px' }}>
                        <span className="filter-label">Search</span>
                        <div className="filter-input-wrapper">
                            <FiSearch className="filter-icon" />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Search by student name or enrollment..."
                            />
                        </div>
                    </div>
                </div>
            )}

            {isStudent ? (
                <div className="leave-table-wrapper">
                    <div className="overflow-x-auto">
                        <table className="leave-table">
                            <thead>
                                <tr>
                                    <th>From Date</th>
                                    <th>To Date</th>
                                    <th>Reason</th>
                                    <th>Status</th>
                                    <th>Applied Date</th>
                            </tr>
                        </thead>
                            <tbody>
                            {loading ? (
                                <tr>
                                        <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                                            Loading…
                                    </td>
                                </tr>
                            ) : data.length === 0 ? (
                                <tr>
                                        <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                                            No leave applications found.
                                    </td>
                                </tr>
                            ) : (
                                    data.map((item) => (
                                        <tr key={item.leave_id}>
                                            <td>{formatDate(item.start_date)}</td>
                                            <td>{formatDate(item.end_date)}</td>
                                            <td>{item.reason || '-'}</td>
                                            <td>
                                                <span
                                                    className={`status-pill ${
                                                        item.status === 'approved'
                                                            ? 'approved'
                                                            : item.status === 'rejected'
                                                                ? 'rejected'
                                                                : 'pending'
                                                    }`}
                                                >
                                                    {item.status}
                                                </span>
                                            </td>
                                            <td>{formatDate(item.application_date)}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                                                    </div>
                                                </div>
            ) : (
                <div className="leave-table-wrapper">
                    <div className="overflow-x-auto">
                        <table className="leave-table">
                            <thead>
                                <tr>
                                    <th>Student</th>
                                    <th>Enrollment</th>
                                    <th>Program</th>
                                    <th>Department</th>
                                    <th>Reason</th>
                                    <th>From</th>
                                    <th>To</th>
                                    <th>Days</th>
                                    <th>Status</th>
                                    <th>Approved By</th>
                                    {isStaff && <th>Action</th>}
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan={isStaff ? 11 : 10} className="px-4 py-6 text-center text-gray-500">
                                            Loading leaves…
                                        </td>
                                    </tr>
                                ) : data.length === 0 ? (
                                    <tr>
                                        <td colSpan={isStaff ? 11 : 10} className="px-4 py-6 text-center text-gray-500">
                                            No leave applications found.
                                        </td>
                                    </tr>
                                ) : (
                                    groupedByStudent.flatMap(({ student, leaves }) =>
                                        leaves.map((item, idx) => (
                                            <tr key={item.leave_id}>
                                                {idx === 0 ? (
                                                    <>
                                                        <td>{student.student_name}</td>
                                                        <td>{student.enrollment_number || '-'}</td>
                                                        <td>{student.program_name || '-'}</td>
                                                        <td>{student.department_name || '-'}</td>
                                                    </>
                                                ) : (
                                                    <>
                                                        <td className="leave-group-empty"></td>
                                                        <td className="leave-group-empty"></td>
                                                        <td className="leave-group-empty"></td>
                                                        <td className="leave-group-empty"></td>
                                                    </>
                                                )}
                                                <td>{item.reason || '-'}</td>
                                                <td>{formatDate(item.start_date)}</td>
                                                <td>{formatDate(item.end_date)}</td>
                                                <td>{item.total_days}</td>
                                                <td>
                                                    <span
                                                        className={`status-pill ${
                                                            item.status === 'approved'
                                                                ? 'approved'
                                                                : item.status === 'rejected'
                                                                    ? 'rejected'
                                                                    : 'pending'
                                                        }`}
                                                    >
                                                        {item.status}
                                                    </span>
                                                </td>
                                                <td>{item.approved_by_name || '—'}</td>
                                                {isStaff && (
                                                    <td>
                                                        {item.status === 'pending' ? (
                                                            (() => {
                                                                const canApprove = coordinatorBatches.has(Number(item.batch_id))
                                                                if (!canApprove) {
                                                                    return <span className="text-xs text-gray-400">Not permitted</span>
                                                                }
                                                                return (
                                                                    <div style={{ display: 'flex', gap: '6px' }}>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleLeaveAction(item.leave_id, 'approve')}
                                                                            disabled={approvingId === item.leave_id}
                                                                            className="leave-approve-btn"
                                                                        >
                                                                            {approvingId === item.leave_id ? 'Updating…' : 'Approve'}
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleLeaveAction(item.leave_id, 'reject')}
                                                                            disabled={approvingId === item.leave_id}
                                                                            className="leave-reject-btn"
                                                                        >
                                                                            Reject
                                                                        </button>
                                                                    </div>
                                                                )
                                                            })()
                                                        ) : (
                                                            <span className="text-xs text-gray-400">—</span>
                                                        )}
                                                    </td>
                                                )}
                                            </tr>
                                        ))
                                    )
                                )}
                        </tbody>
                    </table>
                </div>
            </div>
            )}

            {/* Co-curricular section removed per request */}

            {showApplyModal && (
                <div className="leave-modal-overlay">
                    <div className="leave-modal">
                        <div className="modal-header">
                            <h2>Leave Application</h2>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowApplyModal(false)
                                    resetForm()
                                }}
                            >
                                ✕
                            </button>
                        </div>
                        <form onSubmit={handleLeaveSubmit} className="leave-modal-form">
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                <div>
                                    <label>From</label>
                                    <input
                                        type="date"
                                        required
                                        value={leaveFormData.from_date}
                                        onChange={(e) => setLeaveFormData((prev) => ({ ...prev, from_date: e.target.value }))}
                                    />
                                </div>
                                <div>
                                    <label>To</label>
                                    <input
                                        type="date"
                                        required
                                        value={leaveFormData.to_date}
                                        onChange={(e) => setLeaveFormData((prev) => ({ ...prev, to_date: e.target.value }))}
                                    />
                                </div>
                                <div>
                                    <label>Leave Type</label>
                                <select
                                    required
                                    value={leaveFormData.leave_type}
                                        onChange={(e) => setLeaveFormData((prev) => ({ ...prev, leave_type: e.target.value }))}
                                    >
                                        <option value="">Select leave type</option>
                                    {leaveTypes.map((type) => (
                                        <option key={type} value={type}>
                                            {type}
                                        </option>
                                    ))}
                                </select>
                                </div>
                            </div>

                            <div>
                                <label>Reason</label>
                                <textarea
                                    required
                                    value={leaveFormData.reason}
                                    onChange={(e) => setLeaveFormData((prev) => ({ ...prev, reason: e.target.value }))}
                                    rows={3}
                                    placeholder="Enter reason for leave..."
                                />
                            </div>

                            <div className="modal-actions">
                                <button
                                    type="button"
                                    className="cancel-btn"
                                    onClick={() => {
                                        setShowApplyModal(false)
                                        resetForm()
                                    }}
                                >
                                    Cancel
                                </button>
                                <button type="submit" className="submit-btn">
                                    Submit
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}

export default Leave

