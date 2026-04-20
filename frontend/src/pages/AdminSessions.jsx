import { useEffect, useState } from 'react'
import './AdminPages.css'

export default function AdminSessions() {
    const [sessions, setSessions] = useState([])
    const [loading, setLoading] = useState(true)
    const [processing, setProcessing] = useState(null)

    const fetchSessions = async () => {
        setLoading(true)
        try {
            const res = await fetch('http://127.0.0.1:5001/api/attendance-sessions')
            if (!res.ok) throw new Error('Failed to load sessions')
            const data = await res.json()
            setSessions(Array.isArray(data) ? data : [])
        } catch (err) {
            console.error(err)
            setSessions([])
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => { fetchSessions() }, [])

    const doAction = async (id, action) => {
        setProcessing(id)
        try {
            const url = `http://127.0.0.1:5001/api/attendance-sessions/${id}/${action}`
            const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' } })
            if (!res.ok) throw new Error('Action failed')
            await fetchSessions()
        } catch (e) {
            alert(e.message || 'Failed')
        } finally {
            setProcessing(null)
        }
    }

    return (
        <div className="admin-page p-6">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-bold">Manage Attendance Sessions</h2>
                <div>
                    <button className="btn-primary" onClick={fetchSessions}>Refresh</button>
                </div>
            </div>

            {loading ? <div>Loading…</div> : (
                <div className="card">
                    <div className="table-list">
                        {sessions.length === 0 ? <div className="p-4">No sessions found</div> :
                            sessions.map(s => (
                                <div key={s.session_id} className="table-row">
                                    <div className="col">
                                        <div className="font-medium">{s.course_title || s.course_id || 'Course'}</div>
                                        <div className="text-sm text-gray-600">{s.batch_id ? `Batch ${s.batch_id}` : ''} {s.class_id ? `Class ${s.class_id}` : ''}</div>
                                    </div>
                                    <div className="col text-sm">{s.session_date || '-'}</div>
                                    <div className="col text-sm">{s.period || s.period_name || '-'}</div>
                                    <div className="col text-sm">{s.is_locked ? 'Locked' : 'Unlocked'}</div>
                                    <div className="col actions">
                                        {s.is_locked ? (
                                            <button disabled={processing===s.session_id} className="btn-primary" onClick={()=>doAction(s.session_id,'unlock')}>Unlock</button>
                                        ) : (
                                            <button disabled={processing===s.session_id} className="btn-danger" onClick={()=>doAction(s.session_id,'lock')}>Lock</button>
                                        )}
                                    </div>
                                </div>
                            ))
                        }
                    </div>
                </div>
            )}
        </div>
    )
}


