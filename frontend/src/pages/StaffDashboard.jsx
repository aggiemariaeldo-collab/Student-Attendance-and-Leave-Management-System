import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import './StudentDashboard.css'
import { Chart as ChartJS, ArcElement, Tooltip } from 'chart.js'
import { Doughnut } from 'react-chartjs-2'

const API_BASE = 'http://127.0.0.1:5001'

ChartJS.register(ArcElement, Tooltip)

function formatCompDate(d) {
  if (!d) return '—'
  try {
    const dt = new Date(d)
    return isNaN(dt.getTime()) ? d : dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  } catch {
    return d
  }
}
function formatTime(t) {
  if (!t) return '—'
  if (typeof t === 'number') return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
  return String(t).replace(/^(\d{1,2}):(\d{2}).*/, (_, h, m) => `${h.padStart(2, '0')}:${m}`)
}

const Card = ({ title, value, link, subtitle }) => {
  const content = (
    <div className="card" style={{ cursor: link ? 'pointer' : 'default', minWidth: '200px' }}>
      <div className="label" style={{ fontSize: '12px', letterSpacing: '0.08em' }}>{title}</div>
      <div className="value" style={{ fontSize: '32px', marginTop: '6px' }}>{value ?? 0}</div>
      {subtitle && <div className="small" style={{ marginTop: '6px', color: '#6b7280' }}>{subtitle}</div>}
    </div>
  )

  if (link) {
    return (
      <Link to={link} style={{ textDecoration: 'none', color: 'inherit' }}>
        {content}
      </Link>
    )
  }
  return content
}

export default function StaffDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const facultyId = user?.facultyId || user?.faculty_id || user?.id || user?.user_id
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)
  const [compensatoryThisWeek, setCompensatoryThisWeek] = useState([])

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const res = await fetch(`${API_BASE}/api/staff/dashboard?faculty_id=${facultyId}`)
        if (!res.ok) throw new Error('Failed to load')
        const json = await res.json()
        setData(json)
      } catch (err) {
        console.error(err)
        setData({ error: err.message })
      } finally {
        setLoading(false)
      }
    }
    if (facultyId) load()
  }, [facultyId])

  useEffect(() => {
    if (!facultyId) return
    const load = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/compensatory/current-week?faculty_id=${facultyId}`)
        if (!res.ok) return
        const json = await res.json()
        setCompensatoryThisWeek(Array.isArray(json) ? json : [])
      } catch {
        setCompensatoryThisWeek([])
      }
    }
    load()
  }, [facultyId])

  if (!user || (user.userType || '').toLowerCase() !== 'staff') {
    return <div className="p-6">Staff dashboard is available only for staff users.</div>
  }

  if (loading) return <div className="p-6">Loading...</div>
  if (!data) return <div className="p-6">No data</div>
  if (data.error) return <div className="p-6 text-red-600">{data.error}</div>
  if (!data.assigned) return <div className="p-6">No class assigned as batch coordinator.</div>

  return (
    <div className="student-dashboard p-6">
      <h1 className="text-2xl font-bold">Batch Coordinator Dashboard</h1>
      <div className="summary-grid" style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginTop: '18px' }}>
        <Card
          title="Total Students in Batch"
          value={data.total_students}
          subtitle={`${data.batch_name || 'Unknown Batch'}${data.class_name ? ` • ${data.class_name}` : ''}`}
        />
        <Card title="Present Students Today" value={data.present_today} />
        <Card title="Absent Students Today" value={data.absent_today} />
        <Card title="Leave Requests Today" value={data.leave_today ?? data.leave_requests_today} />
        <Card
          title="Students Below 75% Attendance"
          value={data.students_below_75}
          link="/staff/reports/attendance-shortage"
        />
      </div>

      {compensatoryThisWeek.length > 0 && (
        <div className="card" style={{ marginTop: '26px', width: '100%' }}>
          <h3 style={{ marginBottom: '12px' }}>Compensatory Classes This Week</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e5e7eb', textAlign: 'left' }}>
                  <th style={{ padding: '8px 10px' }}>Date</th>
                  <th style={{ padding: '8px 10px' }}>Course</th>
                  <th style={{ padding: '8px 10px' }}>Batch</th>
                  <th style={{ padding: '8px 10px' }}>Time</th>
                  <th style={{ padding: '8px 10px' }}>Status</th>
                  <th style={{ padding: '8px 10px' }}></th>
                </tr>
              </thead>
              <tbody>
                {compensatoryThisWeek.map((comp) => (
                  <tr key={comp.compensatory_id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '8px 10px' }}>{formatCompDate(comp.compensatory_date)}</td>
                    <td style={{ padding: '8px 10px' }}>{comp.course_title || '—'}</td>
                    <td style={{ padding: '8px 10px' }}>{comp.batch_name || '—'}</td>
                    <td style={{ padding: '8px 10px' }}>{formatTime(comp.start_time)} – {formatTime(comp.end_time)}</td>
                    <td style={{ padding: '8px 10px' }}>
                      <span style={{
                        padding: '2px 8px',
                        borderRadius: '6px',
                        fontSize: '12px',
                        backgroundColor: comp.status === 'completed' ? '#dcfce7' : comp.status === 'cancelled' ? '#fee2e2' : '#fef3c7',
                        color: comp.status === 'completed' ? '#166534' : comp.status === 'cancelled' ? '#991b1b' : '#92400e'
                      }}>
                        {comp.status || 'scheduled'}
                      </span>
                    </td>
                    <td style={{ padding: '8px 10px' }}>
                      {comp.status === 'scheduled' && (
                        <button
                          type="button"
                          className="btn-primary"
                          style={{ padding: '4px 12px', fontSize: '13px' }}
                          onClick={() =>
                            navigate('/attendance/mark', {
                              state: {
                                compensatoryId: comp.compensatory_id,
                                batch_id: comp.batch_id,
                                class_id: comp.class_id,
                                course_id: comp.course_id
                              }
                            })
                          }
                        >
                          Mark Attendance
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card" style={{ marginTop: '26px', width: '100%' }}>
        <h3 style={{ marginBottom: '12px' }}>Today's Attendance Overview</h3>
        {(() => {
          const present = data.present_today ?? 0
          const absent = data.absent_today ?? 0
          const leave = data.leave_today ?? data.leave_requests_today ?? 0
          const total = present + absent + leave
          if (total === 0) {
            return <div style={{ color: '#6b7280' }}>No attendance recorded for today.</div>
          }
          const chartData = {
            labels: ['Present', 'Absent', 'Leave'],
            datasets: [
              {
                data: [present, absent, leave],
                backgroundColor: ['#16a34a', '#dc2626', '#f97316'],
                borderColor: '#ffffff',
                borderWidth: 2
              }
            ]
          }
          const options = {
            cutout: '72%',
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: (context) => `${context.label}: ${context.parsed}`
                }
              }
            }
          }
          return (
            <>
              <div style={{ position: 'relative', width: 220, margin: '0 auto' }}>
                <Doughnut data={chartData} options={options} />
                <div
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: '52%',
                    maxWidth: 114,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: 'none',
                    textAlign: 'center'
                  }}
                >
                  <span style={{ fontSize: 10, color: '#6b7280', letterSpacing: '0.08em', lineHeight: 1.2 }}>Total Students Today</span>
                  <span style={{ fontSize: 20, fontWeight: 600, lineHeight: 1.2 }}>{total}</span>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 16, marginTop: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 12, height: 12, backgroundColor: '#16a34a', display: 'inline-block', borderRadius: 3 }}></span>
                  <span style={{ fontSize: 14 }}>Present – {present}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 12, height: 12, backgroundColor: '#dc2626', display: 'inline-block', borderRadius: 3 }}></span>
                  <span style={{ fontSize: 14 }}>Absent – {absent}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 12, height: 12, backgroundColor: '#f97316', display: 'inline-block', borderRadius: 3 }}></span>
                  <span style={{ fontSize: 14 }}>Leave – {leave}</span>
                </div>
              </div>
            </>
          )
        })()}
      </div>
    </div>
  )
}
