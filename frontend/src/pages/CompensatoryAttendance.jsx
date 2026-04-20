import React, { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import './AdminPages.css'

export default function CompensatoryAttendance(){
    const { id } = useParams()
    const navigate = useNavigate()
    const { user } = useAuth()
    const [comp, setComp] = useState(null)
    const [students, setStudents] = useState([])
    const [attendanceMap, setAttendanceMap] = useState({})
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        let mounted = true
        const load = async () => {
            setLoading(true)
            try{
                const [rc, rs] = await Promise.all([
                    fetch(`http://127.0.0.1:5001/api/compensatory/${id}`),
                    fetch(`http://127.0.0.1:5001/api/compensatory/${id}/students`)
                ])
                if (!rc.ok) throw new Error('Failed to load compensatory')
                const compData = await rc.json()
                const studentData = rs.ok ? await rs.json() : []
                if(!mounted) return
                setComp(compData)
                setStudents(Array.isArray(studentData)?studentData:[])

                // try to fetch existing session
                const rsession = await fetch(`http://127.0.0.1:5001/api/compensatory/${id}/session`)
                if (rsession.ok){
                    const sdata = await rsession.json()
                    if (sdata && sdata.session_id){
                        const rar = await fetch(`http://127.0.0.1:5001/api/attendance-records?session_id=${sdata.session_id}`)
                        if (rar.ok){
                            const recs = await rar.json()
                            const map = {}
                            recs.forEach(r => { map[r.student_id] = r.attendance_status })
                            setAttendanceMap(map)
                        }
                    }
                }
            }catch(e){
                console.error(e)
            }finally{
                if(mounted) setLoading(false)
            }
        }
        load()
        return ()=> mounted=false
    }, [id])

    const setStatus = (studentId, status) => {
        setAttendanceMap(prev => ({...prev, [studentId]: status}))
    }

    const handleSubmit = async () => {
        if(!comp) return
        const records = students.map(s => ({ student_id: s.student_id, status: attendanceMap[s.student_id] || 'A' }))
        try{
            const res = await fetch(`http://127.0.0.1:5001/api/compensatory/${id}/attendance`, {
                method: 'POST',
                headers: {'Content-Type':'application/json'},
                body: JSON.stringify({ attendance_records: records, marked_by: user?.user_id })
            })
            const txt = await res.text()
            let json = {}
            try{ json = JSON.parse(txt) }catch(e){ json = { error: txt } }
            if(!res.ok) throw new Error(json.error || 'Failed to save')
            alert('Attendance saved')
            navigate('/admin/compensatory')
        }catch(e){
            alert(e.message || 'Failed to save')
        }
    }

    return (
        <div className="admin-page p-6">
            <div className="mx-auto max-w-4xl">
                <h2 className="text-2xl font-bold mb-4">Compensatory Attendance</h2>
                {loading ? <div>Loading…</div> : !comp ? <div>Not found</div> : (
                    <div className="card p-4">
                        <div className="mb-4">
                            <div><strong>Course:</strong> {comp.course_id}</div>
                            <div><strong>Date:</strong> {comp.compensatory_date}</div>
                            <div><strong>Time:</strong> {comp.start_time} - {comp.end_time}</div>
                        </div>
                        <div className="students-list">
                            {students.map(s => {
                                const status = attendanceMap[s.student_id] || 'A'
                                return (
                                    <div key={s.student_id} className="table-row">
                                        <div className="col">
                                            <div className="font-medium">{s.student_name}</div>
                                            <div className="text-sm text-gray-600">{s.enrollment_number}</div>
                                        </div>
                                        <div className="col actions">
                                            <button className={`btn-secondary ${status==='P'?'active':''}`} onClick={()=>setStatus(s.student_id,'P')}>P</button>
                                            <button className={`btn-danger ${status==='A'?'active':''}`} onClick={()=>setStatus(s.student_id,'A')}>A</button>
                                            <button className={`btn-primary ${status==='L'?'active':''}`} onClick={()=>setStatus(s.student_id,'L')}>L</button>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                        <div style={{marginTop:12}}>
                            <button className="btn-primary" onClick={handleSubmit}>Submit Attendance</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}


