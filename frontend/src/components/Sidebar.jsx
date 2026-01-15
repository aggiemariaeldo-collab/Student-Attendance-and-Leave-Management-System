import { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import * as Icons from 'react-icons/fi'
import { useAuth } from '../context/AuthContext'

const Sidebar = () => {
    const { logout, user } = useAuth()
    const [menus, setMenus] = useState([])
    const [loading, setLoading] = useState(true)
    const [expandedMenus, setExpandedMenus] = useState({})
    const location = useLocation()

    // Icon mapping function
    const getIcon = (iconName) => {
        const Icon = Icons[iconName]
        return Icon || Icons.FiCircle
    }

    // Fetch menus based on user type
    useEffect(() => {
        const fetchMenus = async () => {
            try {
                const userType = user?.userType || 'admin'
                const response = await fetch(`http://127.0.0.1:5001/api/menus?user_type=${userType}`)
                if (response.ok) {
                    const data = await response.json()
                    setMenus(data)
                } else {
                    // If API fails, use empty menus array
                    setMenus([])
                }
                setLoading(false)
            } catch (error) {
                console.error('Error fetching menus:', error)
                // Use empty menus array on error
                setMenus([])
                setLoading(false)
            }
        }

        if (user) {
            fetchMenus()
        }
    }, [user])

    const toggleMenu = (menuId) => {
        setExpandedMenus(prev => ({
            ...prev,
            [menuId]: !prev[menuId]
        }))
    }

    const handleLogout = () => {
        if (window.confirm('Are you sure you want to logout?')) {
            logout()
        }
    }

    const handleMenuClick = (e, item) => {
        if (item.submenus && item.submenus.length > 0) {
            e.preventDefault()
            toggleMenu(item.id)
        }
    }

    const isActiveRoute = (route) => {
        return location.pathname === route
    }

    return (
        <aside 
            className="sidebar fixed left-0 top-0 flex flex-col z-40" 
            style={{ 
                backgroundColor: '#2563EB', 
                color: 'white',
                width: '256px',
                height: '100vh',
                paddingTop: '64px' // Account for header height
            }}
        >
            <nav 
                className="flex-1"
                style={{
                    paddingTop: '16px',
                    paddingBottom: '16px',
                    overflowY: 'auto',
                    overflowX: 'hidden',
                    maxHeight: 'calc(100vh - 64px - 80px)', // Account for header and logout button
                    scrollbarWidth: 'thin',
                    scrollbarColor: 'rgba(255, 255, 255, 0.3) transparent'
                }}
            >
                {loading ? (
                    <div className="px-6 py-3 text-sm text-white">Loading menus...</div>
                ) : (
                    menus.map((item) => {
                        const Icon = getIcon(item.icon)
                        const hasSubmenus = item.submenus && item.submenus.length > 0
                        const isExpanded = expandedMenus[item.id]
                        const isActive = isActiveRoute(item.route)

                        return (
                            <div key={item.id} style={{ marginBottom: '8px', paddingLeft: '8px', paddingRight: '8px' }}>
                                <Link
                                    to={item.route}
                                    onClick={(e) => handleMenuClick(e, item)}
                                    className="flex items-center justify-between no-underline transition-colors duration-200"
                                    style={{ 
                                        color: 'white',
                                        backgroundColor: isActive ? 'rgba(255, 255, 255, 0.15)' : 'transparent',
                                        padding: '12px 16px',
                                        borderRadius: '8px',
                                        marginLeft: '4px',
                                        marginRight: '4px'
                                    }}
                                    onMouseEnter={(e) => {
                                        if (!isActive) e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.1)'
                                    }}
                                    onMouseLeave={(e) => {
                                        if (!isActive) e.currentTarget.style.backgroundColor = 'transparent'
                                    }}
                                >
                                    <div className="flex items-center" style={{ gap: '12px' }}>
                                        <Icon 
                                            size={20} 
                                            style={{ 
                                                color: 'white',
                                                flexShrink: 0
                                            }} 
                                        />
                                        <span 
                                            className="font-medium"
                                            style={{ 
                                                color: 'white',
                                                fontSize: '14px'
                                            }}
                                        >
                                            {item.label}
                                        </span>
                                    </div>
                                    {hasSubmenus && (
                                        <Icons.FiChevronDown 
                                            size={16}
                                            style={{ 
                                                color: 'white',
                                                transition: 'transform 0.2s ease',
                                                transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                                                flexShrink: 0
                                            }}
                                        />
                                    )}
                                </Link>
                                {hasSubmenus && isExpanded && (
                                    <div style={{ paddingTop: '8px', paddingLeft: '8px' }}>
                                        {item.submenus.map((submenu) => {
                                            const SubIcon = getIcon(submenu.icon)
                                            const isSubActive = isActiveRoute(submenu.route)
                                            return (
                                                <Link
                                                    key={submenu.id}
                                                    to={submenu.route}
                                                    className="flex items-center no-underline transition-colors duration-200"
                                                    style={{ 
                                                        color: 'white',
                                                        backgroundColor: isSubActive ? 'rgba(255, 255, 255, 0.15)' : 'transparent',
                                                        padding: '10px 16px 10px 48px',
                                                        borderRadius: '8px',
                                                        marginTop: '4px',
                                                        marginLeft: '4px',
                                                        marginRight: '4px'
                                                    }}
                                                    onMouseEnter={(e) => {
                                                        if (!isSubActive) e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.1)'
                                                    }}
                                                    onMouseLeave={(e) => {
                                                        if (!isSubActive) e.currentTarget.style.backgroundColor = 'transparent'
                                                    }}
                                                >
                                                    <SubIcon 
                                                        size={18} 
                                                        style={{ 
                                                            color: 'white',
                                                            marginRight: '12px',
                                                            flexShrink: 0
                                                        }} 
                                                    />
                                                    <span 
                                                        style={{ 
                                                            color: 'white',
                                                            fontSize: '14px'
                                                        }}
                                                    >
                                                        {submenu.label}
                                                    </span>
                                                </Link>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>
                        )
                    })
                )}
            </nav>

            {/* Logout Button at Bottom */}
            <div 
                style={{
                    borderTop: '1px solid rgba(255, 255, 255, 0.1)',
                    padding: '12px 16px',
                    backgroundColor: '#2563EB'
                }}
            >
                <button
                    onClick={handleLogout}
                    className="flex items-center gap-2 transition-colors duration-200 w-full no-underline"
                    style={{
                        color: 'white',
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        padding: '12px 16px',
                        borderRadius: '8px',
                        fontSize: '14px',
                        fontWeight: 500,
                        justifyContent: 'flex-start',
                        marginLeft: '4px',
                        marginRight: '4px'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.1)'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                >
                    <Icons.FiLogOut size={20} style={{ color: 'white', flexShrink: 0 }} />
                    <span style={{ color: 'white', fontSize: '14px' }}>Logout</span>
                </button>
            </div>
        </aside>
    )
}

export default Sidebar
