import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FiMail } from 'react-icons/fi'
import './ForgotPassword.css'

const API_BASE = 'http://127.0.0.1:5001'

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const ForgotPassword = () => {
    const [email, setEmail] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)
    const navigate = useNavigate()

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError('')

        if (!email || !email.trim()) {
            setError('Email is required')
            return
        }
        const trimmed = email.trim().toLowerCase()
        if (!emailRegex.test(trimmed)) {
            setError('Please enter a valid email format')
            return
        }

        setLoading(true)
        try {
            const res = await fetch(`${API_BASE}/api/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: trimmed })
            })
            const data = await res.json()

            if (res.ok && data.status === 'success' && data.user_id != null && data.user_type) {
                navigate(`/reset-password?user_id=${data.user_id}&user_type=${data.user_type}`)
                return
            }
            if (!res.ok || data.status === 'error') {
                setError(data.message || 'Email not registered')
                return
            }
            setError(data.message || 'Something went wrong')
        } catch (err) {
            setError(err.message || 'Network error. Please try again.')
        } finally {
            setLoading(false)
        }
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
                    <h1 className="forgot-title">Forgot Password</h1>
                    <p className="forgot-sub">Enter your registered email to continue to reset password.</p>
                </div>

                {error && (
                    <div className="forgot-message forgot-error">{error}</div>
                )}

                <form onSubmit={handleSubmit} className="forgot-form">
                    <div className="forgot-field">
                        <label htmlFor="email">Email ID</label>
                        <div className="input-wrapper">
                            <FiMail size={18} className="input-icon" />
                            <input
                                id="email"
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="Enter your email"
                                disabled={loading}
                                autoComplete="email"
                            />
                        </div>
                    </div>

                    <button type="submit" className="forgot-submit" disabled={loading}>
                        {loading ? 'Verifying...' : 'Submit'}
                    </button>

                    <div className="forgot-back">
                        <Link to="/login">Back to Login</Link>
                    </div>
                </form>
            </div>
        </div>
    )
}

export default ForgotPassword
