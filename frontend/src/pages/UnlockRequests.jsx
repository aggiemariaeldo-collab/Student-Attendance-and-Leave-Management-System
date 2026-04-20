import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import './AdminPages.css'

const API_BASE = 'http://127.0.0.1:5001'

export default function UnlockRequests() {
  const { user } = useAuth()
  const userType = (user?.userType || '').toLowerCase()
  const isHod = userType === 'hod'
  const facultyId = user?.facultyId || user?.faculty_id || user?.userId || null

  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [processingId, setProcessingId] = useState(null)
  const [statusFilter, setStatusFilter] = useState('unlock_requested')

  const fetchRequests = async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (statusFilter && statusFilter !== 'all') {
        params.set('status', statusFilter)
      }
      if (isHod && facultyId) {
        params.set('user_type', 'hod')
        params.set('faculty_id', facultyId)
      }
      const url = `${API_BASE}/api/attendance/unlock-requests` + (params.toString() ? `?${params.toString()}` : '')
      const res = await fetch(url)
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || `Failed to load requests (${res.status})`)
      }
      setRequests(await res.json())
    } catch (err) {
      console.error(err)
      setError(err.message || 'Failed to load requests')
      setRequests([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchRequests() }, [statusFilter, isHod, facultyId])

  const approve = async (id, r) => {
    if (!window.confirm('Are you sure you want to approve this unlock request? An email will be sent to the staff member. Click OK to confirm.')) return
    setProcessingId(id)
    setError(null)
    let json = {}
    try {
      const res = await fetch(`${API_BASE}/api/attendance/unlock-requests/${id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approver_id: facultyId || user?.userId,
          user_type: isHod ? 'hod' : 'admin'
        })
      })
      try {
        json = await res.json()
      } catch (_) {
        json = { error: 'Invalid response' }
      }
      if (!res.ok) throw new Error(json.error || 'Failed to approve')
    } catch (err) {
      await fetchRequests()
      alert(err.message || 'Failed to approve')
      return
    } finally {
      setProcessingId(null)
    }
    await fetchRequests()
    const msg = json?.email_sent && json?.email_to
      ? `Request approved successfully. Email has been sent to ${json.email_to}.`
      : json?.email_to
        ? `Request approved successfully. (Email could not be sent to ${json.email_to}${json.email_error ? `. Reason: ${json.email_error}` : ''})`
        : 'Request approved successfully.'
    alert(msg)
  }

  const reject = async (id, r) => {
    if (!window.confirm('Are you sure you want to reject this unlock request? The staff member will be notified by email. Click OK to confirm.')) return
    setProcessingId(id)
    setError(null)
    let json = {}
    try {
      const res = await fetch(`${API_BASE}/api/attendance/unlock-requests/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approver_id: facultyId || user?.userId,
          user_type: isHod ? 'hod' : 'admin'
        })
      })
      try {
        json = await res.json()
      } catch (_) {
        json = { error: 'Invalid response' }
      }
      if (!res.ok) throw new Error(json.error || 'Failed to reject')
    } catch (err) {
      await fetchRequests()
      alert(err.message || 'Failed to reject')
      return
    } finally {
      setProcessingId(null)
    }
    await fetchRequests()
    const msg = json?.email_sent && json?.email_to
      ? `Request rejected. Email has been sent to ${json.email_to}.`
      : json?.email_to
        ? `Request rejected. (Email could not be sent to ${json.email_to}${json.email_error ? `. Reason: ${json.email_error}` : ''})`
        : 'Request rejected.'
    alert(msg)
  }

  return (
    <div className="admin-page p-6">
      <h2 className="text-2xl font-bold mb-4">Attendance Unlock Requests</h2>
      <p className="text-gray-600 mb-4">
        Staff can request unlock for attendance older than 10 days. Approve or reject requests below.
      </p>
      <div style={{ marginTop: 24, marginBottom: 24 }}>
        <label className="mr-2">Status:</label>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border rounded px-2 py-1"
        >
          <option value="unlock_requested">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="all">All</option>
        </select>
      </div>
      {error ? (
        <div className="rounded border border-red-200 bg-red-50 px-4 py-3 text-red-700 mb-4">
          {error}
          {API_BASE.includes('127.0.0.1') && (
            <div className="text-sm mt-2">Ensure the backend is running (e.g. on port 5001).</div>
          )}
        </div>
      ) : null}
      {loading ? (
        <div>Loading…</div>
      ) : (
        <div className="card">
          <div className="table-list">
            {requests.length === 0 ? (
              <div className="p-4 text-gray-600">
                <p className="font-medium">No requests found</p>
                <p className="text-sm mt-2">
                  Unlock requests are created when staff try to mark attendance for a date older than 10 days
                  (from <strong>Mark Attendance</strong> → select a period → choose a date &gt; 10 days ago → click <strong>Request Unlock</strong>).
                  Switch to <strong>All</strong> to see approved/rejected requests.
                </p>
              </div>
            ) : (
              requests.map((r) => (
                <div key={r.id} className="table-row">
                  <div className="col">
                    <div className="font-medium">{r.requested_by_name || `Staff #${r.requested_by}`}</div>
                    <div className="text-sm text-gray-600">{r.course_title || r.course_code || '-'} · {r.period_name || 'Period'}</div>
                    <div className="text-sm text-gray-500">Batch: {r.batch_name || r.batch_id} · Class: {r.class_name || r.class_id}</div>
                    {r.reason && <div className="text-xs text-gray-500 mt-1">Reason: {r.reason}</div>}
                  </div>
                  <div className="col text-sm">{r.session_date}</div>
                  <div className="col text-sm">
                    <span className={
                      r.status === 'unlock_requested' ? 'text-amber-600' :
                      r.status === 'approved' ? 'text-green-600' : 'text-red-600'
                    }>
                      {r.status}
                    </span>
                  </div>
                  {r.status === 'unlock_requested' && (
                    <div className="col actions">
                      <button
                        disabled={processingId === r.id}
                        className="btn-primary"
                        onClick={() => approve(r.id, r)}
                      >
                        Approve
                      </button>
                      <button
                        disabled={processingId === r.id}
                        className="btn-secondary"
                        onClick={() => reject(r.id, r)}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
