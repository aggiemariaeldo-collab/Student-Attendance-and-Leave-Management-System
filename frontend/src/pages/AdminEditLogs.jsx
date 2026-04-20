import { useEffect, useState } from 'react'
import './AdminPages.css'

export default function AdminEditLogs(){
    const [logs, setLogs] = useState([])
    const [loading, setLoading] = useState(true)

    const fetchLogs = async () => {
        setLoading(true)
        try{
            const res = await fetch('http://127.0.0.1:5001/api/attendance-edit-logs')
            if(!res.ok) throw new Error('Failed')
            setLogs(await res.json())
        }catch(e){
            console.error(e)
            setLogs([])
        }finally{
            setLoading(false)
        }
    }

    useEffect(()=>{ fetchLogs() }, [])

    return (
        <div className="admin-page p-6">
            <h2 className="text-2xl font-bold mb-4">Attendance Edit Logs</h2>
            {loading ? <div>Loading…</div> : (
                <div className="card">
                    <div className="table-list">
                        {logs.length===0 ? <div className="p-4">No logs found</div> :
                            logs.map(l => (
                                <div key={l.id} className="table-row">
                                    <div className="col">
                                        <div className="font-medium">{l.student_id} — {l.course_id}</div>
                                        <div className="text-sm text-gray-600">{l.edit_reason || ''}</div>
                                    </div>
                                    <div className="col text-sm">{l.old_status} → {l.new_status}</div>
                                    <div className="col text-sm">{l.edited_by}</div>
                                    <div className="col text-sm">{l.edited_at}</div>
                                </div>
                            ))
                        }
                    </div>
                </div>
            )}
        </div>
    )
}


