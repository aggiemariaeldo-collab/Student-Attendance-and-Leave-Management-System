import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { FiMail, FiLock, FiEye, FiEyeOff } from 'react-icons/fi'

const Login = () => {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [error, setError] = useState('')
    const { login } = useAuth()
    const navigate = useNavigate()

    const handleSubmit = (e) => {
        e.preventDefault()
        setError('')

        if (!email || !password) {
            setError('Please enter both username and password')
            return
        }

        // Use email as username for login (maintaining compatibility with existing auth)
        // Allow both "admin" as username or email
        const username = email.toLowerCase().trim()
        const result = login(username, password, 'admin')

        if (result.success) {
            navigate('/attendance')
        } else {
            setError(result.message)
        }
    }

    return (
        <div
            className="min-h-screen flex items-center justify-center"
            style={{
                backgroundImage: `url('https://images.unsplash.com/photo-1541339907198-e08756dedf3f?ixlib=rb-4.0.3&auto=format&fit=crop&w=2000&q=80')`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
                position: 'relative'
            }}
        >
            {/* Blurred Background Overlay */}
            <div
                style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundColor: 'rgba(0, 0, 0, 0.1)',
                    backdropFilter: 'blur(8px)',
                    WebkitBackdropFilter: 'blur(8px)'
                }}
            />

            {/* Login Panel */}
            <div
                className="bg-white rounded-lg shadow-2xl relative z-10"
                style={{
                    width: '100%',
                    maxWidth: '440px',
                    padding: '48px 40px',
                    borderRadius: '16px',
                    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
                    backgroundColor: '#ffffff',
                    position: 'relative',
                    zIndex: 10
                }}
            >
                {/* Graduation Cap Icon */}
                <div className="text-center mb-6">
                    <div
                        className="mx-auto rounded-full flex items-center justify-center"
                        style={{
                            width: '64px',
                            height: '64px',
                            backgroundColor: '#2563EB',
                            marginBottom: '24px'
                        }}
                    >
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
                    <h1
                        style={{
                            fontSize: '24px',
                            fontWeight: 600,
                            color: '#1e293b',
                            marginBottom: '0',
                            letterSpacing: '-0.025em'
                        }}
                    >
                        Welcome Back
                    </h1>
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

                    {/* Forgot Password Link */}
                    <div className="mb-6 text-right">
                        <a
                            href="#"
                            onClick={(e) => {
                                e.preventDefault()
                                alert('Forgot password functionality will be implemented')
                            }}
                            style={{
                                fontSize: '14px',
                                color: '#2563eb',
                                textDecoration: 'none',
                                fontWeight: 500
                            }}
                            onMouseEnter={(e) => (e.target.style.textDecoration = 'underline')}
                            onMouseLeave={(e) => (e.target.style.textDecoration = 'none')}
                        >
                            Forgot password?
                        </a>
                    </div>

                    {/* Login Button */}
                    <button
                        type="submit"
                        style={{
                            width: '100%',
                            padding: '12px 16px',
                            backgroundColor: '#2563EB',
                            color: '#FFFFFF',
                            borderRadius: '8px',
                            fontSize: '15px',
                            fontWeight: 600,
                            border: 'none',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                            marginBottom: '12px',
                            boxSizing: 'border-box'
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                    >
                        Login
                    </button>

                    {/* Sign Up Button */}
                    <button
                        type="button"
                        onClick={() => {
                            alert('Sign up functionality will be implemented')
                        }}
                        style={{
                            width: '100%',
                            padding: '12px 16px',
                            backgroundColor: '#FFFFFF',
                            color: '#374151',
                            borderRadius: '8px',
                            fontSize: '15px',
                            fontWeight: 600,
                            border: '1px solid #e5e7eb',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                            boxSizing: 'border-box'
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = '#f9fafb'
                            e.currentTarget.style.borderColor = '#d1d5db'
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = '#FFFFFF'
                            e.currentTarget.style.borderColor = '#e5e7eb'
                        }}
                    >
                        Sign Up
                    </button>
                </form>

                {/* Demo Credentials Info */}
                <div
                    className="mt-6 text-center"
                    style={{
                        fontSize: '12px',
                        color: '#6b7280',
                        paddingTop: '16px',
                        borderTop: '1px solid #e5e7eb'
                    }}
                >
                    <p style={{ marginBottom: '4px' }}>Demo Credentials:</p>
                    <p>
                        <span style={{ fontWeight: 500 }}>admin / 123456</span>
                    </p>
                </div>
            </div>
        </div>
    )
}

export default Login
