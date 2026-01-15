import { useState, useEffect } from 'react'
import { FiFileText, FiPlus, FiCheck, FiX, FiEye, FiSearch, FiCalendar } from 'react-icons/fi'

const API_BASE = 'http://127.0.0.1:5001/api/leave'
const DEPT_API = 'http://127.0.0.1:5001/api/departments'
const PROG_API = 'http://127.0.0.1:5001/api/programs'
const SEM_API = 'http://127.0.0.1:5001/api/semesters'
const BATCH_API = 'http://127.0.0.1:5001/api/batches'
const STUDENT_API = 'http://127.0.0.1:5001/api/students'

const Leave = () => {
    const [data, setData] = useState([])
    const [allData, setAllData] = useState([]) // Store all data for filtering
    const [loading, setLoading] = useState(true)
    const [showApplyModal, setShowApplyModal] = useState(false)
    const [searchTerm, setSearchTerm] = useState('')
    const [filterDepartment, setFilterDepartment] = useState('')
    const [filterProgram, setFilterProgram] = useState('')
    const [filterSemester, setFilterSemester] = useState('')
    const [departments, setDepartments] = useState([])
    const [programs, setPrograms] = useState([])
    const [semesters, setSemesters] = useState([])
    const [batches, setBatches] = useState([])
    const [students, setStudents] = useState([])
    const [filteredStudents, setFilteredStudents] = useState([])
    const [leaveFormData, setLeaveFormData] = useState({
        batch_id: '',
        student_id: '',
        from_date: '',
        to_date: '',
        leave_type: '',
        reason: ''
    })

    const leaveTypes = ['Sick Leave', 'Casual Leave', 'Vacation', 'Emergency Leave', 'Other']

    useEffect(() => {
        fetchData()
        fetchFilters()
        fetchBatches()
        fetchStudents()
    }, [])

    useEffect(() => {
        // Filter students based on selected batch/class
        if (leaveFormData.batch_id) {
            const filtered = students.filter(s => s.batch_id === Number(leaveFormData.batch_id))
            setFilteredStudents(filtered)
            // Reset student selection when batch changes
            if (leaveFormData.student_id && !filtered.find(s => s.student_id === Number(leaveFormData.student_id))) {
                setLeaveFormData(prev => ({ ...prev, student_id: '' }))
            }
        } else {
            setFilteredStudents([])
            setLeaveFormData(prev => ({ ...prev, student_id: '' }))
        }
    }, [leaveFormData.batch_id, students])

    useEffect(() => {
        // Filter data whenever search term or filters change
        filterData()
    }, [searchTerm, filterDepartment, filterProgram, filterSemester, allData])

    const fetchFilters = async () => {
        try {
            const [deptRes, progRes, semRes] = await Promise.all([
                fetch(DEPT_API),
                fetch(PROG_API),
                fetch(SEM_API)
            ])
            const [deptData, progData, semData] = await Promise.all([
                deptRes.json(),
                progRes.json(),
                semRes.json()
            ])

            setDepartments(Array.isArray(deptData) ? deptData.filter(d => d.status === 'active') : [])
            setPrograms(Array.isArray(progData) ? progData.filter(p => p.status === 'active') : [])
            setSemesters(Array.isArray(semData) ? semData : [])
        } catch (error) {
            console.error('Error fetching filters:', error)
        }
    }

    const fetchBatches = async () => {
        try {
            const response = await fetch(BATCH_API)
            const result = await response.json()
            setBatches(Array.isArray(result) ? result.filter(b => b.status === 'active') : [])
        } catch (error) {
            console.error('Error fetching batches:', error)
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

    const handleLeaveSubmit = async (e) => {
        e.preventDefault()
        
        // Calculate number of days
        if (!leaveFormData.from_date || !leaveFormData.to_date) {
            alert('Please select both from and to dates')
            return
        }

        const fromDate = new Date(leaveFormData.from_date)
        const toDate = new Date(leaveFormData.to_date)
        
        if (toDate < fromDate) {
            alert('To date must be after or equal to from date')
            return
        }

        const diffTime = Math.abs(toDate - fromDate)
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1

        try {
            // TODO: Replace with actual API endpoint when available
            const payload = {
                ...leaveFormData,
                batch_id: parseInt(leaveFormData.batch_id),
                student_id: parseInt(leaveFormData.student_id),
                number_of_days: diffDays,
                status: 'pending'
            }

            console.log('Submitting leave application:', payload)
            // const response = await fetch(API_BASE, {
            //     method: 'POST',
            //     headers: { 'Content-Type': 'application/json' },
            //     body: JSON.stringify(payload)
            // })
            // if (response.ok) {
            //     setShowApplyModal(false)
            //     setLeaveFormData({
            //         batch_id: '',
            //         student_id: '',
            //         from_date: '',
            //         to_date: '',
            //         leave_type: '',
            //         reason: ''
            //     })
            //     fetchData()
            //     alert('Leave application submitted successfully!')
            // } else {
            //     const error = await response.json()
            //     alert(error.error || 'Failed to submit leave application')
            // }
            
            // For now, just show success message
            alert('Leave application submitted successfully!')
            setShowApplyModal(false)
            setLeaveFormData({
                batch_id: '',
                student_id: '',
                from_date: '',
                to_date: '',
                leave_type: '',
                reason: ''
            })
            fetchData()
        } catch (error) {
            console.error('Error submitting leave application:', error)
            alert('Failed to submit leave application')
        }
    }

    const filterData = () => {
        let filtered = [...allData]

        // Search by student name
        if (searchTerm) {
            const term = searchTerm.toLowerCase()
            filtered = filtered.filter(item => 
                `${item.first_name} ${item.last_name}`.toLowerCase().includes(term) ||
                item.enrollment_number?.toLowerCase().includes(term)
            )
        }

        // Filter by department
        if (filterDepartment) {
            filtered = filtered.filter(item => 
                item.department_name === departments.find(d => d.department_id === Number(filterDepartment))?.department_name
            )
        }

        // Filter by program
        if (filterProgram) {
            filtered = filtered.filter(item => 
                item.program_name === programs.find(p => p.program_id === Number(filterProgram))?.program_name
            )
        }

        // Filter by semester
        if (filterSemester) {
            filtered = filtered.filter(item => 
                item.semester_name === semesters.find(s => s.semester_id === Number(filterSemester))?.semester_name ||
                item.semester_name === semesters.find(s => s.semester_id === Number(filterSemester))?.semester_name || 
                `Semester ${semesters.find(s => s.semester_id === Number(filterSemester))?.semester_number}` === item.semester_name
            )
        }

        setData(filtered)
    }

    const fetchData = async () => {
        try {
            // TODO: Replace with actual API endpoint when available
            // const response = await fetch(API_BASE)
            // const result = await response.json()
            // if (result && result.length > 0) {
            //     setData(result)
            //     return
            // }
            
            // Dummy data - will be cleared once API returns real data
            const dummyData = [
                {
                    leave_id: 1,
                    first_name: 'John',
                    last_name: 'Smith',
                    enrollment_number: 'ENR2024001',
                    program_name: 'BSc Computer Science',
                    semester_name: 'Semester 3',
                    department_name: 'Computer Science',
                    leave_type: 'Sick Leave',
                    from_date: '2024-05-20',
                    to_date: '2024-05-22',
                    number_of_days: 3,
                    status: 'pending'
                },
                {
                    leave_id: 2,
                    first_name: 'Emily',
                    last_name: 'Johnson',
                    enrollment_number: 'ENR2024002',
                    program_name: 'BSc Mathematics',
                    semester_name: 'Semester 2',
                    department_name: 'Mathematics',
                    leave_type: 'Casual Leave',
                    from_date: '2024-05-21',
                    to_date: '2024-05-21',
                    number_of_days: 1,
                    status: 'pending'
                },
                {
                    leave_id: 3,
                    first_name: 'Samuel',
                    last_name: 'Davis',
                    enrollment_number: 'ENR2024003',
                    program_name: 'BSc Physics',
                    semester_name: 'Semester 4',
                    department_name: 'Physics',
                    leave_type: 'Sick Leave',
                    from_date: '2024-05-18',
                    to_date: '2024-05-19',
                    number_of_days: 2,
                    status: 'approved'
                },
                {
                    leave_id: 4,
                    first_name: 'Sarah',
                    last_name: 'Wilson',
                    enrollment_number: 'ENR2024004',
                    program_name: 'BSc Chemistry',
                    semester_name: 'Semester 5',
                    department_name: 'Chemistry',
                    leave_type: 'Vacation',
                    from_date: '2024-05-10',
                    to_date: '2024-05-17',
                    number_of_days: 8,
                    status: 'rejected'
                },
                {
                    leave_id: 5,
                    first_name: 'James',
                    last_name: 'Brown',
                    enrollment_number: 'ENR2024005',
                    program_name: 'BSc Computer Science',
                    semester_name: 'Semester 3',
                    department_name: 'Computer Science',
                    leave_type: 'Sick Leave',
                    from_date: '2024-05-15',
                    to_date: '2024-05-16',
                    number_of_days: 2,
                    status: 'approved'
                },
                {
                    leave_id: 6,
                    first_name: 'Lisa',
                    last_name: 'Miller',
                    enrollment_number: 'ENR2024006',
                    program_name: 'BSc Biology',
                    semester_name: 'Semester 1',
                    department_name: 'Biology',
                    leave_type: 'Casual Leave',
                    from_date: '2024-05-23',
                    to_date: '2024-05-24',
                    number_of_days: 2,
                    status: 'pending'
                }
            ]
            
            setAllData(dummyData)
            setData(dummyData)
        } catch (error) {
            console.error('Error fetching leave data:', error)
            setData([])
        } finally {
            setLoading(false)
        }
    }

    const handleApprove = async (id) => {
        // TODO: API integration
        console.log('Approve leave:', id)
        alert('Approve functionality will be connected to API later')
    }

    const handleReject = async (id) => {
        // TODO: API integration
        console.log('Reject leave:', id)
        alert('Reject functionality will be connected to API later')
    }

    const handleView = (id) => {
        // TODO: Show leave details
        console.log('View leave:', id)
        alert('View details functionality will be implemented later')
    }

    const formatDate = (dateString) => {
        if (!dateString) return '-'
        const date = new Date(dateString)
        return date.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' })
    }

    return (
        <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh', padding: '0' }}>
            {/* Page title and New Application button */}
            <div className="mb-6 flex justify-between items-center" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <h1 className="text-2xl font-bold text-gray-800" style={{ fontSize: '24px', fontWeight: '700', color: '#1f2937' }}>
                    Leave Applications
                </h1>
                <button
                    type="button"
                    onClick={() => setShowApplyModal(true)}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-md text-sm font-medium transition-colors"
                    style={{
                        height: '40px',
                        minWidth: '160px',
                        backgroundColor: '#2563EB',
                        color: '#FFFFFF',
                        border: 'none',
                        cursor: 'pointer'
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                >
                    <FiPlus className="mr-2" size={16} />
                    New Application
                </button>
            </div>

            {/* Search and Filter Bar */}
            <div
                className="bg-white rounded-lg shadow-sm mb-6 flex items-center justify-between"
                style={{ padding: '12px 16px', border: '1px solid #e5e7eb' }}
            >
                {/* Search */}
                <div className="relative flex-1" style={{ minWidth: '300px' }}>
                    <FiSearch
                        className="absolute top-1/2 transform -translate-y-1/2 text-gray-400"
                        style={{ fontSize: '18px', left: '10px' }}
                    />
                    <input
                        type="text"
                        placeholder="Search by student name..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pr-4 py-2 rounded-md text-sm border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        style={{ height: '40px', paddingLeft: '40px' }}
                    />
                </div>

                {/* Filters */}
                <div className="flex items-center gap-3" style={{ marginLeft: '16px' }}>
                    {/* Department Filter */}
                    <div>
                        <select
                            value={filterDepartment}
                            onChange={(e) => {
                                setFilterDepartment(e.target.value)
                                setFilterProgram('') // Reset program when department changes
                            }}
                            className="text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            style={{
                                minWidth: '160px',
                                padding: '8px 12px',
                                height: '40px',
                                backgroundColor: '#ffffff',
                                cursor: 'pointer'
                            }}
                        >
                            <option value="">All Departments</option>
                            {departments.map((dept) => (
                                <option key={dept.department_id} value={dept.department_id}>
                                    {dept.department_name}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Program Filter */}
                    <div>
                        <select
                            value={filterProgram}
                            onChange={(e) => setFilterProgram(e.target.value)}
                            className="text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            style={{
                                minWidth: '160px',
                                padding: '8px 12px',
                                height: '40px',
                                backgroundColor: '#ffffff',
                                cursor: 'pointer'
                            }}
                        >
                            <option value="">All Programs</option>
                            {programs
                                .filter((p) =>
                                    filterDepartment
                                        ? p.department_id === Number(filterDepartment)
                                        : true
                                )
                                .map((prog) => (
                                    <option key={prog.program_id} value={prog.program_id}>
                                        {prog.program_name}
                                    </option>
                                ))}
                        </select>
                    </div>

                    {/* Semester Filter */}
                    <div>
                        <select
                            value={filterSemester}
                            onChange={(e) => setFilterSemester(e.target.value)}
                            className="text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            style={{
                                minWidth: '160px',
                                padding: '8px 12px',
                                height: '40px',
                                backgroundColor: '#ffffff',
                                cursor: 'pointer'
                            }}
                        >
                            <option value="">All Semesters</option>
                            {semesters.map((sem) => (
                                <option key={sem.semester_id} value={sem.semester_id}>
                                    {sem.semester_name || `Semester ${sem.semester_number}`}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
            </div>

            {/* Leave Applications Table */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden" style={{ backgroundColor: '#ffffff', borderRadius: '8px' }}>
                <div className="overflow-x-auto" style={{ width: '100%' }}>
                    <table className="min-w-full" style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead className="bg-gray-50 border-b border-gray-200" style={{ backgroundColor: '#f9fafb' }}>
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider" style={{ padding: '12px 24px', fontSize: '12px', fontWeight: '500', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    Student
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider" style={{ padding: '12px 24px', fontSize: '12px', fontWeight: '500', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    Department
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider" style={{ padding: '12px 24px', fontSize: '12px', fontWeight: '500', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    Program
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider" style={{ padding: '12px 24px', fontSize: '12px', fontWeight: '500', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    Semester
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider" style={{ padding: '12px 24px', fontSize: '12px', fontWeight: '500', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    Leave Type
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider" style={{ padding: '12px 24px', fontSize: '12px', fontWeight: '500', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    From Date
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider" style={{ padding: '12px 24px', fontSize: '12px', fontWeight: '500', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    To Date
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider" style={{ padding: '12px 24px', fontSize: '12px', fontWeight: '500', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    Number of Days
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider" style={{ padding: '12px 24px', fontSize: '12px', fontWeight: '500', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    Status
                                </th>
                                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider" style={{ padding: '12px 24px', fontSize: '12px', fontWeight: '500', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    Actions
                                </th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200" style={{ backgroundColor: '#ffffff' }}>
                            {loading ? (
                                <tr>
                                    <td colSpan="10" className="px-6 py-4 text-center text-gray-500" style={{ padding: '16px 24px', fontSize: '14px', color: '#6b7280', textAlign: 'center' }}>
                                        Loading leave applications...
                                    </td>
                                </tr>
                            ) : data.length === 0 ? (
                                <tr>
                                    <td colSpan="10" className="px-6 py-4 text-center text-gray-500" style={{ padding: '16px 24px', fontSize: '14px', color: '#6b7280', textAlign: 'center' }}>
                                        No leave applications found. Click "New Application" to create one.
                                    </td>
                                </tr>
                            ) : (
                                data.map((item, index) => (
                                    <tr 
                                        key={item.leave_id} 
                                        style={{ 
                                            backgroundColor: index % 2 === 0 ? '#ffffff' : '#f9fafb',
                                            borderBottom: '1px solid #e5e7eb'
                                        }}
                                    >
                                        <td className="px-6 py-4 whitespace-nowrap" style={{ padding: '16px 24px', fontSize: '14px' }}>
                                            <div className="flex items-center" style={{ display: 'flex', alignItems: 'center' }}>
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
                                                        fontWeight: '600', 
                                                        fontSize: '14px',
                                                        flexShrink: 0
                                                    }}
                                                >
                                                    {item.first_name?.[0] || 'U'}
                                                </div>
                                                <div className="ml-3" style={{ marginLeft: '12px' }}>
                                                    <div className="text-sm font-medium text-gray-900" style={{ fontSize: '14px', fontWeight: '500', color: '#111827' }}>
                                                        {item.first_name} {item.last_name}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500" style={{ padding: '16px 24px', fontSize: '14px', color: '#6b7280' }}>
                                            {item.department_name || '-'}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500" style={{ padding: '16px 24px', fontSize: '14px', color: '#6b7280' }}>
                                            {item.program_name || '-'}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500" style={{ padding: '16px 24px', fontSize: '14px', color: '#6b7280' }}>
                                            {item.semester_name || '-'}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900" style={{ padding: '16px 24px', fontSize: '14px', color: '#111827' }}>
                                            {item.leave_type || '-'}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500" style={{ padding: '16px 24px', fontSize: '14px', color: '#6b7280' }}>
                                            {formatDate(item.from_date)}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500" style={{ padding: '16px 24px', fontSize: '14px', color: '#6b7280' }}>
                                            {formatDate(item.to_date)}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500" style={{ padding: '16px 24px', fontSize: '14px', color: '#6b7280' }}>
                                            {item.number_of_days || 0} {item.number_of_days === 1 ? 'Day' : 'Days'}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap" style={{ padding: '16px 24px' }}>
                                            <span
                                                style={{
                                                    padding: '4px 10px',
                                                    borderRadius: '9999px',
                                                    fontSize: '12px',
                                                    fontWeight: '600',
                                                    display: 'inline-block',
                                                    backgroundColor: item.status === 'pending' ? '#fef3c7' : item.status === 'approved' ? '#d1fae5' : item.status === 'rejected' ? '#fee2e2' : '#f3f4f6',
                                                    color: item.status === 'pending' ? '#92400e' : item.status === 'approved' ? '#065f46' : item.status === 'rejected' ? '#991b1b' : '#374151'
                                                }}
                                            >
                                                {item.status ? item.status.charAt(0).toUpperCase() + item.status.slice(1) : 'Pending'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium" style={{ padding: '16px 24px', textAlign: 'right' }}>
                                            {item.status === 'pending' ? (
                                                <button
                                                    onClick={() => handleApprove(item.leave_id)}
                                                    style={{ 
                                                        display: 'inline-flex', 
                                                        alignItems: 'center', 
                                                        padding: '6px 12px', 
                                                        borderRadius: '4px', 
                                                        fontSize: '12px', 
                                                        fontWeight: '500', 
                                                        color: '#ffffff', 
                                                        backgroundColor: '#16a34a', 
                                                        border: 'none',
                                                        cursor: 'pointer',
                                                        transition: 'background-color 0.2s'
                                                    }}
                                                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#15803d'}
                                                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#16a34a'}
                                                >
                                                    <FiCheck className="mr-1" size={14} style={{ marginRight: '4px' }} />
                                                    Approve
                                                </button>
                                            ) : (
                                                <button
                                                    onClick={() => handleView(item.leave_id)}
                                                    style={{ 
                                                        display: 'inline-flex', 
                                                        alignItems: 'center', 
                                                        justifyContent: 'center', 
                                                        width: '32px', 
                                                        height: '32px', 
                                                        borderRadius: '50%', 
                                                        color: '#4b5563', 
                                                        backgroundColor: '#f3f4f6', 
                                                        border: 'none',
                                                        cursor: 'pointer',
                                                        transition: 'background-color 0.2s'
                                                    }}
                                                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#e5e7eb'}
                                                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#f3f4f6'}
                                                    title="View Details"
                                                >
                                                    <FiEye size={16} />
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Apply Leave Modal */}
            {showApplyModal && (
                <div
                    className="modal-overlay"
                    onClick={(e) => e.target === e.currentTarget && setShowApplyModal(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.45)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999,
                        padding: '16px'
                    }}
                >
                    <div
                        className="modal-content"
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            width: '100%',
                            maxWidth: '600px',
                            borderRadius: '12px',
                            backgroundColor: '#ffffff',
                            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.35)',
                            overflow: 'hidden',
                            animation: 'fadeIn 0.2s ease-out'
                        }}
                    >
                        {/* Blue Header Bar */}
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '12px 24px',
                                backgroundColor: '#2563EB'
                            }}
                        >
                            <h2
                                style={{
                                    fontSize: '18px',
                                    fontWeight: 600,
                                    color: '#ffffff'
                                }}
                            >
                                Leave Application
                            </h2>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowApplyModal(false)
                                    setLeaveFormData({
                                        batch_id: '',
                                        student_id: '',
                                        from_date: '',
                                        to_date: '',
                                        leave_type: '',
                                        reason: ''
                                    })
                                }}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: '28px',
                                    height: '28px',
                                    borderRadius: '999px',
                                    border: 'none',
                                    background: 'transparent',
                                    color: '#ffffff',
                                    cursor: 'pointer'
                                }}
                            >
                                <FiX size={18} />
                            </button>
                        </div>

                        {/* Form Body */}
                        <form onSubmit={handleLeaveSubmit} style={{ padding: '24px' }}>
                            {/* Class Dropdown */}
                            <div style={{ marginBottom: '20px' }}>
                                <label
                                    style={{
                                        display: 'block',
                                        fontSize: '14px',
                                        fontWeight: 500,
                                        color: '#374151',
                                        marginBottom: '8px'
                                    }}
                                >
                                    Class <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <select
                                    required
                                    value={leaveFormData.batch_id}
                                    onChange={(e) => setLeaveFormData({ ...leaveFormData, batch_id: e.target.value, student_id: '' })}
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        border: '1px solid #d1d5db',
                                        borderRadius: '6px',
                                        fontSize: '14px',
                                        height: '44px',
                                        backgroundColor: '#ffffff',
                                        outline: 'none',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease'
                                    }}
                                    onFocus={(e) => {
                                        e.target.style.borderColor = '#2563eb'
                                        e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.1)'
                                    }}
                                    onBlur={(e) => {
                                        e.target.style.borderColor = '#d1d5db'
                                        e.target.style.boxShadow = 'none'
                                    }}
                                >
                                    <option value="">Select Class</option>
                                    {batches.map((batch) => (
                                        <option key={batch.batch_id} value={batch.batch_id}>
                                            {batch.batch_name} {batch.start_year} - {batch.expected_end_year || batch.start_year + 3}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Student Dropdown */}
                            <div style={{ marginBottom: '20px' }}>
                                <label
                                    style={{
                                        display: 'block',
                                        fontSize: '14px',
                                        fontWeight: 500,
                                        color: '#374151',
                                        marginBottom: '8px'
                                    }}
                                >
                                    Student <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <select
                                    required
                                    value={leaveFormData.student_id}
                                    onChange={(e) => setLeaveFormData({ ...leaveFormData, student_id: e.target.value })}
                                    disabled={!leaveFormData.batch_id}
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        border: '1px solid #d1d5db',
                                        borderRadius: '6px',
                                        fontSize: '14px',
                                        height: '44px',
                                        backgroundColor: leaveFormData.batch_id ? '#ffffff' : '#f3f4f6',
                                        outline: 'none',
                                        cursor: leaveFormData.batch_id ? 'pointer' : 'not-allowed',
                                        transition: 'all 0.2s ease'
                                    }}
                                    onFocus={(e) => {
                                        if (leaveFormData.batch_id) {
                                            e.target.style.borderColor = '#2563eb'
                                            e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.1)'
                                        }
                                    }}
                                    onBlur={(e) => {
                                        e.target.style.borderColor = '#d1d5db'
                                        e.target.style.boxShadow = 'none'
                                    }}
                                >
                                    <option value="">Select Student</option>
                                    {filteredStudents.map((student) => (
                                        <option key={student.student_id} value={student.student_id}>
                                            {student.first_name} {student.last_name} ({student.enrollment_number})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* From Date */}
                            <div style={{ marginBottom: '20px' }}>
                                <label
                                    style={{
                                        display: 'block',
                                        fontSize: '14px',
                                        fontWeight: 500,
                                        color: '#374151',
                                        marginBottom: '8px'
                                    }}
                                >
                                    From Date <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <div style={{ position: 'relative' }}>
                                    <FiCalendar
                                        style={{
                                            position: 'absolute',
                                            right: '12px',
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            color: '#6b7280',
                                            pointerEvents: 'none'
                                        }}
                                    />
                                    <input
                                        type="date"
                                        required
                                        value={leaveFormData.from_date}
                                        onChange={(e) => setLeaveFormData({ ...leaveFormData, from_date: e.target.value })}
                                        style={{
                                            width: '100%',
                                            padding: '10px 40px 10px 12px',
                                            border: '1px solid #d1d5db',
                                            borderRadius: '6px',
                                            fontSize: '14px',
                                            height: '44px',
                                            outline: 'none',
                                            transition: 'all 0.2s ease'
                                        }}
                                        onFocus={(e) => {
                                            e.target.style.borderColor = '#2563eb'
                                            e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.1)'
                                        }}
                                        onBlur={(e) => {
                                            e.target.style.borderColor = '#d1d5db'
                                            e.target.style.boxShadow = 'none'
                                        }}
                                    />
                                </div>
                            </div>

                            {/* To Date */}
                            <div style={{ marginBottom: '20px' }}>
                                <label
                                    style={{
                                        display: 'block',
                                        fontSize: '14px',
                                        fontWeight: 500,
                                        color: '#374151',
                                        marginBottom: '8px'
                                    }}
                                >
                                    To Date <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <div style={{ position: 'relative' }}>
                                    <FiCalendar
                                        style={{
                                            position: 'absolute',
                                            right: '12px',
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            color: '#6b7280',
                                            pointerEvents: 'none'
                                        }}
                                    />
                                    <input
                                        type="date"
                                        required
                                        value={leaveFormData.to_date}
                                        onChange={(e) => setLeaveFormData({ ...leaveFormData, to_date: e.target.value })}
                                        min={leaveFormData.from_date}
                                        style={{
                                            width: '100%',
                                            padding: '10px 40px 10px 12px',
                                            border: '1px solid #d1d5db',
                                            borderRadius: '6px',
                                            fontSize: '14px',
                                            height: '44px',
                                            outline: 'none',
                                            transition: 'all 0.2s ease'
                                        }}
                                        onFocus={(e) => {
                                            e.target.style.borderColor = '#2563eb'
                                            e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.1)'
                                        }}
                                        onBlur={(e) => {
                                            e.target.style.borderColor = '#d1d5db'
                                            e.target.style.boxShadow = 'none'
                                        }}
                                    />
                                </div>
                            </div>

                            {/* Leave Type */}
                            <div style={{ marginBottom: '20px' }}>
                                <label
                                    style={{
                                        display: 'block',
                                        fontSize: '14px',
                                        fontWeight: 500,
                                        color: '#374151',
                                        marginBottom: '8px'
                                    }}
                                >
                                    Leave Type <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <select
                                    required
                                    value={leaveFormData.leave_type}
                                    onChange={(e) => setLeaveFormData({ ...leaveFormData, leave_type: e.target.value })}
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        border: '1px solid #d1d5db',
                                        borderRadius: '6px',
                                        fontSize: '14px',
                                        height: '44px',
                                        backgroundColor: '#ffffff',
                                        outline: 'none',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease'
                                    }}
                                    onFocus={(e) => {
                                        e.target.style.borderColor = '#2563eb'
                                        e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.1)'
                                    }}
                                    onBlur={(e) => {
                                        e.target.style.borderColor = '#d1d5db'
                                        e.target.style.boxShadow = 'none'
                                    }}
                                >
                                    <option value="">Select Leave Type</option>
                                    {leaveTypes.map((type) => (
                                        <option key={type} value={type}>
                                            {type}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Reason */}
                            <div style={{ marginBottom: '24px' }}>
                                <label
                                    style={{
                                        display: 'block',
                                        fontSize: '14px',
                                        fontWeight: 500,
                                        color: '#374151',
                                        marginBottom: '8px'
                                    }}
                                >
                                    Reason <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <textarea
                                    required
                                    value={leaveFormData.reason}
                                    onChange={(e) => setLeaveFormData({ ...leaveFormData, reason: e.target.value })}
                                    placeholder="Enter reason for leave..."
                                    rows={4}
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        border: '1px solid #d1d5db',
                                        borderRadius: '6px',
                                        fontSize: '14px',
                                        outline: 'none',
                                        resize: 'vertical',
                                        transition: 'all 0.2s ease',
                                        fontFamily: 'inherit'
                                    }}
                                    onFocus={(e) => {
                                        e.target.style.borderColor = '#2563eb'
                                        e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.1)'
                                    }}
                                    onBlur={(e) => {
                                        e.target.style.borderColor = '#d1d5db'
                                        e.target.style.boxShadow = 'none'
                                    }}
                                />
                            </div>

                            {/* Action Buttons */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', paddingTop: '8px' }}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowApplyModal(false)
                                        setLeaveFormData({
                                            batch_id: '',
                                            student_id: '',
                                            from_date: '',
                                            to_date: '',
                                            leave_type: '',
                                            reason: ''
                                        })
                                    }}
                                    style={{
                                        padding: '10px 24px',
                                        backgroundColor: '#f3f4f6',
                                        color: '#374151',
                                        borderRadius: '6px',
                                        fontSize: '14px',
                                        fontWeight: '500',
                                        minWidth: '100px',
                                        height: '40px',
                                        border: 'none',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease'
                                    }}
                                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#e5e7eb')}
                                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#f3f4f6')}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    style={{
                                        padding: '10px 24px',
                                        backgroundColor: '#2563EB',
                                        color: '#FFFFFF',
                                        borderRadius: '6px',
                                        fontSize: '14px',
                                        fontWeight: '500',
                                        minWidth: '100px',
                                        height: '40px',
                                        border: 'none',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease',
                                        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                                    }}
                                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
                                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                                >
                                    Submit
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}

export default Leave

