import { useState, useEffect } from 'react'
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
const DEPT_API = 'http://127.0.0.1:5001/api/departments'

const Course = () => {
    const [data, setData] = useState([])
    const [programs, setPrograms] = useState([])
    const [semesters, setSemesters] = useState([])
    const [departments, setDepartments] = useState([])
    const [loading, setLoading] = useState(true)
    const [showModal, setShowModal] = useState(false)
    const [editingItem, setEditingItem] = useState(null)
    const [searchTerm, setSearchTerm] = useState('')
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

    useEffect(() => {
        fetchData()
        fetchPrograms()
        fetchSemesters()
        fetchDepartments()
    }, [])

    const fetchData = async () => {
        try {
            const response = await fetch(API_BASE)
            const result = await response.json()
            setData(result)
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

    const fetchSemesters = async () => {
        try {
            const response = await fetch(SEM_API)
            const result = await response.json()
            setSemesters(result)
        } catch (error) {
            console.error('Error fetching semesters:', error)
        }
    }

    const fetchDepartments = async () => {
        try {
            const response = await fetch(DEPT_API)
            const result = await response.json()
            setDepartments(result.filter(d => d.status === 'active'))
        } catch (error) {
            console.error('Error fetching departments:', error)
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

    const handleSubmit = async (e) => {
        e.preventDefault()
        try {
            const url = editingItem ? `${API_BASE}/${editingItem.course_id}` : API_BASE
            const method = editingItem ? 'PUT' : 'POST'
            const payload = {
                ...formData,
                program_id: parseInt(formData.program_id),
                semester_id: parseInt(formData.semester_id),
                department_id: parseInt(formData.department_id),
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
        if (!term) return true
        return (
            item.course_code?.toLowerCase().includes(term) ||
            item.course_title?.toLowerCase().includes(term) ||
            item.program_name?.toLowerCase().includes(term) ||
            item.semester_name?.toLowerCase().includes(term)
        )
    })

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
            <div className="mb-6" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    <FiBook className="text-blue-600" size={24} />
                    Course Management
                </h1>
            </div>

            {/* Search + view toggle + Add Course bar */}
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
                        placeholder="Search courses..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pr-4 py-2 rounded-md text-sm border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        style={{ height: '40px', paddingLeft: '40px' }}
                    />
                </div>

                {/* Right side: view toggles + Add Course */}
                <div className="flex items-center" style={{ marginLeft: '16px', gap: '8px' }}>
                    {/* Card view toggle */}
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

                    {/* Table view toggle */}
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

                    {/* Add Course button */}
                    <button
                        onClick={handleCreate}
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
                        <FiPlus className="mr-1" />
                        Add Course
                    </button>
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

                                    {/* Program + semester */}
                                    <div className="text-sm text-gray-700 space-y-1 mb-2">
                                        <p>
                                            <span className="font-medium">Program: </span>
                                            {item.program_name || '-'}
                                        </p>
                                        <p>
                                            <span className="font-medium">Semester: </span>
                                            {item.semester_name || '-'}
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
                                    <div className="flex items-center justify-end gap-3 mt-2">
                                        <button
                                            type="button"
                                            onClick={() => handleEdit(item)}
                                            className="inline-flex items-center justify-center rounded-md text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors"
                                            style={{ padding: '8px 14px' }}
                                        >
                                            Edit
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(item.course_id)}
                                            className="inline-flex items-center justify-center rounded-md text-xs font-medium text-red-600 border border-red-200 hover:bg-red-50 transition-colors"
                                            style={{ padding: '8px 14px' }}
                                        >
                                            Delete
                                        </button>
                                    </div>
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
                                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Actions
                                </th>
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
                                                {item.semester_name || '-'}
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
                                            <td className="px-6 py-3 whitespace-nowrap text-right text-sm font-medium">
                                                <button
                                                    onClick={() => handleEdit(item)}
                                                    className="text-blue-600 hover:text-blue-900 mr-4"
                                                >
                                                    <FiEdit />
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(item.course_id)}
                                                    className="text-red-600 hover:text-red-900"
                                                >
                                                    <FiTrash2 />
                                                </button>
                                            </td>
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
                        <form onSubmit={handleSubmit} style={{ padding: '20px 24px' }}>
                            {/* Program + Semester */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Program *
                                    </label>
                                    <select
                                        required
                                        value={formData.program_id}
                                        onChange={(e) => setFormData({ ...formData, program_id: e.target.value })}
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
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Semester *
                                    </label>
                                    <select
                                        required
                                        value={formData.semester_id}
                                        onChange={(e) => setFormData({ ...formData, semester_id: e.target.value })}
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
                                </div>
                            </div>

                            {/* Department */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Department *
                                </label>
                                <select
                                    required
                                    value={formData.department_id}
                                    onChange={(e) => setFormData({ ...formData, department_id: e.target.value })}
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
                                    <option value="">Select Department</option>
                                    {departments.map((dept) => (
                                        <option key={dept.department_id} value={dept.department_id}>
                                            {dept.department_name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Course Code + Title */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Course Code *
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
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Course Title *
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
                            </div>

                            {/* Course Type */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Course Type *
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
                            </div>

                            {/* Hours */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Theory Hours
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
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
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Practical Hours
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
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
