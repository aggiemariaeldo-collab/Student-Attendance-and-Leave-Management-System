import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import './AdminPages.css'

export default function AdminCompensatory(){
    const { user } = useAuth()
    const navigate = useNavigate()
    const [items, setItems] = useState([])
    const [loading, setLoading] = useState(true)
    const [showModal, setShowModal] = useState(false)
    const [allocations, setAllocations] = useState([])
    const [classes, setClasses] = useState([])
    const [form, setForm] = useState({
        allocation_id: '',
        compensatory_date: '',
        batch_id: '',
        class_id: '',
        start_time: '',
        end_time: '',
        period_name: '',
        compensating_for: '',
        reason: '',
        session_type: 'compensatory'
    })

    const refreshCompensatoryList = async () => {
        setLoading(true)
        try {
            const res = await fetch('http://127.0.0.1:5001/api/compensatory/list')
            if (!res.ok) {
                console.error('Compensatory list fetch failed', res.status)
                setItems([])
                return
            }
            const text = await res.text()
            let d = []
            try {
                d = JSON.parse(text)
            } catch (err) {
                console.error('Failed to parse compensatory list JSON', err, text)
                setItems([])
                return
            }
            setItems(Array.isArray(d) ? d : [])
        } catch (e) {
            console.error(e)
            setItems([])
        } finally {
            setLoading(false)
        }
    }

    useEffect(()=>{ 
        try {
            if (typeof refreshCompensatoryList === 'function') {
                refreshCompensatoryList()
            } else {
                console.warn('refreshCompensatoryList not available')
            }
        } catch (err) {
            console.error('Error calling refreshCompensatoryList', err)
        }
        // load allocations for admin to create compensatory classes
        (async ()=>{
            try{
                const r = await fetch('http://127.0.0.1:5001/api/faculty-course-allocation')
                const ct = r.headers.get('content-type') || ''
                let d = []
                if (ct.includes('application/json')) {
                    d = await r.json()
                } else {
                    const txt = await r.text()
                    try { d = JSON.parse(txt) } catch(e) { d = [] }
                }
                setAllocations(Array.isArray(d)?d:[])
                // also fetch classes list
                try {
                    const rc = await fetch('http://127.0.0.1:5001/api/classes')
                    const cct = rc.headers.get('content-type') || ''
                    let cd = []
                    if (cct.includes('application/json')) cd = await rc.json()
                    else {
                        const t = await rc.text()
                        try { cd = JSON.parse(t) } catch(e){ cd = [] }
                    }
                    setClasses(Array.isArray(cd)?cd:[])
                } catch (errc) {
                    console.error('Failed to load classes', errc)
                }
            }catch(err){
                console.error('Failed to load allocations', err)
            }
        })()
    }, [])

    const formatDate = (d) => {
        if (!d) return ''
        try {
            // handle date-only strings like '2026-02-20' and ISO strings
            const dt = new Date(d)
            if (isNaN(dt)) return d
            return dt.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
        } catch (e) {
            return d
        }
    }

    const formatTime = (t) => {
        if (!t) return ''
        // accept formats like "09:15:00" or "09:15"
        const hhmm = (typeof t === 'string' && t.length >= 5) ? t.slice(0,5) : String(t)
        const [hhStr, mmStr] = hhmm.split(':')
        const hh = parseInt(hhStr, 10)
        const mm = parseInt(mmStr || '0', 10)
        if (Number.isNaN(hh) || Number.isNaN(mm)) return t
        const ampm = hh >= 12 ? 'PM' : 'AM'
        let hh12 = hh % 12
        if (hh12 === 0) hh12 = 12
        return `${String(hh12).padStart(2,'0')}:${String(mm).padStart(2,'0')} ${ampm}`
    }

    const openModal = () => {
        setShowModal(true)
        setForm(f=>({...f, compensatory_date: new Date().toISOString().slice(0,10), start_time: f.start_time || '09:00', end_time: f.end_time || '10:00'}))
    }

    const submit = async () => {
        if(!form.allocation_id){ alert('Select allocation'); return }
        if(!form.start_time || !form.end_time){ alert('Please provide From Time and To Time'); return }
        try{
            const sel = allocations.find(a=>String(a.allocation_id)===String(form.allocation_id))
            // ensure times include seconds
            const formatTime = (t) => {
                if (!t) return t
                return t.length === 5 ? `${t}:00` : t
            }
            const payload = {
                allocation_id: form.allocation_id,
                faculty_id: sel?.faculty_id || user?.facultyId,
                course_id: sel?.course_id,
                batch_id: form.batch_id || sel?.batch_id,
                class_id: form.class_id || sel?.class_id || null,
                compensatory_date: form.compensatory_date,
                start_time: formatTime(form.start_time),
                end_time: formatTime(form.end_time),
                period_name: form.period_name,
                compensating_for: form.compensating_for || undefined,
                reason: form.reason,
                session_type: form.session_type
            }
            const res = await fetch('http://127.0.0.1:5001/api/compensatory/create',{
                method:'POST',
                headers:{'Content-Type':'application/json'},
                body: JSON.stringify(payload)
            })
            const text = await res.text()
            let resp = {}
            try { resp = JSON.parse(text) } catch(e) { resp = { error: text } }
            if(!res.ok) {
                const msg = resp.error || resp.message || text || 'Failed to create'
                throw new Error(msg)
            }
            if (typeof refreshCompensatoryList === 'function') {
                await refreshCompensatoryList()
            }
            setShowModal(false)
            alert('Compensatory class created')
        }catch(e){
            alert(e.message || 'Failed to create')
        }
    }

    return (
        <div className="admin-page p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-bold">Compensatory Classes</h2>
                <div style={{display:'flex',gap:8, marginTop: '12px'}}>
                    <button className="btn-primary" onClick={openModal}>Add Compensatory Class</button>
                </div>
            </div>
            <div className="card">
                <div className="table-list">
                    {loading ? <div className="p-4">Loading…</div> : items.length===0 ? <div className="p-4">No records</div> : items.map(it=>(
                        <div className="table-row" key={it.compensatory_id}>
                            <div className="col">
                                <div className="font-medium">{it.faculty_name || it.faculty_id}</div>
                                <div className="text-sm text-gray-600">{it.course_title || it.course_id}</div>
                            </div>
                            <div className="col text-sm">{it.batch_name || it.batch_id}</div>
                            <div className="col text-sm">{formatDate(it.compensatory_date)}</div>
                            <div className="col text-sm">{formatTime(it.start_time)} - {formatTime(it.end_time)}</div>
                            <div className="col text-sm">{it.status}</div>
                            <div className="col actions">
                                <button
                                    className="btn-secondary"
                                    onClick={() => {
                                        try {
                                            const payload = {
                                                compensatory_id: it.compensatory_id,
                                                course_id: it.course_id,
                                                batch_id: it.batch_id,
                                                class_id: it.class_id,
                                                compensatory_date: it.compensatory_date,
                                                start_time: it.start_time,
                                                end_time: it.end_time
                                            }
                                            const enc = btoa(JSON.stringify(payload))
                                            navigate(`/compdetail?data=${encodeURIComponent(enc)}`)
                                        } catch (e) {
                                            console.error('Navigation failed', e)
                                        }
                                    }}
                                >
                                    View Attendance
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {showModal && (
                <div className="modal-backdrop">
                    <div className="modal">
                        <h3>Add Compensatory Class</h3>
                        <label>Course / Allocation</label>
            <select value={form.allocation_id} onChange={e=>{
                const val = e.target.value
                const sel = allocations.find(a=>String(a.allocation_id)===String(val))
                setForm({
                    ...form,
                    allocation_id: val,
                    batch_id: sel?.batch_id || '',
                    class_id: sel?.class_id || ''
                })
            }}>
                            <option value="">Select allocation</option>
                            {allocations.map(a=>(
                                <option key={a.allocation_id} value={a.allocation_id}>{a.course_title} — {a.batch_name} — {a.faculty_name || a.faculty_id}</option>
                            ))}
                        </select>
                        <label>Batch</label>
                        <select value={form.batch_id} onChange={e=>setForm({...form, batch_id: e.target.value})}>
                            <option value=''>Select batch</option>
                            {Array.from(new Map(allocations.map(a=>[a.batch_id, a.batch_name])).entries()).map(([id,name])=>(
                                <option key={id} value={id}>{name}</option>
                            ))}
                        </select>
                        <label>Class</label>
                        {(() => {
                            const selectedAlloc = allocations.find(a => String(a.allocation_id) === String(form.allocation_id))
                            const filtered = classes.filter(c=>!form.batch_id || String(c.batch_id) === String(form.batch_id))
                            // if selected allocation has a class_id that isn't in classes, include it
                            if (selectedAlloc && selectedAlloc.class_id && !filtered.some(c=>String(c.class_id)===String(selectedAlloc.class_id))) {
                                filtered.unshift({ class_id: selectedAlloc.class_id, class_name: selectedAlloc.class_name || `Class ${selectedAlloc.class_id}`, batch_id: selectedAlloc.batch_id })
                            }
                            return (
                                <select value={form.class_id} onChange={e=>setForm({...form, class_id: e.target.value})}>
                                    <option value=''>Select class</option>
                                    {filtered.map(c=>(
                                        <option key={c.class_id} value={c.class_id}>{c.class_name || `Class ${c.class_id}`}</option>
                                    ))}
                                </select>
                            )
                        })()}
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
                        <label>Session Type</label>
                        <select value={form.session_type} onChange={e=>setForm({...form, session_type:e.target.value})}>
                            <option value="compensatory">Compensatory</option>
                            <option value="substitute">Substitute</option>
                        </select>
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


