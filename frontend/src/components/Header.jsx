import { FiUser, FiChevronDown } from 'react-icons/fi'
import { useState, useEffect, useRef } from 'react'

const Header = ({ userName = 'Admin User' }) => {
    const [showDropdown, setShowDropdown] = useState(false)
    const dropdownRef = useRef(null)

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setShowDropdown(false)
            }
        }

        if (showDropdown) {
            document.addEventListener('mousedown', handleClickOutside)
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside)
        }
    }, [showDropdown])

    return (
        <header 
            className="fixed top-0 left-0 w-full z-50 shadow-sm" 
            style={{ 
                backgroundColor: '#2563EB', 
                color: 'white',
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
                        onClick={() => setShowDropdown(!showDropdown)}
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
                            {userName}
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

                    {/* Dropdown Menu */}
                    {showDropdown && (
                        <div
                            className="absolute right-0 mt-2 rounded-lg shadow-lg"
                            style={{
                                backgroundColor: 'white',
                                minWidth: '180px',
                                border: '1px solid #e5e7eb',
                                top: '100%',
                                zIndex: 1000
                            }}
                        >
                            <div
                                className="px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 cursor-pointer"
                                style={{ borderBottom: '1px solid #e5e7eb' }}
                            >
                                Profile
                            </div>
                            <div
                                className="px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 cursor-pointer"
                            >
                                Settings
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </header>
    )
}

export default Header
