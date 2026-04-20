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

    // Auto-expand menus that contain the active submenu route
    useEffect(() => {
        menus.forEach((item) => {
            if (item.submenus && item.submenus.length > 0) {
                const isSubActive = item.submenus.some(sub => location.pathname === sub.route)
                if (isSubActive) {
                    setExpandedMenus(prev => ({ ...prev, [item.id]: true }))
                }
            }
        })
        if (location.pathname.startsWith('/hod/reports/')) {
            setExpandedMenus(prev => ({ ...prev, 13: true }))
        }
        if (location.pathname === '/hod/attendance-shortage') {
            setExpandedMenus(prev => ({ ...prev, hod_attendance_management: true }))
        }
    }, [location.pathname, menus])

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

    // Precompute menu nodes to avoid heavy inline logic inside JSX
    // 1) Filter duplicate/flat Attendance menu for staff (we keep the Attendance dropdown we added above)
    // 2) For admin users, remove specific admin-only submenu items (Reopen Requests, Edit Logs, Manage Sessions)
    // 3) For HOD, inject HOD-specific reports into "Report and Analytics" menu
    const processedMenus = menus
        .map((item) => {
            const copy = { ...item, submenus: Array.isArray(item.submenus) ? [...item.submenus] : [] }

            const userType = (user?.userType || '').toLowerCase()

            // Always show the timetable menu as "Timetable"
            if (copy.route === '/timetable') {
                copy.label = 'Timetable'
            }

            // For staff and HOD, provide a "My Periods" menu that points to the staff timetable view
            if ((userType === 'staff' || userType === 'hod') && copy.route === '/attendance') {
                copy.label = 'My Periods'
                copy.route = '/my-periods'
            }

            // For admin/staff/HOD, rename "Co-curricular Leave" to "Co-curricular Attendance"
            if (userType !== 'student' && copy.label && copy.label.toLowerCase().includes('co-curricular') && copy.label.toLowerCase().includes('leave')) {
                copy.label = copy.label.replace(/leave/gi, 'Attendance')
            }
            // Also rename co-curricular leave labels inside submenus for non-students
            if (userType !== 'student' && Array.isArray(copy.submenus)) {
                copy.submenus = copy.submenus.map(sub => {
                    if (sub.label && sub.label.toLowerCase().includes('co-curricular') && sub.label.toLowerCase().includes('leave')) {
                        return { ...sub, label: sub.label.replace(/leave/gi, 'Attendance') }
                    }
                    return sub
                })
            }

            // For student users, add a "Leave History" submenu under the Leave menu
            if (userType === 'student' && copy.route === '/leave') {
                copy.submenus = [
                    ...(copy.submenus || []),
                    {
                        id: 'student_leave_history',
                        name: 'student_leave_history',
                        label: 'Leave History',
                        icon: 'FiClock',
                        route: '/student/leave-history',
                        order: 5
                    }
                ]
            }

            if (Array.isArray(copy.submenus) && userType === 'admin') {
                const blocked = new Set(['Reopen Requests', 'Edit Logs', 'Manage Sessions'])
                copy.submenus = copy.submenus.filter((s) => !blocked.has(String(s.label)))
            }
            if (userType === 'hod' && copy.label && String(copy.label).toLowerCase().includes('report') && String(copy.label).toLowerCase().includes('analytics')) {
                copy.submenus = [
                    ...copy.submenus,
                    { id: 'hod_sem_att', name: 'hod_semester_att', label: 'Semester Wise Attendance Report', icon: 'FiCheckSquare', route: '/hod/reports/semester-attendance', order: 10 },
                    { id: 'hod_sem_abs', name: 'hod_semester_abs', label: 'Semester Wise Absent Report', icon: 'FiAlertCircle', route: '/hod/reports/semester-absent', order: 11 },
                    { id: 'hod_dept_short', name: 'hod_department_shortage', label: 'Department Attendance Shortage Summary', icon: 'FiAlertTriangle', route: '/hod/reports/department-shortage-summary', order: 12 }
                ]
            }
            if (userType === 'admin' && copy.label && String(copy.label).toLowerCase().includes('report') && String(copy.label).toLowerCase().includes('analytics')) {
                copy.submenus = [
                    ...copy.submenus,
                    { id: 'admin_sem_att', name: 'admin_semester_att', label: 'Semester Wise Attendance Report', icon: 'FiCheckSquare', route: '/admin/reports/semester-attendance', order: 10 },
                    { id: 'admin_sem_abs', name: 'admin_semester_abs', label: 'Semester Wise Absent Report', icon: 'FiAlertCircle', route: '/admin/reports/semester-wise-absent', order: 11 },
                    { id: 'admin_dept_cmp', name: 'admin_department_attendance_cmp', label: 'Department Attendance Comparison', icon: 'FiBarChart2', route: '/admin/reports/department-attendance-comparison', order: 12 }
                ]
            }
            return copy
        })
    const filteredMenus = processedMenus.filter((item) => {
        const userType = (user?.userType || '').toLowerCase()
        const isStaffUser = userType === 'staff'
        const isAdminUser = userType === 'admin'
        const isStudentUser = userType === 'student'

        // Globally remove specific menus regardless of user type
        const blockedLabels = new Set(['reopen requests', 'edit logs', 'manage sessions'])
        if (item && item.label && blockedLabels.has(String(item.label).toLowerCase())) {
            return false
        }
        // Also strip these labels from any submenus for all roles (including HOD)
        if (Array.isArray(item.submenus) && item.submenus.length > 0) {
            item.submenus = item.submenus.filter(
                (s) => !blockedLabels.has(String(s.label).toLowerCase())
            )
        }

        if (isStaffUser && item && item.label && String(item.label).toLowerCase() === 'attendance' && (!item.submenus || item.submenus.length === 0)) {
            return false
        }

        // For HOD, hide backend-provided Attendance Management menu to avoid duplication
        if ((userType === 'hod' || userType === 'admin') && item && item.label && String(item.label).toLowerCase().includes('attendance') && String(item.label).toLowerCase().includes('management')) {
            return false
        }

        // Hide Attendance Report top-level menu for admin and student users (if present in backend-provided menus)
        if ((isAdminUser || isStudentUser) && item && item.label && String(item.label).toLowerCase() === 'attendance report') {
            return false
        }
        // Also hide any submenu labeled 'Attendance Report' for admin or student
        if ((isAdminUser || isStudentUser) && Array.isArray(item.submenus)) {
            item.submenus = item.submenus.filter(s => String(s.label).toLowerCase() !== 'attendance report')
        }
        return true
    })
    const menuNodes = filteredMenus.map((item) => {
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

    return (
        <aside
            className="sidebar fixed left-0 top-0 flex flex-col z-40"
            style={{
                backgroundColor: '#1c3d7a',
                color: '#000',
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
                    <div>
                        {/* Ensure Dashboard appears first for admin */}
                        {(user?.userType === 'admin') && (
                            <div key="dashboard" style={{ marginBottom: '8px', paddingLeft: '8px', paddingRight: '8px' }}>
                                <Link
                                    to="/admin/dashboard"
                                    className="flex items-center justify-between no-underline transition-colors duration-200"
                                    style={{
                                        color: 'white',
                                        padding: '12px 16px',
                                        borderRadius: '8px',
                                        marginLeft: '4px',
                                        marginRight: '4px',
                                        backgroundColor: location.pathname === '/admin/dashboard' ? 'rgba(255,255,255,0.15)' : 'transparent'
                                    }}
                                >
                                    <div className="flex items-center" style={{ gap: '12px' }}>
                                        <Icons.FiGrid size={20} style={{ color: 'white', flexShrink: 0 }} />
                                        <span className="font-medium" style={{ color: 'white', fontSize: '14px' }}>Dashboard</span>
                                    </div>
                                </Link>
                            </div>
                        )}
                        {/* Student Dashboard + Subject-wise Attendance menu for students */}
                        {(user?.userType === 'student') && (
                            <>
                                <div key="student-dashboard" style={{ marginBottom: '8px', paddingLeft: '8px', paddingRight: '8px' }}>
                                    <Link
                                        to="/student/dashboard"
                                        className="flex items-center justify-between no-underline transition-colors duration-200"
                                        style={{
                                            color: 'white',
                                            padding: '12px 16px',
                                            borderRadius: '8px',
                                            marginLeft: '4px',
                                            marginRight: '4px',
                                            backgroundColor: location.pathname === '/student/dashboard' ? 'rgba(255,255,255,0.15)' : 'transparent'
                                        }}
                                    >
                                        <div className="flex items-center" style={{ gap: '12px' }}>
                                            <Icons.FiBarChart2 size={20} style={{ color: 'white', flexShrink: 0 }} />
                                            <span className="font-medium" style={{ color: 'white', fontSize: '14px' }}>Student Dashboard</span>
                                        </div>
                                    </Link>
                                </div>
                                <div key="student-subject-attendance" style={{ marginBottom: '8px', paddingLeft: '8px', paddingRight: '8px' }}>
                                    <Link
                                        to="/student/subject-attendance"
                                        className="flex items-center justify-between no-underline transition-colors duration-200"
                                        style={{
                                            color: 'white',
                                            padding: '12px 16px',
                                            borderRadius: '8px',
                                            marginLeft: '4px',
                                            marginRight: '4px',
                                            backgroundColor: location.pathname === '/student/subject-attendance' ? 'rgba(255,255,255,0.15)' : 'transparent'
                                        }}
                                    >
                                        <div className="flex items-center" style={{ gap: '12px' }}>
                                            <Icons.FiBookOpen size={20} style={{ color: 'white', flexShrink: 0 }} />
                                            <span className="font-medium" style={{ color: 'white', fontSize: '14px' }}>Subject-wise Attendance</span>
                                        </div>
                                    </Link>
                                </div>
                                <div key="student-absent-report" style={{ marginBottom: '8px', paddingLeft: '8px', paddingRight: '8px' }}>
                                    <Link
                                        to="/student/absent-report"
                                        className="flex items-center justify-between no-underline transition-colors duration-200"
                                        style={{
                                            color: 'white',
                                            padding: '12px 16px',
                                            borderRadius: '8px',
                                            marginLeft: '4px',
                                            marginRight: '4px',
                                            backgroundColor: location.pathname === '/student/absent-report' ? 'rgba(255,255,255,0.15)' : 'transparent'
                                        }}
                                    >
                                        <div className="flex items-center" style={{ gap: '12px' }}>
                                            <Icons.FiAlertCircle size={20} style={{ color: 'white', flexShrink: 0 }} />
                                            <span className="font-medium" style={{ color: 'white', fontSize: '14px' }}>Absent Report</span>
                                        </div>
                                    </Link>
                                </div>
                            </>
                        )}
                        {(user?.userType === 'staff') && (
                            <>
                                <div key="staff-dashboard" style={{ marginBottom: '8px', paddingLeft: '8px', paddingRight: '8px' }}>
                                    <Link
                                        to="/staff/dashboard"
                                        className="flex items-center justify-between no-underline transition-colors duration-200"
                                        style={{
                                            color: 'white',
                                            padding: '12px 16px',
                                            borderRadius: '8px',
                                            marginLeft: '4px',
                                            marginRight: '4px',
                                            backgroundColor: location.pathname === '/staff/dashboard' ? 'rgba(255,255,255,0.15)' : 'transparent'
                                        }}
                                    >
                                        <div className="flex items-center" style={{ gap: '12px' }}>
                                            <Icons.FiBarChart2 size={20} style={{ color: 'white', flexShrink: 0 }} />
                                            <span className="font-medium" style={{ color: 'white', fontSize: '14px' }}>Staff Dashboard</span>
                                        </div>
                                    </Link>
                                </div>
                                {/* Staff Reports dropdown */}
                                <div style={{ marginBottom: '8px', paddingLeft: '8px', paddingRight: '8px' }}>
                                    <a
                                        href="#"
                                        onClick={(e) => { e.preventDefault(); toggleMenu('staff_reports') }}
                                        className="flex items-center justify-between no-underline transition-colors duration-200"
                                        style={{
                                            color: 'white',
                                            padding: '12px 16px',
                                            borderRadius: '8px',
                                            marginLeft: '4px',
                                            marginRight: '4px',
                                            backgroundColor: expandedMenus['staff_reports'] ? 'rgba(255,255,255,0.06)' : 'transparent'
                                        }}
                                    >
                                        <div className="flex items-center" style={{ gap: '12px' }}>
                                            <Icons.FiBarChart2 size={18} style={{ color: 'white' }} />
                                            <span className="font-medium" style={{ color: 'white', fontSize: '14px' }}>Reports</span>
                                        </div>
                                        <Icons.FiChevronDown
                                            size={16}
                                            style={{
                                                color: 'white',
                                                transition: 'transform 0.2s ease',
                                                transform: expandedMenus['staff_reports'] ? 'rotate(180deg)' : 'rotate(0deg)',
                                                flexShrink: 0
                                            }}
                                        />
                                    </a>
                                    {expandedMenus['staff_reports'] && (
                                        <div style={{ paddingTop: '8px', paddingLeft: '8px' }}>
                                            <Link
                                                to="/staff/reports/semester-attendance"
                                                className="flex items-center no-underline transition-colors duration-200"
                                                style={{
                                                    color: 'white',
                                                    backgroundColor: location.pathname === '/staff/reports/semester-attendance' ? 'rgba(255,255,255,0.12)' : 'transparent',
                                                    padding: '10px 16px 10px 48px',
                                                    borderRadius: '8px',
                                                    marginTop: '4px',
                                                    marginLeft: '4px',
                                                    marginRight: '4px'
                                                }}
                                                onMouseEnter={(e) => { if (location.pathname !== '/staff/reports/semester-attendance') e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)' }}
                                                onMouseLeave={(e) => { if (location.pathname !== '/staff/reports/semester-attendance') e.currentTarget.style.backgroundColor = 'transparent' }}
                                            >
                                                <Icons.FiCheckSquare size={16} style={{ color: 'white', marginRight: 12 }} />
                                                <span style={{ color: 'white', fontSize: '14px' }}>Semester Wise Attendance Report</span>
                                            </Link>
                                            <Link
                                                to="/staff/reports/semester-absent"
                                                className="flex items-center no-underline transition-colors duration-200"
                                                style={{
                                                    color: 'white',
                                                    backgroundColor: location.pathname === '/staff/reports/semester-absent' ? 'rgba(255,255,255,0.12)' : 'transparent',
                                                    padding: '10px 16px 10px 48px',
                                                    borderRadius: '8px',
                                                    marginTop: '4px',
                                                    marginLeft: '4px',
                                                    marginRight: '4px'
                                                }}
                                                onMouseEnter={(e) => { if (location.pathname !== '/staff/reports/semester-absent') e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)' }}
                                                onMouseLeave={(e) => { if (location.pathname !== '/staff/reports/semester-absent') e.currentTarget.style.backgroundColor = 'transparent' }}
                                            >
                                                <Icons.FiAlertCircle size={16} style={{ color: 'white', marginRight: 12 }} />
                                                <span style={{ color: 'white', fontSize: '14px' }}>Semester Wise Absent Report</span>
                                            </Link>
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                        {/* HOD / Admin Dashboard */}
                        {(user?.userType === 'hod') && (
                            <div key="hod-dashboard" style={{ marginBottom: '8px', paddingLeft: '8px', paddingRight: '8px' }}>
                                <Link
                                    to="/hod/dashboard"
                                    className="flex items-center justify-between no-underline transition-colors duration-200"
                                    style={{
                                        color: 'white',
                                        padding: '12px 16px',
                                        borderRadius: '8px',
                                        marginLeft: '4px',
                                        marginRight: '4px',
                                        backgroundColor: location.pathname === '/hod/dashboard' ? 'rgba(255,255,255,0.15)' : 'transparent'
                                    }}
                                >
                                    <div className="flex items-center" style={{ gap: '12px' }}>
                                        <Icons.FiBarChart2 size={20} style={{ color: 'white', flexShrink: 0 }} />
                                        <span className="font-medium" style={{ color: 'white', fontSize: '14px' }}>Dashboard</span>
                                    </div>
                                </Link>
                            </div>
                        )}
                        {/* HOD / Admin Attendance dropdown */}
                        {(user?.userType === 'hod' || user?.userType === 'admin') && (
                            <div style={{ marginBottom: '8px', paddingLeft: '8px', paddingRight: '8px' }}>
                                <a
                                    href="#"
                                    onClick={(e) => { e.preventDefault(); toggleMenu('hod_attendance_management') }}
                                    className="flex items-center justify-between no-underline transition-colors duration-200"
                                    style={{
                                        color: 'white',
                                        padding: '12px 16px',
                                        borderRadius: '8px',
                                        marginLeft: '4px',
                                        marginRight: '4px',
                                        backgroundColor: expandedMenus['hod_attendance_management'] ? 'rgba(255,255,255,0.06)' : 'transparent'
                                    }}
                                >
                                    <div className="flex items-center" style={{ gap: '12px' }}>
                                        <Icons.FiCheckSquare size={18} style={{ color: 'white' }} />
                                        <span className="font-medium" style={{ color: 'white', fontSize: '14px' }}>Attendance</span>
                                    </div>
                                    <Icons.FiChevronDown
                                        size={16}
                                        style={{
                                            color: 'white',
                                            transition: 'transform 0.2s ease',
                                            transform: expandedMenus['hod_attendance_management'] ? 'rotate(180deg)' : 'rotate(0deg)',
                                            flexShrink: 0
                                        }}
                                    />
                                </a>
                                {expandedMenus['hod_attendance_management'] && (
                                    <div style={{ paddingTop: '8px', paddingLeft: '8px' }}>
                                        {/* Day Subject Attendance */}
                                        <Link
                                            to="/attendance/day-subject-attendance"
                                            className="flex items-center no-underline transition-colors duration-200"
                                            style={{
                                                color: 'white',
                                                backgroundColor: location.pathname === '/attendance/day-subject-attendance' ? 'rgba(255,255,255,0.12)' : 'transparent',
                                                padding: '10px 16px 10px 48px',
                                                borderRadius: '8px',
                                                marginTop: '4px',
                                                marginLeft: '4px',
                                                marginRight: '4px'
                                            }}
                                            onMouseEnter={(e) => { if (location.pathname !== '/attendance/day-subject-attendance') e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)' }}
                                            onMouseLeave={(e) => { if (location.pathname !== '/attendance/day-subject-attendance') e.currentTarget.style.backgroundColor = 'transparent' }}
                                        >
                                            <Icons.FiCalendar size={16} style={{ color: 'white', marginRight: 12 }} />
                                            <span style={{ color: 'white', fontSize: '14px' }}>Day Subject Attendance</span>
                                        </Link>
                                        {/* Subject Wise Attendance Monitoring */}
                                        <Link
                                            to="/attendance/subject-wise-attendance"
                                            className="flex items-center no-underline transition-colors duration-200"
                                            style={{
                                                color: 'white',
                                                backgroundColor: location.pathname === '/attendance/subject-wise-attendance' ? 'rgba(255,255,255,0.12)' : 'transparent',
                                                padding: '10px 16px 10px 48px',
                                                borderRadius: '8px',
                                                marginTop: '4px',
                                                marginLeft: '4px',
                                                marginRight: '4px'
                                            }}
                                            onMouseEnter={(e) => { if (location.pathname !== '/attendance/subject-wise-attendance') e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)' }}
                                            onMouseLeave={(e) => { if (location.pathname !== '/attendance/subject-wise-attendance') e.currentTarget.style.backgroundColor = 'transparent' }}
                                        >
                                            <Icons.FiBookOpen size={16} style={{ color: 'white', marginRight: 12 }} />
                                            <span style={{ color: 'white', fontSize: '14px' }}>Subject Wise Attendance</span>
                                        </Link>
                                        {/* Mark Attendance */}
                                        <Link
                                            to="/attendance"
                                            className="flex items-center no-underline transition-colors duration-200"
                                            style={{
                                                color: 'white',
                                                backgroundColor: location.pathname === '/attendance' ? 'rgba(255,255,255,0.12)' : 'transparent',
                                                padding: '10px 16px 10px 48px',
                                                borderRadius: '8px',
                                                marginTop: '4px',
                                                marginLeft: '4px',
                                                marginRight: '4px'
                                            }}
                                            onMouseEnter={(e) => { if (location.pathname !== '/attendance') e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)' }}
                                            onMouseLeave={(e) => { if (location.pathname !== '/attendance') e.currentTarget.style.backgroundColor = 'transparent' }}
                                        >
                                            <Icons.FiClock size={16} style={{ color: 'white', marginRight: 12 }} />
                                            <span style={{ color: 'white', fontSize: '14px' }}>Mark Attendance</span>
                                        </Link>
                                        {/* Attendance Shortage */}
                                        <Link
                                            to="/hod/attendance-shortage"
                                            className="flex items-center no-underline transition-colors duration-200"
                                            style={{
                                                color: 'white',
                                                backgroundColor: location.pathname === '/hod/attendance-shortage' ? 'rgba(255,255,255,0.12)' : 'transparent',
                                                padding: '10px 16px 10px 48px',
                                                borderRadius: '8px',
                                                marginTop: '4px',
                                                marginLeft: '4px',
                                                marginRight: '4px'
                                            }}
                                            onMouseEnter={(e) => { if (location.pathname !== '/hod/attendance-shortage') e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)' }}
                                            onMouseLeave={(e) => { if (location.pathname !== '/hod/attendance-shortage') e.currentTarget.style.backgroundColor = 'transparent' }}
                                        >
                                            <Icons.FiAlertTriangle size={16} style={{ color: 'white', marginRight: 12 }} />
                                            <span style={{ color: 'white', fontSize: '14px' }}>Attendance Shortage</span>
                                        </Link>
                                        {/* Semester Attendance Control (Admin only, but shown in same group) */}
                                        {user?.userType === 'admin' && (
                                            <Link
                                                to="/admin/attendance/semester-close"
                                                className="flex items-center no-underline transition-colors duration-200"
                                                style={{
                                                    color: 'white',
                                                    backgroundColor: location.pathname === '/admin/attendance/semester-close' ? 'rgba(255,255,255,0.12)' : 'transparent',
                                                    padding: '10px 16px 10px 48px',
                                                    borderRadius: '8px',
                                                    marginTop: '4px',
                                                    marginLeft: '4px',
                                                    marginRight: '4px'
                                                }}
                                                onMouseEnter={(e) => { if (location.pathname !== '/admin/attendance/semester-close') e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)' }}
                                                onMouseLeave={(e) => { if (location.pathname !== '/admin/attendance/semester-close') e.currentTarget.style.backgroundColor = 'transparent' }}
                                            >
                                                <Icons.FiLock size={16} style={{ color: 'white', marginRight: 12 }} />
                                                <span style={{ color: 'white', fontSize: '14px' }}>Semester Attendance Control</span>
                                            </Link>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                        {/* Compensatory Classes - main menu item (HOD / Admin) */}
                        {(user?.userType === 'hod' || user?.userType === 'admin') && (
                            <div style={{ marginBottom: '8px', paddingLeft: '8px', paddingRight: '8px' }}>
                                <Link
                                    to="/admin/compensatory"
                                    className="flex items-center no-underline transition-colors duration-200"
                                    style={{
                                        color: 'white',
                                        backgroundColor: location.pathname === '/admin/compensatory' ? 'rgba(255, 255, 255, 0.15)' : 'transparent',
                                        padding: '12px 16px',
                                        borderRadius: '8px',
                                        marginLeft: '4px',
                                        marginRight: '4px'
                                    }}
                                    onMouseEnter={(e) => { if (location.pathname !== '/admin/compensatory') e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.1)' }}
                                    onMouseLeave={(e) => { if (location.pathname !== '/admin/compensatory') e.currentTarget.style.backgroundColor = 'transparent' }}
                                >
                                    <Icons.FiRepeat size={18} style={{ color: 'white', marginRight: 12 }} />
                                    <span className="font-medium" style={{ color: 'white', fontSize: '14px' }}>Compensatory Classes</span>
                                </Link>
                            </div>
                        )}
                        {/* Unlock Requests - main menu item (HOD / Admin) */}
                        {(user?.userType === 'hod' || user?.userType === 'admin') && (
                            <div style={{ marginBottom: '8px', paddingLeft: '8px', paddingRight: '8px' }}>
                                <Link
                                    to="/attendance/unlock-requests"
                                    className="flex items-center no-underline transition-colors duration-200"
                                    style={{
                                        color: 'white',
                                        backgroundColor: location.pathname === '/attendance/unlock-requests' ? 'rgba(255, 255, 255, 0.15)' : 'transparent',
                                        padding: '12px 16px',
                                        borderRadius: '8px',
                                        marginLeft: '4px',
                                        marginRight: '4px'
                                    }}
                                    onMouseEnter={(e) => { if (location.pathname !== '/attendance/unlock-requests') e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.1)' }}
                                    onMouseLeave={(e) => { if (location.pathname !== '/attendance/unlock-requests') e.currentTarget.style.backgroundColor = 'transparent' }}
                                >
                                    <Icons.FiUnlock size={18} style={{ color: 'white', marginRight: 12 }} />
                                    <span className="font-medium" style={{ color: 'white', fontSize: '14px' }}>Unlock Requests</span>
                                </Link>
                            </div>
                        )}
                        {/* Attendance dropdown for Staff (same links as admin) */}
                        {(user?.userType === 'staff') && (
                            <div style={{ marginBottom: '8px', paddingLeft: '8px', paddingRight: '8px' }}>
                                <a
                                    href="#"
                                    onClick={(e) => { e.preventDefault(); toggleMenu('attendance_management_staff') }}
                                    className="flex items-center justify-between no-underline transition-colors duration-200"
                                    style={{
                                        color: 'white',
                                        padding: '12px 16px',
                                        borderRadius: '8px',
                                        marginLeft: '4px',
                                        marginRight: '4px',
                                        backgroundColor: expandedMenus['attendance_management_staff'] ? 'rgba(255,255,255,0.06)' : 'transparent'
                                    }}
                                >
                                    <div className="flex items-center" style={{ gap: '12px' }}>
                                        <Icons.FiCheckSquare size={18} style={{ color: 'white' }} />
                                        <span className="font-medium" style={{ color: 'white', fontSize: '14px' }}>Attendance</span>
                                    </div>
                                    <Icons.FiChevronDown
                                        size={16}
                                        style={{
                                            color: 'white',
                                            transition: 'transform 0.2s ease',
                                            transform: expandedMenus['attendance_management_staff'] ? 'rotate(180deg)' : 'rotate(0deg)',
                                            flexShrink: 0
                                        }}
                                    />
                                </a>
                                {expandedMenus['attendance_management_staff'] && (
                                    <div style={{ paddingTop: '8px', paddingLeft: '8px' }}>
                                        <Link
                                            to="/attendance"
                                            className="flex items-center no-underline transition-colors duration-200"
                                            style={{
                                                color: 'white',
                                                backgroundColor: location.pathname === '/attendance' ? 'rgba(255,255,255,0.12)' : 'transparent',
                                                padding: '10px 16px 10px 48px',
                                                borderRadius: '8px',
                                                marginTop: '4px',
                                                marginLeft: '4px',
                                                marginRight: '4px'
                                            }}
                                            onMouseEnter={(e) => { if (location.pathname !== '/attendance') e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)' }}
                                            onMouseLeave={(e) => { if (location.pathname !== '/attendance') e.currentTarget.style.backgroundColor = 'transparent' }}
                                        >
                                            <Icons.FiClock size={16} style={{ color: 'white', marginRight: 12 }} />
                                            <span style={{ color: 'white', fontSize: '14px' }}>Class Attendance</span>
                                        </Link>

                                        {/* Day Subject Attendance for batch coordinators/staff */}
                                        <Link
                                            to="/attendance/day-subject-attendance"
                                            className="flex items-center no-underline transition-colors duration-200"
                                            style={{
                                                color: 'white',
                                                backgroundColor: location.pathname === '/attendance/day-subject-attendance' ? 'rgba(255,255,255,0.12)' : 'transparent',
                                                padding: '10px 16px 10px 48px',
                                                borderRadius: '8px',
                                                marginTop: '4px',
                                                marginLeft: '4px',
                                                marginRight: '4px'
                                            }}
                                            onMouseEnter={(e) => { if (location.pathname !== '/attendance/day-subject-attendance') e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)' }}
                                            onMouseLeave={(e) => { if (location.pathname !== '/attendance/day-subject-attendance') e.currentTarget.style.backgroundColor = 'transparent' }}
                                        >
                                            <Icons.FiCalendar size={16} style={{ color: 'white', marginRight: 12 }} />
                                            <span style={{ color: 'white', fontSize: '14px' }}>Day Subject Attendance</span>
                                        </Link>

                                        <Link
                                            to="/staff/absent-report"
                                            className="flex items-center no-underline transition-colors duration-200"
                                            style={{
                                                color: 'white',
                                                backgroundColor: location.pathname === '/staff/absent-report' ? 'rgba(255,255,255,0.12)' : 'transparent',
                                                padding: '10px 16px 10px 48px',
                                                borderRadius: '8px',
                                                marginTop: '4px',
                                                marginLeft: '4px',
                                                marginRight: '4px'
                                            }}
                                            onMouseEnter={(e) => { if (location.pathname !== '/staff/absent-report') e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)' }}
                                            onMouseLeave={(e) => { if (location.pathname !== '/staff/absent-report') e.currentTarget.style.backgroundColor = 'transparent' }}
                                        >
                                            <Icons.FiAlertCircle size={16} style={{ color: 'white', marginRight: 12 }} />
                                            <span style={{ color: 'white', fontSize: '14px' }}>Absent Report</span>
                                        </Link>
                                        <Link
                                            to="/staff/reports/subject-wise-attendance"
                                            className="flex items-center no-underline transition-colors duration-200"
                                            style={{
                                                color: 'white',
                                                backgroundColor: location.pathname === '/staff/reports/subject-wise-attendance' ? 'rgba(255,255,255,0.12)' : 'transparent',
                                                padding: '10px 16px 10px 48px',
                                                borderRadius: '8px',
                                                marginTop: '4px',
                                                marginLeft: '4px',
                                                marginRight: '4px'
                                            }}
                                            onMouseEnter={(e) => { if (location.pathname !== '/staff/reports/subject-wise-attendance') e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.06)' }}
                                            onMouseLeave={(e) => { if (location.pathname !== '/staff/reports/subject-wise-attendance') e.currentTarget.style.backgroundColor = 'transparent' }}
                                        >
                                            <Icons.FiBookOpen size={16} style={{ color: 'white', marginRight: 12 }} />
                                            <span style={{ color: 'white', fontSize: '14px' }}>Subject Wise Attendance</span>
                                        </Link>

                                    </div>
                                )}
                            </div>
                        )}
                        {/* Reports section (kept minimal) */}
                        {menuNodes}
                    </div>
                )}
            </nav>

            {/* Logout Button at Bottom */}
            <div
                style={{
                    borderTop: '1px solid rgba(255, 255, 255, 0.1)',
                    padding: '12px 16px',
                    backgroundColor: '#1c3d7a'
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
