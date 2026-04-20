import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import {
    FiBook,
    FiPlus,
    FiEdit,
    FiTrash2,
    FiX,
    FiSearch,
    FiGrid as FiGridIcon,
    FiList
} from 'react-icons/fi'

const API_BASE = 'http://127.0.0.1:5001/api/courses'
const PROG_API = 'http://127.0.0.1:5001/api/programs'
const SEM_API = 'http://127.0.0.1:5001/api/semesters'

const Course = () => {
    const [data, setData] = useState([])
    const [departments, setDepartments] = useState([])
    const [programs, setPrograms] = useState([])
    const [semesters, setSemesters] = useState([])
    const [loading, setLoading] = useState(true)
    const [showModal, setShowModal] = useState(false)
    const [editingItem, setEditingItem] = useState(null)
    const [searchTerm, setSearchTerm] = useState('')
    const [filterDepartment, setFilterDepartment] = useState('')
    const [filterProgram, setFilterProgram] = useState('')
    const [filterSemester, setFilterSemester] = useState('')
    const [viewMode, setViewMode] = useState('card') // 'card' or 'table'
    const [formData, setFormData] = useState({
        program_id: '',
        semester_id: '',
        department_id: '',
        course_code: '',
        course_title: '',
        course_type: 'Theory',
        theory_hours: 0,
        practical_hours: 0,
        description: '',
        status: 'active'
    })
    const [errors, setErrors] = useState({})

    useEffect(() => {
        fetchData()
        fetchPrograms()
        fetchDepartments()
        fetchSemesters()
    }, [])

    const fetchData = async () => {
        try {
            const response = await fetch(API_BASE)
            const result = await response.json()
            const sorted = Array.isArray(result)
                ? [...result].sort((a, b) => {
                      const aDate = a.created_at ? new Date(a.created_at).getTime() : 0
                      const bDate = b.created_at ? new Date(b.created_at).getTime() : 0
                      return bDate - aDate
                  })
                : []
            setData(sorted)
        } catch (error) {
            console.error('Error fetching data:', error)
        } finally {
            setLoading(false)
        }
    }

    const fetchPrograms = async () => {
        try {
            const response = await fetch(PROG_API)
            const result = await response.json()
            setPrograms(result.filter(p => p.status === 'active'))
        } catch (error) {
            console.error('Error fetching programs:', error)
        }
    }

    const fetchDepartments = async () => {
        try {
            const response = await fetch('http://127.0.0.1:5001/api/departments')
            const result = await response.json()
            setDepartments(Array.isArray(result) ? result.filter((d) => d.status === 'active') : [])
        } catch (error) {
            console.error('Error fetching departments:', error)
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

    const handleCreate = () => {
        setEditingItem(null)
        setFormData({
            program_id: '',
            semester_id: '',
            department_id: '',
            course_code: '',
            course_title: '',
            course_type: 'Theory',
            theory_hours: 0,
            practical_hours: 0,
            description: '',
            status: 'active'
        })
        setErrors({})
        setShowModal(true)
    }

    const handleEdit = (item) => {
        setEditingItem(item)
        setFormData({
            program_id: item.program_id || '',
            semester_id: item.semester_id || '',
            department_id: item.department_id || '',
            course_code: item.course_code || '',
            course_title: item.course_title || '',
            course_type: item.course_type || 'Theory',
            theory_hours: item.theory_hours || 0,
            practical_hours: item.practical_hours || 0,
            description: item.description || '',
            status: item.status || 'active'
        })
        setErrors({})
        setShowModal(true)
    }

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this course?')) {
            return
        }
        try {
            const response = await fetch(`${API_BASE}/${id}`, { method: 'DELETE' })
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

    const validateForm = () => {
        const validationErrors = {}
        if (!formData.program_id) validationErrors.program_id = 'Program selection is required.'
        if (!formData.semester_id) validationErrors.semester_id = 'Semester selection is required.'
        if (!formData.course_code?.trim()) validationErrors.course_code = 'Course code is required.'
        if (!formData.course_title?.trim()) validationErrors.course_title = 'Course title is required.'
        if (!formData.course_type) validationErrors.course_type = 'Course type is required.'
        const theoryHours = Number(formData.theory_hours)
        const practicalHours = Number(formData.practical_hours)
        if (Number.isNaN(theoryHours) || theoryHours < 0) {
            validationErrors.theory_hours = 'Enter valid theory hours.'
        }
        if (Number.isNaN(practicalHours) || practicalHours < 0) {
            validationErrors.practical_hours = 'Enter valid practical hours.'
        }
        setErrors(validationErrors)
        return Object.keys(validationErrors).length === 0
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (!validateForm()) {
            return
        }
        try {
            const url = editingItem ? `${API_BASE}/${editingItem.course_id}` : API_BASE
            const method = editingItem ? 'PUT' : 'POST'
            const selectedProgram = programs.find(
                (prog) => prog.program_id === parseInt(formData.program_id, 10)
            )
            const semesterId = formData.semester_id
                ? parseInt(formData.semester_id, 10)
                : semesters[0]?.semester_id || null
            const payload = {
                ...formData,
                program_id: parseInt(formData.program_id),
                semester_id: semesterId,
                department_id: selectedProgram ? selectedProgram.department_id : parseInt(formData.department_id) || null,
                theory_hours: parseInt(formData.theory_hours) || 0,
                practical_hours: parseInt(formData.practical_hours) || 0
            }
            const response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            })
            if (response.ok) {
                setShowModal(false)
                fetchData()
                alert(editingItem ? 'Successfully updated' : 'Successfully added')
            } else {
                const error = await response.json()
                alert(error.error || 'Failed to save')
            }
        } catch (error) {
            console.error('Error saving:', error)
            alert('Failed to save')
        }
    }

    const filteredData = data.filter((item) => {
        const term = searchTerm.toLowerCase()
        const matchesSearch =
            term === '' ||
            item.course_code?.toLowerCase().includes(term) ||
            item.course_title?.toLowerCase().includes(term) ||
            item.program_name?.toLowerCase().includes(term)
        const matchesDepartment = !filterDepartment || String(item.department_id) === filterDepartment
        const matchesProgram = !filterProgram || String(item.program_id) === filterProgram
        const matchesSemester = !filterSemester || String(item.semester_id) === filterSemester
        return matchesSearch && matchesDepartment && matchesProgram && matchesSemester
    })

    const { user } = useAuth()
    const isAdmin = (user?.userType || '').toLowerCase() === 'admin'

    if (loading) {
        return (
            <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
                <div className="flex items-center justify-center h-64">
                    <div className="text-gray-500">Loading courses...</div>
                </div>
            </div>
        )
    }

    return (
        <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
            {/* Page title */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <div className="flex items-center gap-2">
                    <FiBook className="text-blue-600" size={24} />
                    <h1 className="text-2xl font-bold text-gray-800" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    Course Management
                </h1>
            </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setViewMode('card')}
                        style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '6px',
                            border: '1px solid #e5e7eb',
                            backgroundColor: viewMode === 'card' ? '#2563EB' : '#ffffff',
                            color: viewMode === 'card' ? '#ffffff' : '#4b5563',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer'
                        }}
                    >
                        <FiGridIcon size={16} />
                    </button>
                    <button
                        type="button"
                        onClick={() => setViewMode('table')}
                        style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '6px',
                            border: '1px solid #e5e7eb',
                            backgroundColor: viewMode === 'table' ? '#2563EB' : '#ffffff',
                            color: viewMode === 'table' ? '#ffffff' : '#4b5563',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer'
                        }}
                    >
                        <FiList size={16} />
                    </button>
                    {isAdmin && (
                    <button
                            type="button"
                        onClick={handleCreate}
                        className="inline-flex items-center justify-center px-4 py-2 rounded-md text-sm font-medium transition-colors"
                        style={{
                            height: '40px',
                            minWidth: '140px',
                            backgroundColor: '#2563EB',
                            color: '#FFFFFF',
                            border: 'none'
                        }}
                    >
                            <FiPlus size={18} style={{ marginRight: '8px' }} />
                        Add Course
                    </button>
                    )}
                </div>
            </div>

            {/* Search + view toggle + Add Course bar */}
            <div
                className="bg-white rounded-lg shadow-sm mb-6 flex flex-wrap items-center gap-3"
                style={{ padding: '12px 16px', border: '1px solid #e5e7eb' }}
            >
                <div className="flex flex-col" style={{ minWidth: '200px' }}>
                    <span className="text-xs font-medium text-gray-500 mb-1">Search</span>
                    <div className="relative">
                        <FiSearch
                            className="absolute top-1/2 transform -translate-y-1/2 text-gray-400"
                            style={{ fontSize: '18px', left: '10px' }}
                        />
                        <input
                            type="text"
                            placeholder="Search courses..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pr-4 py-2 rounded-md text-sm border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            style={{ height: '40px', paddingLeft: '40px' }}
                        />
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-6">
                    <div className="flex flex-col text-xs font-medium text-gray-500">
                        <span className="mb-1">Department</span>
                        <select
                            value={filterDepartment}
                            onChange={(e) => {
                                setFilterDepartment(e.target.value)
                                setFilterProgram('')
                            }}
                            className="rounded-md border border-gray-300 bg-white text-sm"
                            style={{ minWidth: '160px', padding: '6px 10px' }}
                        >
                            <option value="">All Departments</option>
                            {departments.map((dept) => (
                                <option key={dept.department_id} value={dept.department_id}>
                                    {dept.department_name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="flex flex-col text-xs font-medium text-gray-500">
                        <span className="mb-1">Program</span>
                        <select
                            value={filterProgram}
                            onChange={(e) => setFilterProgram(e.target.value)}
                            className="rounded-md border border-gray-300 bg-white text-sm"
                            style={{ minWidth: '160px', padding: '6px 10px' }}
                        >
                            <option value="">All Programs</option>
                            {programs
                                .filter((prog) =>
                                    filterDepartment ? String(prog.department_id) === filterDepartment : true
                                )
                                .map((prog) => (
                                    <option key={prog.program_id} value={prog.program_id}>
                                        {prog.program_name}
                                    </option>
                                ))}
                        </select>
                    </div>
                    <div className="flex flex-col text-xs font-medium text-gray-500">
                        <span className="mb-1">Semester</span>
                        <select
                            value={filterSemester}
                            onChange={(e) => setFilterSemester(e.target.value)}
                            className="rounded-md border border-gray-300 bg-white text-sm"
                            style={{ minWidth: '160px', padding: '6px 10px' }}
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

            {/* Course listing - card or table view */}
            {viewMode === 'card' ? (
                Array.isArray(filteredData) && filteredData.length > 0 ? (
                    <div className="grid grid-cols-2" style={{ columnGap: '24px', rowGap: '24px' }}>
                        {filteredData.map((item) => {
                            const totalHours =
                                item.total_hours ||
                                (item.theory_hours || 0) + (item.practical_hours || 0)
                            return (
                                <div
                                    key={item.course_id}
                                    className="bg-white rounded-lg shadow-sm hover:shadow-md transition-all duration-200"
                                    style={{
                                        padding: '20px 24px',
                                        border: '1px solid #e5e7eb',
                                        backgroundColor: '#ffffff'
                                    }}
                                >
                                    {/* Code + title */}
                                    <h3
                                        className="text-base font-bold text-gray-900 mb-1"
                                        style={{ fontSize: '16px', fontWeight: 700 }}
                                    >
                                        {item.course_code}
                                    </h3>
                                    <p className="text-sm text-gray-700 mb-2">
                                        {item.course_title}
                                    </p>

                                    {/* Program + Semester */}
                                    <div className="text-sm text-gray-700 space-y-1 mb-2">
                                        <p>
                                            <span className="font-medium">Program: </span>
                                            {item.program_name || '-'}
                                        </p>
                                        <p>
                                            <span className="font-medium">Semester: </span>
                                            {item.semester_name || `Semester ${item.semester_id || '-'}`}
                                        </p>
                                    </div>

                                    {/* Type + hours */}
                                    <div className="text-sm text-gray-700 space-y-1 mb-3">
                                        <p>
                                            <span className="font-medium">Type: </span>
                                            {item.course_type}
                                        </p>
                                        <p>
                                            <span className="font-medium">Hours: </span>
                                            {totalHours}h
                                        </p>
                                    </div>

                                    {/* Status */}
                                    <div className="mb-3">
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                                item.status === 'active'
                                                    ? 'bg-green-100 text-green-800'
                                                    : 'bg-gray-100 text-gray-800'
                                            }`}
                                        >
                                            {item.status}
                                        </span>
                                    </div>

                                    {/* Actions */}
                                {isAdmin && (
                                    <div className="flex items-center justify-end gap-6 mt-2">
                                        <button
                                            type="button"
                                            onClick={() => handleEdit(item)}
                                            className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800 focus:outline-none"
                                        >
                                            <FiEdit className="h-4 w-4" />
                                            <span>Edit</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(item.course_id)}
                                            className="inline-flex items-center gap-1 text-sm text-red-600 hover:text-red-800 focus:outline-none"
                                            style={{ marginLeft: '10px' }}
                                        >
                                            <FiTrash2 className="h-4 w-4" />
                                            <span>Delete</span>
                                        </button>
                                    </div>
                                )}
                                </div>
                            )
                        })}
                    </div>
                ) : (
                    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 text-center text-gray-500">
                        No courses found. Click "Add Course" to create one.
                    </div>
                )
            ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
                    <table className="w-full text-base">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Course Code
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Course Title
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Program
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Semester
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Type
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Hours
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Status
                                </th>
                                {isAdmin && (
                                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Actions
                                </th>
                                )}
                            </tr>
                        </thead>
                        <tbody>
                            {filteredData.length === 0 ? (
                                <tr style={{ borderBottom: '2px solid #e5e7eb' }}>
                                    <td
                                        colSpan={8}
                                        className="px-6 py-4 text-center text-gray-500"
                                        style={{ fontSize: '14px' }}
                                    >
                                        No courses found.
                                    </td>
                                </tr>
                            ) : (
                                filteredData.map((item) => {
                                    const totalHours =
                                        item.total_hours ||
                                        (item.theory_hours || 0) +
                                            (item.practical_hours || 0)
                                    return (
                                        <tr
                                            key={item.course_id}
                                            className="hover:bg-gray-50"
                                            style={{ borderBottom: '2px solid #e5e7eb' }}
                                        >
                                            <td
                                                className="px-6 py-3 whitespace-nowrap text-sm font-medium text-gray-900"
                                                style={{ fontSize: '14px' }}
                                            >
                                                {item.course_code}
                                            </td>
                                            <td
                                                className="px-6 py-3 text-sm text-gray-900"
                                                style={{ fontSize: '14px' }}
                                            >
                                                {item.course_title}
                                            </td>
                                            <td
                                                className="px-6 py-3 whitespace-nowrap text-sm text-gray-500"
                                                style={{ fontSize: '14px' }}
                                            >
                                                {item.program_name || '-'}
                                            </td>
                                            <td
                                                className="px-6 py-3 whitespace-nowrap text-sm text-gray-500"
                                                style={{ fontSize: '14px' }}
                                            >
                                                {item.semester_name || `Semester ${item.semester_id || '-'}`}
                                            </td>
                                            <td
                                                className="px-6 py-3 whitespace-nowrap text-sm text-gray-500"
                                                style={{ fontSize: '14px' }}
                                            >
                                                {item.course_type}
                                            </td>
                                            <td
                                                className="px-6 py-3 whitespace-nowrap text-sm text-gray-500"
                                                style={{ fontSize: '14px' }}
                                            >
                                                {totalHours}h
                                            </td>
                                            <td className="px-6 py-3 whitespace-nowrap">
                                                <span
                                                    className={`px-2 py-0.5 text-[13px] rounded-full font-semibold ${
                                                        item.status === 'active'
                                                            ? 'bg-green-100 text-green-800'
                                                            : 'bg-gray-100 text-gray-800'
                                                    }`}
                                                >
                                                    {item.status}
                                                </span>
                                            </td>
                                        {isAdmin && (
                                            <td className="px-6 py-3 whitespace-nowrap text-right text-sm font-medium">
                                                <div className="flex items-center justify-end gap-4">
                                                <button
                                                    onClick={() => handleEdit(item)}
                                                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 focus:outline-none"
                                                >
                                                        <FiEdit className="w-4 h-4" />
                                                        <span>Edit</span>
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(item.course_id)}
                                                        className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-800 focus:outline-none"
                                                        style={{ marginLeft: '10px' }}
                                                >
                                                        <FiTrash2 className="w-4 h-4" />
                                                        <span>Delete</span>
                                                </button>
                                                </div>
                                            </td>
                                        )}
                                        </tr>
                                    )
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            )}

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
                            maxWidth: '840px',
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
                                {editingItem ? 'Edit Course' : 'Add Course'}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowModal(false)}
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
                        <form
                            onSubmit={handleSubmit}
                                        style={{
                                padding: '20px 24px',
                                maxHeight: 'calc(100vh - 200px)',
                                overflowY: 'auto'
                                    }}
                        >
                            {/* Course Code + Title */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Course Code <span className="text-red-600">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.course_code}
                                        onChange={(e) =>
                                            setFormData({
                                                ...formData,
                                                course_code: e.target.value.toUpperCase()
                                            })
                                        }
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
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
                                        placeholder="e.g., CS101"
                                    />
                                </div>
                                {errors.course_code && (
                                    <p className="text-xs text-red-600 mt-1">{errors.course_code}</p>
                                )}
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Course Title <span className="text-red-600">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.course_title}
                                        onChange={(e) =>
                                            setFormData({ ...formData, course_title: e.target.value })
                                        }
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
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
                                        placeholder="e.g., Introduction to Programming"
                                    />
                                </div>
                                {errors.course_title && (
                                    <p className="text-xs text-red-600 mt-1">{errors.course_title}</p>
                                )}
                            </div>

                            {/* Course Type */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Course Type <span className="text-red-600">*</span>
                                </label>
                                <select
                                    required
                                    value={formData.course_type}
                                    onChange={(e) => setFormData({ ...formData, course_type: e.target.value })}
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
                                    <option value="Theory">Theory</option>
                                    <option value="Practical">Practical</option>
                                    <option value="Lab">Lab</option>
                                    <option value="Project">Project</option>
                                    <option value="Seminar">Seminar</option>
                                    <option value="Elective">Elective</option>
                                </select>
                                {errors.course_type && (
                                    <p className="text-xs text-red-600 mt-1">{errors.course_type}</p>
                                )}
                            </div>

                            {/* Hours */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Theory Hours <span className="text-red-600">*</span>
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                            required
                                        value={formData.theory_hours}
                                        onChange={(e) =>
                                            setFormData({
                                                ...formData,
                                                theory_hours: parseInt(e.target.value) || 0
                                            })
                                        }
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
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
                                    {errors.theory_hours && (
                                        <p className="text-xs text-red-600 mt-1">{errors.theory_hours}</p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Practical Hours <span className="text-red-600">*</span>
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                            required
                                        value={formData.practical_hours}
                                        onChange={(e) =>
                                            setFormData({
                                                ...formData,
                                                practical_hours: parseInt(e.target.value) || 0
                                            })
                                        }
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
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
                                    {errors.practical_hours && (
                                        <p className="text-xs text-red-600 mt-1">{errors.practical_hours}</p>
                                    )}
                                </div>
                            </div>

                            {/* Description */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Description
                                </label>
                                <textarea
                                    value={formData.description}
                                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                    style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        border: '1px solid #d1d5db',
                                        borderRadius: '6px',
                                        fontSize: '14px',
                                        minHeight: '72px',
                                        outline: 'none',
                                        transition: 'all 0.2s ease',
                                        resize: 'vertical'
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

                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Program <span className="text-red-600">*</span>
                                </label>
                                <select
                                    required
                                    value={formData.program_id}
                                    onChange={(e) => {
                                        const selectedProgram = programs.find(
                                            (prog) => prog.program_id === parseInt(e.target.value, 10)
                                        )
                                        setFormData({
                                            ...formData,
                                            program_id: e.target.value,
                                            department_id: selectedProgram ? selectedProgram.department_id : formData.department_id
                                        })
                                    }}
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
                                    <option value="">Select Program</option>
                                    {programs.map((prog) => (
                                        <option key={prog.program_id} value={prog.program_id}>
                                            {prog.program_name}
                                        </option>
                                    ))}
                                </select>
                                {errors.program_id && (
                                    <p className="text-xs text-red-600 mt-1">{errors.program_id}</p>
                                )}
                            </div>

                    {/* Semester - course is connected to semester */}
                    <div style={{ marginBottom: '16px' }}>
                        <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                            Semester <span className="text-red-600">*</span>
                        </label>
                        <select
                            required
                            value={formData.semester_id}
                            onChange={(e) =>
                                setFormData({ ...formData, semester_id: e.target.value })
                            }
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
                            <option value="">Select Semester</option>
                            {semesters.map((sem) => (
                                <option key={sem.semester_id} value={sem.semester_id}>
                                    {sem.semester_name || `Semester ${sem.semester_number}`}
                                </option>
                            ))}
                        </select>
                        {errors.semester_id && (
                            <p className="text-xs text-red-600 mt-1">{errors.semester_id}</p>
                        )}
                    </div>

                            {/* Status */}
                            <div style={{ marginBottom: '24px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Status
                                </label>
                                <select
                                    value={formData.status}
                                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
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
                                    <option value="active">Active</option>
                                    <option value="inactive">Inactive</option>
                                </select>
                            </div>

                            {/* Action Button */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '16px' }}>
                                <button
                                    type="submit"
                                    style={{
                                        padding: '10px 24px',
                                        backgroundColor: '#2563EB',
                                        color: '#FFFFFF',
                                        borderRadius: '6px',
                                        fontSize: '15px',
                                        fontWeight: '500',
                                        minWidth: '140px',
                                        height: '40px',
                                        border: 'none',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease',
                                        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                                    }}
                                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
                                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                                >
                                    {editingItem ? 'Update' : 'Create'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}

export default Course
