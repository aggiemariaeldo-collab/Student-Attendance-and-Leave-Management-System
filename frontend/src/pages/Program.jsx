import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import {
    FiBookOpen,
    FiPlus,
    FiEdit,
    FiTrash2,
    FiX,
    FiSearch,
    FiGrid as FiGridIcon,
    FiList
} from 'react-icons/fi'

const API_BASE = 'http://127.0.0.1:5001/api/programs'
const DEPT_API = 'http://127.0.0.1:5001/api/departments'

const Program = () => {
    const [data, setData] = useState([])
    const [departments, setDepartments] = useState([])
    const [loading, setLoading] = useState(true)
    const [showModal, setShowModal] = useState(false)
    const [editingItem, setEditingItem] = useState(null)
    const [searchTerm, setSearchTerm] = useState('')
    const [viewMode, setViewMode] = useState('card') // 'card' or 'table'
    const [formData, setFormData] = useState({
        department_id: '',
        program_name: '',
        program_code: '',
        degree_type: 'UG',
        duration_years: '',
        total_semesters: '',
        description: '',
        status: 'active'
    })
    const [errors, setErrors] = useState({})

    useEffect(() => {
        fetchData()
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
            department_id: '',
            program_name: '',
            program_code: '',
            degree_type: 'UG',
            duration_years: '',
            total_semesters: '',
            description: '',
            status: 'active'
        })
        setErrors({})
        setShowModal(true)
    }

    const handleEdit = (item) => {
        setEditingItem(item)
        setFormData({
            department_id: item.department_id || '',
            program_name: item.program_name || '',
            program_code: item.program_code || '',
            degree_type: item.degree_type || 'UG',
            duration_years: item.duration_years || '',
            total_semesters: item.total_semesters || '',
            description: item.description || '',
            status: item.status || 'active'
        })
        setErrors({})
        setShowModal(true)
    }

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this program?')) {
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
        if (!formData.department_id) {
            validationErrors.department_id = 'Choose a department.'
        }
        if (!formData.program_name.trim()) {
            validationErrors.program_name = 'Program name is required.'
        }
        if (!formData.program_code.trim()) {
            validationErrors.program_code = 'Program code is required.'
        }
        const duration = parseFloat(formData.duration_years)
        if (!formData.duration_years || Number.isNaN(duration) || duration <= 0) {
            validationErrors.duration_years = 'Provide valid duration in years.'
        }
        const semesters = parseInt(formData.total_semesters, 10)
        if (!formData.total_semesters || Number.isNaN(semesters) || semesters <= 0) {
            validationErrors.total_semesters = 'Provide valid total semesters.'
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
            const url = editingItem ? `${API_BASE}/${editingItem.program_id}` : API_BASE
            const method = editingItem ? 'PUT' : 'POST'
            const payload = {
                ...formData,
                duration_years: parseFloat(formData.duration_years),
                total_semesters: parseInt(formData.total_semesters),
                department_id: parseInt(formData.department_id)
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

    const { user } = useAuth()
    const isAdmin = (user?.userType || '').toLowerCase() === 'admin'

    const toggleButtonBaseStyle = {
        width: '36px',
        height: '36px',
        borderRadius: '8px',
        border: '1px solid #e5e7eb',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        transition: 'all 0.2s ease',
        boxShadow: '0 4px 10px rgba(15, 23, 42, 0.12)'
    }

    const getToggleStyle = (active) => ({
        ...toggleButtonBaseStyle,
        borderColor: active ? '#1d4ed8' : '#e5e7eb',
        backgroundColor: active ? '#dbeafe' : '#ffffff',
        color: active ? '#1d4ed8' : '#475467'
    })

    const filteredData = data.filter((item) => {
        const term = searchTerm.toLowerCase()
        if (!term) return true
        return (
            item.program_name?.toLowerCase().includes(term) ||
            item.program_code?.toLowerCase().includes(term) ||
            item.department_name?.toLowerCase().includes(term)
        )
    })

    if (loading) {
        return (
            <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
                <div className="flex items-center justify-center h-64">
                    <div className="text-gray-500">Loading programs...</div>
                </div>
            </div>
        )
    }

    return (
        <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    <FiBookOpen className="text-blue-600" size={24} />
                    Program Management
                </h1>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setViewMode('card')}
                        title="Card view"
                        style={getToggleStyle(viewMode === 'card')}
                    >
                        <FiGridIcon size={16} />
                    </button>
                    <button
                        type="button"
                        onClick={() => setViewMode('table')}
                        title="Table view"
                        style={getToggleStyle(viewMode === 'table')}
                    >
                        <FiList size={16} />
                    </button>
                    {isAdmin && (
                        <button
                            onClick={handleCreate}
                            className="inline-flex items-center justify-center text-sm font-semibold text-white transition-colors duration-150"
                            style={{
                                padding: '9px 18px',
                                borderRadius: '10px',
                                backgroundColor: '#2563EB',
                                border: 'none',
                                height: '40px',
                                boxShadow: '0 6px 16px rgba(15, 23, 42, 0.2)',
                                color: '#ffffff'
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                        >
                            <FiPlus className="mr-1" />
                            Add Program
                        </button>
                    )}
                </div>
            </div>

            <div
                className="bg-white rounded-lg shadow-sm mb-6 flex items-center gap-4"
                style={{ padding: '12px 16px', border: '1px solid #e5e7eb' }}
            >
                <div className="relative flex-1" style={{ minWidth: '260px' }}>
                    <FiSearch
                        className="absolute top-1/2 transform -translate-y-1/2 text-gray-400"
                        style={{ fontSize: '18px', left: '10px' }}
                    />
                    <input
                        type="text"
                        placeholder="Search programs..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pr-4 py-2 rounded-md text-sm border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        style={{ height: '40px', paddingLeft: '40px' }}
                    />
                </div>
            </div>

            {/* Program listing - card or table view */}
            {viewMode === 'card' ? (
                Array.isArray(filteredData) && filteredData.length > 0 ? (
                    <div className="grid grid-cols-2" style={{ columnGap: '24px', rowGap: '24px' }}>
                        {filteredData.map((item) => (
                            <div
                                key={item.program_id}
                                className="bg-white rounded-lg shadow-sm hover:shadow-md transition-all duration-200"
                                style={{
                                    padding: '20px 24px',
                                    border: '1px solid #e5e7eb',
                                    backgroundColor: '#ffffff'
                                }}
                            >
                                {/* Title + code */}
                                <h3
                                    className="text-base font-bold text-gray-900 mb-1"
                                    style={{ fontSize: '16px', fontWeight: 700 }}
                                >
                                    {item.program_name}
                                </h3>
                                <p className="text-sm text-gray-500 mb-2">{item.program_code}</p>

                                {/* Department + degree + duration */}
                                <div className="text-sm text-gray-700 space-y-1 mb-3">
                                    <p>
                                        <span className="font-medium">Department: </span>
                                        {item.department_name || '-'}
                                    </p>
                                    <p>
                                        <span className="font-medium">Degree: </span>
                                        {item.degree_type}
                                    </p>
                                    <p>
                                        <span className="font-medium">Duration: </span>
                                        {item.duration_years} years, {item.total_semesters} semesters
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
                                        onClick={() => handleDelete(item.program_id)}
                                            className="inline-flex items-center gap-1 text-sm text-red-600 hover:text-red-800 focus:outline-none"
                                            style={{ marginLeft: '10px' }}
                                    >
                                            <FiTrash2 className="h-4 w-4" />
                                            <span>Delete</span>
                                    </button>
                                </div>
                                )}
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 text-center text-gray-500">
                        No programs found. Click "Add Program" to create one.
                    </div>
                )
            ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
                    <table className="w-full text-base">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Program Name
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Program Code
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Department
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Degree Type
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Duration
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Semesters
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
                                        No programs found.
                                    </td>
                                </tr>
                            ) : (
                                filteredData.map((item) => (
                                    <tr
                                        key={item.program_id}
                                        className="hover:bg-gray-50"
                                        style={{ borderBottom: '2px solid #e5e7eb' }}
                                    >
                                        <td
                                            className="px-6 py-3 whitespace-nowrap text-sm font-medium text-gray-900"
                                            style={{ fontSize: '14px' }}
                                        >
                                            {item.program_name}
                                        </td>
                                        <td
                                            className="px-6 py-3 whitespace-nowrap text-sm text-gray-500"
                                            style={{ fontSize: '14px' }}
                                        >
                                            {item.program_code}
                                        </td>
                                        <td
                                            className="px-6 py-3 whitespace-nowrap text-sm text-gray-500"
                                            style={{ fontSize: '14px' }}
                                        >
                                            {item.department_name || '-'}
                                        </td>
                                        <td
                                            className="px-6 py-3 whitespace-nowrap text-sm text-gray-500"
                                            style={{ fontSize: '14px' }}
                                        >
                                            {item.degree_type}
                                        </td>
                                        <td
                                            className="px-6 py-3 whitespace-nowrap text-sm text-gray-500"
                                            style={{ fontSize: '14px' }}
                                        >
                                            {item.duration_years} years
                                        </td>
                                        <td
                                            className="px-6 py-3 whitespace-nowrap text-sm text-gray-500"
                                            style={{ fontSize: '14px' }}
                                        >
                                            {item.total_semesters}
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
                                                onClick={() => handleDelete(item.program_id)}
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
                                ))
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
                                {editingItem ? 'Edit Program' : 'Add Program'}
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
                                {errors.department_id && (
                                    <p className="text-xs text-red-600 mt-1">{errors.department_id}</p>
                                )}
                            </div>

                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Program Name *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.program_name}
                                    onChange={(e) => setFormData({ ...formData, program_name: e.target.value })}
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
                                    placeholder="e.g., Computer Science"
                                />
                                {errors.program_name && (
                                    <p className="text-xs text-red-600 mt-1">{errors.program_name}</p>
                                )}
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Program Code *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.program_code}
                                        onChange={(e) =>
                                            setFormData({ ...formData, program_code: e.target.value.toUpperCase() })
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
                                        placeholder="e.g., BSCS"
                                    />
                                    {errors.program_code && (
                                        <p className="text-xs text-red-600 mt-1">{errors.program_code}</p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Degree Type *
                                    </label>
                                    <select
                                        required
                                        value={formData.degree_type}
                                        onChange={(e) => setFormData({ ...formData, degree_type: e.target.value })}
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
                                        <option value="UG">UG (Undergraduate)</option>
                                        <option value="PG">PG (Postgraduate)</option>
                                        <option value="Diploma">Diploma</option>
                                        <option value="Certificate">Certificate</option>
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Duration (Years) *
                                    </label>
                                    <input
                                        type="number"
                                        required
                                        min="0.5"
                                        max="10"
                                        step="0.5"
                                        value={formData.duration_years}
                                        onChange={(e) => setFormData({ ...formData, duration_years: e.target.value })}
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
                                    {errors.duration_years && (
                                        <p className="text-xs text-red-600 mt-1">{errors.duration_years}</p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Total Semesters *
                                    </label>
                                    <input
                                        type="number"
                                        required
                                        min="1"
                                        max="20"
                                        value={formData.total_semesters}
                                        onChange={(e) =>
                                            setFormData({ ...formData, total_semesters: e.target.value })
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
                                    {errors.total_semesters && (
                                        <p className="text-xs text-red-600 mt-1">{errors.total_semesters}</p>
                                    )}
                                </div>
                            </div>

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
                                    <option value="upcoming">Upcoming</option>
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

export default Program
