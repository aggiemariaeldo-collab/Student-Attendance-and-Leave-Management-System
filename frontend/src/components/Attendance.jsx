import { useState, useEffect } from 'react'
import { FiCheckSquare, FiChevronLeft, FiChevronRight, FiCheck, FiX, FiSearch } from 'react-icons/fi'

const PROG_API = 'http://127.0.0.1:5001/api/programs'
const SEM_API = 'http://127.0.0.1:5001/api/semesters'
const STUDENT_API = 'http://127.0.0.1:5001/api/students'

const Attendance = () => {
    const [programs, setPrograms] = useState([])
    const [semesters, setSemesters] = useState([])
    const [students, setStudents] = useState([])
    const [filteredStudents, setFilteredStudents] = useState([])
    const [selectedProgram, setSelectedProgram] = useState('')
    const [selectedSemester, setSelectedSemester] = useState('')
    const [currentDate, setCurrentDate] = useState(new Date())
    const [selectedStudents, setSelectedStudents] = useState(new Set())
    const [attendanceData, setAttendanceData] = useState({}) // { studentId: { day: 'P'|'A'|'L' } }

    useEffect(() => {
        fetchPrograms()
        fetchSemesters()
        fetchStudents()
    }, [])

    useEffect(() => {
        filterStudents()
    }, [selectedProgram, selectedSemester, students])

    const fetchPrograms = async () => {
        try {
            const response = await fetch(PROG_API)
            const result = await response.json()
            setPrograms(Array.isArray(result) ? result.filter(p => p.status === 'active') : [])
        } catch (error) {
            console.error('Error fetching programs:', error)
        }
    }

    const fetchSemesters = async () => {
        try {
            const response = await fetch(SEM_API)
            const result = await response.json()
            setSemesters(Array.isArray(result) ? result : [])
        } catch (error) {
            console.error('Error fetching semesters:', error)
        }
    }

    const fetchStudents = async () => {
        try {
            const response = await fetch(STUDENT_API)
            const result = await response.json()
            setStudents(Array.isArray(result) ? result : [])
        } catch (error) {
            console.error('Error fetching students:', error)
        }
    }

    const filterStudents = () => {
        let filtered = [...students]

        if (selectedProgram) {
            filtered = filtered.filter(s => s.program_id === Number(selectedProgram))
        }

        if (selectedSemester) {
            filtered = filtered.filter(s => s.current_semester === Number(selectedSemester))
        }

        setFilteredStudents(filtered)
        
        // Initialize attendance data for filtered students
        const initialData = {}
        filtered.forEach(student => {
            if (!attendanceData[student.student_id]) {
                initialData[student.student_id] = {}
            } else {
                initialData[student.student_id] = attendanceData[student.student_id]
            }
        })
        setAttendanceData(initialData)
    }

    const handleFilter = () => {
        filterStudents()
    }

    const getDaysInMonth = () => {
        const year = currentDate.getFullYear()
        const month = currentDate.getMonth()
        const daysInMonth = new Date(year, month + 1, 0).getDate()
        return Array.from({ length: daysInMonth }, (_, i) => i + 1)
    }

    const getMonthName = () => {
        return currentDate.toLocaleString('default', { month: 'long' })
    }

    const getYear = () => {
        return currentDate.getFullYear()
    }

    const navigateMonth = (direction) => {
        setCurrentDate(prev => {
            const newDate = new Date(prev)
            if (direction === 'prev') {
                newDate.setMonth(prev.getMonth() - 1)
            } else {
                newDate.setMonth(prev.getMonth() + 1)
            }
            return newDate
        })
    }

    const toggleStudentSelection = (studentId) => {
        setSelectedStudents(prev => {
            const newSet = new Set(prev)
            if (newSet.has(studentId)) {
                newSet.delete(studentId)
            } else {
                newSet.add(studentId)
            }
            return newSet
        })
    }

    const toggleAllStudents = () => {
        if (selectedStudents.size === filteredStudents.length) {
            setSelectedStudents(new Set())
        } else {
            setSelectedStudents(new Set(filteredStudents.map(s => s.student_id)))
        }
    }

    const toggleAttendance = (studentId, day) => {
        setAttendanceData(prev => {
            const studentData = prev[studentId] || {}
            const currentStatus = studentData[day]
            
            // Cycle: undefined -> 'P' -> 'A' -> undefined
            let newStatus
            if (!currentStatus) {
                newStatus = 'P'
            } else if (currentStatus === 'P') {
                newStatus = 'A'
            } else {
                newStatus = undefined
            }

            return {
                ...prev,
                [studentId]: {
                    ...studentData,
                    [day]: newStatus
                }
            }
        })
    }

    const getAttendanceStatus = (studentId, day) => {
        return attendanceData[studentId]?.[day]
    }

    const getInitials = (firstName, lastName) => {
        const first = firstName?.[0]?.toUpperCase() || ''
        const last = lastName?.[0]?.toUpperCase() || ''
        return first + last
    }

    const daysInMonth = getDaysInMonth()

    return (
        <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh', padding: '0' }}>
            {/* Page Title */}
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    <FiCheckSquare className="text-blue-600" size={24} />
                    Attendance
                </h1>
            </div>

            {/* Filters Bar */}
            <div
                className="bg-white rounded-lg shadow-sm mb-6"
                style={{
                    padding: '16px 20px',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px'
                }}
            >
                <div className="flex items-center gap-4 flex-wrap">
                    {/* Program Filter */}
                    <div className="flex items-center gap-2">
                        <label style={{ fontSize: '14px', fontWeight: 500, color: '#374151', whiteSpace: 'nowrap' }}>
                            Program:
                        </label>
                        <select
                            value={selectedProgram}
                            onChange={(e) => setSelectedProgram(e.target.value)}
                            style={{
                                padding: '8px 12px',
                                border: '1px solid #d1d5db',
                                borderRadius: '6px',
                                fontSize: '14px',
                                minWidth: '180px',
                                height: '38px',
                                backgroundColor: '#ffffff',
                                outline: 'none',
                                cursor: 'pointer'
                            }}
                        >
                            <option value="">Select Program</option>
                            {programs.map((prog) => (
                                <option key={prog.program_id} value={prog.program_id}>
                                    {prog.program_name}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Semester Filter */}
                    <div className="flex items-center gap-2">
                        <label style={{ fontSize: '14px', fontWeight: 500, color: '#374151', whiteSpace: 'nowrap' }}>
                            Semester:
                        </label>
                        <select
                            value={selectedSemester}
                            onChange={(e) => setSelectedSemester(e.target.value)}
                            style={{
                                padding: '8px 12px',
                                border: '1px solid #d1d5db',
                                borderRadius: '6px',
                                fontSize: '14px',
                                minWidth: '180px',
                                height: '38px',
                                backgroundColor: '#ffffff',
                                outline: 'none',
                                cursor: 'pointer'
                            }}
                        >
                            <option value="">Select Semester</option>
                            {semesters.map((sem) => (
                                <option key={sem.semester_id} value={sem.semester_id}>
                                    {sem.semester_name || `Semester ${sem.semester_number}`}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Date Navigation */}
                    <div className="flex items-center gap-2" style={{ marginLeft: 'auto' }}>
                        <button
                            type="button"
                            onClick={() => navigateMonth('prev')}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: '32px',
                                height: '32px',
                                borderRadius: '6px',
                                border: '1px solid #d1d5db',
                                backgroundColor: '#ffffff',
                                cursor: 'pointer',
                                transition: 'all 0.2s ease'
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f3f4f6')}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#ffffff')}
                        >
                            <FiChevronLeft size={18} color="#374151" />
                        </button>
                        <div style={{ fontSize: '16px', fontWeight: 600, color: '#111827', minWidth: '120px', textAlign: 'center' }}>
                            {getMonthName()} {getYear()}
                        </div>
                        <button
                            type="button"
                            onClick={() => navigateMonth('next')}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: '32px',
                                height: '32px',
                                borderRadius: '6px',
                                border: '1px solid #d1d5db',
                                backgroundColor: '#ffffff',
                                cursor: 'pointer',
                                transition: 'all 0.2s ease'
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f3f4f6')}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#ffffff')}
                        >
                            <FiChevronRight size={18} color="#374151" />
                        </button>
                    </div>

                    {/* Filter Button */}
                    <button
                        type="button"
                        onClick={handleFilter}
                        style={{
                            padding: '8px 20px',
                            backgroundColor: '#2563EB',
                            color: '#FFFFFF',
                            borderRadius: '6px',
                            fontSize: '14px',
                            fontWeight: 500,
                            height: '38px',
                            border: 'none',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                            whiteSpace: 'nowrap'
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                    >
                        Filter
                    </button>
                </div>
            </div>

            {/* Attendance Grid */}
            <div
                className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto"
                style={{ borderRadius: '8px' }}
            >
                <div style={{ minWidth: '800px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                            <tr style={{ backgroundColor: '#f9fafb', borderBottom: '2px solid #e5e7eb' }}>
                                <th
                                    style={{
                                        padding: '12px 16px',
                                        textAlign: 'left',
                                        fontSize: '12px',
                                        fontWeight: 600,
                                        color: '#6b7280',
                                        textTransform: 'uppercase',
                                        position: 'sticky',
                                        left: 0,
                                        backgroundColor: '#f9fafb',
                                        zIndex: 10
                                    }}
                                >
                                    <input
                                        type="checkbox"
                                        checked={selectedStudents.size === filteredStudents.length && filteredStudents.length > 0}
                                        onChange={toggleAllStudents}
                                        style={{ cursor: 'pointer' }}
                                    />
                                </th>
                                <th
                                    style={{
                                        padding: '12px 16px',
                                        textAlign: 'left',
                                        fontSize: '12px',
                                        fontWeight: 600,
                                        color: '#6b7280',
                                        textTransform: 'uppercase',
                                        position: 'sticky',
                                        left: '50px',
                                        backgroundColor: '#f9fafb',
                                        zIndex: 10,
                                        minWidth: '200px'
                                    }}
                                >
                                    Student Name
                                </th>
                                {daysInMonth.map((day) => (
                                    <th
                                        key={day}
                                        style={{
                                            padding: '12px 8px',
                                            textAlign: 'center',
                                            fontSize: '12px',
                                            fontWeight: 600,
                                            color: '#6b7280',
                                            minWidth: '50px',
                                            width: '50px'
                                        }}
                                    >
                                        {day}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {filteredStudents.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={daysInMonth.length + 2}
                                        style={{
                                            padding: '40px',
                                            textAlign: 'center',
                                            color: '#6b7280',
                                            fontSize: '14px'
                                        }}
                                    >
                                        No students found. Please select Program and Semester filters.
                                    </td>
                                </tr>
                            ) : (
                                filteredStudents.map((student, index) => {
                                    const isSelected = selectedStudents.has(student.student_id)
                                    return (
                                        <tr
                                            key={student.student_id}
                                            style={{
                                                borderBottom: '1px solid #e5e7eb',
                                                backgroundColor: index % 2 === 0 ? '#ffffff' : '#f9fafb'
                                            }}
                                        >
                                            {/* Checkbox */}
                                            <td
                                                style={{
                                                    padding: '12px 16px',
                                                    position: 'sticky',
                                                    left: 0,
                                                    backgroundColor: index % 2 === 0 ? '#ffffff' : '#f9fafb',
                                                    zIndex: 5
                                                }}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={isSelected}
                                                    onChange={() => toggleStudentSelection(student.student_id)}
                                                    style={{ cursor: 'pointer' }}
                                                />
                                            </td>

                                            {/* Student Name with Avatar */}
                                            <td
                                                style={{
                                                    padding: '12px 16px',
                                                    position: 'sticky',
                                                    left: '50px',
                                                    backgroundColor: index % 2 === 0 ? '#ffffff' : '#f9fafb',
                                                    zIndex: 5
                                                }}
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                                    <div
                                                        style={{
                                                            width: '40px',
                                                            height: '40px',
                                                            borderRadius: '50%',
                                                            backgroundColor: '#dbeafe',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            color: '#2563eb',
                                                            fontWeight: 600,
                                                            fontSize: '14px',
                                                            flexShrink: 0
                                                        }}
                                                    >
                                                        {getInitials(student.first_name, student.last_name)}
                                                    </div>
                                                    <span style={{ fontSize: '14px', fontWeight: 500, color: '#111827' }}>
                                                        {student.first_name} {student.last_name}
                                                    </span>
                                                </div>
                                            </td>

                                            {/* Attendance Days */}
                                            {daysInMonth.map((day) => {
                                                const status = getAttendanceStatus(student.student_id, day)
                                                return (
                                                    <td
                                                        key={day}
                                                        onClick={() => toggleAttendance(student.student_id, day)}
                                                        style={{
                                                            padding: '8px 4px',
                                                            textAlign: 'center',
                                                            cursor: 'pointer',
                                                            minWidth: '50px',
                                                            width: '50px',
                                                            transition: 'background-color 0.2s ease'
                                                        }}
                                                        onMouseEnter={(e) => {
                                                            if (!status) {
                                                                e.currentTarget.style.backgroundColor = '#f3f4f6'
                                                            }
                                                        }}
                                                        onMouseLeave={(e) => {
                                                            if (!status) {
                                                                e.currentTarget.style.backgroundColor = 'transparent'
                                                            }
                                                        }}
                                                    >
                                                        {status === 'P' && (
                                                            <div
                                                                style={{
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    width: '28px',
                                                                    height: '28px',
                                                                    borderRadius: '4px',
                                                                    backgroundColor: '#d1fae5',
                                                                    color: '#065f46'
                                                                }}
                                                            >
                                                                <FiCheck size={16} />
                                                            </div>
                                                        )}
                                                        {status === 'A' && (
                                                            <div
                                                                style={{
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    width: '28px',
                                                                    height: '28px',
                                                                    borderRadius: '4px',
                                                                    backgroundColor: '#fee2e2',
                                                                    color: '#991b1b'
                                                                }}
                                                            >
                                                                <FiX size={16} />
                                                            </div>
                                                        )}
                                                    </td>
                                                )
                                            })}
                                        </tr>
                                    )
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    )
}

export default Attendance

