import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { FiMail, FiLock, FiEye, FiEyeOff } from 'react-icons/fi'
import './Login.css'

const Login = () => {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [error, setError] = useState('')
    const { login, user } = useAuth()
    const navigate = useNavigate()

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError('')

        if (!email || !password) {
            setError('Please enter both username and password')
            return
        }

        // Use email as username for login (maintaining compatibility with existing auth)
        // Allow both "admin" as username or email
        const username = email.toLowerCase().trim()
        const result = await login(username, password)

        if (result.success) {
            const utype = (result.userType || '').toLowerCase()

            if (utype === 'admin') {
                navigate('/admin/dashboard')
            } else if (utype === 'student') {
                // student default landing page
                navigate('/student/dashboard')
            } else if (utype === 'hod') {
                // HOD dashboard
                navigate('/hod/dashboard')
            } else {
                // staff / faculty / batch coordinator and other teaching roles
                navigate('/staff/dashboard')
            }
        } else {
            setError(result.message)
        }
    }

    return (
        <div className="login-root">
        <div className="login-card">
            <div
                className="card-top-back"
                role="button"
                tabIndex={0}
                onClick={() => navigate('/')}
                onKeyDown={(e) => { if (e.key === 'Enter') navigate('/') }}
            >
                ← Back
            </div>
                <div className="login-header">
                    <div className="login-logo">
                        <svg
                            width="32"
                            height="32"
                            viewBox="0 0 24 24"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                        >
                            <path
                                d="M5 13.18V17.18L12 21L19 17.18V13.18L12 17L5 13.18ZM12 3L1 9L12 15L21 10.09V17H23V9L12 3Z"
                                fill="white"
                            />
                        </svg>
                    </div>
                    <h1 className="login-welcome">Student Attendance and Leave Management System</h1>
                </div>

                {/* Error Message */}
                {error && (
                    <div
                        className="mb-4 p-3 rounded-md"
                        style={{
                            backgroundColor: '#fee2e2',
                            border: '1px solid #fca5a5',
                            color: '#991b1b',
                            fontSize: '14px'
                        }}
                    >
                        {error}
                    </div>
                )}

                {/* Login Form */}
                <form onSubmit={handleSubmit} style={{ width: '100%', backgroundColor: '#ffffff' }}>
                    {/* Username Input */}
                    <div className="mb-4" style={{ width: '100%', backgroundColor: '#ffffff' }}>
                        <div className="relative" style={{ backgroundColor: '#ffffff' }}>
                            <div
                                className="absolute"
                                style={{
                                    left: '14px',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    color: '#9ca3af',
                                    pointerEvents: 'none',
                                    zIndex: 1
                                }}
                            >
                                <FiMail size={18} />
                            </div>
                            <input
                                type="text"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="Username"
                                style={{
                                    width: '100%',
                                    padding: '12px 14px 12px 44px',
                                    border: '1px solid #e5e7eb',
                                    borderRadius: '8px',
                                    fontSize: '15px',
                                    outline: 'none',
                                    transition: 'all 0.2s ease',
                                    backgroundColor: '#ffffff',
                                    boxSizing: 'border-box'
                                }}
                                onFocus={(e) => {
                                    e.target.style.borderColor = '#2563eb'
                                    e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.1)'
                                }}
                                onBlur={(e) => {
                                    e.target.style.borderColor = '#e5e7eb'
                                    e.target.style.boxShadow = 'none'
                                }}
                            />
                        </div>
                    </div>

                    {/* Password Input */}
                    <div className="mb-4" style={{ width: '100%', backgroundColor: '#ffffff' }}>
                        <div className="relative" style={{ backgroundColor: '#ffffff' }}>
                            <div
                                className="absolute"
                                style={{
                                    left: '14px',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    color: '#9ca3af',
                                    pointerEvents: 'none',
                                    zIndex: 1
                                }}
                            >
                                <FiLock size={18} />
                            </div>
                            <input
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Password"
                                style={{
                                    width: '100%',
                                    padding: '12px 44px 12px 44px',
                                    border: '1px solid #e5e7eb',
                                    borderRadius: '8px',
                                    fontSize: '15px',
                                    outline: 'none',
                                    transition: 'all 0.2s ease',
                                    backgroundColor: '#ffffff',
                                    boxSizing: 'border-box'
                                }}
                                onFocus={(e) => {
                                    e.target.style.borderColor = '#2563eb'
                                    e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.1)'
                                }}
                                onBlur={(e) => {
                                    e.target.style.borderColor = '#e5e7eb'
                                    e.target.style.boxShadow = 'none'
                                }}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                style={{
                                    position: 'absolute',
                                    right: '14px',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    background: 'transparent',
                                    border: 'none',
                                    cursor: 'pointer',
                                    color: '#9ca3af',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}
                            >
                                {showPassword ? <FiEyeOff size={18} /> : <FiEye size={18} />}
                            </button>
                        </div>
                    </div>

                    {/* Login Button */}
                    <button
                        type="submit"
                        className="login-button"
                    >
                        Login
                    </button>

                    {/* Forgot Password Link */}
                    <div className="mt-3 mb-2 text-center">
                        <Link to="/forgot-password" className="forgot-link">
                            Forgot Password?
                        </Link>
                    </div>

                    {/* bottom back button removed per request */}
                </form>

                {/* end form */}
            </div>
        </div>
    )
}

export default Login
