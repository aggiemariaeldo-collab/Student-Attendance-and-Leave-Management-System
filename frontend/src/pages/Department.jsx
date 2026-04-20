import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { FiGrid, FiPlus, FiEdit, FiTrash2, FiX, FiSearch, FiGrid as FiGridIcon, FiList } from 'react-icons/fi'

const API_BASE = 'http://127.0.0.1:5001/api/departments'

const Department = () => {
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
        department_name: '',
        department_code: '',
        contact_email: '',
        contact_phone: '',
        status: 'active'
    })
    const [errors, setErrors] = useState({})

    useEffect(() => {
        fetchData()
    }, [])

    const fetchData = async () => {
        try {
            const response = await fetch(API_BASE)
            const result = await response.json()

            // Ensure we always work with an array to avoid runtime errors
            if (Array.isArray(result)) {
                setData(result)
            } else if (result && Array.isArray(result.data)) {
                setData(result.data)
            } else {
                console.error('Unexpected departments API response:', result)
                setData([])
            }
        } catch (error) {
            console.error('Error fetching data:', error)
            setData([])
        } finally {
            setLoading(false)
        }
    }

    const handleCreate = () => {
        setEditingItem(null)
        setFormData({ department_name: '', department_code: '', contact_email: '', contact_phone: '', status: 'active' })
        setErrors({})
        setShowModal(true)
    }

    const handleEdit = (item) => {
        setEditingItem(item)
        setFormData({
            department_name: item.department_name || '',
            department_code: item.department_code || '',
            contact_email: item.contact_email || '',
            contact_phone: item.contact_phone || '',
            status: item.status || 'active'
        })
        setErrors({})
        setShowModal(true)
    }

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this department?')) {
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

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    const validateForm = () => {
        const validationErrors = {}
        if (!formData.department_name || !formData.department_name.trim()) {
            validationErrors.department_name = 'Department name is required.'
        }
        if (!formData.contact_email || !formData.contact_email.trim()) {
            validationErrors.contact_email = 'Contact email is required.'
        } else if (!emailRegex.test(formData.contact_email)) {
            validationErrors.contact_email = 'Enter a valid email address.'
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
            const url = editingItem ? `${API_BASE}/${editingItem.department_id}` : API_BASE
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
        const matchesSearch =
            term === '' ||
            item.department_name?.toLowerCase().includes(term) ||
            item.department_code?.toLowerCase().includes(term)
        const matchesFilter = filterStatus === 'all' || item.status === filterStatus
        return matchesSearch && matchesFilter
    })

    return (
        <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    <FiGrid className="text-blue-600" size={24} />
                    Department Management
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
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1e40af')}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                        >
                            <FiPlus className="mr-1" />
                            Add Department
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
                        placeholder="Search departments..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pr-4 py-2 rounded-md text-sm border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        style={{ height: '40px', paddingLeft: '40px' }}
                    />
                </div>
            </div>

            {/* Department listing - card or table view */}
            {viewMode === 'card' ? (
                Array.isArray(filteredData) && filteredData.length > 0 ? (
                    <div className="grid grid-cols-2" style={{ columnGap: '32px', rowGap: '32px' }}>
                        {filteredData.map((item) => (
                            <div
                                key={item.department_id}
                                className="bg-white rounded-lg shadow-sm hover:shadow-md transition-all duration-200"
                                style={{
                                    padding: '20px 24px',
                                    border: '1px solid #e5e7eb',
                                    backgroundColor: '#ffffff',
                                    margin: '0 8px'
                                }}
                            >
                                {/* Title */}
                                <h3
                                    className="text-base font-bold text-gray-900 mb-1"
                                    style={{ fontSize: '16px', fontWeight: 700 }}
                                >
                                    {item.department_name}
                                </h3>
                                <p className="text-sm text-gray-500 mb-3">{item.department_code}</p>

                                {/* Contact info */}
                                <div className="space-y-1 mb-4 text-sm text-gray-700">
                                    <p className="text-xs text-gray-600">
                                        Email:{' '}
                                        <span className="font-medium">
                                            {item.contact_email || 'Not specified'}
                                        </span>
                                    </p>
                                    <p className="text-xs text-gray-600">
                                        Phone:{' '}
                                        <span className="font-medium">
                                            {item.contact_phone || 'Not specified'}
                                        </span>
                                    </p>
                                    <p className="text-xs text-gray-600">
                                        Status:{' '}
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                                item.status === 'active'
                                                    ? 'bg-green-100 text-green-800'
                                                    : 'bg-gray-100 text-gray-800'
                                            }`}
                                        >
                                            {item.status}
                                        </span>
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
                                        onClick={() => handleDelete(item.department_id)}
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
                            No departments found. Click "Add Department" to create one.
                        </div>
                    )
                )
            ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
                    <table className="w-full text-base">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">Department</th>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">Code</th>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">Email</th>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">Phone</th>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">Status</th>
                            {isAdmin && (
                                <th className="px-4 py-2 text-right font-medium text-gray-600">Actions</th>
                            )}
                            </tr>
                        </thead>
                        <tbody>
                            {filteredData.length === 0 ? (
                                <tr style={{ borderBottom: '2px solid #e5e7eb' }}>
                                    <td
                                        colSpan={6}
                                        className="px-4 py-4 text-center text-gray-500"
                                        style={{ fontSize: '14px' }}
                                    >
                                        No departments found.
                                    </td>
                                </tr>
                            ) : (
                                filteredData.map((item) => (
                                    <tr
                                        key={item.department_id}
                                        className="hover:bg-gray-50"
                                        style={{ borderBottom: '2px solid #e5e7eb' }}
                                    >
                                        <td className="px-4 py-2 font-medium text-gray-900" style={{ fontSize: '14px' }}>
                                            {item.department_name}
                                        </td>
                                        <td className="px-4 py-2 text-gray-700" style={{ fontSize: '14px' }}>
                                            {item.department_code}
                                        </td>
                                        <td className="px-4 py-2 text-gray-700" style={{ fontSize: '14px' }}>
                                            {item.contact_email || '-'}
                                        </td>
                                        <td className="px-4 py-2 text-gray-700" style={{ fontSize: '14px' }}>
                                            {item.contact_phone || '-'}
                                        </td>
                                        <td className="px-4 py-2">
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[13px] font-semibold ${
                                                    item.status === 'active'
                                                        ? 'bg-green-100 text-green-800'
                                                        : 'bg-gray-100 text-gray-800'
                                                }`}
                                            >
                                                {item.status}
                                            </span>
                                        </td>
                                        {isAdmin && (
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
                                                        onClick={() => handleDelete(item.department_id)}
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
                                {editingItem ? 'Edit Department' : 'Add Department'}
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
                                    Department Name
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.department_name}
                                    onChange={(e) => setFormData({ ...formData, department_name: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    placeholder="e.g., Computer Science"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                />
                                {errors.department_name && (
                                    <p className="text-xs text-red-600 mt-1">{errors.department_name}</p>
                                )}
                            </div>
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Department Code
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.department_code}
                                    onChange={(e) =>
                                        setFormData({ ...formData, department_code: e.target.value.toUpperCase() })
                                    }
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    placeholder="e.g., CS"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                />
                            </div>
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Contact Email
                                </label>
                                <input
                                    type="email"
                                    value={formData.contact_email}
                                    onChange={(e) => setFormData({ ...formData, contact_email: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    placeholder="dept@example.com"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                />
                                {errors.contact_email && (
                                    <p className="text-xs text-red-600 mt-1">{errors.contact_email}</p>
                                )}
                            </div>
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Contact Phone
                                </label>
                                <input
                                    type="tel"
                                    value={formData.contact_phone}
                                    onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                                    placeholder="+1234567890"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                />
                            </div>
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Status
                                </label>
                                <select
                                    value={formData.status}
                                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all bg-white"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                >
                                    <option value="active">Active</option>
                                    <option value="inactive">Inactive</option>
                                </select>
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

export default Department
