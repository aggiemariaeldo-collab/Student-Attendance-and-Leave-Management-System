import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { FiLayers, FiPlus, FiEdit, FiTrash2, FiX, FiSearch, FiGrid as FiGridIcon, FiList } from 'react-icons/fi'

const API_BASE = 'http://127.0.0.1:5001/api/semesters'

/** Format a date string for display only (e.g. "01 Jun 2025"). Does not change stored value. */
function formatSemesterDateDisplay(dateStr) {
    if (!dateStr) return '-'
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    const day = String(d.getDate()).padStart(2, '0')
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`
}

const Semester = () => {
    const { user } = useAuth()
    const isAdmin = (user?.userType || '').toLowerCase() === 'admin'
    const [data, setData] = useState([])
    const [loading, setLoading] = useState(true)
    const [showModal, setShowModal] = useState(false)
    const [editingItem, setEditingItem] = useState(null)
    const [searchTerm, setSearchTerm] = useState('')
    const [filterStatus, setFilterStatus] = useState('all')
    const [viewMode, setViewMode] = useState('card') // 'card' or 'table'
    const [formData, setFormData] = useState({
        semester_number: '',
        semester_name: '',
        start_date: '',
        end_date: ''
    })
    const [errors, setErrors] = useState({})

    useEffect(() => {
        fetchData()
    }, [])

    const fetchData = async () => {
        try {
            const response = await fetch(API_BASE)
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`)
            }
            const result = await response.json()
            // Handle both array and object with data property
            if (Array.isArray(result)) {
            setData(result)
            } else if (result && Array.isArray(result.data)) {
                setData(result.data)
            } else {
                setData([])
            }
        } catch (error) {
            console.error('Error fetching data:', error)
            setData([]) // Set empty array on error
        } finally {
            setLoading(false)
        }
    }

    const handleCreate = () => {
        setEditingItem(null)
        setFormData({ semester_number: '', semester_name: '', start_date: '', end_date: '' })
        setErrors({})
        setShowModal(true)
    }

    const handleEdit = (item) => {
        setEditingItem(item)
        setFormData({
            semester_number: item.semester_number || '',
            semester_name: item.semester_name || '',
            start_date: item.start_date || '',
            end_date: item.end_date || ''
        })
        setErrors({})
        setShowModal(true)
    }

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this semester?')) {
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
        if (!formData.semester_number || Number.isNaN(Number(formData.semester_number))) {
            validationErrors.semester_number = 'Semester number is required.'
        }
        if (!formData.semester_name?.trim()) {
            validationErrors.semester_name = 'Semester name is required.'
        }
        if (!formData.start_date) {
            validationErrors.start_date = 'Start date is required.'
        }
        if (!formData.end_date) {
            validationErrors.end_date = 'End date is required.'
        }
        if (formData.start_date && formData.end_date && formData.start_date > formData.end_date) {
            validationErrors.end_date = 'End date must be after start date.'
        }
        setErrors(validationErrors)
        return Object.keys(validationErrors).length === 0
    }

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

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (!validateForm()) {
            return
        }
        try {
            const url = editingItem ? `${API_BASE}/${editingItem.semester_id}` : API_BASE
            const method = editingItem ? 'PUT' : 'POST'
            const response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData)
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
            item.semester_name?.toLowerCase().includes(term) ||
            String(item.semester_number).includes(term)
        const matchesFilter = filterStatus === 'all'
        return matchesSearch && matchesFilter
    })

    if (loading) {
        return (
            <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh', paddingTop: '24px' }}>
                <div className="mb-6" style={{ marginTop: '20px', marginBottom: '20px' }}>
                    <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                        <FiLayers className="text-blue-600" size={24} />
                        Semester Management
                    </h1>
                </div>
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 text-center text-gray-500">
                    Loading semesters...
                </div>
            </div>
        )
    }

    return (
        <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: 'calc(100vh - 128px)', paddingTop: '24px' }}>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    <FiLayers className="text-blue-600" size={24} />
                    Semester Management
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
                        type="button"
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
                        Add Semester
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
                        placeholder="Search semesters..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pr-4 py-2 rounded-md text-sm border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        style={{ height: '40px', paddingLeft: '40px' }}
                    />
                </div>
            </div>

            {/* Semester listing - card or table view */}
            {viewMode === 'card' ? (
                Array.isArray(filteredData) && filteredData.length > 0 ? (
                    <div className="grid grid-cols-2" style={{ columnGap: '24px', rowGap: '24px' }}>
                        {filteredData.map((item) => (
                            <div
                                key={item.semester_id}
                                className="bg-white rounded-lg shadow-sm hover:shadow-md transition-all duration-200"
                                style={{
                                    padding: '20px 24px',
                                    border: '1px solid #e5e7eb',
                                    backgroundColor: '#ffffff',
                                    margin: '0'
                                }}
                            >
                                {/* Title */}
                                <h3
                                    className="text-base font-bold text-gray-900 mb-1"
                                    style={{ fontSize: '16px', fontWeight: 700 }}
                                >
                                    Semester {item.semester_number}
                                </h3>
                                <p className="text-sm text-gray-500 mb-3">
                                    {item.semester_name || 'No name specified'}
                                </p>

                                {/* Dates */}
                                <div className="space-y-1 mb-4 text-xs text-gray-700">
                                    <p>
                                        <span className="font-medium">Start:</span> {formatSemesterDateDisplay(item.start_date)}
                                    </p>
                                    <p>
                                        <span className="font-medium">End:</span> {formatSemesterDateDisplay(item.end_date)}
                                    </p>
                                </div>

                                {/* Actions - Edit & Delete on the right with padding */}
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
                                        onClick={() => handleDelete(item.semester_id)}
                                        className="inline-flex items-center gap-1 text-sm text-red-600 hover:text-red-800 focus:outline-none"
                                        style={{ marginLeft: '10px' }}
                                    >
                                        <FiTrash2 className="h-4 w-4" />
                                        <span>Delete</span>
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    !loading && (
                        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 text-center text-gray-500">
                            No semesters found. Click "Add Semester" to create one.
                        </div>
                    )
                )
            ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
                    <table className="w-full text-base">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">Semester</th>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">Name</th>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">Start Date</th>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">End Date</th>
                                <th className="px-4 py-2 text-right font-medium text-gray-600">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredData.length === 0 ? (
                                <tr style={{ borderBottom: '2px solid #e5e7eb' }}>
                                    <td
                                        colSpan={5}
                                        className="px-4 py-4 text-center text-gray-500"
                                        style={{ fontSize: '14px' }}
                                    >
                                        No semesters found.
                                    </td>
                                </tr>
                            ) : (
                                filteredData.map((item) => (
                                    <tr
                                        key={item.semester_id}
                                        className="hover:bg-gray-50"
                                        style={{ borderBottom: '2px solid #e5e7eb' }}
                                    >
                                        <td className="px-4 py-2 font-medium text-gray-900" style={{ fontSize: '14px' }}>
                                            {item.semester_number}
                                        </td>
                                        <td className="px-4 py-2 text-gray-700" style={{ fontSize: '14px' }}>
                                            {item.semester_name || '-'}
                                        </td>
                                        <td className="px-4 py-2 text-gray-700" style={{ fontSize: '14px' }}>
                                            {formatSemesterDateDisplay(item.start_date)}
                                        </td>
                                        <td className="px-4 py-2 text-gray-700" style={{ fontSize: '14px' }}>
                                            {formatSemesterDateDisplay(item.end_date)}
                                        </td>
                                        <td className="px-4 py-2 text-right">
                                            <div className="flex items-center justify-end gap-4">
                                                <button
                                                    type="button"
                                                    onClick={() => handleEdit(item)}
                                                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 focus:outline-none"
                                                >
                                                    <FiEdit className="w-4 h-4" />
                                                    <span>Edit</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(item.semester_id)}
                                                    className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-800 focus:outline-none"
                                                    style={{ marginLeft: '10px' }}
                                                >
                                                    <FiTrash2 className="w-4 h-4" />
                                                    <span>Delete</span>
                                                </button>
                                            </div>
                                        </td>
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
                            maxWidth: '640px',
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
                                {editingItem ? 'Edit Semester' : 'Add Semester'}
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
                                    Semester Number <span className="text-red-600">*</span>
                                </label>
                                <input
                                    type="number"
                                    required
                                    min="1"
                                    max="20"
                                    value={formData.semester_number}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            semester_number: parseInt(e.target.value) || ''
                                        })
                                    }
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                />
                                {errors.semester_number && (
                                    <p className="text-xs text-red-600 mt-1">{errors.semester_number}</p>
                                )}
                            </div>
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Semester Name <span className="text-red-600">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={formData.semester_name}
                                    onChange={(e) => setFormData({ ...formData, semester_name: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    placeholder="e.g., Fall 2024"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                />
                                {errors.semester_name && (
                                    <p className="text-xs text-red-600 mt-1">{errors.semester_name}</p>
                                )}
                            </div>
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Start Date <span className="text-red-600">*</span>
                                </label>
                                <input
                                    type="date"
                                    required
                                    value={formData.start_date}
                                    onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                />
                                {errors.start_date && (
                                    <p className="text-xs text-red-600 mt-1">{errors.start_date}</p>
                                )}
                            </div>
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    End Date <span className="text-red-600">*</span>
                                </label>
                                <input
                                    type="date"
                                    required
                                    value={formData.end_date}
                                    onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                />
                                {errors.end_date && (
                                    <p className="text-xs text-red-600 mt-1">{errors.end_date}</p>
                                )}
                            </div>

                            <div className="flex justify-end pt-4">
                                <button
                                    type="submit"
                                    className="font-medium transition-colors shadow-sm"
                                    style={{
                                        minWidth: '140px',
                                        height: '40px',
                                        padding: '0 20px',
                                        borderRadius: '8px',
                                        border: 'none',
                                        backgroundColor: '#2563EB',
                                        color: '#FFFFFF',
                                        fontSize: '14px',
                                        cursor: 'pointer'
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

export default Semester
