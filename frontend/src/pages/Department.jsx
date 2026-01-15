import { useState, useEffect } from 'react'
import { FiGrid, FiPlus, FiEdit, FiTrash2, FiX, FiSearch, FiGrid as FiGridIcon, FiList } from 'react-icons/fi'

const API_BASE = 'http://127.0.0.1:5001/api/departments'

const Department = () => {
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

    const handleSubmit = async (e) => {
        e.preventDefault()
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
            item.department_name?.toLowerCase().includes(term) ||
            item.department_code?.toLowerCase().includes(term)
        const matchesFilter = filterStatus === 'all' || item.status === filterStatus
        return matchesSearch && matchesFilter
    })

    return (
        <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
            {/* Page title */}
            <div className="mb-6" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    <FiGrid className="text-blue-600" size={24} />
                    Department Management
                </h1>
            </div>

            {/* Search + view toggle + Add bar */}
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
                        placeholder="Search departments..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pr-4 py-2 rounded-md text-sm border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        style={{ height: '40px', paddingLeft: '40px' }}
                    />
                </div>

                {/* Right side: view toggles + Add Department */}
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

                    {/* Add Department button */}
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
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                    >
                        <FiPlus className="mr-1" />
                        Add Department
                    </button>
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
                                        onClick={() => handleDelete(item.department_id)}
                                        className="inline-flex items-center justify-center rounded-md text-xs font-medium text-red-600 border border-red-200 hover:bg-red-50 transition-colors"
                                        style={{ padding: '8px 14px' }}
                                    >
                                        Delete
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
                                <th className="px-4 py-2 text-right font-medium text-gray-600">Actions</th>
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
                                        <td className="px-4 py-2 text-right">
                                            <button
                                                type="button"
                                                onClick={() => handleEdit(item)}
                                                className="inline-flex items-center justify-center rounded-md text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors mr-2"
                                                style={{ padding: '6px 12px' }}
                                            >
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(item.department_id)}
                                                className="inline-flex items-center justify-center rounded-md text-xs font-medium text-red-600 border border-red-200 hover:bg-red-50 transition-colors"
                                                style={{ padding: '6px 12px' }}
                                            >
                                                Delete
                                            </button>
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
