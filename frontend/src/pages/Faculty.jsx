import { useState, useEffect } from 'react'
import {
    FiUserCheck,
    FiPlus,
    FiEdit,
    FiTrash2,
    FiX,
    FiSearch,
    FiGrid as FiGridIcon,
    FiList
} from 'react-icons/fi'
import * as XLSX from 'xlsx'

const API_BASE = 'http://127.0.0.1:5001/api/faculty'
const DEPT_API = 'http://127.0.0.1:5001/api/departments'
const PROGRAMS_API = 'http://127.0.0.1:5001/api/programs'
const FACULTY_ALLOCATION_API = 'http://127.0.0.1:5001/api/faculty-course-allocation'

const Faculty = () => {
    const [data, setData] = useState([])
    const [departments, setDepartments] = useState([])
    const [programs, setPrograms] = useState([])
    const [facultyPrograms, setFacultyPrograms] = useState({})
    const [loading, setLoading] = useState(true)
    const [showModal, setShowModal] = useState(false)
    const [editingItem, setEditingItem] = useState(null)
    const [searchTerm, setSearchTerm] = useState('')
    const [selectedDepartment, setSelectedDepartment] = useState('')
    const [selectedProgram, setSelectedProgram] = useState('')
    const [viewMode, setViewMode] = useState('card') // 'card' or 'table'
    const [formData, setFormData] = useState({
        department_id: '',
        employee_id: '',
        first_name: '',
        last_name: '',
        email: '',
        phone: '',
        designation: 'Lecturer',
        qualification: '',
        specialization: '',
        date_of_joining: '',
        date_of_leaving: '',
        status: 'active'
    })
    const [showBulkModal, setShowBulkModal] = useState(false)
    const [bulkUploading, setBulkUploading] = useState(false)
    const [bulkResult, setBulkResult] = useState(null)
    const [bulkFile, setBulkFile] = useState(null)

    useEffect(() => {
        fetchData()
        fetchDepartments()
        fetchPrograms()
        fetchFacultyAllocations()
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

    const fetchPrograms = async () => {
        try {
            const response = await fetch(PROGRAMS_API)
            const result = await response.json()
            setPrograms(result.filter(p => p.status === 'active'))
        } catch (error) {
            console.error('Error fetching programs:', error)
        }
    }

    const fetchFacultyAllocations = async () => {
        try {
            const response = await fetch(FACULTY_ALLOCATION_API)
            const allocations = await response.json()
            const map = {}
            allocations.forEach((row) => {
                const facultyId = row.faculty_id
                const programId = row.program_id
                if (!facultyId || !programId) {
                    return
                }
                if (!map[facultyId]) {
                    map[facultyId] = new Set()
                }
                map[facultyId].add(programId)
            })
            const serializable = {}
            Object.entries(map).forEach(([key, set]) => {
                serializable[key] = Array.from(set).map(Number)
            })
            setFacultyPrograms(serializable)
        } catch (error) {
            console.error('Error fetching faculty allocations:', error)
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

    const handleCreate = () => {
        setEditingItem(null)
        setFormData({
            department_id: '',
            employee_id: '',
            first_name: '',
            last_name: '',
            email: '',
            phone: '',
            designation: 'Lecturer',
            qualification: '',
            specialization: '',
            date_of_joining: '',
            date_of_leaving: '',
            status: 'active'
        })
        setShowModal(true)
    }

    const handleDownloadFacultySample = () => {
        const headers = [
            'Employee ID',
            'First Name',
            'Last Name',
            'Email',
            'Phone',
            'Department Name',
            'Designation',
            'Qualification',
            'Specialization',
            'Date of Joining',
            'Date of Leaving',
            'Status'
        ]
        const sampleRow = {
            'Employee ID': 'EMP001',
            'First Name': 'Priya',
            'Last Name': 'Sharma',
            'Email': 'priya.sharma@example.com',
            'Phone': '9876543210',
            'Department Name': 'Computer Science',
            'Designation': 'Lecturer',
            'Qualification': 'M.Tech',
            'Specialization': 'Data Science',
            'Date of Joining': '2026-01-15',
            'Date of Leaving': '',
            'Status': 'active'
        }
        const worksheet = XLSX.utils.json_to_sheet([sampleRow], { header: headers })
        const workbook = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Faculty Bulk Upload')
        XLSX.writeFile(workbook, 'faculty_bulk_upload_sample.xlsx')
    }

    const handleBulkFileChange = (event) => {
        const file = event.target.files && event.target.files[0]
        setBulkFile(file || null)
    }

    const closeBulkModal = () => {
        setShowBulkModal(false)
        setBulkFile(null)
        setBulkResult(null)
    }

    const handleFacultyBulkUpload = async () => {
        if (!bulkFile) {
            alert('Please select an Excel file before uploading.')
            return
        }
        setBulkUploading(true)
        setBulkResult(null)
        try {
            const formDataUpload = new FormData()
            formDataUpload.append('file', bulkFile)
            const res = await fetch('http://127.0.0.1:5001/api/faculty/bulk-upload', {
                method: 'POST',
                body: formDataUpload
            })
            const json = await res.json()
            if (res.ok) {
                setBulkResult(json)
                fetchData()
                setBulkFile(null)
            } else {
                alert(json.error || 'Bulk upload failed')
            }
        } catch (e) {
            console.error('Bulk upload error', e)
            alert('Bulk upload failed')
        } finally {
            setBulkUploading(false)
        }
    }

    const handleDownloadFacultyErrorReport = () => {
        if (!bulkResult || !Array.isArray(bulkResult.error_rows) || !bulkResult.error_rows.length) return
        const headers = [
            'Row Number',
            'Reason',
            'Employee ID',
            'First Name',
            'Last Name',
            'Email',
            'Department Name',
            'Designation',
            'Status'
        ]
        const keyMap = {
            'Employee ID': 'employee_id',
            'First Name': 'first_name',
            'Last Name': 'last_name',
            'Email': 'email',
            'Department Name': 'department_name',
            'Designation': 'designation',
            'Status': 'status'
        }
        const lines = [headers.join(',')]
        bulkResult.error_rows.forEach((er) => {
            const row = er.data || {}
            const vals = [
                er.row_number,
                er.reason || '',
                row[keyMap['Employee ID']] || '',
                row[keyMap['First Name']] || '',
                row[keyMap['Last Name']] || '',
                row[keyMap['Email']] || '',
                row[keyMap['Department Name']] || '',
                row[keyMap['Designation']] || '',
                row[keyMap['Status']] || ''
            ]
            lines.push(vals.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
        })
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = 'faculty_bulk_upload_errors.csv'
        a.click()
        URL.revokeObjectURL(url)
    }

    const handleEdit = (item) => {
        setEditingItem(item)
        setFormData({
            department_id: item.department_id || '',
            employee_id: item.employee_id || '',
            first_name: item.first_name || '',
            last_name: item.last_name || '',
            email: item.email || '',
            phone: item.phone || '',
            designation: item.designation || 'Lecturer',
            qualification: item.qualification || '',
            specialization: item.specialization || '',
            date_of_joining: item.date_of_joining || '',
            date_of_leaving: item.date_of_leaving || '',
            status: item.status || 'active'
        })
        setShowModal(true)
    }

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this faculty member?')) {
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
            const url = editingItem ? `${API_BASE}/${editingItem.faculty_id}` : API_BASE
            const method = editingItem ? 'PUT' : 'POST'
            const payload = {
                ...formData,
                department_id: parseInt(formData.department_id),
                date_of_leaving: formData.date_of_leaving || null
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

    const filteredData = data.filter((item) => {
        if (selectedDepartment && String(item.department_id) !== selectedDepartment) {
            return false
        }
        if (selectedProgram) {
            const programsForFaculty = facultyPrograms[item.faculty_id] || []
            if (!programsForFaculty.includes(Number(selectedProgram))) {
                return false
            }
        }
        const term = searchTerm.toLowerCase()
        if (!term) return true
        return (
            item.employee_id?.toLowerCase().includes(term) ||
            `${item.first_name || ''} ${item.last_name || ''}`.toLowerCase().includes(term) ||
            item.department_name?.toLowerCase().includes(term) ||
            item.email?.toLowerCase().includes(term)
        )
    })

    if (loading) {
        return (
            <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
                <div className="flex items-center justify-center h-64">
                    <div className="text-gray-500">Loading faculty...</div>
                </div>
            </div>
        )
    }

    return (
        <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    <FiUserCheck className="text-blue-600" size={24} />
                    Faculty Records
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
                    <button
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
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                    >
                        <FiPlus className="mr-1" />
                        Add Faculty
                    </button>
                    <button
                        type="button"
                        onClick={() => { setShowBulkModal(true); setBulkResult(null); setBulkFile(null) }}
                        className="inline-flex items-center justify-center text-sm font-semibold text-blue-700 transition-colors duration-150"
                        style={{
                            padding: '9px 18px',
                            borderRadius: '10px',
                            backgroundColor: '#E0ECFF',
                            border: '1px solid #2563EB',
                            boxShadow: '0 4px 10px rgba(15, 23, 42, 0.12)',
                            color: '#1D4ED8'
                        }}
                    >
                        Bulk Upload Faculty
                    </button>
                </div>
            </div>

            <div
                className="bg-white rounded-lg shadow-sm mb-6 flex items-center gap-4 flex-wrap"
                style={{ padding: '12px 16px', border: '1px solid #e5e7eb' }}
            >
                <div className="relative" style={{ minWidth: '220px', flex: '0 0 220px' }}>
                    <FiSearch
                        className="absolute top-1/2 transform -translate-y-1/2 text-gray-400"
                        style={{ fontSize: '18px', left: '10px' }}
                    />
                    <input
                        type="text"
                        placeholder="Search faculty..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pr-4 py-2 rounded-md text-sm border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        style={{ width: '220px', height: '40px', paddingLeft: '40px' }}
                    />
                </div>
                <div className="flex flex-wrap items-center gap-4">
                    <select
                        value={selectedDepartment}
                        onChange={(e) => setSelectedDepartment(e.target.value)}
                        className="rounded-md border border-gray-300 text-sm focus:border-blue-500 focus:outline-none"
                        style={{ padding: '12px 14px' }}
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
                        className="rounded-md border border-gray-300 text-sm focus:border-blue-500 focus:outline-none"
                        style={{ padding: '12px 14px' }}
                    >
                        <option value="">All Programs</option>
                        {programs.map((prog) => (
                            <option key={prog.program_id} value={prog.program_id}>
                                {prog.program_name}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Faculty listing - card or table view */}
            {viewMode === 'card' ? (
                Array.isArray(filteredData) && filteredData.length > 0 ? (
                    <div className="grid grid-cols-2" style={{ columnGap: '24px', rowGap: '24px' }}>
                        {filteredData.map((item) => (
                            <div
                                key={item.faculty_id}
                                className="bg-white rounded-lg shadow-sm hover:shadow-md transition-all duration-200"
                                style={{
                                    padding: '20px 24px',
                                    border: '1px solid #e5e7eb',
                                    backgroundColor: '#ffffff'
                                }}
                            >
                                {/* Name + designation */}
                                <h3
                                    className="text-base font-bold text-gray-900 mb-1"
                                    style={{ fontSize: '16px', fontWeight: 700 }}
                                >
                                    {item.first_name} {item.last_name}
                                </h3>
                                <p className="text-sm text-gray-500 mb-2">
                                    {item.designation} • {item.employee_id}
                                </p>

                                {/* Department + email + phone */}
                                <div className="text-sm text-gray-700 space-y-1 mb-3">
                                    <p>
                                        <span className="font-medium">Department: </span>
                                        {item.department_name || '-'}
                                    </p>
                                    <p>
                                        <span className="font-medium">Email: </span>
                                        {item.email}
                                    </p>
                                    <p>
                                        <span className="font-medium">Phone: </span>
                                        {item.phone || '-'}
                                    </p>
                                </div>

                                {/* Status */}
                                <div className="mb-3">
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                            item.status === 'active'
                                                ? 'bg-green-100 text-green-800'
                                                : item.status === 'retired'
                                                ? 'bg-gray-100 text-gray-800'
                                                : 'bg-gray-100 text-gray-800'
                                        }`}
                                    >
                                        {item.status}
                                    </span>
                                </div>

                                {/* Actions */}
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
                                        onClick={() => handleDelete(item.faculty_id)}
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
                        No faculty members found. Click "Add Faculty" to create one.
                    </div>
                )
            ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
                    <table className="w-full text-base">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Employee ID
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Name
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Department
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Email
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Phone
                                </th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Designation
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
                                        No faculty members found.
                                    </td>
                                </tr>
                            ) : (
                                filteredData.map((item) => (
                                    <tr
                                        key={item.faculty_id}
                                        className="hover:bg-gray-50"
                                        style={{ borderBottom: '2px solid #e5e7eb' }}
                                    >
                                        <td
                                            className="px-6 py-3 whitespace-nowrap text-sm font-medium text-gray-900"
                                            style={{ fontSize: '14px' }}
                                        >
                                            {item.employee_id}
                                        </td>
                                        <td
                                            className="px-6 py-3 whitespace-nowrap text-sm text-gray-900"
                                            style={{ fontSize: '14px' }}
                                        >
                                            {item.first_name} {item.last_name}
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
                                            {item.email}
                                        </td>
                                        <td
                                            className="px-6 py-3 whitespace-nowrap text-sm text-gray-500"
                                            style={{ fontSize: '14px' }}
                                        >
                                            {item.phone || '-'}
                                        </td>
                                        <td
                                            className="px-6 py-3 whitespace-nowrap text-sm text-gray-500"
                                            style={{ fontSize: '14px' }}
                                        >
                                            {item.designation}
                                        </td>
                                        <td className="px-6 py-3 whitespace-nowrap">
                                            <span
                                                className={`px-2 py-0.5 text-[13px] rounded-full font-semibold ${
                                                    item.status === 'active'
                                                        ? 'bg-green-100 text-green-800'
                                                        : item.status === 'retired'
                                                        ? 'bg-gray-100 text-gray-800'
                                                        : 'bg-gray-100 text-gray-800'
                                                }`}
                                            >
                                                {item.status}
                                            </span>
                                        </td>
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
                                                    onClick={() => handleDelete(item.faculty_id)}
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
                            maxWidth: '840px',
                            borderRadius: '12px',
                            backgroundColor: '#ffffff',
                            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.35)',
                            overflow: 'hidden',
                            animation: 'fadeIn 0.2s ease-out',
                            maxHeight: 'calc(100vh - 80px)',
                            display: 'flex',
                            flexDirection: 'column'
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
                                {editingItem ? 'Edit Faculty' : 'Add Faculty'}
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
                        <form onSubmit={handleSubmit} style={{ padding: '20px 24px 32px', overflowY: 'auto', flex: '1 1 auto' }}>
                            {/* Employee ID */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Employee ID *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.employee_id}
                                    onChange={(e) =>
                                        setFormData({ ...formData, employee_id: e.target.value })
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
                                    placeholder="e.g., EMP001"
                                />
                            </div>

                            {/* Name */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        First Name *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.first_name}
                                        onChange={(e) =>
                                            setFormData({ ...formData, first_name: e.target.value })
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
                                        Last Name *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.last_name}
                                        onChange={(e) =>
                                            setFormData({ ...formData, last_name: e.target.value })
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

                            {/* Email + Phone */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Email *
                                    </label>
                                    <input
                                        type="email"
                                        required
                                        value={formData.email}
                                        onChange={(e) =>
                                            setFormData({ ...formData, email: e.target.value })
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
                                        Phone
                                    </label>
                                    <input
                                        type="tel"
                                        value={formData.phone}
                                        onChange={(e) =>
                                            setFormData({ ...formData, phone: e.target.value })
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

                            {/* Designation + Department */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Designation *
                                    </label>
                                    <select
                                        required
                                        value={formData.designation}
                                        onChange={(e) =>
                                            setFormData({ ...formData, designation: e.target.value })
                                        }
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
                                        <option value="Professor">Professor</option>
                                        <option value="Associate Professor">Associate Professor</option>
                                        <option value="Assistant Professor">Assistant Professor</option>
                                        <option value="Lecturer">Lecturer</option>
                                        <option value="HOD">HOD</option>
                                        <option value="Coordinator">Coordinator</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Department *
                                    </label>
                                    <select
                                        required
                                        value={formData.department_id}
                                        onChange={(e) =>
                                            setFormData({ ...formData, department_id: e.target.value })
                                        }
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
                            </div>

                            {/* Qualification + Specialization */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Qualification
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.qualification}
                                        onChange={(e) =>
                                            setFormData({
                                                ...formData,
                                                qualification: e.target.value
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
                                        placeholder="e.g., Ph.D"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Specialization
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.specialization}
                                        onChange={(e) =>
                                            setFormData({
                                                ...formData,
                                                specialization: e.target.value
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

                            {/* Dates */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Date of Joining *
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        value={formData.date_of_joining}
                                        onChange={(e) =>
                                            setFormData({
                                                ...formData,
                                                date_of_joining: e.target.value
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
                                        Date of Leaving
                                    </label>
                                    <input
                                        type="date"
                                        value={formData.date_of_leaving}
                                        onChange={(e) =>
                                            setFormData({
                                                ...formData,
                                                date_of_leaving: e.target.value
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
                                    <option value="retired">Retired</option>
                                </select>
                            </div>

                            {/* Action Button */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '16px', paddingBottom: '12px' }}>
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

            {showBulkModal && (
                <div
                    className="modal-overlay"
                    onClick={(e) => e.target === e.currentTarget && closeBulkModal()}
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
                            maxWidth: '520px',
                            borderRadius: '12px',
                            backgroundColor: '#ffffff',
                            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.35)',
                            overflow: 'hidden',
                            animation: 'fadeIn 0.2s ease-out',
                            display: 'flex',
                            flexDirection: 'column'
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '12px 20px',
                                backgroundColor: '#1D4ED8'
                            }}
                        >
                            <h2 style={{ fontSize: 16, fontWeight: 600, color: '#fff' }}>Bulk Upload Faculty</h2>
                            <button
                                type="button"
                                onClick={closeBulkModal}
                                style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: '#fff',
                                    cursor: 'pointer'
                                }}
                            >
                                <FiX size={18} />
                            </button>
                        </div>
                        <div style={{ padding: '18px 20px', fontSize: 14 }}>
                            <p style={{ marginBottom: 12 }}>
                                Upload an Excel file containing faculty records. Use the template to match the required fields.
                            </p>
                            <div style={{ marginBottom: 12 }}>
                                <button
                                    type="button"
                                    onClick={handleDownloadFacultySample}
                                    style={{
                                        padding: '8px 14px',
                                        borderRadius: 8,
                                        border: '1px solid #2563EB',
                                        color: '#1D4ED8',
                                        backgroundColor: '#EFF6FF',
                                        fontSize: 13,
                                        fontWeight: 500,
                                        cursor: 'pointer'
                                    }}
                                >
                                    Download Sample Excel Template
                                </button>
                            </div>
                            <div style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide">
                                    Upload Excel file
                                </label>
                                <input
                                    type="file"
                                    accept=".csv, application/vnd.ms-excel, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                                    onChange={handleBulkFileChange}
                                    style={{ cursor: 'pointer' }}
                                />
                                <span style={{ fontSize: 12, color: '#475467' }}>
                                    {bulkFile ? `Selected file: ${bulkFile.name}` : 'No file selected yet.'}
                                </span>
                            </div>
                            {bulkUploading && <div style={{ fontSize: 13, color: '#4b5563' }}>Uploading...</div>}
                            {bulkResult && (
                                <div style={{ marginTop: 12, fontSize: 13, color: '#111827' }}>
                                    <div>Total Rows: {bulkResult.total_rows}</div>
                                    <div>Successfully Inserted: {bulkResult.inserted}</div>
                                    <div>Failed Rows: {bulkResult.failed}</div>
                                    {bulkResult.failed > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleDownloadFacultyErrorReport}
                                            style={{
                                                marginTop: 8,
                                                padding: '6px 12px',
                                                borderRadius: 6,
                                                border: '1px solid #DC2626',
                                                backgroundColor: '#FEF2F2',
                                                color: '#B91C1C',
                                                fontSize: 12,
                                                cursor: 'pointer'
                                            }}
                                        >
                                            Download Error Report
                                        </button>
                                    )}
                                </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: 16 }}>
                                <button
                                    type="button"
                                    onClick={closeBulkModal}
                                    style={{
                                        padding: '8px 16px',
                                        borderRadius: 6,
                                        border: '1px solid #d1d5db',
                                        backgroundColor: '#ffffff',
                                        color: '#1f2937',
                                        fontSize: 13,
                                        cursor: 'pointer'
                                    }}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleFacultyBulkUpload}
                                    disabled={!bulkFile || bulkUploading}
                                    style={{
                                        padding: '8px 20px',
                                        borderRadius: 6,
                                        border: 'none',
                                        backgroundColor: bulkFile ? '#2563EB' : '#dbeafe',
                                        color: '#ffffff',
                                        fontSize: 13,
                                        fontWeight: 500,
                                        cursor: bulkFile ? 'pointer' : 'not-allowed'
                                    }}
                                >
                                    Upload
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

export default Faculty
