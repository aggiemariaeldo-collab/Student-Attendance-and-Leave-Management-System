import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import './AdminPages.css'

export default function AdminReopenRequests() {
    const { user } = useAuth()
    const [requests, setRequests] = useState([])
    const [loading, setLoading] = useState(true)
    const [processingId, setProcessingId] = useState(null)

    const fetchRequests = async () => {
        setLoading(true)
        try {
            const res = await fetch('http://127.0.0.1:5001/api/attendance-reopen-requests')
            if (!res.ok) throw new Error('Failed to load requests')
            setRequests(await res.json())
        } catch (err) {
            console.error(err)
            setRequests([])
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => { fetchRequests() }, [])

    const process = async (id, action) => {
        setProcessingId(id)
        try {
            const res = await fetch(`http://127.0.0.1:5001/api/attendance-reopen-requests/${id}/process`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, admin_id: user?.userId })
            })
            if (!res.ok) {
                const err = await res.json().catch(()=>({error:'Failed'}))
                throw new Error(err.error || 'Failed')
            }
            await fetchRequests()
        } catch (err) {
            alert(err.message || 'Failed to process')
        } finally {
            setProcessingId(null)
        }
    }

    return (
        <div className="admin-page p-6">
            <h2 className="text-2xl font-bold mb-4">Attendance Reopen Requests</h2>
            {loading ? <div>Loading…</div> : (
                <div className="card">
                    <div className="table-list">
                        {requests.length === 0 ? <div className="p-4">No requests found</div> :
                            requests.map(r => (
                                <div key={r.id} className="table-row">
                                    <div className="col">
                                        <div className="font-medium">{r.teacher_id}</div>
                                        <div className="text-sm text-gray-600">{r.reason}</div>
                                    </div>
                                    <div className="col text-sm">{r.attendance_date} · {r.period || '-'}</div>
                                    <div className="col text-sm">{r.status}</div>
                                    <div className="col actions">
                                        <button disabled={processingId===r.id} className="btn-primary" onClick={()=>process(r.id,'approve')}>Approve</button>
                                        <button disabled={processingId===r.id} className="btn-secondary" onClick={()=>process(r.id,'reject')}>Reject</button>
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


