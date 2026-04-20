import { createContext, useContext, useState, useEffect } from 'react'

const AuthContext = createContext()

export const useAuth = () => {
    const context = useContext(AuthContext)
    if (!context) {
        throw new Error('useAuth must be used within AuthProvider')
    }
    return context
}

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null)
    const [isAuthenticated, setIsAuthenticated] = useState(false)
    const [authChecked, setAuthChecked] = useState(false)

    // Load authentication state from localStorage on mount
    useEffect(() => {
        const savedUser = localStorage.getItem('user')
        if (savedUser) {
            const parsed = JSON.parse(savedUser)
            // Derive a clean, textual username; avoid using plain numeric IDs like "1"
            const nonNumericUsername =
                parsed.username && !/^\d+$/.test(String(parsed.username))
                    ? parsed.username
                    : ''
            const baseName = parsed.userName || parsed.name || nonNumericUsername || ''

            const normalised = {
                ...parsed,
                userName: baseName,
                username: baseName
            }

            setUser(normalised)
            setIsAuthenticated(true)
            // persist normalised structure
            localStorage.setItem('user', JSON.stringify(normalised))
        }
        setAuthChecked(true)
    }, [])

    const login = async (username, password) => {
        if (!username || !password) {
            return { success: false, message: 'Username and password are required' }
        }

        try {
            const response = await fetch('http://127.0.0.1:5001/api/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ username, password })
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                return { success: false, message: data.message || 'Invalid credentials' }
            }

            const userPayload = data.user || {}
            const rawType = (userPayload.userType || '').toString().toLowerCase()
            // Treat any login that has a studentId as a student, regardless of userType string.
            const inferredType = userPayload.studentId ? 'student' : rawType
            const normalisedType = ['admin', 'student', 'staff', 'faculty', 'hod'].includes(inferredType)
                ? inferredType
                : 'staff'
            const userData = {
                // identifiers from login table
                login_id: userPayload.login_id,
                // strictly use login table username; DO NOT fall back to numeric userId / typed value
                username: userPayload.userName || '',
                userName: userPayload.userName || '',
                userType: normalisedType,
                // logical user id (student_id / faculty_id etc.)
                userId: userPayload.userId || null,
                // display name (prefer student/faculty name if available)
                name: userPayload.studentName || userPayload.facultyName || userPayload.userName || username,
                studentId: userPayload.studentId || null,
                enrollmentNumber: userPayload.enrollmentNumber || null,
                batchId: userPayload.batchId || null,
                programId: userPayload.programId || null,
                studentName: userPayload.studentName || null,
                currentSemester: userPayload.currentSemester || null,
                facultyId: userPayload.facultyId || null,
                facultyName: userPayload.facultyName || null,
                facultyDepartment: userPayload.facultyDepartment || null,
                facultyDesignation: userPayload.facultyDesignation || null,
                phone: userPayload.phone || null,
                email: userPayload.email || null
            }
            setUser(userData)
            setIsAuthenticated(true)
            localStorage.setItem('user', JSON.stringify(userData))
            setAuthChecked(true)
            return { success: true, userType: normalisedType }
        } catch (error) {
            console.error('Login error:', error)
            return { success: false, message: 'Unable to reach authentication server' }
        }
    }

    const logout = () => {
        setUser(null)
        setIsAuthenticated(false)
        localStorage.removeItem('user')
        setAuthChecked(true)
    }

    const updateUser = (updates) => {
        setUser((prev) => {
            const merged = { ...(prev || {}), ...updates }
            localStorage.setItem('user', JSON.stringify(merged))
            return merged
        })
    }

    const value = {
        user,
        isAuthenticated,
        authChecked,
        login,
        logout,
        updateUser
    }

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
