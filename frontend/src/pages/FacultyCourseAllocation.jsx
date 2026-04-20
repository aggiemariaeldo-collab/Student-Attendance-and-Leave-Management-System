import { useState, useEffect } from 'react'
import { FiLink, FiPlus, FiFileText, FiSearch, FiEdit, FiTrash2, FiX } from 'react-icons/fi'

const API_BASE = 'http://127.0.0.1:5001/api/faculty-course-allocation'
const FACULTY_API = 'http://127.0.0.1:5001/api/faculty'

const DEPT_API = 'http://127.0.0.1:5001/api/departments'
const PROG_API = 'http://127.0.0.1:5001/api/programs'
const COURSE_API = 'http://127.0.0.1:5001/api/courses'
const BATCH_API = 'http://127.0.0.1:5001/api/batches'
const CLASS_API = 'http://127.0.0.1:5001/api/classes'
const SEMESTER_API = 'http://127.0.0.1:5001/api/semesters'

const coursesByBatchUrl = (batchId) => `http://127.0.0.1:5001/api/courses/by-batch/${batchId}`

const FacultyCourseAllocation = () => {
    const [data, setData] = useState([])
    const [loading, setLoading] = useState(true)
    const [searchTerm, setSearchTerm] = useState('')
    const [selectedDepartment, setSelectedDepartment] = useState('all')
    const [selectedProgram, setSelectedProgram] = useState('all')
    const [selectedCourse, setSelectedCourse] = useState('all')
    const [currentPage, setCurrentPage] = useState(1)
    const itemsPerPage = 9
    const [showModal, setShowModal] = useState(false)
    const [formData, setFormData] = useState({
        faculty_id: '',
        department_id: '',
        program_id: '',
        course_id: '',
        batch_id: '',
        class_id: '',
        semester_id: '',
        notes: ''
    })
    const [filteredCourses, setFilteredCourses] = useState([])
    const [faculties, setFaculties] = useState([])
    const [departmentOptions, setDepartmentOptions] = useState([])
    const [programOptions, setProgramOptions] = useState([])
    const [courseOptions, setCourseOptions] = useState([])
    const [batches, setBatches] = useState([])
    const [classes, setClasses] = useState([])
    const [semesters, setSemesters] = useState([])
    const [coursesByBatch, setCoursesByBatch] = useState([])
    const [loadingCoursesByBatch, setLoadingCoursesByBatch] = useState(false)

    useEffect(() => {
        fetchData()
        fetchFaculties()
        fetchMasters()
    }, [])

    const fetchMasters = async () => {
        try {
            const [deptRes, progRes, courseRes] = await Promise.all([
                fetch(DEPT_API),
                fetch(PROG_API),
                fetch(COURSE_API)
            ])
            const [deptData, progData, courseData] = await Promise.all([
                deptRes.json(),
                progRes.json(),
                courseRes.json()
            ])
            const batchRes = await fetch(BATCH_API)
            const batchData = await batchRes.json()
            const classRes = await fetch(CLASS_API)
            const classData = await classRes.json()
            const semRes = await fetch(SEMESTER_API)
            const semData = await semRes.json()
            setDepartmentOptions(Array.isArray(deptData) ? deptData : [])
            setProgramOptions(Array.isArray(progData) ? progData : [])
            setCourseOptions(Array.isArray(courseData) ? courseData : [])
            setBatches(Array.isArray(batchData) ? batchData : [])
            setClasses(Array.isArray(classData) ? classData : [])
            setSemesters(Array.isArray(semData) ? semData : [])
        } catch (error) {
            console.error('Error fetching master filters:', error)
            setDepartmentOptions([])
            setProgramOptions([])
            setCourseOptions([])
            setBatches([])
            setClasses([])
            setSemesters([])
        }
    }

    const fetchFaculties = async () => {
        try {
            const response = await fetch(FACULTY_API)
            if (response.ok) {
                const result = await response.json()
                setFaculties(Array.isArray(result) ? result : [])
            } else {
                setFaculties([])
            }
        } catch (error) {
            console.error('Error fetching faculty list:', error)
            setFaculties([])
        }
    }

    useEffect(() => {
        const batchId = formData.batch_id ? parseInt(formData.batch_id, 10) : null
        if (!batchId) {
            setCoursesByBatch([])
            return
        }
        let cancelled = false
        setLoadingCoursesByBatch(true)
        fetch(coursesByBatchUrl(batchId))
            .then((res) => res.json())
            .then((arr) => {
                if (!cancelled) setCoursesByBatch(Array.isArray(arr) ? arr : [])
            })
            .catch(() => { if (!cancelled) setCoursesByBatch([]) })
            .finally(() => { if (!cancelled) setLoadingCoursesByBatch(false) })
        return () => { cancelled = true }
    }, [formData.batch_id])

    useEffect(() => {
        const deptId = formData.department_id ? parseInt(formData.department_id, 10) : null
        const progId = formData.program_id ? parseInt(formData.program_id, 10) : null
        const filtered = courseOptions.filter(course => {
            const matchesDept = !deptId || course.department_id === deptId
            const matchesProg = !progId || course.program_id === progId
            return matchesDept && matchesProg
        })
        setFilteredCourses(filtered)
        if (formData.course_id && !filtered.some(course => course.course_id === parseInt(formData.course_id, 10))) {
            setFormData(prev => ({ ...prev, course_id: '' }))
        }
    }, [formData.department_id, formData.program_id, courseOptions])

    const availableBatches = batches.filter(b => {
        if (!formData.program_id) return true
        return String(b.program_id) === String(formData.program_id)
    })

    const fetchData = async () => {
        try {
            const response = await fetch(API_BASE)
            if (response.ok) {
                const result = await response.json()
                setData(Array.isArray(result) ? result : [])
            } else {
                setData([])
            }
        } catch (error) {
            console.error('Error fetching data:', error)
            setData([])
        } finally {
            setLoading(false)
        }
    }

    const availableClasses = classes.filter((cls) => {
        if (!formData.batch_id) return true
        return String(cls.batch_id) === String(formData.batch_id)
    })

    // Filter data based on search and filters
    const filteredData = data.filter((item) => {
        const matchesSearch = 
            searchTerm === '' ||
            (item.faculty_name && item.faculty_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (item.course_code && item.course_code.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (item.course_title && item.course_title.toLowerCase().includes(searchTerm.toLowerCase()))
        
        const matchesDepartment = selectedDepartment === 'all' || (item.department && item.department === selectedDepartment)
        const matchesProgram = selectedProgram === 'all' || (item.program_name && item.program_name === selectedProgram)
        const matchesCourse = selectedCourse === 'all' || (item.course_code && item.course_code === selectedCourse)
        
        return matchesSearch && matchesDepartment && matchesProgram && matchesCourse
    })

    // Pagination
    const totalPages = Math.ceil(filteredData.length / itemsPerPage)
    const startIndex = (currentPage - 1) * itemsPerPage
    const endIndex = startIndex + itemsPerPage
    const paginatedData = filteredData.slice(startIndex, endIndex)

    const handleFilter = () => {
        // Filter logic will be implemented when API is connected
        setCurrentPage(1) // Reset to first page when filtering
    }

    const handleAllocateCourse = () => {
        setFormData({
            faculty_id: '',
            department_id: '',
            program_id: '',
            course_id: '',
            batch_id: '',
            class_id: '',
            semester_id: '',
            notes: ''
        })
        setShowModal(true)
    }

    const handleCancel = () => {
        setShowModal(false)
        setFormData({
            faculty_id: '',
            department_id: '',
            program_id: '',
            course_id: '',
            batch_id: '',
            class_id: '',
            semester_id: '',
            notes: ''
        })
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        try {
            const response = await fetch(API_BASE, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        faculty_id: formData.faculty_id,
                        course_id: formData.course_id,
                        batch_id: formData.batch_id || 1,
                        department_id: formData.department_id ? parseInt(formData.department_id, 10) : null,
                        program_id: formData.program_id ? parseInt(formData.program_id, 10) : null,
                        class_id: formData.class_id ? parseInt(formData.class_id, 10) : null,
                        semester_id: formData.semester_id ? parseInt(formData.semester_id, 10) : null,
                        notes: formData.notes,
                        allocation_date: new Date().toISOString().split('T')[0],
                        role: 'primary',
                        status: 'active'
                    })
            })
            if (response.ok) {
                setShowModal(false)
                fetchData()
                alert('Successfully added')
            } else {
                const error = await response.json()
                alert(error.error || 'Failed to save')
            }
        } catch (error) {
            console.error('Error saving:', error)
            alert('Failed to save')
        }
    }

    const handleEdit = (item) => {
        setFormData({
            faculty_id: item.faculty_id ? String(item.faculty_id) : '',
            department_id: item.department_id ? String(item.department_id) : '',
            program_id: item.program_id ? String(item.program_id) : '',
            course_id: item.course_id ? String(item.course_id) : '',
            batch_id: item.batch_id ? String(item.batch_id) : '',
            class_id: item.class_id ? String(item.class_id) : '',
            semester_id: item.semester_id ? String(item.semester_id) : '',
            notes: item.notes || ''
        })
        setShowModal(true)
    }

    const handleRemove = async (item) => {
        if (window.confirm(`Are you sure you want to remove ${item.faculty_name || 'this allocation'}?`)) {
            try {
                const response = await fetch(`${API_BASE}/${item.allocation_id}`, { method: 'DELETE' })
                if (response.ok) {
                    fetchData()
                } else {
                    const error = await response.json()
                    alert(error.error || 'Failed to delete')
                }
            } catch (error) {
                console.error('Error deleting:', error)
                alert('Failed to delete')
            }
        }
    }

    if (loading) {
        return (
            <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: 'calc(100vh - 128px)', paddingTop: '24px' }}>
                <div className="mb-6" style={{ marginTop: '20px', marginBottom: '20px' }}>
                    <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                        <FiLink className="text-blue-600" size={24} />
                        Faculty Course Allocation
                    </h1>
                </div>
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 text-center text-gray-500">
                    Loading allocations...
                </div>
            </div>
        )
    }

    return (
        <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: 'calc(100vh - 128px)', paddingTop: '24px' }}>
            {/* Header */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <div className="flex items-center gap-2">
                    <FiLink className="text-blue-600" size={24} />
                    <h1 className="text-2xl font-bold text-gray-800" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                        Faculty Course Allocation
                    </h1>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={handleAllocateCourse}
                        className="inline-flex items-center justify-center px-4 py-2 rounded-md text-sm font-medium transition-colors"
                        style={{
                            height: '40px',
                            minWidth: '140px',
                            backgroundColor: '#2563EB',
                            color: '#FFFFFF',
                            border: 'none'
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                    >
                        <FiPlus size={18} style={{ marginRight: '8px' }} />
                        Allocate Course
                    </button>
                </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="bg-white rounded-lg shadow-sm mb-6" style={{ padding: '16px', border: '1px solid #e5e7eb' }}>
                <div className="flex flex-wrap items-end gap-4">
                    {/* Department Dropdown */}
                    <div className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-gray-500">Department</span>
                        <select
                            value={selectedDepartment}
                            onChange={(e) => setSelectedDepartment(e.target.value)}
                            className="border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            style={{
                                padding: '8px 12px',
                                height: '36px',
                                fontSize: '14px',
                                minWidth: '160px',
                                backgroundColor: '#FFFFFF'
                            }}
                        >
                            <option value="all">All Departments</option>
                            {departmentOptions.map((dept) => (
                                <option key={dept.department_id} value={dept.department_name}>
                                    {dept.department_name}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Program Dropdown */}
                    <div className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-gray-500">Program</span>
                        <select
                            value={selectedProgram}
                            onChange={(e) => setSelectedProgram(e.target.value)}
                            className="border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            style={{
                                padding: '8px 12px',
                                height: '36px',
                                fontSize: '14px',
                                minWidth: '160px',
                                backgroundColor: '#FFFFFF'
                            }}
                        >
                            <option value="all">All Programs</option>
                            {programOptions
                                .filter((prog) =>
                                    selectedDepartment === 'all'
                                        ? true
                                        : prog.department_id === departmentOptions.find(
                                            (dept) => dept.department_name === selectedDepartment
                                        )?.department_id
                                )
                                .map((prog) => (
                                    <option key={prog.program_id} value={prog.program_name}>
                                        {prog.program_name}
                                    </option>
                                ))}
                        </select>
                    </div>

                    {/* Course Dropdown */}
                    <div className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-gray-500">Course</span>
                        <select
                            value={selectedCourse}
                            onChange={(e) => setSelectedCourse(e.target.value)}
                            className="border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            style={{
                                padding: '8px 12px',
                                height: '36px',
                                fontSize: '14px',
                                minWidth: '160px',
                                backgroundColor: '#FFFFFF'
                            }}
                        >
                            <option value="all">All Courses</option>
                            {courseOptions
                                .filter((course) => {
                                    if (selectedDepartment !== 'all') {
                                        const deptId = departmentOptions.find(
                                            (dept) => dept.department_name === selectedDepartment
                                        )?.department_id
                                        if (deptId && course.department_id !== deptId) {
                                            return false
                                        }
                                    }
                                    if (selectedProgram !== 'all') {
                                        const prog = programOptions.find(
                                            (p) => p.program_name === selectedProgram
                                        )
                                        if (prog && course.program_id !== prog.program_id) {
                                            return false
                                        }
                                    }
                                    return true
                                })
                                .map((course) => (
                                    <option key={course.course_id} value={course.course_code}>
                                        {course.course_code}
                                    </option>
                                ))}
                        </select>
                    </div>

                    {/* Search Input */}
                    <div className="flex flex-col gap-1" style={{ minWidth: '200px' }}>
                        <span className="text-xs font-medium text-gray-500">Search</span>
                        <div className="relative">
                            <FiSearch
                                className="absolute top-1/2 transform -translate-y-1/2 text-gray-400"
                                style={{ fontSize: '18px', left: '12px', pointerEvents: 'none' }}
                            />
                            <input
                                type="text"
                                placeholder="Search"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                style={{
                                    height: '36px',
                                    paddingLeft: '40px',
                                    paddingRight: '12px',
                                    fontSize: '14px'
                                }}
                            />
                        </div>
                    </div>

                    {/* Filter Button */}
                    <button
                        type="button"
                        onClick={handleFilter}
                        className="inline-flex items-center justify-center px-4 py-2 rounded-md text-sm font-medium transition-colors"
                        style={{
                            height: '36px',
                            minWidth: '100px',
                            backgroundColor: '#1e3a8a',
                            color: '#FFFFFF',
                            border: 'none'
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1e40af')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#1e3a8a')}
                    >
                        <FiSearch />
                        Filter
                    </button>
                </div>
            </div>

            {/* Current Course Allocations Table */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto" style={{ padding: '16px' }}>
                    <table className="w-full text-base">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left font-medium text-gray-600" style={{ fontSize: '14px', fontWeight: 600 }}>
                                    Faculty Name
                                </th>
                                <th className="px-6 py-3 text-left font-medium text-gray-600" style={{ fontSize: '14px', fontWeight: 600 }}>
                                    Course Code
                                </th>
                            <th className="px-6 py-3 text-left font-medium text-gray-600" style={{ fontSize: '14px', fontWeight: 600 }}>
                                Course Title
                            </th>
                            <th className="px-6 py-3 text-left font-medium text-gray-600" style={{ fontSize: '14px', fontWeight: 600 }}>
                                Program
                            </th>
                                <th className="px-6 py-3 text-left font-medium text-gray-600" style={{ fontSize: '14px', fontWeight: 600 }}>
                                    Department
                                </th>
                                <th className="px-6 py-3 text-right font-medium text-gray-600" style={{ fontSize: '14px', fontWeight: 600 }}>
                                    Actions
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {paginatedData.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={5}
                                        className="px-6 py-8 text-center text-gray-500"
                                        style={{ fontSize: '14px' }}
                                    >
                                        No course allocations found.
                                    </td>
                                </tr>
                            ) : (
                                paginatedData.map((item, index) => (
                                    <tr
                                        key={item.id}
                                        className="hover:bg-gray-50"
                                        style={{ 
                                            borderBottom: index < paginatedData.length - 1 ? '1px solid #e5e7eb' : 'none'
                                        }}
                                    >
                                        <td className="px-6 font-medium text-gray-900" style={{ fontSize: '14px', paddingTop: '16px', paddingBottom: '16px' }}>
                                            {item.faculty_name || 'N/A'}
                                        </td>
                                        <td className="px-6 text-gray-700" style={{ fontSize: '14px', paddingTop: '16px', paddingBottom: '16px' }}>
                                            {item.course_code || 'N/A'}
                                        </td>
                                        <td className="px-6 text-gray-700" style={{ fontSize: '14px', paddingTop: '16px', paddingBottom: '16px' }}>
                                            {item.course_title || 'N/A'}
                                        </td>
                                        <td className="px-6 text-gray-700" style={{ fontSize: '14px', paddingTop: '16px', paddingBottom: '16px' }}>
                                            {item.program_name || 'N/A'}
                                        </td>
                                        <td className="px-6 text-gray-700" style={{ fontSize: '14px', paddingTop: '16px', paddingBottom: '16px' }}>
                                            {item.department || 'N/A'}
                                        </td>
                                        <td className="px-6 text-right" style={{ paddingTop: '16px', paddingBottom: '16px' }}>
                                            <div className="flex items-center justify-end gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleEdit(item)}
                                                    className="inline-flex items-center justify-center px-3 py-1.5 rounded-md text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors"
                                                    style={{
                                                        minWidth: '70px',
                                                        height: '32px',
                                                        fontSize: '13px'
                                                    }}
                                                >
                                                    <FiEdit size={14} style={{ marginRight: '4px' }} />
                                                    Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemove(item)}
                                                    className="inline-flex items-center justify-center px-3 py-1.5 rounded-md text-xs font-medium text-red-600 border border-red-200 hover:bg-red-50 transition-colors"
                                                    style={{
                                                        minWidth: '80px',
                                                        height: '32px',
                                                        fontSize: '13px'
                                                    }}
                                                >
                                                    <FiTrash2 size={14} style={{ marginRight: '4px' }} />
                                                    Remove
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between">
                    <div className="text-sm text-gray-600" style={{ fontSize: '14px' }}>
                        Showing {startIndex + 1} to {Math.min(endIndex, filteredData.length)} of {filteredData.length} entries
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                            disabled={currentPage === 1}
                            className="px-3 py-1.5 rounded-md text-sm font-medium border border-gray-300 transition-colors"
                            style={{
                                backgroundColor: currentPage === 1 ? '#f3f4f6' : '#FFFFFF',
                                color: currentPage === 1 ? '#9ca3af' : '#374151',
                                cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                                fontSize: '13px'
                            }}
                        >
                            Previous
                        </button>
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                            <button
                                key={page}
                                type="button"
                                onClick={() => setCurrentPage(page)}
                                className="px-3 py-1.5 rounded-md text-sm font-medium transition-colors"
                                style={{
                                    minWidth: '36px',
                                    height: '32px',
                                    backgroundColor: currentPage === page ? '#2563EB' : '#FFFFFF',
                                    color: currentPage === page ? '#FFFFFF' : '#374151',
                                    border: currentPage === page ? 'none' : '1px solid #e5e7eb',
                                    fontSize: '13px'
                                }}
                            >
                                {page}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                            disabled={currentPage === totalPages}
                            className="px-3 py-1.5 rounded-md text-sm font-medium border border-gray-300 transition-colors"
                            style={{
                                backgroundColor: currentPage === totalPages ? '#f3f4f6' : '#FFFFFF',
                                color: currentPage === totalPages ? '#9ca3af' : '#374151',
                                cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                                fontSize: '13px'
                            }}
                        >
                            Next
                        </button>
                    </div>
                </div>
            </div>

            {/* Allocate Course Modal */}
            {showModal && (
                <div
                    className="modal-overlay"
                    onClick={(e) => e.target === e.currentTarget && setShowModal(false)}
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
                            maxWidth: '720px',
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
                                Faculty Course
                            </h2>
                            <button
                                type="button"
                                onClick={handleCancel}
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
                        <form onSubmit={handleSubmit} style={{ padding: '20px 24px' }}>
                            {/* Department + Program */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Department
                                    </label>
                                    <select
                                        required
                                        value={formData.department_id}
                                        onChange={(e) =>
                                            setFormData({ ...formData, department_id: e.target.value })
                                        }
                                        className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                        style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                    >
                                        <option value="">- Select Department -</option>
                                        {departmentOptions.map((dept) => (
                                            <option key={dept.department_id} value={dept.department_id}>
                                                {dept.department_name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Program
                                    </label>
                                    <select
                                        required
                                        value={formData.program_id}
                                        onChange={(e) =>
                                            setFormData({ ...formData, program_id: e.target.value })
                                        }
                                        className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                        style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                    >
                                        <option value="">- Select Program -</option>
                                        {programOptions
                                            .filter((prog) =>
                                                !formData.department_id
                                                    ? true
                                                    : prog.department_id === parseInt(formData.department_id, 10)
                                            )
                                            .map((prog) => (
                                                <option key={prog.program_id} value={prog.program_id}>
                                                    {prog.program_name}
                                                </option>
                                            ))}
                                    </select>
                                </div>
                            </div>

                            {/* Select Batch - before Course so courses are filtered by batch's semester */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Select Batch
                                </label>
                                <select
                                    required
                                    value={formData.batch_id}
                                    onChange={(e) => setFormData({ ...formData, batch_id: e.target.value, course_id: '' })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                >
                                    <option value="">- Select Batch -</option>
                                    {availableBatches.map((batch) => (
                                        <option key={batch.batch_id} value={batch.batch_id}>
                                            {batch.batch_name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Select Course - only courses for selected batch's semester */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Select Course
                                </label>
                                <select
                                    required
                                    value={formData.course_id}
                                    onChange={(e) => setFormData({ ...formData, course_id: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                    disabled={!formData.batch_id || loadingCoursesByBatch}
                                >
                                    <option value="">
                                        {!formData.batch_id
                                            ? '- Select Batch first -'
                                            : loadingCoursesByBatch
                                                ? 'Loading courses...'
                                                : '- Select Course -'}
                                    </option>
                                    {coursesByBatch.map((course) => (
                                        <option key={course.course_id} value={course.course_id}>
                                            {course.course_code} - {course.course_title}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Class and Semester */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Class
                                    </label>
                                    <select
                                        required
                                        value={formData.class_id}
                                        onChange={(e) => setFormData({ ...formData, class_id: e.target.value })}
                                        className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                        style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                    >
                                        <option value="">- Select Class -</option>
                                        {availableClasses.map((cls) => (
                                            <option key={cls.class_id} value={cls.class_id}>
                                                {cls.class_name} {cls.batch_name ? `(${cls.batch_name})` : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Semester
                                    </label>
                                    <select
                                        value={formData.semester_id}
                                        onChange={(e) => setFormData({ ...formData, semester_id: e.target.value })}
                                        className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                        style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                    >
                                        <option value="">- Select Semester (Optional) -</option>
                                        {semesters.map((sem) => (
                                            <option key={sem.semester_id} value={sem.semester_id}>
                                                {sem.semester_name || `Semester ${sem.semester_number}`}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Select Faculty */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Select Faculty
                                </label>
                                <select
                                    required
                                    value={formData.faculty_id}
                                    onChange={(e) => setFormData({ ...formData, faculty_id: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                >
                                    <option value="">- Select Faculty -</option>
                                    {faculties.map((faculty) => (
                                        <option key={faculty.faculty_id} value={faculty.faculty_id}>
                                            {faculty.first_name} {faculty.last_name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Notes */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Notes
                                </label>
                                <textarea
                                    value={formData.notes}
                                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                    placeholder="Enter any notes here..."
                                    style={{ 
                                        padding: '10px 14px', 
                                        minHeight: '100px',
                                        fontSize: '14px',
                                        resize: 'vertical'
                                    }}
                                />
                            </div>
                            
                            {/* Action Buttons - Bottom Right */}
                            <div className="flex justify-end gap-3 pt-4">
                                <button
                                    type="button"
                                    onClick={handleCancel}
                                    className="inline-flex items-center justify-center px-4 py-2 rounded-md text-sm font-medium transition-colors"
                                    style={{
                                        minWidth: '100px',
                                        height: '40px',
                                        backgroundColor: '#FFFFFF',
                                        color: '#374151',
                                        border: '1px solid #e5e7eb'
                                    }}
                                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f9fafb')}
                                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#FFFFFF')}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="bg-blue-600 hover:bg-blue-700 font-medium transition-colors shadow-sm btn-primary"
                                    style={{
                                        minWidth: '120px',
                                        height: '40px',
                                        padding: '0 20px',
                                        borderRadius: '8px',
                                        border: 'none',
                                        color: '#ffffff',
                                        fontSize: '14px'
                                    }}
                                >
                                    Allocate
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}

export default FacultyCourseAllocation
