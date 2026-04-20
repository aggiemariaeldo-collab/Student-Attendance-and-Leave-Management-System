import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { FiLock } from 'react-icons/fi'
import './ForgotPassword.css'

const API_BASE = 'http://127.0.0.1:5001'

const ResetPassword = () => {
    const [searchParams] = useSearchParams()
    const userType = searchParams.get('user_type') || ''
    const userId = searchParams.get('user_id') || ''

    const [newPassword, setNewPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState(false)
    const [loading, setLoading] = useState(false)
    const navigate = useNavigate()

    const validParams = userId && userType

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError('')

        if (!newPassword || !newPassword.trim()) {
            setError('Password is required')
            return
        }
        if (newPassword.length < 4) {
            setError('Password must be at least 4 characters')
            return
        }
        if (newPassword !== confirmPassword) {
            setError('Confirm password must match')
            return
        }

        setLoading(true)
        try {
            const res = await fetch(`${API_BASE}/api/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    user_id: userId,
                    user_type: userType,
                    new_password: newPassword.trim()
                })
            })
            const data = await res.json()

            if (res.ok && (data.status === 'success' || data.message)) {
                setSuccess(true)
                setTimeout(() => navigate('/login'), 2000)
            } else {
                setError(data.message || data.error || 'Failed to reset password')
            }
        } catch (err) {
            setError(err.message || 'Network error. Please try again.')
        } finally {
            setLoading(false)
        }
    }

    if (!validParams) {
        return (
            <div className="forgot-root">
                <div className="forgot-card">
                    <div className="forgot-header">
                        <h1 className="forgot-title">Invalid or missing parameters</h1>
                        <p className="forgot-sub">Please go to Forgot Password and enter your email to continue.</p>
                    </div>
                    <div className="forgot-back" style={{ marginTop: 24 }}>
                        <Link to="/forgot-password">Go to Forgot Password</Link>
                    </div>
                    <div className="forgot-back" style={{ marginTop: 12 }}>
                        <Link to="/login">Back to Login</Link>
                    </div>
                </div>
            </div>
        )
    }

    if (success) {
        return (
            <div className="forgot-root">
                <div className="forgot-card">
                    <div className="forgot-message forgot-success">
                        Password updated successfully. Redirecting to login...
                    </div>
                    <div className="forgot-back" style={{ marginTop: 16 }}>
                        <Link to="/login">Go to Login</Link>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="forgot-root">
            <div className="forgot-card">
                <div
                    className="card-top-back"
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate('/login')}
                    onKeyDown={(e) => { if (e.key === 'Enter') navigate('/login') }}
                >
                    ← Back
                </div>
                <div className="forgot-header">
                    <h1 className="forgot-title">Reset Password</h1>
                    <p className="forgot-sub">Enter your new password below.</p>
                </div>

                {error && (
                    <div className="forgot-message forgot-error">{error}</div>
                )}

                <form onSubmit={handleSubmit} className="forgot-form">
                    <div className="forgot-field">
                        <label htmlFor="newPassword">New Password</label>
                        <div className="input-wrapper">
                            <FiLock size={18} className="input-icon" />
                            <input
                                id="newPassword"
                                type={showPassword ? 'text' : 'password'}
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="Enter new password"
                                disabled={loading}
                                autoComplete="new-password"
                            />
                        </div>
                    </div>

                    <div className="forgot-field">
                        <label htmlFor="confirmPassword">Confirm Password</label>
                        <div className="input-wrapper">
                            <FiLock size={18} className="input-icon" />
                            <input
                                id="confirmPassword"
                                type={showPassword ? 'text' : 'password'}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="Confirm new password"
                                disabled={loading}
                                autoComplete="new-password"
                            />
                        </div>
                    </div>

                    <div className="forgot-field">
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 400 }}>
                            <input
                                type="checkbox"
                                checked={showPassword}
                                onChange={(e) => setShowPassword(e.target.checked)}
                            />
                            Show password
                        </label>
                    </div>

                    <button type="submit" className="forgot-submit" disabled={loading}>
                        {loading ? 'Saving...' : 'Save'}
                    </button>

                    <div className="forgot-back" style={{ marginTop: 20 }}>
                        <Link to="/login">Back to Login</Link>
                    </div>
                </form>
            </div>
        </div>
    )
}

export default ResetPassword
