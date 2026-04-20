import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { FiUsers, FiPlus, FiEdit, FiTrash2, FiX, FiClock, FiSearch, FiCalendar, FiGrid, FiList } from 'react-icons/fi'

const API_BASE = 'http://127.0.0.1:5001/api/batches'
const testvar = "test"
const Batch = () => {
    const { user } = useAuth()
    const userType = (user?.userType || '').toLowerCase()
    const isStaff = userType === 'staff'
    const coordinatorDeptId = user?.departmentId || user?.department_id || null
    const [data, setData] = useState([])
    const [loading, setLoading] = useState(true)
    const [semesters, setSemesters] = useState([])
    const [showModal, setShowModal] = useState(false)
    const [editingItem, setEditingItem] = useState(null)
    const [searchTerm, setSearchTerm] = useState('')
    const [filterStatus, setFilterStatus] = useState('all')
    const [viewMode, setViewMode] = useState('card') // 'card' or 'table'
    const [formData, setFormData] = useState({
        batch_name: '',
        start_year: '',
        expected_end_year: '',
        total_students: 0,
        current_semester: '',
        status: 'active'
    })

    useEffect(() => {
        fetchData()
        fetchSemesters()
    }, [])

    const fetchSemesters = async () => {
        try {
            const res = await fetch('http://127.0.0.1:5001/api/semesters')
            const js = await res.json()
            setSemesters(Array.isArray(js) ? js : [])
        } catch (err) {
            console.error('Error fetching semesters:', err)
        }
    }

    const fetchData = async () => {
        try {
            const response = await fetch(API_BASE)
            const result = await response.json()

            // Expect API to return an array of batches
            if (Array.isArray(result)) {
                const base = result
                // For batch coordinators (staff), restrict to batches in their department
                const filtered = isStaff && coordinatorDeptId
                    ? base.filter(b => String(b.department_id) === String(coordinatorDeptId))
                    : base
                setData(filtered)
            } else if (result && Array.isArray(result.data)) {
                const base = result.data
                const filtered = isStaff && coordinatorDeptId
                    ? base.filter(b => String(b.department_id) === String(coordinatorDeptId))
                    : base
                setData(filtered)
            } else {
                console.error('Unexpected batches API response:', result)
                setData([])
            }
        } catch (error) {
            console.error('Error fetching batches from API:', error)
            setData([])
        } finally {
            setLoading(false)
        }
    }

    const handleCreate = () => {
        setEditingItem(null)
        setFormData({ batch_name: '', start_year: '', expected_end_year: '', total_students: 0, current_semester: '', status: 'active' })
        setShowModal(true)
    }

    const handleEdit = (item) => {
        setEditingItem(item)
        setFormData({
            batch_name: item.batch_name || '',
            start_year: item.start_year || '',
            expected_end_year: item.expected_end_year || '',
            total_students: item.total_students || 0,
            current_semester: item.current_semester || '',
            status: item.status || 'active'
        })
        setShowModal(true)
    }

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this batch?')) {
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
            const url = editingItem ? `${API_BASE}/${editingItem.batch_id}` : API_BASE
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

    // Common filtered data used by both card and table views
    const filteredData = data.filter((item) => {
        const matchesSearch =
            searchTerm === '' ||
            item.batch_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            item.batch_id.toString().includes(searchTerm)
        const matchesFilter = filterStatus === 'all' || item.status === filterStatus
        return matchesSearch && matchesFilter
    })

    if (loading) {
        return (
            <div className="p-6">
                <div className="flex items-center justify-center h-64">
                    <div className="text-gray-500">Loading batches...</div>
                </div>
            </div>
        )
    }

        return (
            <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: 'calc(100vh - 128px)', paddingTop: '24px' }}>
                {/* Page title */}
                <div className="mb-6" style={{ marginTop: '20px', marginBottom: '20px' }}>
                    <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                        <FiUsers className="text-blue-600" size={24} />
                        Batch Management
                    </h1>
                </div>

            {/* Search + view toggle + Add bar */}
            <div className="bg-white rounded-lg shadow-sm mb-6 flex items-center justify-between" style={{ padding: '12px 16px', border: '1px solid #e5e7eb' }}>
                {/* Search */}
                <div className="relative flex-1" style={{ minWidth: '300px' }}>
                    <FiSearch
                        className="absolute top-1/2 transform -translate-y-1/2 text-gray-400"
                        style={{ fontSize: '18px', left: '10px' }}
                    />
                    <input
                        type="text"
                        placeholder="Search batches..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pr-4 py-2 rounded-md text-sm border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        style={{ height: '40px', paddingLeft: '40px' }}  // extra left padding so icon never overlaps text
                    />
                </div>

                {/* Right side: view toggles + Add Batch */}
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
                        <FiGrid size={16} />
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

                    {/* Add Batch button - admin only */}
                    {(user?.userType || '').toLowerCase() === 'admin' && (
                    <button
                        type="button"
                        onClick={() => {
                            setEditingItem(null)
                            setFormData({
                                batch_name: '',
                                start_year: '',
                                expected_end_year: '',
                                total_students: 0,
                                current_semester: '',
                                status: 'active'
                            })
                            setShowModal(true)
                        }}
                        className="inline-flex items-center justify-center px-4 py-2 rounded-md text-sm font-medium transition-colors"
                        style={{
                            height: '40px',
                            minWidth: '120px',
                            backgroundColor: '#2563EB',
                            color: '#FFFFFF',
                            border: 'none',
                            cursor: 'pointer'
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                    >
                        Add Batch
                    </button>
                    )}
                </div>
            </div>

            {/* Listing - card or table view */}
            {viewMode === 'card' ? (
                <div className="grid grid-cols-2" style={{ columnGap: '32px', rowGap: '32px' }}>
                    {filteredData.map((item) => {
                        const semesterStart = 1
                        const semesterEnd = 6

                        return (
                            <div
                                key={item.batch_id}
                                className="bg-white rounded-lg shadow-sm hover:shadow-md transition-all duration-200"
                                style={{
                                    padding: '20px 24px',
                                    border: '1px solid #e5e7eb',
                                    backgroundColor: '#ffffff',
                                    margin: '0 8px'
                                }}
                            >
                                {/* Title - Bold, dark text */}
                                <h3
                                    className="text-base font-bold text-gray-900 mb-1"
                                    style={{ fontSize: '16px', fontWeight: '700' }}
                                >
                                    {item.batch_name} {item.start_year} - {item.expected_end_year || item.start_year + 3}
                                </h3>

                                {/* Semester Information */}
                                <p
                                    className="text-sm text-gray-700 mb-3"
                                    style={{ fontSize: '14px', marginTop: '8px' }}
                                >
                                    <span className="font-medium">Current Sem: </span>
                                    {item.current_semester
                                        ? (semesters.find(s => Number(s.semester_id) === Number(item.current_semester))?.semester_number ?? item.current_semester)
                                        : 'N/A'}
                                </p>

                                {/* Total Students with Calendar Icon */}
                                <div
                                    className="flex items-center gap-2 mb-4"
                                    style={{ marginBottom: '16px' }}
                                >
                                    <FiCalendar className="text-gray-600" style={{ fontSize: '16px' }} />
                                    <span
                                        className="text-sm text-gray-700"
                                        style={{ fontSize: '14px' }}
                                    >
                                        Total Students: {item.total_students || 0}
                                    </span>
                                </div>

                                {/* Actions: View + Edit (reduced width) */}
                                <div className="flex items-center justify-end gap-3 mt-2">
                                    <button
                                        type="button"
                                        className="inline-flex items-center justify-center px-4 py-2 rounded-md text-xs font-medium text-blue-600 border border-blue-200 hover:bg-blue-50 transition-colors"
                                        style={{
                                            minWidth: '90px',
                                            height: '32px',
                                            fontSize: '13px'
                                        }}
                                    >
                                        View
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleEdit(item)}
                                        className="inline-flex items-center justify-center px-4 py-2 rounded-md text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors"
                                        style={{
                                            minWidth: '90px',
                                            height: '32px',
                                            fontSize: '13px'
                                        }}
                                    >
                                        Edit
                                    </button>
                                </div>
                            </div>
                        )
                    })}
                </div>
            ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
                    <table className="w-full text-base">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">Batch</th>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">Years</th>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">Total Students</th>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">Semester</th>
                                <th className="px-4 py-2 text-left font-medium text-gray-600">Status</th>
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
                                        No batches found.
                                    </td>
                                </tr>
                            ) : (
                                filteredData.map((item) => (
                                    <tr
                                        key={item.batch_id}
                                        className="hover:bg-gray-50"
                                        style={{ borderBottom: '2px solid #e5e7eb' }}
                                    >
                                        <td className="px-4 py-2 font-medium text-gray-900" style={{ fontSize: '14px' }}>
                                            {item.batch_name}
                                        </td>
                                        <td className="px-4 py-2 text-gray-700" style={{ fontSize: '14px' }}>
                                            {item.start_year} - {item.expected_end_year || item.start_year + 3}
                                        </td>
                                        <td className="px-4 py-2 text-gray-700" style={{ fontSize: '14px' }}>
                                            {item.total_students || 0}
                                        </td>
                                        <td className="px-4 py-2 text-gray-700" style={{ fontSize: '14px' }}>
                                            {item.current_semester
                                                ? (semesters.find(s => Number(s.semester_id) === Number(item.current_semester))?.semester_number ?? item.current_semester)
                                                : 'N/A'}
                                        </td>
                                        <td className="px-4 py-2">
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[13px] font-semibold ${
                                                    item.status === 'active'
                                                        ? 'bg-green-100 text-green-800'
                                                        : item.status === 'completed'
                                                        ? 'bg-blue-100 text-blue-800'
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
                                                onClick={() => handleDelete(item.batch_id)}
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
                                {editingItem ? 'Edit Batch' : 'Add Batch'}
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
                            {/* Batch Name */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Batch Name
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.batch_name}
                                    onChange={(e) => setFormData({ ...formData, batch_name: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                    placeholder="Enter batch name"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                />
                            </div>
                            
                            {/* Start Year & Expected End Year - Side by Side */}
                            <div className="grid grid-cols-2 gap-4" style={{ marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Start Year
                                    </label>
                                    <input
                                        type="number"
                                        required
                                        min="2000"
                                        max="2100"
                                        value={formData.start_year}
                                        onChange={(e) => setFormData({ ...formData, start_year: e.target.value })}
                                        className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                        placeholder="Start Year"
                                        style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Expected End Year
                                    </label>
                                    <input
                                        type="number"
                                        min="2000"
                                        max="2100"
                                        value={formData.expected_end_year}
                                        onChange={(e) => setFormData({ ...formData, expected_end_year: e.target.value })}
                                        className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                        placeholder="End Year"
                                        style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                    />
                                </div>
                            </div>
                            
                            {/* Total Students */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Total Students
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    value={formData.total_students}
                                    onChange={(e) => setFormData({ ...formData, total_students: parseInt(e.target.value) || 0 })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                    placeholder="Enter total students"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                />
                            </div>
                            
                            {/* Current Semester */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Current Semester
                                </label>
                                <select
                                    value={formData.current_semester || ''}
                                    onChange={(e) => setFormData({ ...formData, current_semester: e.target.value === '' ? '' : parseInt(e.target.value) })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input bg-white"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                >
                                    <option value="">Select Semester (Optional)</option>
                                    {semesters.map((s) => (
                                        <option key={s.semester_id} value={s.semester_id}>
                                            {s.semester_number} {s.semester_name ? `- ${s.semester_name}` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            
                            {/* Status */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Status
                                </label>
                                <select
                                    value={formData.status}
                                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all bg-white form-input"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                >
                                    <option value="active">Active</option>
                                    <option value="inactive">Inactive</option>
                                    <option value="completed">Completed</option>
                                </select>
                            </div>
                            
                            {/* Action Button - Bottom Right */}
                            <div className="flex justify-end pt-4">
                                <button
                                    type="submit"
                                    className="bg-blue-600 hover:bg-blue-700 font-medium transition-colors shadow-sm btn-primary"
                                    style={{
                                        minWidth: '140px',
                                        height: '40px',
                                        padding: '0 20px',
                                        borderRadius: '8px',
                                        border: 'none',
                                        color: '#ffffff',
                                        fontSize: '14px'
                                    }}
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

export default Batch
