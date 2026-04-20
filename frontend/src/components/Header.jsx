import { FiUser, FiChevronDown } from 'react-icons/fi'
import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import './Header.css'

const Header = () => {
    const { user, updateUser } = useAuth()
    const [showDropdown, setShowDropdown] = useState(false)
    const [showProfileModal, setShowProfileModal] = useState(false)
    const [profileForm, setProfileForm] = useState({
        username: '',
        currentPassword: '',
        password: '',
        phone: '',
        email: ''
    })
    const [isSaving, setIsSaving] = useState(false)
    const dropdownRef = useRef(null)

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setShowDropdown(false)
                // do not auto-close modal here
            }
        }

        if (showDropdown) {
            document.addEventListener('mousedown', handleClickOutside)
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside)
        }
    }, [showDropdown])

    useEffect(() => {
        if (user) {
            setProfileForm({
                // show username from login table (text), never fall back to numeric userId
                username: user.userName || user.username || '',
                currentPassword: '',
                password: '',
                phone: user.phone || '',
                email: user.email || ''
            })
        }
    }, [user, showDropdown, showProfileModal])

    const handleProfileChange = (field, value) => {
        setProfileForm((prev) => ({ ...prev, [field]: value }))
    }

    const validateEmail = (email) => {
        const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        return re.test(String(email).toLowerCase())
    }

    const handleProfileSave = async (event) => {
        event && event.preventDefault && event.preventDefault()
        // Determine what is being changed
        const isPasswordChange = !!profileForm.password
        const originalPhone = user?.phone || ''
        const isPhoneChange = (profileForm.phone || '') !== originalPhone

        if (!isPasswordChange && !isPhoneChange) {
            alert('No changes to save.')
            return
        }

        // validations for password change
        if (isPasswordChange && !profileForm.currentPassword) {
            alert('Current Password is required to change password.')
            return
        }

        if (profileForm.phone && String(profileForm.phone).replace(/\D/g, '').length !== 10) {
            alert('Mobile must be 10 digits.')
            return
        }

        if (!user) return
        setIsSaving(true)
        try {
            const payload = {
                // use login_id to target the correct row in tbl_login
                login_id: user.login_id || user.loginId,
                user_type: user.userType,
                phone: profileForm.phone,
                current_password: profileForm.currentPassword
            }
            if (isPasswordChange) {
                payload.new_password = profileForm.password
            }

            const response = await fetch('http://127.0.0.1:5001/api/profile', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            })
            const result = await response.json()
            if (!response.ok) {
                throw new Error(result.error || 'Unable to update profile')
            }
            // update local user if returned
            if (result.user) {
                updateUser({
                    ...user,
                    // keep username and email from backend/login table (read-only)
                    userName: result.user.username || user.userName,
                    email: result.user.email || user.email,
                    phone: result.user.phone || profileForm.phone
                })
            }
            alert(isPasswordChange ? 'Password updated successfully.' : 'Profile updated successfully.')
            setShowProfileModal(false)
            setShowDropdown(false)
        } catch (error) {
            console.error('Profile update error:', error)
            alert(error.message || 'Failed to update profile.')
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <header 
            className="fixed top-0 left-0 w-full z-50 shadow-sm" 
            style={{ 
                backgroundColor: '#1c3d7a', 
                color: '#000',
                height: '64px',
                borderBottom: '1px solid rgba(255, 255, 255, 0.1)'
            }}
        >
            <div 
                className="h-full flex items-center justify-between" 
                style={{ 
                    paddingLeft: '24px', // Start from left edge of top bar
                    paddingRight: '24px'
                }}
            >
                {/* Logo/Title - Left Aligned */}
                <div className="flex items-center" style={{ flex: '0 0 auto' }}>
                    <h1 
                        className="font-semibold" 
                        style={{ 
                            color: 'white',
                            fontSize: '18px',
                            fontWeight: 600,
                            letterSpacing: '-0.025em',
                            textAlign: 'left',
                            margin: 0,
                            whiteSpace: 'nowrap'
                        }}
                    >
                        Attendance Management System
                    </h1>
                </div>

                {/* User Info with Dropdown - Right Aligned */}
                <div className="relative flex items-center" ref={dropdownRef} style={{ flex: '0 0 auto' }}>
                    <div 
                        className="flex items-center gap-3 cursor-pointer"
                        onClick={() => {
                            setShowProfileModal(true)
                        }}
                        style={{
                            padding: '8px 12px',
                            borderRadius: '8px',
                            transition: 'background-color 0.2s ease'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.1)'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                        <div 
                            className="flex items-center justify-center rounded-full overflow-hidden"
                            style={{
                                width: '36px',
                                height: '36px',
                                backgroundColor: 'rgba(255, 255, 255, 0.2)',
                                border: '2px solid rgba(255, 255, 255, 0.3)'
                            }}
                        >
                            <FiUser size={20} style={{ color: 'white' }} />
                        </div>
                        <span 
                            className="font-medium"
                            style={{ 
                                color: 'white',
                                fontSize: '14px'
                            }}
                        >
                            {(user?.userType || '').toLowerCase() === 'admin'
                                ? (user?.userName || user?.username || 'Admin User')
                                : (user?.name || user?.userId || 'User')}
                        </span>
                        <FiChevronDown 
                            size={16} 
                            style={{ 
                                color: 'white',
                                transition: 'transform 0.2s ease',
                                transform: showDropdown ? 'rotate(180deg)' : 'rotate(0deg)'
                            }} 
                        />
                    </div>

                    {showProfileModal && (
                        <div className="profile-modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowProfileModal(false)}>
                            <div className="profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title">
                                <button className="profile-modal-close" onClick={() => setShowProfileModal(false)} aria-label="Close">×</button>
                                <h2 id="profile-modal-title">Edit Profile</h2>
                                <form onSubmit={handleProfileSave} className="profile-modal-form">
                                    <div className="form-row">
                                        <label style={{ display: 'block', fontSize: '15px', fontWeight: '700', color: '#111827', marginBottom: '10px' }}>Current Password</label>
                                        <input type="password" value={profileForm.currentPassword} onChange={(e) => handleProfileChange('currentPassword', e.target.value)} required />
                                    </div>
                                    <div className="form-row">
                                        <label style={{ display: 'block', fontSize: '15px', fontWeight: '700', color: '#111827', marginBottom: '10px' }}>New Password</label>
                                        <input type="password" value={profileForm.password} onChange={(e) => handleProfileChange('password', e.target.value)} placeholder="Leave empty to keep existing password" />
                                    </div>
                                    <div className="form-row">
                                        <label style={{ display: 'block', fontSize: '15px', fontWeight: '700', color: '#111827', marginBottom: '10px' }}>Phone Number</label>
                                        <input type="tel" value={profileForm.phone} onChange={(e) => handleProfileChange('phone', e.target.value)} placeholder="10 digits" />
                                    </div>
                                    <div className="form-row">
                                        <label style={{ display: 'block', fontSize: '15px', fontWeight: '700', color: '#111827', marginBottom: '10px' }}>Email Address</label>
                                        <input
                                            type="email"
                                            value={profileForm.email}
                                            readOnly
                                            style={{ backgroundColor: '#f9fafb', cursor: 'not-allowed' }}
                                        />
                                    </div>
                                    <div className="form-actions">
                                        <button type="button" className="btn-cancel" onClick={() => setShowProfileModal(false)}>Cancel</button>
                                        <button type="submit" className="btn-save" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save Changes'}</button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </header>
    )
}

export default Header
