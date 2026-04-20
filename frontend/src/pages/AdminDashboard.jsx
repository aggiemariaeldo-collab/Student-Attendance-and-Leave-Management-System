import React, { useEffect, useState } from 'react'
import '/src/pages/AdminPages.css'
import '/src/pages/AdminDashboard.css'

export default function AdminDashboard() {
    const [counts, setCounts] = useState({
        students: 0,
        faculty: 0,
        departments: 0,
        programs: 0,
        courses: 0,
        batches: 0,
        classes: 0
    })
    const [attendanceSummary, setAttendanceSummary] = useState(null)
    const [lowAttendance, setLowAttendance] = useState([])
    const [lowAttendanceCount, setLowAttendanceCount] = useState(0)
    const [unlockRequestsCount, setUnlockRequestsCount] = useState(0)

    useEffect(() => {
        const fetchCounts = async () => {
            try {
                const [
                    studentsRes,
                    facultyRes,
                    departmentsRes,
                    programsRes,
                    coursesRes,
                    batchesRes,
                    classesRes
                ] = await Promise.all([
                    fetch('http://127.0.0.1:5001/api/students'),
                    fetch('http://127.0.0.1:5001/api/faculty'),
                    fetch('http://127.0.0.1:5001/api/departments'),
                    fetch('http://127.0.0.1:5001/api/programs'),
                    fetch('http://127.0.0.1:5001/api/courses'),
                    fetch('http://127.0.0.1:5001/api/batches'),
                    fetch('http://127.0.0.1:5001/api/classes')
                ])

                const [students, faculty, departments, programs, courses, batches, classes] = await Promise.all([
                    studentsRes.ok ? studentsRes.json() : [],
                    facultyRes.ok ? facultyRes.json() : [],
                    departmentsRes.ok ? departmentsRes.json() : [],
                    programsRes.ok ? programsRes.json() : [],
                    coursesRes.ok ? coursesRes.json() : [],
                    batchesRes.ok ? batchesRes.json() : [],
                    classesRes.ok ? classesRes.json() : []
                ])

                setCounts({
                    students: Array.isArray(students) ? students.length : 0,
                    faculty: Array.isArray(faculty) ? faculty.length : 0,
                    departments: Array.isArray(departments) ? departments.length : 0,
                    programs: Array.isArray(programs) ? programs.length : 0,
                    courses: Array.isArray(courses) ? courses.length : 0,
                    batches: Array.isArray(batches) ? batches.length : 0,
                    classes: Array.isArray(classes) ? classes.length : 0
                })
            } catch (e) {
                console.error('Failed to load dashboard counts', e)
            }
        }
        fetchCounts()
        // fetch attendance summary, low attendance list, and pending unlock requests count
        const fetchDashboard = async () => {
            try {
                const [sumRes, lowRes, lowCountRes, unlockRes] = await Promise.all([
                    fetch('http://127.0.0.1:5001/api/dashboard/attendance-summary'),
                    fetch('http://127.0.0.1:5001/api/dashboard/low-attendance?threshold=75&limit=10'),
                    fetch('http://127.0.0.1:5001/api/dashboard/low-attendance-count?threshold=75'),
                    fetch('http://127.0.0.1:5001/api/attendance/unlock-requests?status=unlock_requested')
                ])
                const sum = sumRes.ok ? await sumRes.json() : { P: 0, A: 0, L: 0 }
                const low = lowRes.ok ? await lowRes.json() : []
                const lowCountJson = lowCountRes.ok ? await lowCountRes.json() : { count: 0 }
                const unlockList = unlockRes.ok ? await unlockRes.json() : []
                setAttendanceSummary(sum)
                setLowAttendance(low)
                setLowAttendanceCount(Number(lowCountJson.count || 0))
                setUnlockRequestsCount(Array.isArray(unlockList) ? unlockList.length : 0)
            } catch (e) {
                console.error('Failed to load dashboard data', e)
            }
        }
        fetchDashboard()
    }, [])

    // Simple SVG donut component (uses percentages)
    const AttendanceDonut = ({ data } = {}) => {
        const sample = data || attendanceSummary || { P: 60, A: 30, L: 10 }
        const total = sample.P + sample.A + sample.L || 1
        const pv = (sample.P / total) * 100
        const av = (sample.A / total) * 100
        const lv = (sample.L / total) * 100
        // stroke-dasharray approach
        const circumference = 100
        const pDash = (pv / 100) * circumference
        const aDash = (av / 100) * circumference
        const lDash = (lv / 100) * circumference
        return (
            <div className="donut-wrap">
                <svg width="160" height="160" viewBox="0 0 42 42" className="donut">
                    <circle className="donut-hole" cx="21" cy="21" r="15.91549430918954" fill="#fff"></circle>
                    <circle className="donut-ring" cx="21" cy="21" r="15.91549430918954" fill="transparent" stroke="#edf2f7" strokeWidth="6"></circle>
                    <circle className="donut-segment present" cx="21" cy="21" r="15.91549430918954" fill="transparent" stroke="#16a34a" strokeWidth="6" strokeDasharray={`${pDash} ${circumference - pDash}`} strokeDashoffset="25"></circle>
                    <circle className="donut-segment absent" cx="21" cy="21" r="15.91549430918954" fill="transparent" stroke="#dc2626" strokeWidth="6" strokeDasharray={`${aDash} ${circumference - aDash}`} strokeDashoffset={`${25 - pDash}`}></circle>
                    <circle className="donut-segment leave" cx="21" cy="21" r="15.91549430918954" fill="transparent" stroke="#6b7280" strokeWidth="6" strokeDasharray={`${lDash} ${circumference - lDash}`} strokeDashoffset={`${25 - pDash - aDash}`}></circle>
                    <g className="donut-center">
                        <text x="21" y="20.5" textAnchor="middle" className="donut-title" style={{fontSize: '4px', fontWeight:700}}>{Math.round(pv)}%</text>
                        <text x="21" y="25.5" textAnchor="middle" className="donut-sub" style={{fontSize:'2px', fill:'#6b7280'}}>Present</text>
                    </g>
                </svg>
                <div className="donut-legend">
                    <div><span className="legend-dot present" /> Present {sample.P}%</div>
                    <div><span className="legend-dot absent" /> Absent {sample.A}%</div>
                    <div><span className="legend-dot leave" /> Leave {sample.L}%</div>
                </div>
            </div>
        )
    }

    const LowAttendanceBars = ({ data } = {}) => {
        const sample = data || lowAttendance || [
            { student_name: 'Alice', attendance_pct: 62 },
            { student_name: 'Bob', attendance_pct: 58 },
            { student_name: 'Charlie', attendance_pct: 54 },
            { student_name: 'David', attendance_pct: 49 },
            { student_name: 'Eve', attendance_pct: 45 }
        ]
        return (
            <div className="bars-wrap">
                {sample.map((s, idx) => (
                    <div key={idx} className="bar-row">
                        <div className="bar-label">{s.student_name || s.student_name}</div>
                        <div className="bar-track">
                            <div className="bar-fill" style={{ width: `${s.attendance_pct || s.pct}%` }} />
                        </div>
                        <div className="bar-value">{s.attendance_pct || s.pct}%</div>
                    </div>
                ))}
            </div>
        )
    }

    return (
        <div className="admin-page dashboard-container">
            <div className="dashboard-inner">
                <header className="dashboard-header">
                    <h1>Admin Dashboard</h1>
                    <p className="subtitle">Overview of institution metrics and today's attendance</p>
                </header>

                <section className="summary-grid">
                    <div className="summary-card card">
                        <div className="label">Total Students</div>
                        <div className="value">{counts.students}</div>
                    </div>
                    <div className="summary-card card">
                        <div className="label">Total Faculty</div>
                        <div className="value">{counts.faculty}</div>
                    </div>
                    <div className="summary-card card">
                        <div className="label">Total Departments</div>
                        <div className="value">{counts.departments}</div>
                    </div>
                    <div className="summary-card card">
                        <div className="label">Total Programs</div>
                        <div className="value">{counts.programs}</div>
                    </div>
                    <div className="summary-card card">
                        <div className="label">Total Courses</div>
                        <div className="value">{counts.courses}</div>
                    </div>
                    <div className="summary-card card">
                        <div className="label">Total Batches</div>
                        <div className="value">{counts.batches}</div>
                    </div>
                    <div className="summary-card card">
                        <div className="label">Total Classes</div>
                        <div className="value">{counts.classes}</div>
                    </div>
                    <a
                        href="/attendance/unlock-requests"
                        className="summary-card card"
                        style={{ cursor: 'pointer', textDecoration: 'none' }}
                    >
                        <div className="label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Reopen (Unlock) Requests</span>
                            {unlockRequestsCount > 0 && <span style={{ fontSize: 'inherit', color: '#2563eb' }}>!</span>}
                        </div>
                        <div className="value">{unlockRequestsCount}</div>
                    </a>
                    <a
                        href="/admin/attendance-shortage"
                        className="summary-card card"
                        style={{ cursor: 'pointer', textDecoration: 'none' }}
                    >
                        <div className="label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Students Below 75% Attendance</span>
                            <span style={{ fontSize: 'inherit', color: '#f97316' }}>!</span>
                        </div>
                        <div className="value">{lowAttendanceCount}</div>
                    </a>
                </section>

                {/* Charts section removed as requested */}
            </div>
        </div>
    )
}


