import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import {
    FiGrid,
    FiPlus,
    FiEdit,
    FiTrash2,
    FiX,
    FiSearch,
    FiList
} from 'react-icons/fi'

const classSearchCheckboxLabel = {
    padding: '8px 12px',
    borderRadius: '6px',
    border: '1px solid #d1d5db',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '13px',
    backgroundColor: '#f9fafb',
    cursor: 'pointer',
    transition: 'border-color 0.15s ease'
}

const classSearchCheckboxInput = {
    width: '16px',
    height: '16px',
    borderRadius: '4px',
    border: '1px solid #9ca3af',
    accentColor: '#2563EB'
}

const API_BASE = 'http://127.0.0.1:5001/api/classes'
const BATCHES_API = 'http://127.0.0.1:5001/api/batches'
const PROG_API = 'http://127.0.0.1:5001/api/programs'
const DEPT_API = 'http://127.0.0.1:5001/api/departments'

const Class = () => {
    const { user } = useAuth()
    const isAdmin = (user?.userType || '').toLowerCase() === 'admin'
    const [data, setData] = useState([])
    const [batches, setBatches] = useState([])
    const [loading, setLoading] = useState(true)
    const [showModal, setShowModal] = useState(false)
    const [editingItem, setEditingItem] = useState(null)
    const [searchTerm, setSearchTerm] = useState('')
    const [viewMode, setViewMode] = useState('card')
    const [formData, setFormData] = useState({
        class_name: '',
        batch_id: '',
        status: 'active'
    })
    const [addClassCheckbox, setAddClassCheckbox] = useState(false)
    const [departments, setDepartments] = useState([])
    const [programs, setPrograms] = useState([])
    const [filteredData, setFilteredData] = useState([])
    const [selectedDepartment, setSelectedDepartment] = useState('')
    const [selectedProgram, setSelectedProgram] = useState('')
    const [selectedClassFilter, setSelectedClassFilter] = useState('')
    const classOptions = Array.from(new Set(data.map((item) => item.class_name).filter(Boolean)))

    useEffect(() => {
        fetchClasses()
        fetchBatches()
        fetchPrograms()
        fetchDepartments()
    }, [])

    const fetchClasses = async () => {
        try {
            const response = await fetch(API_BASE)
            if (response.ok) {
                const result = await response.json()
                setData(Array.isArray(result) ? result : [])
            } else {
                setData([])
            }
        } catch (error) {
            console.error('Error fetching classes:', error)
            setData([])
        } finally {
            setLoading(false)
        }
    }

    const fetchBatches = async () => {
        try {
            const response = await fetch(BATCHES_API)
            if (response.ok) {
                const result = await response.json()
                setBatches(Array.isArray(result) ? result : [])
            } else {
                setBatches([])
            }
        } catch (error) {
            console.error('Error fetching batches:', error)
            setBatches([])
        }
    }

    const fetchPrograms = async () => {
        try {
            const response = await fetch(PROG_API)
            if (response.ok) {
                const result = await response.json()
                setPrograms(Array.isArray(result) ? result.filter((p) => p.status === 'active') : [])
            } else {
                setPrograms([])
            }
        } catch (error) {
            console.error('Error fetching programs:', error)
            setPrograms([])
        }
    }

    const fetchDepartments = async () => {
        try {
            const response = await fetch(DEPT_API)
            if (response.ok) {
                const result = await response.json()
                setDepartments(Array.isArray(result) ? result.filter((d) => d.status === 'active') : [])
            } else {
                setDepartments([])
            }
        } catch (error) {
            console.error('Error fetching departments:', error)
            setDepartments([])
        }
    }

    const handleCreate = async () => {
        setEditingItem(null)
        setFormData({ class_name: '', batch_id: '', status: 'active' })
        await fetchBatches()
        setShowModal(true)
    }

    const handleEdit = (item) => {
        setEditingItem(item)
        setFormData({
            class_name: item.class_name || '',
            batch_id: item.batch_id || '',
            status: item.status || 'active'
        })
        setShowModal(true)
    }

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this class?')) {
            return
        }
        try {
            const response = await fetch(`${API_BASE}/${id}`, { method: 'DELETE' })
            if (response.ok) {
                fetchClasses()
            } else {
                const error = await response.json()
                alert(error.error || 'Failed to delete')
            }
        } catch (error) {
            console.error('Error deleting class:', error)
            alert('Failed to delete')
        }
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (!formData.batch_id) {
            alert('Please select a batch before saving.')
            return
        }
        try {
            const url = editingItem ? `${API_BASE}/${editingItem.class_id}` : API_BASE
            const method = editingItem ? 'PUT' : 'POST'
            const payload = {
                ...formData,
                batch_id: parseInt(formData.batch_id, 10)
            }
            const response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            })
            if (response.ok) {
                setShowModal(false)
                fetchClasses()
                alert(editingItem ? 'Successfully updated' : 'Successfully added')
            } else {
                const error = await response.json()
                alert(error.error || 'Failed to save')
            }
        } catch (error) {
            console.error('Error saving class:', error)
            alert('Failed to save')
        }
    }

    useEffect(() => {
        let filtered = [...data]
        const term = searchTerm.toLowerCase()
        if (term) {
            filtered = filtered.filter(
                (item) =>
                    item.class_name?.toLowerCase().includes(term) ||
                    item.batch_name?.toLowerCase().includes(term) ||
                    item.status?.toLowerCase().includes(term)
            )
        }

        // Department filter: class belongs to a batch; batch has department_id
        if (selectedDepartment) {
            filtered = filtered.filter((item) => {
                const batch = batches.find((b) => String(b.batch_id) === String(item.batch_id))
                return batch && String(batch.department_id) === String(selectedDepartment)
            })
        }

        // Program filter: class belongs to a batch; batch has program_id
        if (selectedProgram) {
            filtered = filtered.filter((item) => {
                const batch = batches.find((b) => String(b.batch_id) === String(item.batch_id))
                return batch && String(batch.program_id) === String(selectedProgram)
            })
        }

        if (selectedClassFilter) {
            filtered = filtered.filter(
                (item) => item.class_name === selectedClassFilter
            )
        }

        setFilteredData(filtered)
    }, [data, searchTerm, selectedDepartment, selectedProgram, selectedClassFilter, batches])

    if (loading) {
        return (
            <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
                <div className="flex items-center justify-center h-64">
                    <div className="text-gray-500">Loading classes...</div>
                </div>
            </div>
        )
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

    return (
        <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: 'calc(100vh - 128px)', paddingTop: '24px' }}>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    <FiGrid className="text-blue-600" size={24} />
                    Class Management
                </h1>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setViewMode('card')}
                        title="Card view"
                        style={getToggleStyle(viewMode === 'card')}
                    >
                        <FiGrid size={16} />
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
                                boxShadow: '0 6px 16px rgba(15, 23, 42, 0.2)',
                                color: '#ffffff'
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1d4ed8')}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                        >
                            <FiPlus size={16} className="mr-2" />
                            Add Class
                        </button>
                    )}
                </div>
            </div>

            <div
                className="bg-white rounded-lg shadow-sm mb-6 flex items-center gap-4 flex-wrap filters-panel"
                style={{ padding: '12px 16px', border: '1px solid #e5e7eb' }}
            >
                <div className="relative flex-1 search-container" style={{ minWidth: '220px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <FiSearch className="absolute top-1/2 transform -translate-y-1/2 text-gray-400" style={{ fontSize: '18px', left: '10px' }} />
                    <input
                        type="text"
                        placeholder="Search classes..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pr-4 py-2 rounded-md text-sm border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 filter-search-input"
                        style={{ flex: 1, minWidth: 0, height: '40px', paddingLeft: '40px', maxWidth: '420px' }}
                    />
                </div>
                <div className="flex gap-3 flex-wrap" style={{ alignItems: 'center' }}>
                    <select
                        value={selectedDepartment}
                        onChange={(e) => setSelectedDepartment(e.target.value)}
                        className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    >
                        <option value="">All Departments</option>
                        {departments.map((dept) => (
                            <option key={dept.department_id} value={dept.department_id}>
                                {dept.department_name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={selectedProgram}
                        onChange={(e) => setSelectedProgram(e.target.value)}
                        className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    >
                        <option value="">All Programs</option>
                        {programs.map((prog) => (
                            <option key={prog.program_id} value={prog.program_id}>
                                {prog.program_name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={selectedClassFilter}
                        onChange={(e) => setSelectedClassFilter(e.target.value)}
                        className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    >
                        <option value="">All Classes</option>
                        {classOptions.map((className) => (
                            <option key={className} value={className}>
                                {className}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {viewMode === 'card' ? (
                filteredData.length > 0 ? (
                    <div className="grid grid-cols-2" style={{ columnGap: '24px', rowGap: '24px' }}>
                        {filteredData.map((item) => (
                            <div
                                key={item.class_id}
                                className="bg-white rounded-lg shadow-sm hover:shadow-md transition-all duration-200"
                                style={{
                                    padding: '20px 24px',
                                    border: '1px solid #e5e7eb',
                                    backgroundColor: '#ffffff'
                                }}
                            >
                                <div className="flex items-center justify-between mb-3">
                                    <h3 className="text-base font-bold text-gray-900" style={{ fontSize: '16px' }}>
                                        {item.class_name}
                                    </h3>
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
                                <p className="text-sm text-gray-700 mb-3" style={{ fontSize: '14px' }}>
                                    Batch: {item.batch_name || 'N/A'}
                                </p>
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
                                        onClick={() => handleDelete(item.class_id)}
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
                    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 text-center text-gray-500">
                        No classes found. Click “Add Class” to create one.
                    </div>
                )
            ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto class-table-wrapper">
                    <div className="overflow-x-auto">
                        <table className="min-w-full text-base class-table">
                            <thead className="bg-gray-50 border-b border-gray-200">
                                <tr>
                                    <th className="px-6 py-3 text-left font-medium text-gray-500">Class Name</th>
                                    <th className="px-6 py-3 text-left font-medium text-gray-500">Batch</th>
                                    <th className="px-6 py-3 text-left font-medium text-gray-500">Status</th>
                                    <th className="px-6 py-3 text-right font-medium text-gray-500">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {filteredData.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-8 text-center text-gray-500">
                                            No classes found. Click “Add Class” to create one.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredData.map((item) => (
                                        <tr key={item.class_id} className="hover:bg-gray-50">
                                            <td className="px-6 py-4 font-medium text-gray-900" style={{ fontSize: '14px' }}>
                                                {item.class_name}
                                            </td>
                                            <td className="px-6 py-4 text-gray-700" style={{ fontSize: '14px' }}>
                                                {item.batch_name || 'N/A'}
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className={`px-2 py-0.5 rounded-full text-[13px] font-semibold ${
                                                    item.status === 'active'
                                                        ? 'bg-green-100 text-green-800'
                                                        : 'bg-gray-100 text-gray-800'
                                                }`}>
                                                    {item.status}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-right text-sm font-medium">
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
                                                        onClick={() => handleDelete(item.class_id)}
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
                            maxWidth: '560px',
                            borderRadius: '12px',
                            backgroundColor: '#ffffff',
                            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.35)',
                            animation: 'fadeIn 0.2s ease-out'
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 24px', backgroundColor: '#2563EB' }}>
                            <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#ffffff' }}>
                                {editingItem ? 'Edit Class' : 'Add Class'}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowModal(false)}
                                style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: '#ffffff',
                                    cursor: 'pointer'
                                }}
                            >
                                <FiX size={18} />
                            </button>
                        </div>
                        <form onSubmit={handleSubmit} style={{ padding: '24px' }}>
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Class Name
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.class_name}
                                    onChange={(e) => setFormData({ ...formData, class_name: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                    placeholder="Enter class name"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                />
                            </div>
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Batch
                                </label>
                                <select
                                    required
                                    value={formData.batch_id}
                                    onChange={(e) => setFormData({ ...formData, batch_id: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                >
                                    <option value="">Select batch</option>
                                    {batches.map((batch) => (
                                        <option key={batch.batch_id} value={batch.batch_id}>
                                            {batch.batch_name} {batch.start_year} - {batch.expected_end_year || (parseInt(batch.start_year, 10) + 3)}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Status
                                </label>
                                <select
                                    value={formData.status}
                                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                >
                                    <option value="active">Active</option>
                                    <option value="inactive">Inactive</option>
                                </select>
                            </div>
                            <div className="flex justify-end gap-3 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    className="px-4 py-2 rounded-md text-sm font-medium border border-gray-300"
                                    style={{ color: '#374151', backgroundColor: '#fff' }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 rounded-md text-sm font-medium bg-blue-600 text-white"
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

export default Class

