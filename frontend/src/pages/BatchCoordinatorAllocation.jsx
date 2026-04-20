import { useState, useEffect, useMemo } from 'react'
import { FiUserPlus, FiPlus, FiFileText, FiSearch, FiEdit, FiTrash2, FiX } from 'react-icons/fi'

const API_BASE = 'http://127.0.0.1:5001/api/batch-coordinator-allocation'
const PROG_API = 'http://127.0.0.1:5001/api/programs'
const BATCH_API = 'http://127.0.0.1:5001/api/batches'
const FACULTY_API = 'http://127.0.0.1:5001/api/faculty'
const CLASS_API = 'http://127.0.0.1:5001/api/classes'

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
        class_id: '',
        program_id: '',
        faculty_id: '',
        academic_year_id: '',
        notes: ''
    })
    const [editingItem, setEditingItem] = useState(null)
    const [programs, setPrograms] = useState([])
    const [batches, setBatches] = useState([])
    const [faculties, setFaculties] = useState([])
    const [classes, setClasses] = useState([])
    const availableModalClasses = useMemo(() => {
        if (!formData.batch_id) {
            return []
        }
        return classes.filter((cls) => String(cls.batch_id) === String(formData.batch_id))
    }, [classes, formData.batch_id])

    useEffect(() => {
        fetchData()
        fetchMasters()
    }, [])

    const fetchMasters = async () => {
        try {
            const [progRes, batchRes, facultyRes, classRes] = await Promise.all([
                fetch(PROG_API),
                fetch(BATCH_API),
                fetch(FACULTY_API),
                fetch(CLASS_API)
            ])
            const [progData, batchData, facultyData, classData] = await Promise.all([
                progRes.json(),
                batchRes.json(),
                facultyRes.json(),
                classRes.json()
            ])
            setPrograms(Array.isArray(progData) ? progData.filter(p => p.status === 'active') : [])
            setBatches(Array.isArray(batchData) ? batchData.filter(b => b.status === 'active') : [])
            setFaculties(Array.isArray(facultyData) ? facultyData.filter(f => f.status === 'active') : [])
            setClasses(Array.isArray(classData) ? classData : [])
        } catch (error) {
            console.error('Error fetching masters:', error)
            setPrograms([])
            setBatches([])
            setFaculties([])
            setClasses([])
        }
    }

    const fetchData = async () => {
        try {
            const response = await fetch(API_BASE)
            if (response.ok) {
                const result = await response.json()
                if (Array.isArray(result)) {
                    const sorted = [...result].sort((a, b) => (b.coordinator_allocation_id || 0) - (a.coordinator_allocation_id || 0))
                    setData(sorted)
                } else {
                    setData([])
                }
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
    const getSemesterLabel = (item) => {
        if (item.semester_name) {
            const number = item.semester_number || item.batch_current_semester
            return number ? `Semester ${number} - ${item.semester_name}` : item.semester_name
        }

        if (item.semester) {
            return item.semester
        }

        if (item.batch_current_semester) {
            return `Semester ${item.batch_current_semester}`
        }

        return 'N/A'
    }

    const filteredData = data.filter((item) => {
        const searchValue = searchTerm.toLowerCase()
        const semesterLabel = getSemesterLabel(item).toLowerCase()
        const matchesSearch = 
            searchTerm === '' ||
            (item.batch_name && item.batch_name.toLowerCase().includes(searchValue)) ||
            semesterLabel.includes(searchValue) ||
            (item.faculty_name && item.faculty_name.toLowerCase().includes(searchValue)) ||
            (item.program && item.program.toLowerCase().includes(searchValue))
        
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
            class_id: '',
            program_id: '',
            faculty_id: '',
            academic_year_id: '',
            notes: ''
        })
        setEditingItem(null)
        setShowModal(true)
    }

    const handleCancel = () => {
        setShowModal(false)
        setFormData({
            batch_id: '',
            class_id: '',
            program_id: '',
            faculty_id: '',
            academic_year_id: '',
            notes: ''
        })
        setEditingItem(null)
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        try {
            const { method, url } = editingItem
                ? { method: 'PUT', url: `${API_BASE}/${editingItem.coordinator_allocation_id}` }
                : { method: 'POST', url: API_BASE }

            const payload = {
                faculty_id: formData.faculty_id,
                batch_id: parseInt(formData.batch_id, 10),
                class_id: formData.class_id ? parseInt(formData.class_id, 10) : null,
                academic_year_id: formData.academic_year_id || 1,
                program_id: formData.program_id,
                notes: formData.notes,
                status: 'active'
            }

            const response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            })
            if (response.ok) {
                setShowModal(false)
                setEditingItem(null)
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

    const handleEdit = (item) => {
        setEditingItem(item)
        setFormData({
            batch_id: item.batch_id || '',
            class_id: item.class_id || '',
            program_id: item.program_id || '',
            faculty_id: item.faculty_id || '',
            academic_year_id: item.academic_year_id || '',
            notes: item.notes || ''
        })
        setShowModal(true)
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
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <div className="flex items-center gap-2">
                    <FiUserPlus className="text-blue-600" size={24} />
                    <h1 className="text-2xl font-bold text-gray-800" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    Batch Coordinator Allocation
                </h1>
            </div>
                <div className="flex items-center gap-2">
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
                </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="bg-white rounded-lg shadow-sm mb-6" style={{ padding: '16px', border: '1px solid #e5e7eb' }}>
                <div className="flex flex-wrap items-end gap-4">
                    <div className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-gray-500">Program</span>
                        <select
                            value={selectedProgram}
                            onChange={(e) => setSelectedProgram(e.target.value)}
                            className="border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            style={{
                                padding: '8px 12px',
                                height: '36px',
                                fontSize: '14px',
                                minWidth: '180px',
                                backgroundColor: '#FFFFFF'
                            }}
                        >
                            <option value="all">All Programs</option>
                            {programs.map((prog) => (
                                <option key={prog.program_id} value={prog.program_name}>
                                    {prog.program_name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="flex flex-col gap-1" style={{ minWidth: '200px' }}>
                        <span className="text-xs font-medium text-gray-500">Search</span>
                        <div className="relative">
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
                    </div>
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
                        <FiSearch />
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
                                    Class
                                </th>
                                <th className="px-6 py-3 text-left font-medium text-gray-600" style={{ fontSize: '14px', fontWeight: 600 }}>
                                    Program
                                </th>
                                <th className="px-6 py-3 text-left font-medium text-gray-600" style={{ fontSize: '14px', fontWeight: 600 }}>
                                    Faculty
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
                                colSpan={6}
                                        className="px-6 py-8 text-center text-gray-500"
                                        style={{ fontSize: '14px' }}
                                    >
                                        No batch coordinator allocations found.
                                    </td>
                                </tr>
                            ) : (
                                paginatedData.map((item, index) => (
                                    <tr
                                        key={item.coordinator_allocation_id || item.id}
                                        className="hover:bg-gray-50"
                                        style={{ 
                                            borderBottom: index < paginatedData.length - 1 ? '1px solid #e5e7eb' : 'none'
                                        }}
                                    >
                                        <td className="px-6 font-medium text-gray-900" style={{ fontSize: '14px', paddingTop: '16px', paddingBottom: '16px' }}>
                                            {item.batch_name || 'N/A'}
                                        </td>
                                        <td className="px-6 text-gray-800 font-semibold" style={{ fontSize: '14px', paddingTop: '16px', paddingBottom: '16px' }}>
                                            {item.class_name || 'N/A'}
                                        </td>
                                        <td className="px-6 text-gray-800 font-semibold" style={{ fontSize: '14px', paddingTop: '16px', paddingBottom: '16px' }}>
                                            {item.program || 'N/A'}
                                        </td>
                                        <td className="px-6 text-gray-900" style={{ fontSize: '14px', paddingTop: '16px', paddingBottom: '16px' }}>
                                            {item.faculty_name || 'N/A'}
                                        </td>
                                        <td className="px-6 text-gray-700" style={{ fontSize: '14px', paddingTop: '16px', paddingBottom: '16px' }}>
                                            {getSemesterLabel(item)}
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
                                {editingItem ? 'Update Batch Coordinator' : 'Allocate Batch Coordinator'}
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
                                onChange={(e) =>
                                    setFormData({
                                        ...formData,
                                        batch_id: e.target.value,
                                        class_id: ''
                                    })
                                }
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                >
                                    <option value="">- Select Batch -</option>
                                    {batches.map((batch) => (
                                        <option key={batch.batch_id} value={batch.batch_id}>
                                            {batch.batch_name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                        {/* Select Class */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                Select Class
                                </label>
                                <select
                                required={availableModalClasses.length > 0}
                                value={formData.class_id}
                                onChange={(e) => setFormData({ ...formData, class_id: e.target.value })}
                                disabled={!formData.batch_id || availableModalClasses.length === 0}
                                    className="w-full border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all form-input"
                                    style={{ padding: '10px 14px', height: '44px', fontSize: '14px' }}
                                >
                                <option value="">- Select Class -</option>
                                {availableModalClasses.map((cls) => (
                                    <option key={cls.class_id} value={cls.class_id}>
                                        {cls.class_name}
                                    </option>
                                ))}
                                {!availableModalClasses.length && (
                                    <option value="" disabled>
                                        No classes available for this batch
                                    </option>
                                )}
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
                                    {programs.map((program) => (
                                        <option key={program.program_id} value={program.program_id}>
                                            {program.program_name}
                                        </option>
                                    ))}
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
                                    {faculties.map((faculty) => (
                                        <option key={faculty.faculty_id} value={faculty.faculty_id}>
                                            {faculty.faculty_name}
                                        </option>
                                    ))}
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
                                    {editingItem ? 'Update' : 'Allocate'}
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
