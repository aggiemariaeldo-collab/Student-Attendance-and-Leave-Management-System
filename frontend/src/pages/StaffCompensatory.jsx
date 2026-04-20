import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import './AdminPages.css'

export default function StaffCompensatory(){
    const { user } = useAuth()
    const navigate = useNavigate()
    const [allocations, setAllocations] = useState([])
    const [showModal, setShowModal] = useState(false)
    const [form, setForm] = useState({
        allocation_id: '',
        compensatory_date: '',
        start_time: '',
        end_time: '',
        period_name: '',
        reason: '',
        session_type: 'compensatory'
    })

    useEffect(()=> {
        // fetch allocations for this faculty
        fetch('/api/faculty-course-allocation')
            .then(r=>r.json())
            .then(d=>setAllocations(Array.isArray(d)?d:[]))
            .catch(e=>console.error(e))
    },[])

    const openModal = () => {
        setShowModal(true)
        setForm(f=>({...f, compensatory_date: new Date().toISOString().slice(0,10)}))
    }

    const submit = async () => {
        if(!form.allocation_id){ alert('Select course allocation'); return }
        try{
            const sel = allocations.find(a=>String(a.allocation_id)===String(form.allocation_id))
            const payload = {
                allocation_id: form.allocation_id,
                faculty_id: sel?.faculty_id || user?.facultyId,
                course_id: sel?.course_id,
                batch_id: sel?.batch_id,
                class_id: sel?.class_id || null,
                compensatory_date: form.compensatory_date,
                start_time: form.start_time,
                end_time: form.end_time,
                period_name: form.period_name,
                reason: form.reason,
                session_type: form.session_type
            }
            const res = await fetch('/api/compensatory/create',{
                method:'POST',
                headers:{'Content-Type':'application/json'},
                body: JSON.stringify(payload)
            })
            if(!res.ok) throw new Error('Failed')
            const data = await res.json()
            setShowModal(false)
            // if session created, navigate to mark attendance
            if(data.session_id){
                navigate('/attendance/mark', { state: { sessionId: data.session_id }})
            } else {
                alert('Compensatory class created')
            }
        }catch(e){
            alert(e.message || 'Failed to create')
        }
    }

    return (
        <div className="admin-page p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-bold">Compensatory Classes</h2>
                <button className="btn-primary" onClick={openModal}>Add Compensatory Class</button>
            </div>
            <div className="card p-4">
                <p>Uses your course allocations to create compensatory class sessions. After creating, click Mark Attendance to mark the attendance.</p>
            </div>

            {showModal && (
                <div className="modal-backdrop">
                    <div className="modal">
                        <h3>Add Compensatory Class</h3>
                        <label>Course / Allocation</label>
                        <select value={form.allocation_id} onChange={e=>setForm({...form, allocation_id:e.target.value})}>
                            <option value="">Select</option>
                            {allocations.map(a=>(
                                <option key={a.allocation_id} value={a.allocation_id}>{a.course_title} — {a.batch_name}</option>
                            ))}
                        </select>
                        <label>Date</label>
                        <input type="date" value={form.compensatory_date} onChange={e=>setForm({...form, compensatory_date:e.target.value})} />
                        <label>From Time</label>
                        <input type="time" value={form.start_time} onChange={e=>setForm({...form, start_time:e.target.value})} />
                        <label>To Time</label>
                        <input type="time" value={form.end_time} onChange={e=>setForm({...form, end_time:e.target.value})} />
                        <label>Period Name</label>
                        <input type="text" value={form.period_name} onChange={e=>setForm({...form, period_name:e.target.value})} />
                        <label>Reason</label>
                        <textarea value={form.reason} onChange={e=>setForm({...form, reason:e.target.value})} />
                        <div style={{display:'flex',gap:8,marginTop:12}}>
                            <button className="btn-primary" onClick={submit}>Create</button>
                            <button className="btn-secondary" onClick={()=>setShowModal(false)}>Cancel</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}


