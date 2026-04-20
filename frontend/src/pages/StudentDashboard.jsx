import React, { useEffect, useState, useMemo } from 'react'
import { useAuth } from '../context/AuthContext'
import './AdminPages.css'
import './StudentDashboard.css'

const API_BASE = 'http://127.0.0.1:5001'

const STATUS_DETAILS = {
  approved: { icon: '✔', color: '#15803d', label: 'Leave Approved' },
  rejected: { icon: '✖', color: '#dc2626', label: 'Leave Rejected' }
}

export default function StudentDashboard() {
  const { user } = useAuth()
  const studentId = user?.studentId
  const [student, setStudent] = useState(null)
  const [loading, setLoading] = useState(true)
  const [leaveNotifications, setLeaveNotifications] = useState([])
  const [notificationsLoading, setNotificationsLoading] = useState(true)
  const [notificationsError, setNotificationsError] = useState(null)

  const [subjectStats, setSubjectStats] = useState([]) // per-subject totals
  const [cocurricularLeaves, setCocurricularLeaves] = useState([])
  const [todayTimetable, setTodayTimetable] = useState([])
  const [sickLeaveDays, setSickLeaveDays] = useState(0)
  const [workingDays, setWorkingDays] = useState(0)
  const [attendanceTrend, setAttendanceTrend] = useState([])

  useEffect(() => {
    async function load() {
      if (!studentId) return
      setLoading(true)
      try {
        // student info
        const sres = await fetch(`${API_BASE}/api/students/${studentId}`)
        let sData = null
        if (sres.ok) {
          sData = await sres.json()
          setStudent(sData)
        }

        // determine semester to scope subject stats
        const semesterId = sData?.current_semester || sData?.currentSemester || sData?.semester_id || null

        // subject-wise stats - include semester filter if available
        const subQ = new URLSearchParams({ student_id: studentId })
        if (semesterId) subQ.set('semester_id', semesterId)
        const subRes = await fetch(`${API_BASE}/api/student/subject-attendance?${subQ.toString()}`)
        if (subRes.ok) setSubjectStats(await subRes.json())

        // attendance trend for current semester (date-wise)
        try {
          const trendRes = await fetch(`${API_BASE}/api/student/attendance-trend?student_id=${studentId}`)
          if (trendRes.ok) {
            const t = await trendRes.json()
            setAttendanceTrend(Array.isArray(t) ? t : [])
          } else {
            setAttendanceTrend([])
          }
        } catch (e) {
          console.error('Failed to load attendance trend', e)
          setAttendanceTrend([])
        }

        // sick leave days in this semester
        if (semesterId) {
          try {
            const semRes = await fetch(`${API_BASE}/api/semesters/${semesterId}`)
            if (semRes.ok) {
              const sem = await semRes.json()
              const semStart = sem.start_date || sem.startDate || null
              const semEnd = sem.end_date || sem.endDate || null
              const leaveQ = new URLSearchParams({ student_id: studentId })
              const leaveRes = await fetch(`${API_BASE}/api/leave-applications?${leaveQ.toString()}`)
              if (leaveRes.ok) {
                const leaves = await leaveRes.json()
                const sickDays = (Array.isArray(leaves) ? leaves : []).reduce((acc, l) => {
                  const t = (l.leave_type || '').toLowerCase()
                  if (t === 'sick leave' || t === 'sink leave') {
                    const sd = l.start_date || l.from_date
                    if (semStart && semEnd) {
                      if (sd && sd >= semStart && sd <= semEnd) {
                        return acc + (l.total_days || l.number_of_days || 0)
                      }
                    } else {
                      return acc + (l.total_days || l.number_of_days || 0)
                    }
                  }
                  return acc
                }, 0)
                setSickLeaveDays(sickDays)
              }
            }
          } catch (e) {
            console.error('Failed to load sick leave days', e)
          }
        } else {
          setSickLeaveDays(0)
        }

        // co-curricular leaves
        const ccRes = await fetch(`${API_BASE}/api/cocurricular-leave?student_id=${studentId}`)
        if (ccRes.ok) setCocurricularLeaves(await ccRes.json())

        // timetable - fetch all and filter for today by batch
        const ttRes = await fetch(`${API_BASE}/api/timetable`)
        if (ttRes.ok) {
          const tdata = await ttRes.json()
          const todayName = new Date().toLocaleString(undefined, { weekday: 'long' }).toLowerCase()
          const batchId = sData?.batch_id || null
          const filtered = (tdata || []).filter(t => {
            try {
              return String(t.batch_id) === String(batchId) && String(t.day_of_week).toLowerCase() === todayName
            } catch (e) { return false }
          })
          setTodayTimetable(filtered)
        }

      } catch (err) {
        console.error('Student dashboard load error', err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [studentId])

  useEffect(() => {
    const loadNotifications = async () => {
      if (!studentId) return
      setNotificationsLoading(true)
      setNotificationsError(null)
      try {
        const res = await fetch(`${API_BASE}/api/notifications?recipient_type=student&recipient_id=${studentId}`)
        if (!res.ok) throw new Error('Unable to load notifications')
        const json = await res.json()
        const leaveOnly = (Array.isArray(json) ? json : []).filter((item) => (item.notification_type || '').toLowerCase() === 'leave')
        setLeaveNotifications(leaveOnly)
        if (leaveOnly.length) {
          const ids = leaveOnly.map((item) => item.notification_id).filter(Boolean)
          await fetch(`${API_BASE}/api/notifications/mark-read`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ notification_ids: ids })
          })
          setLeaveNotifications((prev) => prev.map((item) => ({ ...item, is_read: 1 })))
        }
      } catch (err) {
        console.error('Leave notifications load error', err)
        setNotificationsError(err.message)
      } finally {
        setNotificationsLoading(false)
      }
    }
    loadNotifications()
  }, [studentId])

  const totals = useMemo(() => {
    let present = 0, absent = 0, leave = 0
    subjectStats.forEach(s => {
      const p = parseFloat(s.total_present ?? 0)
      const a = parseFloat(s.total_absent ?? 0)
      const l = parseFloat(s.total_leave ?? 0)
      present += Number.isFinite(p) ? p : 0
      absent += Number.isFinite(a) ? a : 0
      leave += Number.isFinite(l) ? l : 0
    })
    return { present, absent, leave }
  }, [subjectStats])

  // Keep workingDays in sync with total classes (present + absent + leave)
  useEffect(() => {
    const p = totals.present || 0
    const a = totals.absent || 0
    const l = totals.leave || 0
    const totalSessions = p + a + l
    setWorkingDays(totalSessions)
  }, [totals])

  const dayCounts = useMemo(() => {
    const p = totals.present || 0
    const a = totals.absent || 0
    const l = totals.leave || 0
    const totalSessions = p + a + l
    if (!totalSessions || !workingDays) {
      return { presentDays: 0, absentDays: 0 }
    }
    const presentDays = Math.round((p / totalSessions) * workingDays)
    const absentDays = Math.round((a / totalSessions) * workingDays)
    return { presentDays, absentDays }
  }, [totals, workingDays])

  const presentDaysDisplay = dayCounts.presentDays
  const absentDaysDisplay = dayCounts.absentDays

  const classesNeededDisplay = useMemo(() => {
    const total = workingDays || 0
    const requiredPresent = Math.round(total * 0.75)
    const needed = requiredPresent - presentDaysDisplay
    return { requiredPresent, classesNeeded: needed }
  }, [workingDays, presentDaysDisplay])

  const lowAttendanceSubjects = useMemo(() => {
    if (!Array.isArray(subjectStats) || subjectStats.length === 0) return []
    return subjectStats.filter((s) => {
      const pct = s.attendance_percentage ?? s.percentage ?? 0
      const num = parseFloat(pct)
      if (!Number.isFinite(num)) return false
      return num < 75
    })
  }, [subjectStats])

  if (!user || (user.userType || '').toLowerCase() !== 'student') {
    return <div className="p-6">Student dashboard is available only for student users.</div>
  }
  
  return (
    <div className="student-dashboard p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Student Dashboard</h1>
        <div className="text-gray-600 mt-1">Overview of your attendance and today's timetable</div>
      </div>

      <div className="card p-4" style={{ marginBottom: 18 }}>
        <div className="flex items-center justify-between">
          <div>
            <div style={{ fontSize: 18, fontWeight: 600 }}>Leave Notifications</div>
            <div style={{ fontSize: 13, color: '#6b7280', marginTop: 2 }}>Updates from staff or HOD about your leave applications.</div>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          {notificationsLoading ? (
            <div style={{ color: '#6b7280' }}>Loading notifications...</div>
          ) : notificationsError ? (
            <div style={{ color: '#b91c1c' }}>{notificationsError}</div>
          ) : leaveNotifications.length === 0 ? (
            <div style={{ color: '#6b7280' }}>No leave updates available.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {leaveNotifications.map((item) => {
                const statusKey = (item.subject || '').toLowerCase().includes('reject') ? 'rejected' : 'approved'
                const details = STATUS_DETAILS[statusKey]
                const dateText = item.sent_at ? new Date(item.sent_at).toLocaleString() : ''
                return (
                  <div
                    key={item.notification_id}
                    style={{
                      borderLeft: `4px solid ${details.color}`,
                      padding: '10px 12px',
                      backgroundColor: item.is_read ? '#ffffff' : '#f3f4f6',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ color: details.color, fontSize: 18 }}>{details.icon}</span>
                      <span style={{ fontWeight: 600, color: '#111827' }}>{details.label}</span>
                      {dateText && <span style={{ fontSize: 12, color: '#6b7280', marginLeft: 'auto' }}>{dateText}</span>}
                    </div>
                    <div style={{ fontSize: 14, color: '#1f2937' }}>{item.message}</div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {Array.isArray(subjectStats) && subjectStats.length > 0 && (
        <div
          className="mb-4"
          style={{
            padding: '12px 16px',
            borderRadius: 8,
            border: `1px solid ${lowAttendanceSubjects.length ? '#f97316' : '#16a34a'}`,
            backgroundColor: lowAttendanceSubjects.length ? '#fff7ed' : '#ecfdf3',
            color: '#111827'
          }}
        >
          {lowAttendanceSubjects.length ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <span style={{ fontSize: 18 }}>⚠</span>
                <span style={{ fontWeight: 600 }}>Attendance Warning</span>
              </div>
              <div style={{ fontSize: 14, marginBottom: 6 }}>
                Your attendance in the following subjects is below the required 75%:
              </div>
              <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14 }}>
                {lowAttendanceSubjects.map((s, idx) => {
                  const pct = s.attendance_percentage ?? s.percentage ?? 0
                  const num = Number.isFinite(parseFloat(pct)) ? parseFloat(pct).toFixed(2) : pct
                  const name =
                    s.subject_name ||
                    s.course_name ||
                    s.course_title ||
                    s.course_code ||
                    'Unnamed Course'
                  return (
                    <li key={idx} style={{ marginBottom: 2 }}>
                      {name} – {num}%
                    </li>
                  )
                })}
              </ul>
              <div style={{ marginTop: 6, fontSize: 13, color: '#7c2d12' }}>
                Minimum required attendance for university exams: 75%.
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <span style={{ fontSize: 18 }}>✅</span>
              <span>All subjects meet the minimum attendance requirement.</span>
            </div>
          )}
        </div>
      )}
      <div className="grid" style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:16 }}>
        <div className="card p-4">
          <div className="label">Total Present Days</div>
          <div className="value" style={{ fontSize:24, fontWeight:700 }}>{presentDaysDisplay}</div>
        </div>
        <div className="card p-4">
          <div className="label">Total Absent Days</div>
          <div className="value" style={{ fontSize:24, fontWeight:700 }}>{absentDaysDisplay}</div>
        </div>
        <div className="card p-4">
          <div className="label">Total Working Days</div>
          <div className="value" style={{ fontSize:24, fontWeight:700 }}>{workingDays}</div>
        </div>
        <div className="card p-4">
          {classesNeededDisplay.classesNeeded <= 0 ? (
            <>
              <div className="label">Classes Needed for 75%</div>
              <div className="value" style={{ fontSize:18, fontWeight:600, color:'#16a34a' }}>Eligible for exams</div>
            </>
          ) : (
            <>
              <div className="label">Classes Needed for 75%</div>
              <div className="value" style={{ fontSize:24, fontWeight:700, color:'#b91c1c' }}>{classesNeededDisplay.classesNeeded}</div>
            </>
          )}
        </div>
      </div>

      <div className="card p-4" style={{ marginTop:20 }}>
        <h3 style={{ marginTop:0 }}>Attendance Distribution – Current Semester</h3>
        <div style={{ display:'flex', alignItems:'center', gap:24, marginTop:12, flexWrap:'wrap' }}>
          {(() => {
            const presentCount = totals.present || 0
            const absentCount = totals.absent || 0
            const leaveCount = totals.leave || 0
            const total = presentCount + absentCount + leaveCount || 1
            const presentPct = (presentCount / total) * 100
            const absentPct = (absentCount / total) * 100
            const leavePct = (leaveCount / total) * 100

            const presentDash = `${presentPct.toFixed(2)} ${ (100 - presentPct).toFixed(2)}`
            const absentDash = `${absentPct.toFixed(2)} ${ (100 - absentPct).toFixed(2)}`
            const leaveDash = `${leavePct.toFixed(2)} ${ (100 - leavePct).toFixed(2)}`

            return (
              <>
                <svg width="200" height="200" viewBox="0 0 42 42">
                  <circle r="15.9155" cx="21" cy="21" fill="transparent" stroke="#e5e7eb" strokeWidth="10" />
                  {total > 0 && (
                    <>
                      <circle
                        r="15.9155"
                        cx="21"
                        cy="21"
                        fill="transparent"
                        stroke="#16a34a"
                        strokeWidth="10"
                        strokeDasharray={presentDash}
                        strokeDashoffset="25"
                      />
                      <circle
                        r="15.9155"
                        cx="21"
                        cy="21"
                        fill="transparent"
                        stroke="#b91c1c"
                        strokeWidth="10"
                        strokeDasharray={absentDash}
                        strokeDashoffset={25 - presentPct}
                      />
                      <circle
                        r="15.9155"
                        cx="21"
                        cy="21"
                        fill="transparent"
                        stroke="#ea580c"
                        strokeWidth="10"
                        strokeDasharray={leaveDash}
                        strokeDashoffset={25 - presentPct - absentPct}
                      />
                    </>
                  )}
                </svg>
                <div style={{ fontSize:14 }}>
                  <div>
                    <span style={{ fontWeight:600, color:'#16a34a' }}>Present</span>
                    <span style={{ marginLeft:8 }}>: {totals.present || 0}</span>
                  </div>
                  <div>
                    <span style={{ fontWeight:600, color:'#b91c1c' }}>Absent</span>
                    <span style={{ marginLeft:8 }}>: {totals.absent || 0}</span>
                  </div>
                  <div>
                    <span style={{ fontWeight:600, color:'#ea580c' }}>Leave</span>
                    <span style={{ marginLeft:8 }}>: {totals.leave || 0}</span>
                  </div>
                  <div>
                    <span style={{ fontWeight:600, color:'#2563eb' }}>Working Days</span>
                    <span style={{ marginLeft:8 }}>: {workingDays}</span>
                  </div>
                </div>
              </>
            )
          })()}
        </div>
      </div>

      {/* Bottom Attendance Summary section removed as requested */}
    </div>
  )
}


