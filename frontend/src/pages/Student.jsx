import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '../context/AuthContext'
import {
    FiUsers,
    FiPlus,
    FiEdit,
    FiTrash2,
    FiX,
    FiSearch,
    FiGrid as FiGridIcon,
    FiList
} from 'react-icons/fi'

const API_BASE = 'http://127.0.0.1:5001/api/students'
const BATCH_API = 'http://127.0.0.1:5001/api/batches'
const PROG_API = 'http://127.0.0.1:5001/api/programs'
const DEPT_API = 'http://127.0.0.1:5001/api/departments'
const CLASS_API = 'http://127.0.0.1:5001/api/classes'
const Student = () => {
    const { user } = useAuth()
    const userType = (user?.userType || '').toLowerCase()
    const isAdmin = userType === 'admin'
    const isHod = userType === 'hod'
    const isStaff = userType === 'staff'
    const [data, setData] = useState([])
    const [departments, setDepartments] = useState([])
    const [batches, setBatches] = useState([])
    const [classes, setClasses] = useState([])
    const [programs, setPrograms] = useState([])
    const [loading, setLoading] = useState(true)
    const [showModal, setShowModal] = useState(false)
    const [editingItem, setEditingItem] = useState(null)
    const [searchTerm, setSearchTerm] = useState('')
    const [viewMode, setViewMode] = useState('card') // 'card' or 'table'
    const [selectedDepartment, setSelectedDepartment] = useState('')
    const [selectedProgram, setSelectedProgram] = useState('')
    const [selectedBatch, setSelectedBatch] = useState('')
    const [selectedClass, setSelectedClass] = useState('')
    const [formData, setFormData] = useState({
        batch_id: '',
        class_id: '',
        program_id: '',
        current_semester: '',
        enrollment_number: '',
        first_name: '',
        last_name: '',
        email: '',
        phone: '',
        date_of_birth: '',
        gender: '',
        admission_date: '',
        status: 'active'
    })
    const [showBulkModal, setShowBulkModal] = useState(false)
    const [bulkUploading, setBulkUploading] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [submitError, setSubmitError] = useState(null)
    const [bulkResult, setBulkResult] = useState(null)

    useEffect(() => {
        fetchBatches()
        fetchPrograms()
        fetchDepartments()
        fetchClasses()
    }, [])

    useEffect(() => {
        setLoading(true)
        fetchData()
    }, [selectedBatch, selectedClass])

    const fetchClasses = async () => {
        try {
            const response = await fetch(CLASS_API)
            const result = await response.json()
            setClasses(Array.isArray(result) ? result : [])
        } catch (error) {
            console.error('Error fetching classes:', error)
        }
    }

    const fetchData = async () => {
        try {
            const params = new URLSearchParams()
            if (selectedBatch) params.set('batch_id', String(selectedBatch))
            if (selectedClass) params.set('class_id', String(selectedClass))
            // For batch coordinator / staff, restrict to their coordinated class
            if (isStaff) {
                const facultyId = user?.facultyId || user?.faculty_id || user?.userId || user?.user_id || null
                if (facultyId) {
                    params.set('faculty_id', facultyId)
                }
            }
            const url = params.toString() ? `${API_BASE}?${params.toString()}` : API_BASE
            const response = await fetch(url)
            const result = await response.json()
            setData(Array.isArray(result) ? result : [])
        } catch (error) {
            console.error('Error fetching data:', error)
            setData([])
        } finally {
            setLoading(false)
        }
    }

    const fetchBatches = async () => {
        try {
            const response = await fetch(BATCH_API)
            const result = await response.json()
            setBatches(result.filter(b => b.status === 'active'))
        } catch (error) {
            console.error('Error fetching batches:', error)
        }
    }

    const fetchPrograms = async () => {
        try {
            const response = await fetch(PROG_API)
            const result = await response.json()
            setPrograms(result.filter(p => p.status === 'active'))
        } catch (error) {
            console.error('Error fetching programs:', error)
        }
    }

    const fetchDepartments = async () => {
        try {
            const response = await fetch(DEPT_API)
            const result = await response.json()
            setDepartments(result.filter((dept) => dept.status === 'active'))
        } catch (error) {
            console.error('Error fetching departments:', error)
        }
    }

    const availablePrograms = useMemo(
        () =>
            programs.filter((prog) =>
                selectedDepartment ? String(prog.department_id) === selectedDepartment : true
            ),
        [programs, selectedDepartment]
    )

    const availableBatches = useMemo(
        () =>
            batches.filter((batch) => {
                if (selectedProgram && String(batch.program_id) !== selectedProgram) {
                    return false
                }
                if (selectedDepartment && String(batch.department_id) !== selectedDepartment) {
                    return false
                }
                return true
            }),
        [batches, selectedProgram, selectedDepartment]
    )

    const availableClasses = useMemo(
        () =>
            formData.batch_id
                ? classes.filter((c) => String(c.batch_id) === String(formData.batch_id))
                : [],
        [classes, formData.batch_id]
    )

    const handleCreate = () => {
        if (!isAdmin) return
        setEditingItem(null)
        setSubmitError(null)
        setFormData({
            batch_id: '',
            class_id: '',
            program_id: '',
            current_semester: '',
            enrollment_number: '',
            first_name: '',
            last_name: '',
            email: '',
            phone: '',
            date_of_birth: '',
            gender: '',
            admission_date: '',
            status: 'active'
        })
        setShowModal(true)
    }

    const handleDownloadStudentSample = () => {
        const headers = [
            'Enrollment Number',
            'First Name',
            'Last Name',
            'Batch',
            'Program',
            'Class',
            'Email',
            'Phone',
            'Date of Birth',
            'Gender',
            'Status'
        ]
        const sampleRow = [
            'ENR2024001',
            'John',
            'Doe',
            '',
            '',
            '',
            'john.doe@example.com',
            '9876543210',
            '2004-01-15',
            'Male',
            'active'
        ]
        const formatCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
        const lines = [headers.map(formatCsv).join(','), sampleRow.map(formatCsv).join(',')]
        const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = 'student_bulk_upload_template.csv'
        a.click()
        URL.revokeObjectURL(url)
    }

    const handleStudentBulkUpload = async (file) => {
        if (!file) return
        setBulkUploading(true)
        setBulkResult(null)
        try {
            const formDataUpload = new FormData()
            formDataUpload.append('file', file)
            const res = await fetch('http://127.0.0.1:5001/api/students/bulk-upload', {
                method: 'POST',
                body: formDataUpload
            })
            const json = await res.json()
            setBulkResult(json)
            if (res.ok) {
                fetchData()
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

    const handleDownloadStudentErrorReport = () => {
        if (!bulkResult || !Array.isArray(bulkResult.error_rows) || !bulkResult.error_rows.length) return
        const headers = [
            'Row Number',
            'Reason',
            'Enrollment Number',
            'First Name',
            'Last Name',
            'Batch',
            'Program',
            'Class',
            'Email',
            'Phone',
            'Date of Birth',
            'Gender',
            'Status'
        ]
        const lines = [headers.join(',')]
        bulkResult.error_rows.forEach((er) => {
            const row = er.data || {}
            const vals = [
                er.row_number,
                er.reason || '',
                row['Enrollment Number'] || row['Register Number'] || '',
                row['First Name'] || '',
                row['Last Name'] || '',
                row['Batch'] || row['Batch Name'] || '',
                row['Program'] || row['Program Name'] || '',
                row['Class'] || row['Class Name'] || '',
                row['Email'] || '',
                row['Phone'] || '',
                row['Date of Birth'] || '',
                row['Gender'] || '',
                row['Status'] || ''
            ]
            lines.push(vals.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
        })
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = 'student_bulk_upload_errors.csv'
        a.click()
        URL.revokeObjectURL(url)
    }

    const handleEdit = (item) => {
        if (!isAdmin) return
        setSubmitError(null)
        const normalizeDate = (d) => {
            if (!d) return ''
            try {
                const dt = new Date(d)
                if (isNaN(dt)) return String(d)
                return dt.toISOString().slice(0, 10)
            } catch {
                return String(d)
            }
        }
        setEditingItem(item)
        setFormData({
            batch_id: item.batch_id || '',
            class_id: item.class_id ?? '',
            program_id: item.program_id || '',
            current_semester: item.current_semester || '',
            enrollment_number: item.enrollment_number || '',
            first_name: item.first_name || '',
            last_name: item.last_name || '',
            email: item.email || '',
            phone: item.phone || '',
            date_of_birth: normalizeDate(item.date_of_birth),
            gender: item.gender || '',
            admission_date: normalizeDate(item.admission_date),
            status: item.status || 'active'
        })
        setShowModal(true)
    }

    const handleDelete = async (id) => {
        if (!isAdmin) return
        if (!window.confirm('Are you sure you want to delete this student?')) {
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
        if (submitting) return
        setSubmitError(null)
        setSubmitting(true)
        try {
            const url = editingItem ? `${API_BASE}/${editingItem.student_id}` : API_BASE
            const method = editingItem ? 'PUT' : 'POST'
            const normalizeOut = (val) => {
                if (!val) return null
                if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val
                const dt = new Date(val)
                if (isNaN(dt)) return String(val)
                return dt.toISOString().slice(0, 10)
            }
            const payload = {
                ...formData,
                batch_id: formData.batch_id ? parseInt(formData.batch_id) : null,
                class_id: formData.class_id ? parseInt(formData.class_id) : null,
                program_id: formData.program_id ? parseInt(formData.program_id) : null,
                date_of_birth: normalizeOut(formData.date_of_birth),
                admission_date: normalizeOut(formData.admission_date)
            }

            // Determine current_semester:
            // 1) prefer explicit form value,
            // 2) else derive from selected batch's current_semester,
            // 3) fallback to 1 to satisfy NOT NULL constraint.
            let computedSemester = null
            if (formData.current_semester) {
                computedSemester = parseInt(formData.current_semester)
            } else if (formData.batch_id) {
                const batchObj = batches.find(b => String(b.batch_id) === String(formData.batch_id) || b.batch_id === parseInt(formData.batch_id))
                if (batchObj && batchObj.current_semester) {
                    computedSemester = parseInt(batchObj.current_semester)
                }
            }
            if (!computedSemester || Number.isNaN(computedSemester)) computedSemester = 1
            payload.current_semester = computedSemester
            const response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            })
            if (response.ok) {
                const result = await response.json()
                setShowModal(false)
                fetchData()
                if (editingItem) {
                    alert('Successfully updated')
                } else {
                    const msg = result.email_sent
                        ? 'Successfully added. Welcome email sent.'
                        : result.email_error
                            ? `Successfully added. Note: Welcome email could not be sent (${result.email_error}).`
                            : 'Successfully added.'
                    alert(msg)
                }
            } else {
                const err = await response.json()
                setSubmitError(err.error || 'Failed to save')
                return
            }
        } catch (error) {
            console.error('Error saving:', error)
            setSubmitError('Failed to save')
        } finally {
            setSubmitting(false)
        }
    }

    const filteredData = data.filter((item) => {
        if (selectedProgram && String(item.program_id) !== selectedProgram) {
            return false
        }
        if (selectedBatch && String(item.batch_id) !== selectedBatch) {
            return false
        }
        if (selectedClass && String(item.class_id) !== selectedClass) {
            return false
        }
        if (selectedDepartment) {
            const program = programs.find((prog) => prog.program_id === item.program_id)
            if (!program || String(program.department_id) !== selectedDepartment) {
                return false
            }
        }
        const term = searchTerm.toLowerCase()
        if (!term) return true
        return (
            item.enrollment_number?.toLowerCase().includes(term) ||
            `${item.first_name || ''} ${item.last_name || ''}`.toLowerCase().includes(term) ||
            item.batch_name?.toLowerCase().includes(term) ||
            item.program_name?.toLowerCase().includes(term)
        )
    })

    if (loading) {
        return (
            <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
                <div className="flex items-center justify-center h-64">
                    <div className="text-gray-500">Loading students...</div>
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
    const filterSelectStyle = {
        padding: '8px 12px'
    }

    const getToggleStyle = (active) => ({
        ...toggleButtonBaseStyle,
        borderColor: active ? '#1d4ed8' : '#e5e7eb',
        backgroundColor: active ? '#dbeafe' : '#ffffff',
        color: active ? '#1d4ed8' : '#475467'
    })

    return (
        <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    <FiUsers className="text-blue-600" size={24} />
                    Student Records
                </h1>
                <div className="flex items-center gap-2">
                    {!isStaff && (
                        <>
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
                        </>
                    )}
                    {isAdmin && (
                        <>
                            <button
                                onClick={handleCreate}
                                className="inline-flex items-center justify-center text-sm font-semibold text-white transition-colors"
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
                                Add Student
                            </button>
                            <button
                                type="button"
                                onClick={() => { setShowBulkModal(true); setBulkResult(null) }}
                                className="inline-flex items-center justify-center text-sm font-semibold text-blue-700 transition-colors"
                                style={{
                                    padding: '9px 18px',
                                    borderRadius: '10px',
                                    backgroundColor: '#E0ECFF',
                                    border: '1px solid #2563EB',
                                    boxShadow: '0 4px 10px rgba(15, 23, 42, 0.12)',
                                    color: '#1D4ED8'
                                }}
                            >
                                Bulk Upload (Excel)
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Dept, Program, Batch, Class filters at top */}
            <div
                className="bg-white rounded-lg shadow-sm mb-6 flex flex-wrap items-center gap-4"
                style={{ padding: '12px 16px', border: '1px solid #e5e7eb' }}
            >
                <div className="filter-group" style={{ minWidth: '160px' }}>
                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Department</label>
                    <select
                        value={selectedDepartment}
                        onChange={(e) => {
                            setSelectedDepartment(e.target.value)
                            setSelectedProgram('')
                            setSelectedBatch('')
                            setSelectedClass('')
                        }}
                        style={{ ...filterSelectStyle, width: '100%', maxWidth: '200px', height: '40px', borderRadius: '6px', border: '1px solid #d1d5db' }}
                    >
                        <option value="">All Departments</option>
                        {departments.map((d) => (
                            <option key={d.department_id} value={d.department_id}>{d.department_name}</option>
                        ))}
                    </select>
                </div>
                <div className="filter-group" style={{ minWidth: '160px' }}>
                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Program</label>
                    <select
                        value={selectedProgram}
                        onChange={(e) => {
                            setSelectedProgram(e.target.value)
                            setSelectedBatch('')
                            setSelectedClass('')
                        }}
                        style={{ ...filterSelectStyle, width: '100%', maxWidth: '200px', height: '40px', borderRadius: '6px', border: '1px solid #d1d5db' }}
                    >
                        <option value="">All Programs</option>
                        {availablePrograms.map((p) => (
                            <option key={p.program_id} value={p.program_id}>{p.program_name || p.name}</option>
                        ))}
                    </select>
                </div>
                <div className="filter-group" style={{ minWidth: '160px' }}>
                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Batch</label>
                    <select
                        value={selectedBatch}
                        onChange={(e) => {
                            setSelectedBatch(e.target.value)
                            setSelectedClass('')
                        }}
                        style={{ ...filterSelectStyle, width: '100%', maxWidth: '200px', height: '40px', borderRadius: '6px', border: '1px solid #d1d5db' }}
                    >
                        <option value="">All Batches</option>
                        {availableBatches.map((b) => (
                            <option key={b.batch_id} value={b.batch_id}>{b.batch_name || b.name}</option>
                        ))}
                    </select>
                </div>
                <div className="filter-group" style={{ minWidth: '160px' }}>
                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Class</label>
                    <select
                        value={selectedClass}
                        onChange={(e) => setSelectedClass(e.target.value)}
                        style={{ ...filterSelectStyle, width: '100%', maxWidth: '200px', height: '40px', borderRadius: '6px', border: '1px solid #d1d5db' }}
                    >
                        <option value="">All Classes</option>
                        {(selectedBatch ? classes.filter((c) => String(c.batch_id) === String(selectedBatch)) : classes).map((c) => (
                            <option key={c.class_id} value={c.class_id}>{c.class_name || c.name}</option>
                        ))}
                    </select>
                </div>
            </div>

            <div
                className="bg-white rounded-lg shadow-sm mb-6 flex flex-wrap items-center gap-4"
                style={{ padding: '12px 16px', border: '1px solid #e5e7eb' }}
            >
                <div className="relative" style={{ minWidth: '260px', flex: '0 0 260px' }}>
                    <FiSearch
                        className="absolute top-1/2 transform -translate-y-1/2 text-gray-400"
                        style={{ fontSize: '18px', left: '10px' }}
                    />
                    <input
                        type="text"
                        placeholder="Search students..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pr-4 py-2 rounded-md text-sm border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        style={{ width: '260px', height: '40px', paddingLeft: '40px' }}
                    />
                </div>
            </div>

            {/* Student listing - for staff always table view; others can toggle */}
            {(!isStaff && viewMode === 'card') ? (
                Array.isArray(filteredData) && filteredData.length > 0 ? (
                    <div className="grid grid-cols-2" style={{ columnGap: '24px', rowGap: '24px' }}>
                        {filteredData.map((item) => (
                            <div
                                key={item.student_id}
                                className="bg-white rounded-lg shadow-sm hover:shadow-md transition-all duration-200"
                                style={{
                                    padding: '20px 24px',
                                    border: '1px solid #e5e7eb',
                                    backgroundColor: '#ffffff'
                                }}
                            >
                                {/* Name + enrollment */}
                                <h3
                                    className="text-base font-bold text-gray-900 mb-1"
                                    style={{ fontSize: '16px', fontWeight: 700 }}
                                >
                                    {item.first_name} {item.last_name}
                                </h3>
                                <p className="text-sm text-gray-500 mb-2">
                                    Enrollment: {item.enrollment_number}
                                </p>

                                {/* Email */}
                                <div className="text-sm text-gray-700 mb-3">
                                    <span className="font-medium">Email: </span>
                                    {item.email}
                                </div>

                                {/* Status */}
                                <div className="mb-3">
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                            item.status === 'active'
                                                ? 'bg-green-100 text-green-800'
                                                : item.status === 'graduated'
                                                ? 'bg-blue-100 text-blue-800'
                                                : item.status === 'dropped'
                                                ? 'bg-red-100 text-red-800'
                                                : 'bg-gray-100 text-gray-800'
                                        }`}
                                    >
                                        {item.status}
                                    </span>
                                </div>

                                {/* Actions - only for admins */}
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
                                            onClick={() => handleDelete(item.student_id)}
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
                        No students found. Click "Add Student" to create one.
                    </div>
                )
            ) : (
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
                    <table className="w-full text-base">
                        <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                Student Name
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                Register No
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                                Email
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
                                        colSpan={isAdmin ? 4 : 3}
                                        className="px-6 py-4 text-center text-gray-500"
                                        style={{ fontSize: '14px' }}
                                    >
                                        No students found.
                                    </td>
                                </tr>
                            ) : (
                                filteredData.map((item) => (
                                    <tr
                                        key={item.student_id}
                                        className="hover:bg-gray-50"
                                        style={{ borderBottom: '2px solid #e5e7eb' }}
                                    >
                                        <td className="px-6 py-3 whitespace-nowrap text-sm text-gray-900" style={{ fontSize: '14px' }}>
                                            {item.first_name} {item.last_name}
                                        </td>
                                        <td className="px-6 py-3 whitespace-nowrap text-sm font-medium text-gray-900" style={{ fontSize: '14px' }}>
                                            {item.enrollment_number}
                                        </td>
                                        <td className="px-6 py-3 whitespace-nowrap text-sm text-gray-500" style={{ fontSize: '14px' }}>
                                            {item.email}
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
                                                        onClick={() => handleDelete(item.student_id)}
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
                    onClick={(e) => { if (e.target === e.currentTarget) { setShowModal(false); setSubmitError(null) } }}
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
                                {editingItem ? 'Edit Student' : 'Add Student'}
                            </h2>
                            <button
                                type="button"
                                onClick={() => { setShowModal(false); setSubmitError(null) }}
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
                        <form onSubmit={handleSubmit} style={{ padding: '20px 24px', overflowY: 'auto', flex: '1 1 auto' }}>
                            {submitError && (
                                <div style={{ marginBottom: '16px', padding: '12px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', color: '#B91C1C', fontSize: '14px' }}>
                                    {submitError}
                                </div>
                            )}
                            {/* Enrollment Number */}
                            <div style={{ marginBottom: '16px' }}>
                                <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                    Enrollment Number *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.enrollment_number}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            enrollment_number: e.target.value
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
                                    placeholder="e.g., ENR2024001"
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

                            {/* Batch + Program */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Batch *
                                    </label>
                                <select
                                        required
                                        value={formData.batch_id}
                                        onChange={(e) => {
                                            const selectedBatch = batches.find(
                                                (batch) =>
                                                    batch.batch_id === parseInt(e.target.value, 10)
                                            )
                                            setFormData({
                                                ...formData,
                                                batch_id: e.target.value,
                                                class_id: '',
                                                current_semester: selectedBatch
                                                    ? String(selectedBatch.current_semester)
                                                    : ''
                                            })
                                        }}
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
                                        <option value="">Select Batch</option>
                                        {batches.map((batch) => (
                                            <option key={batch.batch_id} value={batch.batch_id}>
                                                {batch.batch_name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Program *
                                    </label>
                                    <select
                                        required
                                        value={formData.program_id}
                                        onChange={(e) =>
                                            setFormData({ ...formData, program_id: e.target.value })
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
                                        <option value="">Select Program</option>
                                        {programs.map((prog) => (
                                            <option key={prog.program_id} value={prog.program_id}>
                                                {prog.program_name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Class (based on batch) */}
                            {formData.batch_id && (
                                <div style={{ marginBottom: '16px' }}>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Class
                                    </label>
                                    <select
                                        value={formData.class_id}
                                        onChange={(e) =>
                                            setFormData({ ...formData, class_id: e.target.value })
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
                                        <option value="">Select Class (optional)</option>
                                        {availableClasses.map((c) => (
                                            <option key={c.class_id} value={c.class_id}>
                                                {c.class_name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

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

                            {/* DOB + Gender */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Date of Birth
                                    </label>
                                    <input
                                        type="date"
                                        value={formData.date_of_birth}
                                        onChange={(e) =>
                                            setFormData({
                                                ...formData,
                                                date_of_birth: e.target.value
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
                                        Gender
                                    </label>
                                    <select
                                        value={formData.gender}
                                        onChange={(e) =>
                                            setFormData({ ...formData, gender: e.target.value })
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
                                        <option value="">Select Gender</option>
                                        <option value="Male">Male</option>
                                        <option value="Female">Female</option>
                                        <option value="Other">Other</option>
                                    </select>
                                </div>
                            </div>

                            {/* Date of Joining field removed as requested */}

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
                                    <option value="graduated">Graduated</option>
                                    <option value="dropped">Dropped</option>
                                </select>
                            </div>

                            {/* Action Button */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '16px' }}>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    style={{
                                        padding: '10px 24px',
                                        backgroundColor: submitting ? '#93C5FD' : '#2563EB',
                                        color: '#FFFFFF',
                                        borderRadius: '6px',
                                        fontSize: '15px',
                                        fontWeight: '500',
                                        minWidth: '140px',
                                        height: '40px',
                                        border: 'none',
                                        cursor: submitting ? 'not-allowed' : 'pointer',
                                        transition: 'all 0.2s ease',
                                        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                                    }}
                                    onMouseEnter={(e) => { if (!submitting) e.currentTarget.style.backgroundColor = '#1D4ED8' }}
                                    onMouseLeave={(e) => { if (!submitting) e.currentTarget.style.backgroundColor = '#2563EB' }}
                                >
                                    {submitting ? 'Saving...' : (editingItem ? 'Update' : 'Create')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showBulkModal && (
                <div
                    className="modal-overlay"
                    onClick={(e) => e.target === e.currentTarget && setShowBulkModal(false)}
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
                            <h2 style={{ fontSize: 16, fontWeight: 600, color: '#fff' }}>Bulk Upload Students</h2>
                            <button
                                type="button"
                                onClick={() => setShowBulkModal(false)}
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
                                Upload a CSV or Excel file containing student records. CSV format is recommended for best compatibility.
                            </p>
                            <div style={{ marginBottom: 12 }}>
                                <button
                                    type="button"
                                    onClick={handleDownloadStudentSample}
                                    className="btn-secondary"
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
                                    Download Template (CSV)
                                </button>
                            </div>
                            <div style={{ marginBottom: 16 }}>
                                <input
                                    type="file"
                                    accept=".csv, application/vnd.ms-excel, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                                    onChange={(e) => {
                                        const file = e.target.files && e.target.files[0]
                                        if (file) {
                                            handleStudentBulkUpload(file)
                                        }
                                    }}
                                />
                            </div>
                            {bulkUploading && <div style={{ fontSize: 13, color: '#4b5563' }}>Uploading...</div>}
                            {bulkResult && (
                                <div style={{ marginTop: 12, fontSize: 13, color: '#111827' }}>
                                    {bulkResult.error ? (
                                        <div style={{ color: '#DC2626' }}>{bulkResult.error}</div>
                                    ) : (
                                        <>
                                            <div>Total Rows: {bulkResult.total_rows ?? 0}</div>
                                            <div>Successfully Inserted: {bulkResult.inserted ?? 0}</div>
                                            <div>Failed Rows: {bulkResult.failed ?? 0}</div>
                                            {(bulkResult.failed ?? 0) > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={handleDownloadStudentErrorReport}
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
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

export default Student
