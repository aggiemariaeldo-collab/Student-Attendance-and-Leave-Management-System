import { useState, useEffect } from 'react'
import { FiLink, FiPlus, FiFileText, FiSearch, FiEdit, FiTrash2, FiX } from 'react-icons/fi'

const API_BASE = 'http://127.0.0.1:5001/api/faculty-course-allocation'

const FacultyCourseAllocation = () => {
    const [data, setData] = useState([])
    const [loading, setLoading] = useState(true)
    const [searchTerm, setSearchTerm] = useState('')
    const [selectedDepartment, setSelectedDepartment] = useState('all')
    const [selectedSemester, setSelectedSemester] = useState('all')
    const [selectedYear, setSelectedYear] = useState('2024')
    const [currentPage, setCurrentPage] = useState(1)
    const itemsPerPage = 9
    const [showModal, setShowModal] = useState(false)
    const [formData, setFormData] = useState({
        faculty_id: '',
        program_id: '',
        course_id: '',
        batch_id: '',
        department: 'Computer Science',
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
            (item.faculty_name && item.faculty_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (item.course_code && item.course_code.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (item.course_title && item.course_title.toLowerCase().includes(searchTerm.toLowerCase()))
        
        const matchesDepartment = selectedDepartment === 'all' || (item.department && item.department === selectedDepartment)
        const matchesSemester = selectedSemester === 'all' || true // Add semester logic when API is connected
        const matchesYear = selectedYear === 'all' || true // Add year logic when API is connected
        
        return matchesSearch && matchesDepartment && matchesSemester && matchesYear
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
            program_id: '',
            course_id: '',
            department: 'Computer Science',
            year: ''
        })
        setShowModal(true)
    }

    const handleCancel = () => {
        setShowModal(false)
        setFormData({
            faculty_id: '',
            program_id: '',
            course_id: '',
            department: 'Computer Science',
            year: ''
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
                    allocation_date: new Date().toISOString().split('T')[0],
                    role: 'primary',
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
            <div className="mb-6" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    <FiLink className="text-blue-600" size={24} />
                    Faculty Course Allocation
                </h1>
            </div>

            {/* Action Buttons */}
            <div className="mb-6 flex items-center gap-3">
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
                    {/* Department Dropdown */}
                    <div className="flex items-center gap-2">
                        <label className="text-sm font-medium text-gray-700" style={{ whiteSpace: 'nowrap' }}>
                            Department:
                        </label>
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
                            <option value="Spring 2024">Spring 2024</option>
                            <option value="Fall 2024">Fall 2024</option>
                        </select>
                    </div>

                    {/* Semester Dropdown */}
                    <div className="flex items-center gap-2">
                        <label className="text-sm font-medium text-gray-700" style={{ whiteSpace: 'nowrap' }}>
                            Semester:
                        </label>
                        <select
                            value={selectedSemester}
                            onChange={(e) => setSelectedSemester(e.target.value)}
                            className="border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            style={{
                                padding: '8px 12px',
                                height: '36px',
                                fontSize: '14px',
                                minWidth: '160px',
                                backgroundColor: '#FFFFFF'
                            }}
                        >
                            <option value="all">All Semesters</option>
                            <option value="1">Semester 1</option>
                            <option value="2">Semester 2</option>
                        </select>
                    </div>

                    {/* Year Dropdown */}
                    <div className="flex items-center gap-2">
                        <label className="text-sm font-medium text-gray-700" style={{ whiteSpace: 'nowrap' }}>
                            Year:
                        </label>
                        <select
                            value={selectedYear}
                            onChange={(e) => setSelectedYear(e.target.value)}
                            className="border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            style={{
                                padding: '8px 12px',
                                height: '36px',
                                fontSize: '14px',
                                minWidth: '120px',
                                backgroundColor: '#FFFFFF'
                            }}
                        >
                            <option value="2024">2024</option>
                            <option value="2023">2023</option>
                            <option value="2025">2025</option>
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
                                Allocate Course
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

                            {/* Program */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Program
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

                            {/* Select Course */}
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
                                >
                                    <option value="">- Select Course -</option>
                                    <option value="1">CSE101 - Introduction to Programming</option>
                                    <option value="2">MAT202 - Advanced Calculus</option>
                                    <option value="3">ENG150 - English Literature</option>
                                    <option value="4">PHY301 - Physics II</option>
                                </select>
                            </div>

                            {/* Department */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Department
                                </label>
                                <select
                                    required
                                    value={formData.department}
                                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                >
                                    <option value="Computer Science">Computer Science</option>
                                    <option value="Electrical Engineering">Electrical Engineering</option>
                                    <option value="Mechanical Engineering">Mechanical Engineering</option>
                                    <option value="Business Administration">Business Administration</option>
                                </select>
                            </div>

                            {/* Notes */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Notes
                                </label>
                                <textarea
                                    value={formData.year}
                                    onChange={(e) => setFormData({ ...formData, year: e.target.value })}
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
