import { useState, useEffect, useMemo } from 'react'
import { FiPlus, FiEye, FiSearch } from 'react-icons/fi'
import { useAuth } from '../context/AuthContext'
import './CoCurricularLeave.css'

const API_BASE = 'http://127.0.0.1:5001'

const formatDate = (d) => {
    if (!d) return '-'
    const dt = new Date(d)
    return isNaN(dt.getTime()) ? d : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function CoCurricularLeave() {
    const { user } = useAuth()
    const userType = (user?.userType || '').toLowerCase()
    const isStudent = userType === 'student'
    const isAdmin = userType === 'admin'
    const staffTypes = ['staff', 'faculty', 'teacher', 'admin']
    const isStaff = staffTypes.includes(userType)
    const studentId = user?.studentId
    const facultyId = user?.facultyId ?? user?.userId

    const [rows, setRows] = useState([])
    const [searchTerm, setSearchTerm] = useState('')
    const [filterDept, setFilterDept] = useState('')
    const [filterProg, setFilterProg] = useState('')
    const [filterBatch, setFilterBatch] = useState('')
    const [filterClass, setFilterClass] = useState('')
    const [departments, setDepartments] = useState([])
    const [programs, setPrograms] = useState([])
    const [batches, setBatches] = useState([])
    const [classes, setClasses] = useState([])
    const [loading, setLoading] = useState(true)
    const [showModal, setShowModal] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [viewCertUrl, setViewCertUrl] = useState(null)

    const [form, setForm] = useState({
        event_name: '',
        from_date: '',
        to_date: '',
        days: '1',
        reason: '',
        certificate: null
    })

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true)
            try {
                let url = `${API_BASE}/api/cocurricular-leave`
                if (isStudent && studentId) {
                    url += `?student_id=${studentId}`
                } else if (isStaff && !isAdmin && facultyId) {
                    // For staff/HOD, restrict by their batches; for admin, fetch all
                    url += `?faculty_id=${facultyId}`
                }
                const res = await fetch(url)
                if (res.ok) {
                    const json = await res.json()
                    setRows(json || [])
                } else setRows([])
            } catch (e) {
                console.error(e); setRows([])
            }
            setLoading(false)
        }
        fetchData()
    }, [isStudent, isStaff, studentId, facultyId])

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

    const filteredRows = useMemo(() => {
        const term = (searchTerm || '').toLowerCase()
        let out = term
            ? rows.filter(
                (r) =>
                    (r.student_name || '').toLowerCase().includes(term) ||
                    (r.enrollment_number || '').toLowerCase().includes(term)
            )
            : [...rows]
        if (filterDept) out = out.filter((r) => String(r.department_id) === String(filterDept))
        if (filterProg) out = out.filter((r) => String(r.program_id) === String(filterProg))
        if (filterBatch) out = out.filter((r) => String(r.batch_id) === String(filterBatch))
        if (filterClass) out = out.filter((r) => String(r.class_id) === String(filterClass))
        return out
    }, [rows, searchTerm, filterDept, filterProg, filterBatch, filterClass])

    // Group by student for table: student info only on first row per student (match Sick Leave page)
    const groupedByStudent = useMemo(() => {
        if (!filteredRows.length) return []
        const map = new Map()
        for (const r of filteredRows) {
            const key = r.enrollment_number || r.student_name || 'unknown'
            if (!map.has(key)) map.set(key, [])
            map.get(key).push(r)
        }
        return Array.from(map.entries()).map(([_, leaves]) => ({ student: leaves[0], leaves }))
    }, [filteredRows])

    const handleChange = (e) => {
        const { name, value, files } = e.target
        if (name === 'certificate') setForm(prev => ({ ...prev, certificate: files[0] || null }))
        else setForm(prev => ({ ...prev, [name]: value }))
    }

    // Auto-calculate number of days from from_date and to_date
    useEffect(() => {
        const { from_date, to_date, days } = form
        if (from_date && to_date) {
            const s = new Date(from_date)
            const e = new Date(to_date)
            if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
                const diff = Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1
                const newDays = diff > 0 ? String(diff) : '1'
                if (newDays !== days) {
                    setForm(prev => ({ ...prev, days: newDays }))
                }
            }
        } else if (from_date && !to_date) {
            if (form.days !== '1') setForm(prev => ({ ...prev, days: '1' }))
        }
    }, [form.from_date, form.to_date])

    const submit = async (e) => {
        e.preventDefault()
        if (!form.event_name || !form.from_date || !form.to_date || !form.days) {
            alert('Please fill required fields'); return
        }
        if (!form.certificate) { alert('Please attach certificate'); return }
        setSubmitting(true)
        try {
            const fd = new FormData()
            fd.append('student_id', studentId)
            fd.append('event_name', form.event_name)
            fd.append('start_date', form.from_date)
            fd.append('end_date', form.to_date)
            fd.append('days', form.days)
            fd.append('reason', form.reason || form.event_name)
            fd.append('certificate', form.certificate)
            const res = await fetch(`${API_BASE}/api/cocurricular-leave`, { method: 'POST', body: fd })
            if (res.ok) {
                setShowModal(false)
                setForm({ event_name: '', from_date: '', to_date: '', days: '1', reason: '', certificate: null })
                alert('Successfully added')
                const r = await fetch(`${API_BASE}/api/cocurricular-leave?student_id=${studentId}`)
                if (r.ok) setRows(await r.json())
            } else {
                const err = await res.json(); alert(err.error || 'Failed')
            }
        } catch (err) { console.error(err); alert('Failed') }
        setSubmitting(false)
    }

    if (isStaff) {
        return (
            <div className="cocurricular-page">
                <div className="cocurricular-header">
                    <div>
                        <h1>Co-curricular Attendance</h1>
                        <p>Review and manage co-curricular attendance applications for your assigned batches.</p>
                    </div>
                </div>
                <div className="cocurricular-filters">
                    <div className="cc-filter" style={{ minWidth: '200px' }}>
                        <span className="cc-filter-label">Department</span>
                        <select value={filterDept} onChange={(e) => setFilterDept(e.target.value)} className="cc-filter-select">
                            <option value="">All</option>
                            {departments.map((d) => (
                                <option key={d.department_id} value={d.department_id}>{d.department_name || d.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="cc-filter" style={{ minWidth: '200px' }}>
                        <span className="cc-filter-label">Program</span>
                        <select value={filterProg} onChange={(e) => setFilterProg(e.target.value)} className="cc-filter-select">
                            <option value="">All</option>
                            {programs.map((p) => (
                                <option key={p.program_id} value={p.program_id}>{p.program_name || p.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="cc-filter" style={{ minWidth: '160px' }}>
                        <span className="cc-filter-label">Batch</span>
                        <select value={filterBatch} onChange={(e) => setFilterBatch(e.target.value)} className="cc-filter-select">
                            <option value="">All</option>
                            {batches.map((b) => (
                                <option key={b.batch_id} value={b.batch_id}>{b.batch_name || b.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="cc-filter" style={{ minWidth: '160px' }}>
                        <span className="cc-filter-label">Class</span>
                        <select value={filterClass} onChange={(e) => setFilterClass(e.target.value)} className="cc-filter-select">
                            <option value="">All</option>
                            {classes.map((c) => (
                                <option key={c.class_id} value={c.class_id}>{c.class_name || c.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="cc-filter" style={{ minWidth: '220px' }}>
                        <span className="cc-filter-label">Search</span>
                        <div className="cc-filter-input-wrapper">
                            <FiSearch className="cc-filter-icon" />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Search by student or enrollment..."
                            />
                        </div>
                    </div>
                </div>
                <div className="cocurricular-table-wrapper">
                    <div className="overflow-x-auto">
                        <table className="cocurricular-table">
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
                                    <th>Certificate</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? <tr><td colSpan={11} style={{ textAlign: 'center', padding: 24 }}>Loading…</td></tr> :
                                    groupedByStudent.length === 0 ? <tr><td colSpan={11} style={{ textAlign: 'center', padding: 24 }}>No requests</td></tr> :
                                        groupedByStudent.flatMap(({ student, leaves }) =>
                                            leaves.map((r, idx) => (
                                                <tr key={r.id}>
                                                    {idx === 0 ? (
                                                        <>
                                                            <td>{student.student_name}</td>
                                                            <td>{student.enrollment_number || '-'}</td>
                                                            <td>{student.program_name || '-'}</td>
                                                            <td>{student.department_name || '-'}</td>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <td className="cc-group-empty"></td>
                                                            <td className="cc-group-empty"></td>
                                                            <td className="cc-group-empty"></td>
                                                            <td className="cc-group-empty"></td>
                                                        </>
                                                    )}
                                                    <td>{r.event_name || r.reason || '-'}</td>
                                                    <td>{formatDate(r.start_date)}</td>
                                                    <td>{formatDate(r.end_date)}</td>
                                                    <td>{r.days}</td>
                                                    <td>{r.certificate_path ? <button className="cert-view-btn" onClick={() => {
                                                        const url = `${API_BASE}/uploads/certificates/${r.certificate_path}`
                                                        setViewCertUrl(url)
                                                        window.open(url, '_blank')
                                                    }}><FiEye /> View</button> : '-'}</td>
                                                    <td><span className={`status-pill ${r.status}`}>{r.status}</span></td>
                                                    <td>
                                                        {r.status === 'pending'
                                                            ? (
                                                                <span style={{ display: 'flex', gap: 8 }}>
                                                                    <button
                                                                        className="submit-btn"
                                                                        onClick={async () => {
                                                                            const fid = facultyId ?? user?.userId
                                                                            if (!fid) {
                                                                                alert('Staff identity not found. Please log in again.')
                                                                                return
                                                                            }
                                                                            const res = await fetch(`${API_BASE}/api/cocurricular-leave/${r.id}/approve`, {
                                                                                method: 'POST',
                                                                                headers: { 'Content-Type': 'application/json' },
                                                                                body: JSON.stringify({ faculty_id: fid, userId: user?.userId, action: 'approve' })
                                                                            })
                                                                            const data = res.ok ? null : await res.json().catch(() => ({}))
                                                                            if (!res.ok) {
                                                                                alert(data?.error || 'Failed to approve')
                                                                                return
                                                                            }
                                                                            // Refresh list so the updated status is immediately visible
                                                                            const refreshUrl = isAdmin
                                                                                ? `${API_BASE}/api/cocurricular-leave`
                                                                                : `${API_BASE}/api/cocurricular-leave?faculty_id=${fid}`
                                                                            const rr = await fetch(refreshUrl)
                                                                            if (rr.ok) {
                                                                                setRows(await rr.json())
                                                                                alert('Co-curricular leave approved successfully.')
                                                                            }
                                                                        }}
                                                                    >
                                                                        Approve
                                                                    </button>
                                                                    <button
                                                                        className="cancel-btn"
                                                                        onClick={async () => {
                                                                            const fid = facultyId ?? user?.userId
                                                                            if (!fid) {
                                                                                alert('Staff identity not found. Please log in again.')
                                                                                return
                                                                            }
                                                                            const res = await fetch(`${API_BASE}/api/cocurricular-leave/${r.id}/approve`, {
                                                                                method: 'POST',
                                                                                headers: { 'Content-Type': 'application/json' },
                                                                                body: JSON.stringify({ faculty_id: fid, userId: user?.userId, action: 'reject' })
                                                                            })
                                                                            const data = res.ok ? null : await res.json().catch(() => ({}))
                                                                            if (!res.ok) {
                                                                                alert(data?.error || 'Failed to reject')
                                                                                return
                                                                            }
                                                                            // Refresh list so the updated status is immediately visible
                                                                            const refreshUrl = isAdmin
                                                                                ? `${API_BASE}/api/cocurricular-leave`
                                                                                : `${API_BASE}/api/cocurricular-leave?faculty_id=${fid}`
                                                                            const rr = await fetch(refreshUrl)
                                                                            if (rr.ok) setRows(await rr.json())
                                                                        }}
                                                                    >
                                                                        Reject
                                                                    </button>
                                                                </span>
                                                            )
                                                            : '—'}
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

    // Student view
    return (
        <div className="cocurricular-page">
            <div className="cocurricular-header">
                <div>
                    <h1>Co-curricular Leave</h1>
                    <p>Track your co-curricular leave requests.</p>
                </div>
                <div>
                    {isStudent && (
                        <button className="btn-primary" onClick={() => setShowModal(true)} style={{ marginLeft: 12 }}>
                            <FiPlus style={{ marginRight: 6 }} /> Apply Co-curricular Leave
                        </button>
                    )}
                </div>
            </div>
            <div className="cocurricular-table-wrapper">
                <div className="overflow-x-auto">
                    <table className="cocurricular-table">
                        <thead>
                            <tr>
                                <th>Student Name</th>
                                <th>Department</th>
                                <th>Program</th>
                                <th>Semester</th>
                                <th>Event Name</th>
                                <th>Number of Days</th>
                                <th>Leave Dates</th>
                                <th>Certificate</th>
                                <th>Status</th>
                                <th>Applied Date</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? <tr><td colSpan={10} style={{ textAlign: 'center', padding: 24 }}>Loading…</td></tr> :
                                rows.length === 0 ? <tr><td colSpan={10} style={{ textAlign: 'center', padding: 24 }}>No co-curricular leave applications found.</td></tr> :
                                    rows.map(r => (
                                        <tr key={r.id}>
                                            <td>{r.student_name}</td>
                                            <td>{r.department_name}</td>
                                            <td>{r.program_name}</td>
                                            <td>{r.current_semester}</td>
                                            <td>{r.event_name}</td>
                                            <td>{r.days}</td>
                                            <td>{formatDate(r.start_date)} – {formatDate(r.end_date)}</td>
                                            <td>{r.certificate_path ? <button className="cert-view-btn" onClick={() => {
                                                const url = `${API_BASE}/uploads/certificates/${r.certificate_path}`
                                                setViewCertUrl(url)
                                                window.open(url, '_blank')
                                            }}><FiEye /> View</button> : '-'}</td>
                                            <td><span className={`status-pill ${r.status}`}>{r.status}</span></td>
                                            <td>{r.created_at ? formatDate(r.created_at) : '-'}</td>
                                        </tr>
                                    ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Apply modal for students */}
            {showModal && isStudent && (
                <div className="cocurricular-modal-overlay" onClick={() => setShowModal(false)}>
                    <div className="cocurricular-modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-header"><h3>Apply Co-curricular Leave</h3><button className="modal-close" onClick={() => setShowModal(false)}>×</button></div>
                        <form onSubmit={submit} className="cocurricular-modal-form">
                            <label>Event Name</label>
                            <input name="event_name" type="text" value={form.event_name} onChange={handleChange} required />

                            <label>From Date</label>
                            <input name="from_date" type="date" value={form.from_date} onChange={handleChange} required />

                            <label>To Date</label>
                            <input name="to_date" type="date" value={form.to_date} onChange={handleChange} required />

                            <label>Number of Days</label>
                            <input name="days" type="text" value={form.days} readOnly />

                            <label>Reason</label>
                            <textarea name="reason" value={form.reason} onChange={handleChange} />

                            <label>Attach Certificate (PDF/JPG/PNG)</label>
                            <input name="certificate" type="file" accept=".pdf,image/*" onChange={handleChange} required />

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                                <button type="button" className="btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                                <button type="submit" className="btn-primary" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {viewCertUrl && (
                <div className="cocurricular-modal-overlay" onClick={() => setViewCertUrl(null)}>
                    <div className="cert-viewer-modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-header"><h3>Certificate</h3><button className="modal-close" onClick={() => setViewCertUrl(null)}>×</button></div>
                        <div className="cert-viewer-body">
                            {viewCertUrl.endsWith('.pdf') ? <iframe src={viewCertUrl} title="Certificate" style={{ width: '100%', height: 500, border: 'none' }} /> : <img src={viewCertUrl} alt="Certificate" style={{ maxWidth: '100%', maxHeight: 500 }} />}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}


