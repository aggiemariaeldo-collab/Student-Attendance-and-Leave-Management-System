import React, { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import './AdminPages.css'

const STUDENTS_API = 'http://127.0.0.1:5001/api/students'
const COURSES_API = 'http://127.0.0.1:5001/api/courses'
const BATCHES_API = 'http://127.0.0.1:5001/api/batches'
const CLASSES_API = 'http://127.0.0.1:5001/api/classes'
const FACULTY_API = 'http://127.0.0.1:5001/api/faculty'

function decodeData(str) {
    try {
        const decodedURIComponent = decodeURIComponent(str || '')
        const json = atob(decodedURIComponent)
        return JSON.parse(json)
    } catch (e) {
        return null
    }
}

export default function CompDetail() {
    const location = useLocation()
    const navigate = useNavigate()
    const { user } = useAuth()
    const params = new URLSearchParams(location.search)
    const dataEnc = params.get('data')

    const [compData, setCompData] = useState(null)
    const [students, setStudents] = useState([])
    const [attendanceMap, setAttendanceMap] = useState({})
    const [loading, setLoading] = useState(true)
    const [details, setDetails] = useState(null)
    const [submitted, setSubmitted] = useState(false)

    useEffect(() => {
        const decoded = decodeData(dataEnc || '')
        if (!decoded) {
            setLoading(false)
            return
        }
        setCompData(decoded)
        const load = async () => {
            setLoading(true)
            try {
                let fetchedDetails = null
                if (decoded.compensatory_id) {
                    const detailRes = await fetch(`http://127.0.0.1:5001/api/compensatory/${decoded.compensatory_id}`)
                    if (detailRes.ok) {
                        fetchedDetails = await detailRes.json()
                        setDetails(fetchedDetails)
                    }
                    const studsRes = await fetch(`http://127.0.0.1:5001/api/compensatory/${decoded.compensatory_id}/students`)
                    if (!studsRes.ok) throw new Error('Failed to fetch students')
                    const list = await studsRes.json()
                    const filtered = Array.isArray(list) ? list : []
                    setStudents(filtered)
                    // start with empty selections to force explicit choice
                    const defaults = {}
                    filtered.forEach(s => { defaults[s.student_id] = '' })
                    setAttendanceMap(defaults)
                } else {
                    const batch = decoded.batch_id
                    const res = await fetch(`${STUDENTS_API}?batch_id=${batch}`)
                    if (!res.ok) throw new Error('Failed to fetch students')
                    const list = await res.json()
                    // filter by class if provided
                    const filtered = Array.isArray(list) ? list.filter(s => {
                        if (!decoded.class_id) return true
                        return String(s.class_id) === String(decoded.class_id)
                    }) : []
                    setStudents(filtered)
                    const defaults = {}
                    filtered.forEach(s => { defaults[s.student_id] = '' })
                    setAttendanceMap(defaults)
                }
                // if details present but missing readable names, try to fetch them individually
                if (decoded.compensatory_id) {
                    const resolvedDetails = fetchedDetails || details
                    // ensure we have course_title/batch_name/class_name/faculty_name (prefer API response)
                    const needs = {}
                    if (!resolvedDetails?.course_title) needs.course = decoded.course_id || resolvedDetails?.course_id
                    if (!resolvedDetails?.batch_name) needs.batch = decoded.batch_id || resolvedDetails?.batch_id
                    if (!resolvedDetails?.class_name) needs.class = decoded.class_id || resolvedDetails?.class_id
                    if (!resolvedDetails?.faculty_name) needs.faculty = decoded.faculty_id || resolvedDetails?.faculty_id
                    const merged = Object.assign({}, resolvedDetails || {}, decoded || {})
                    if (needs.course) {
                        try {
                            const r = await fetch(`${COURSES_API}/${needs.course}`)
                            if (r.ok) {
                                const jd = await r.json()
                                merged.course_title = jd.course_title || merged.course_title
                            }
                        } catch (_) {}
                    }
                    if (needs.batch) {
                        try {
                            const r = await fetch(BATCHES_API)
                            if (r.ok) {
                                const list = await r.json()
                                const batch = Array.isArray(list) ? list.find(b => String(b.batch_id) === String(needs.batch)) : null
                                if (batch) merged.batch_name = batch.batch_name || merged.batch_name
                            }
                        } catch (_) {}
                    }
                    if (needs.class) {
                        try {
                            const r = await fetch(`${CLASSES_API}/${needs.class}`)
                            if (r.ok) {
                                const jd = await r.json()
                                merged.class_name = jd.class_name || merged.class_name
                            }
                        } catch (_) {}
                    }
                    if (needs.faculty) {
                        try {
                            const r = await fetch(`${FACULTY_API}/${needs.faculty}`)
                            if (r.ok) {
                                const jd = await r.json()
                                merged.faculty_name = `${jd.first_name || ''} ${jd.last_name || ''}`.trim() || merged.faculty_name
                            }
                        } catch (_) {}
                    }
                    setDetails(merged)
                }
            } catch (e) {
                console.error(e)
            } finally {
                setLoading(false)
            }
        }
        load()
    }, [dataEnc])

    function formatTimeDisplay(t) {
        if (!t && t !== 0) return ''
        const s = String(t)
        if (s.includes(':')) return s
        // if numeric like 555 treat as minutes from midnight -> HH:MM
        const n = parseInt(s, 10)
        if (isNaN(n)) return s
        const hh = Math.floor(n / 60)
        const mm = n % 60
        return `${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')}`
    }

    const setStatus = (id, s) => setAttendanceMap(prev => ({ ...prev, [id]: s }))

    const markAllPresent = () => {
        const m = {}
        students.forEach(s => { m[s.student_id] = 'P' })
        setAttendanceMap(m)
    }

    const handleSubmit = async () => {
        if (!compData) return
        // validate all students have selection
        const records = []
        for (const s of students) {
            const val = attendanceMap[s.student_id]
            if (!val || !['P', 'A'].includes(val)) {
                alert('Please select Present or Absent for every student.')
                return
            }
            records.push({ student_id: s.student_id, status: val })
        }

        try {
            if (compData.compensatory_id) {
                const res = await fetch(`http://127.0.0.1:5001/api/compensatory/${compData.compensatory_id}/attendance`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ attendance_records: records, marked_by: user?.user_id })
                })
                if (!res.ok) {
                    const txt = await res.text()
                    throw new Error(txt || 'Failed')
                }
                alert('Compensatory attendance marked successfully')
                // disable further marking by navigating back to list
                navigate('/admin/compensatory')
            } else {
                alert('Compensatory ID missing. Cannot mark attendance.')
            }
        } catch (e) {
            alert(e.message || 'Failed to save')
        }
    }

    if (!compData) {
        return <div className="p-6">Invalid data</div>
    }

    return (
        <div className="admin-page p-6">
            <div className="mx-auto max-w-4xl">
                <div className="flex items-center gap-3 mb-4">
                    <button type="button" onClick={() => navigate(-1)} className="btn-secondary" style={{ padding: '8px 12px' }}>
                        ← Back
                    </button>
                    <h2 className="text-2xl font-bold m-0">Mark Attendance — Compensatory</h2>
                </div>
                <div className="card p-4">
                    <div className="mb-4">
                        <div><strong>Course:</strong> {details?.course_title ?? (loading ? 'Loading…' : '-')}</div>
                        <div><strong>Batch:</strong> {details?.batch_name ?? (loading ? 'Loading…' : '-')}</div>
                        <div><strong>Class:</strong> {details?.class_name ?? (loading ? 'Loading…' : '-')}</div>
                        <div><strong>Date:</strong> {compData.compensatory_date}</div>
                        <div><strong>Time:</strong> {formatTimeDisplay(compData.start_time)} - {formatTimeDisplay(compData.end_time)}</div>
                    </div>
                    <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12}}>
                        <div className="text-sm text-gray-600">Mark attendance for students listed below</div>
                        <div>
                            <button className="btn-primary" onClick={handleSubmit} style={{marginRight:8}} disabled={loading || students.length===0 || submitted}>Mark Attendance</button>
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full">
                            <thead>
                                <tr>
                                    <th className="text-left p-2">#</th>
                                    <th className="text-left p-2">Student</th>
                                    <th className="text-left p-2">Enrollment</th>
                                    <th className="text-left p-2">Present</th>
                                    <th className="text-left p-2">Absent</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr><td colSpan={5} className="p-4">Loading students...</td></tr>
                                ) : students.length === 0 ? (
                                    <tr><td colSpan={5} className="p-4">No students found for this class</td></tr>
                                ) : students.map((s, idx) => (
                                    <tr key={s.student_id} className="border-b">
                                        <td className="p-2">{idx + 1}</td>
                                        <td className="p-2">{s.student_name ? s.student_name : `${s.first_name || ''} ${s.last_name || ''}`.trim() || 'Unnamed Student'}</td>
                                        <td className="p-2">{s.enrollment_number || '-'}</td>
                                        <td className="p-2">
                                            <label style={{display:'inline-flex',alignItems:'center',gap:8}}>
                                                <input type="radio" name={`status-${s.student_id}`} checked={attendanceMap[s.student_id]==='P'} onChange={()=>setStatus(s.student_id,'P')} />
                                                <span style={{color:'#065f46', fontWeight:500}}>Present</span>
                                            </label>
                                        </td>
                                        <td className="p-2">
                                            <label style={{display:'inline-flex',alignItems:'center',gap:8}}>
                                                <input type="radio" name={`status-${s.student_id}`} checked={attendanceMap[s.student_id]==='A'} onChange={()=>setStatus(s.student_id,'A')} />
                                                <span style={{color:'#b91c1c', fontWeight:500}}>Absent</span>
                                            </label>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {/* bottom action removed - top Mark Attendance button used */}
                </div>
            </div>
        </div>
    )
}


