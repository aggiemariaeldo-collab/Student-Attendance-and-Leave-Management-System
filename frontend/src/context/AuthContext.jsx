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

    // Load authentication state from localStorage on mount
    useEffect(() => {
        const savedUser = localStorage.getItem('user')
        if (savedUser) {
            const userData = JSON.parse(savedUser)
            setUser(userData)
            setIsAuthenticated(true)
        }
    }, [])

    const login = (username, password, userType) => {
        // Hardcoded credentials for now
        // Use admin / 123456 as agreed demo credentials
        if (username === 'admin' && password === '123456' && userType === 'admin') {
            const userData = {
                username: username,
                userType: userType,
                name: 'Admin User'
            }
            setUser(userData)
            setIsAuthenticated(true)
            localStorage.setItem('user', JSON.stringify(userData))
            return { success: true }
        }

        // For teacher and student, will be implemented later with database
        if (userType === 'teacher' || userType === 'student') {
            return { success: false, message: 'Database authentication not yet implemented for ' + userType }
        }

        return { success: false, message: 'Invalid credentials' }
    }

    const logout = () => {
        setUser(null)
        setIsAuthenticated(false)
        localStorage.removeItem('user')
    }

    const value = {
        user,
        isAuthenticated,
        login,
        logout
    }

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
