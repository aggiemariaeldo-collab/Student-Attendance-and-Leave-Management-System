import { useState, useEffect } from 'react'
import { FiUserPlus, FiPlus, FiFileText, FiSearch, FiEdit, FiTrash2, FiX } from 'react-icons/fi'

const API_BASE = 'http://127.0.0.1:5001/api/batch-coordinator-allocation'

const BatchCoordinatorAllocation = () => {
    const [data, setData] = useState([])
    const [loading, setLoading] = useState(true)
    const [searchTerm, setSearchTerm] = useState('')
    const [selectedProgram, setSelectedProgram] = useState('all')
    const [currentPage, setCurrentPage] = useState(1)
    const itemsPerPage = 9
    const [showModal, setShowModal] = useState(false)
    const [formData, setFormData] = useState({
        batch_id: '',
        semester_id: '',
        program_id: '',
        faculty_id: '',
        academic_year_id: '',
        notes: ''
    })

    useEffect(() => {
        fetchData()
    }, [])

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

    // Filter data based on search and filters
    const filteredData = data.filter((item) => {
        const matchesSearch = 
            searchTerm === '' ||
            (item.batch_name && item.batch_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (item.semester && item.semester.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (item.faculty_name && item.faculty_name.toLowerCase().includes(searchTerm.toLowerCase()))
        
        const matchesProgram = selectedProgram === 'all' || (item.program && item.program === selectedProgram)
        
        return matchesSearch && matchesProgram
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

    const handleAllocateCoordinator = () => {
        setFormData({
            batch_id: '',
            semester_id: '',
            program_id: '',
            faculty_id: '',
            notes: ''
        })
        setShowModal(true)
    }

    const handleCancel = () => {
        setShowModal(false)
        setFormData({
            batch_id: '',
            semester_id: '',
            program_id: '',
            faculty_id: '',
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
                    batch_id: formData.batch_id,
                    academic_year_id: formData.academic_year_id || 1,
                    program_id: formData.program_id,
                    status: 'active'
                })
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

    const handleBulkUpload = () => {
        // Will be implemented later
        console.log('Bulk Upload clicked')
    }

    const handleEdit = (item) => {
        // Will be implemented when API is connected
        console.log('Edit:', item)
    }

    const handleRemove = async (item) => {
        if (window.confirm(`Are you sure you want to remove the coordinator for ${item.batch_name || 'this batch'}?`)) {
            try {
                const response = await fetch(`${API_BASE}/${item.coordinator_allocation_id}`, { method: 'DELETE' })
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
                        <FiUserPlus className="text-blue-600" size={24} />
                        Batch Coordinator Allocation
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
            <div className="mb-6" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    <FiUserPlus className="text-blue-600" size={24} />
                    Batch Coordinator Allocation
                </h1>
            </div>

            {/* Action Buttons */}
            <div className="mb-6 flex items-center gap-3">
                <button
                    type="button"
                    onClick={handleAllocateCoordinator}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-md text-sm font-medium transition-colors"
                    style={{
                        height: '40px',
                        minWidth: '160px',
                        backgroundColor: '#2563EB',
                        color: '#FFFFFF',
                        border: 'none'
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                >
                    <FiPlus size={18} style={{ marginRight: '8px' }} />
                    Allocate Coordinator
                </button>
                <button
                    type="button"
                    onClick={handleBulkUpload}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-md text-sm font-medium transition-colors"
                    style={{
                        height: '40px',
                        minWidth: '140px',
                        backgroundColor: '#FFFFFF',
                        color: '#374151',
                        border: '1px solid #e5e7eb'
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f9fafb')}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#FFFFFF')}
                >
                    <FiFileText size={18} style={{ marginRight: '8px' }} />
                    Bulk Upload
                </button>
            </div>

            {/* Filter and Search Bar */}
            <div className="bg-white rounded-lg shadow-sm mb-6" style={{ padding: '16px', border: '1px solid #e5e7eb' }}>
                <div className="flex items-center gap-4 flex-wrap">
                    {/* Program Dropdown */}
                    <div className="flex items-center gap-2">
                        <label className="text-sm font-medium text-gray-700" style={{ whiteSpace: 'nowrap' }}>
                            Program:
                        </label>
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
                            <option value="1">Computer Science</option>
                            <option value="2">Electrical Engineering</option>
                            <option value="3">Business Administration</option>
                        </select>
                    </div>

                    {/* Search Input */}
                    <div className="relative flex-1" style={{ minWidth: '200px' }}>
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
                        Filter
                    </button>
                </div>
            </div>

            {/* Current Batch Coordinator Allocations Table */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto" style={{ padding: '16px' }}>
                    <table className="w-full text-base">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left font-medium text-gray-600" style={{ fontSize: '14px', fontWeight: 600 }}>
                                    Batch
                                </th>
                                <th className="px-6 py-3 text-left font-medium text-gray-600" style={{ fontSize: '14px', fontWeight: 600 }}>
                                    Semester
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
                                        colSpan={3}
                                        className="px-6 py-8 text-center text-gray-500"
                                        style={{ fontSize: '14px' }}
                                    >
                                        No batch coordinator allocations found.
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
                                            {item.batch_name || 'N/A'}
                                        </td>
                                        <td className="px-6 text-gray-700" style={{ fontSize: '14px', paddingTop: '16px', paddingBottom: '16px' }}>
                                            {item.semester ? `Semester ${item.semester}` : (item.program || 'N/A')}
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

            {/* Allocate Batch Coordinator Modal */}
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
                                Allocate Batch Coordinator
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
                            {/* Select Batch */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Select Batch
                                </label>
                                <select
                                    required
                                    value={formData.batch_id}
                                    onChange={(e) => setFormData({ ...formData, batch_id: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                >
                                    <option value="">- Select Batch -</option>
                                    <option value="1">Batch A</option>
                                    <option value="2">Batch B</option>
                                    <option value="3">Batch C</option>
                                    <option value="4">Batch D</option>
                                    <option value="5">Batch E</option>
                                </select>
                            </div>

                            {/* Select Semester */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Select Semester
                                </label>
                                <select
                                    required
                                    value={formData.semester_id}
                                    onChange={(e) => setFormData({ ...formData, semester_id: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                >
                                    <option value="">- Select Semester -</option>
                                    <option value="1">Semester 1</option>
                                    <option value="2">Semester 2</option>
                                    <option value="3">Semester 3</option>
                                    <option value="4">Semester 4</option>
                                    <option value="5">Semester 5</option>
                                    <option value="6">Semester 6</option>
                                </select>
                            </div>

                            {/* Select Program */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Select Program
                                </label>
                                <select
                                    required
                                    value={formData.program_id}
                                    onChange={(e) => setFormData({ ...formData, program_id: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                >
                                    <option value="">- Select Program -</option>
                                    <option value="1">Computer Science</option>
                                    <option value="2">Electrical Engineering</option>
                                    <option value="3">Mechanical Engineering</option>
                                    <option value="4">Business Administration</option>
                                </select>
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
                                    <option value="1">Dr. Jessica Brown</option>
                                    <option value="2">Prof. Michael Clark</option>
                                    <option value="3">Dr. Sarah Lee</option>
                                    <option value="4">Dr. David Miller</option>
                                    <option value="5">Prof. Emily Davis</option>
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

export default BatchCoordinatorAllocation
