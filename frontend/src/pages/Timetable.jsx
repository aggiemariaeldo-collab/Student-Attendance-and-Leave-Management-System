import { useState, useEffect } from 'react'
import { FiClock, FiSearch, FiPlus, FiX } from 'react-icons/fi'

const DEPT_API = 'http://127.0.0.1:5001/api/departments'
const PROG_API = 'http://127.0.0.1:5001/api/programs'
const SEM_API = 'http://127.0.0.1:5001/api/semesters'

const Timetable = () => {
    const [departments, setDepartments] = useState([])
    const [programs, setPrograms] = useState([])
    const [semesters, setSemesters] = useState([])

    const [selectedDepartment, setSelectedDepartment] = useState('')
    const [selectedProgram, setSelectedProgram] = useState('')
    const [selectedSemester, setSelectedSemester] = useState('')

    const [loading, setLoading] = useState(true)
    const [showModal, setShowModal] = useState(false)
    const [formData, setFormData] = useState({
        semester_id: '',
        program_id: '',
        day: '',
        start_time: '',
        department_id: '',
        end_time: ''
    })

    // Generate time options (8:00 AM to 8:00 PM in 1-hour intervals)
    const generateTimeOptions = () => {
        const times = []
        for (let hour = 8; hour <= 20; hour++) {
            const period = hour >= 12 ? 'PM' : 'AM'
            const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour
            times.push(`${displayHour}:00 ${period}`)
        }
        return times
    }

    const timeOptions = generateTimeOptions()
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

    useEffect(() => {
        const loadFilters = async () => {
            try {
                const [deptRes, progRes, semRes] = await Promise.all([
                    fetch(DEPT_API),
                    fetch(PROG_API),
                    fetch(SEM_API)
                ])
                const [deptData, progData, semData] = await Promise.all([
                    deptRes.json(),
                    progRes.json(),
                    semRes.json()
                ])

                setDepartments(Array.isArray(deptData) ? deptData.filter(d => d.status === 'active') : [])
                setPrograms(Array.isArray(progData) ? progData.filter(p => p.status === 'active') : [])
                setSemesters(Array.isArray(semData) ? semData : [])
            } catch (error) {
                console.error('Error loading timetable filters:', error)
                setDepartments([])
                setPrograms([])
                setSemesters([])
            } finally {
                setLoading(false)
            }
        }

        loadFilters()
    }, [])

    const handleApply = () => {
        // Placeholder: later this will call timetable API with selected filters
        // For now we just log, UI already updates based on selections
        console.log('Apply timetable filters', {
            department_id: selectedDepartment,
            program_id: selectedProgram,
            semester_id: selectedSemester
        })
    }

    const handleCreate = () => {
        setFormData({
            semester_id: '',
            program_id: '',
            day: '',
            start_time: '',
            department_id: '',
            end_time: ''
        })
        setShowModal(true)
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        // TODO: API integration will be added later
        console.log('Add Period form data:', formData)
        // For now, just close the modal
        setShowModal(false)
        alert('Add Period functionality will be connected to API later')
    }

    return (
        <div className="w-full" style={{ backgroundColor: '#f5f5f5', minHeight: '100vh' }}>
            {/* Page title */}
            <div className="mb-6" style={{ marginTop: '20px', marginBottom: '20px' }}>
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2" style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>
                    <FiClock className="text-blue-600" size={24} />
                    Class-wise Timetable
                </h1>
            </div>

            {/* Filter section - Department / Program / Semester */}
            <div
                className="bg-white rounded-lg shadow-sm mb-6"
                style={{ padding: '16px 20px', border: '1px solid #e5e7eb' }}
            >
                <div className="flex items-center justify-between gap-4 flex-wrap">
                    {/* Left - label */}
                    <div className="text-sm font-medium text-gray-700">
                        Class Filters
                    </div>

                    {/* Filters */}
                    <div className="flex items-center gap-3 flex-wrap">
                        {/* Department */}
                        <div>
                            <label className="block text-[11px] font-semibold text-gray-500 uppercase mb-1">
                                Department
                            </label>
                            <select
                                value={selectedDepartment}
                                onChange={(e) => {
                                    setSelectedDepartment(e.target.value)
                                    setSelectedProgram('')
                                    setSelectedSemester('')
                                }}
                                className="text-sm"
                                style={{
                                    minWidth: '180px',
                                    padding: '8px 10px',
                                    borderRadius: '6px',
                                    border: '1px solid #d1d5db',
                                    backgroundColor: '#ffffff',
                                    outline: 'none'
                                }}
                            >
                                <option value="">All Departments</option>
                                {departments.map((dept) => (
                                    <option key={dept.department_id} value={dept.department_id}>
                                        {dept.department_name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Program */}
                        <div>
                            <label className="block text-[11px] font-semibold text-gray-500 uppercase mb-1">
                                Program
                            </label>
                            <select
                                value={selectedProgram}
                                onChange={(e) => {
                                    setSelectedProgram(e.target.value)
                                    setSelectedSemester('')
                                }}
                                className="text-sm"
                                style={{
                                    minWidth: '180px',
                                    padding: '8px 10px',
                                    borderRadius: '6px',
                                    border: '1px solid #d1d5db',
                                    backgroundColor: '#ffffff',
                                    outline: 'none'
                                }}
                            >
                                <option value="">All Programs</option>
                                {programs
                                    .filter((p) =>
                                        selectedDepartment
                                            ? p.department_id === Number(selectedDepartment)
                                            : true
                                    )
                                    .map((prog) => (
                                        <option key={prog.program_id} value={prog.program_id}>
                                            {prog.program_name}
                                        </option>
                                    ))}
                            </select>
                        </div>

                        {/* Semester */}
                        <div>
                            <label className="block text-[11px] font-semibold text-gray-500 uppercase mb-1">
                                Semester
                            </label>
                            <select
                                value={selectedSemester}
                                onChange={(e) => setSelectedSemester(e.target.value)}
                                className="text-sm"
                                style={{
                                    minWidth: '160px',
                                    padding: '8px 10px',
                                    borderRadius: '6px',
                                    border: '1px solid #d1d5db',
                                    backgroundColor: '#ffffff',
                                    outline: 'none'
                                }}
                            >
                                <option value="">All Semesters</option>
                                {semesters.map((sem) => (
                                    <option key={sem.semester_id} value={sem.semester_id}>
                                        {sem.semester_name || `Semester ${sem.semester_number}`}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Apply button */}
                        <button
                            type="button"
                            onClick={handleApply}
                            className="inline-flex items-center justify-center text-sm font-medium"
                            style={{
                                padding: '8px 16px',
                                borderRadius: '6px',
                                border: '1px solid #2563EB',
                                color: '#2563EB',
                                backgroundColor: '#ffffff'
                            }}
                            onMouseEnter={(e) => {
                                e.currentTarget.style.backgroundColor = '#eff6ff'
                            }}
                            onMouseLeave={(e) => {
                                e.currentTarget.style.backgroundColor = '#ffffff'
                            }}
                        >
                            <FiSearch className="mr-1" />
                            Show Timetable
                        </button>

                        {/* Add Period button */}
                        <button
                            type="button"
                            onClick={handleCreate}
                            className="inline-flex items-center justify-center px-4 py-2 rounded-md text-sm font-medium transition-colors"
                            style={{
                                height: '40px',
                                minWidth: '140px',
                                backgroundColor: '#2563EB',
                                color: '#FFFFFF',
                                marginLeft: '8px',
                                border: 'none'
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1D4ED8')}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                        >
                            <FiPlus className="mr-1" />
                            Add Period
                        </button>
                    </div>
                </div>
            </div>

            {/* Timetable listing placeholder */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                {loading ? (
                    <div className="text-gray-500 text-sm">Loading filters...</div>
                ) : selectedDepartment || selectedProgram || selectedSemester ? (
                    <div className="text-gray-700 text-sm">
                        Timetable for{' '}
                        <span className="font-semibold">
                            {selectedDepartment
                                ? departments.find((d) => d.department_id === Number(selectedDepartment))
                                      ?.department_name || 'Selected Department'
                                : 'All Departments'}
                        </span>
                        {selectedProgram && (
                            <>
                                ,{' '}
                                <span className="font-semibold">
                                    {programs.find((p) => p.program_id === Number(selectedProgram))
                                        ?.program_name || 'Selected Program'}
                                </span>
                            </>
                        )}
                        {selectedSemester && (
                            <>
                                ,{' '}
                                <span className="font-semibold">
                                    {semesters.find((s) => s.semester_id === Number(selectedSemester))
                                        ?.semester_name || 'Selected Semester'}
                                </span>
                            </>
                        )}
                        . Timetable slots will be shown here once the Add Timetable popup and API are defined.
                    </div>
                ) : (
                    <div className="text-gray-500 text-sm">
                        Choose Department, Program, and Semester above to view the class-wise timetable.
                    </div>
                )}
            </div>

            {/* Add Period Modal */}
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
                                Add Period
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
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                {/* Left Column */}
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Semester
                                    </label>
                                    <select
                                        required
                                        value={formData.semester_id}
                                        onChange={(e) => setFormData({ ...formData, semester_id: e.target.value })}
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
                                        <option value="">Select Semester</option>
                                        {semesters.map((sem) => (
                                            <option key={sem.semester_id} value={sem.semester_id}>
                                                {sem.semester_name || `Semester ${sem.semester_number}`}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {/* Right Column */}
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Department
                                    </label>
                                    <select
                                        required
                                        value={formData.department_id}
                                        onChange={(e) => setFormData({ ...formData, department_id: e.target.value })}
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

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                {/* Left Column */}
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Program
                                    </label>
                                    <select
                                        required
                                        value={formData.program_id}
                                        onChange={(e) => setFormData({ ...formData, program_id: e.target.value })}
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
                                        {programs
                                            .filter((p) =>
                                                formData.department_id
                                                    ? p.department_id === Number(formData.department_id)
                                                    : true
                                            )
                                            .map((prog) => (
                                                <option key={prog.program_id} value={prog.program_id}>
                                                    {prog.program_name}
                                                </option>
                                            ))}
                                    </select>
                                </div>

                                {/* Right Column - Empty space to match layout */}
                                <div></div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                                {/* Left Column */}
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Day
                                    </label>
                                    <select
                                        required
                                        value={formData.day}
                                        onChange={(e) => setFormData({ ...formData, day: e.target.value })}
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
                                        <option value="">Select Day</option>
                                        {days.map((day) => (
                                            <option key={day} value={day}>
                                                {day}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {/* Right Column - Empty space to match layout */}
                                <div></div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
                                {/* Left Column */}
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        Start Time
                                    </label>
                                    <select
                                        required
                                        value={formData.start_time}
                                        onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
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
                                        <option value="">Select Start Time</option>
                                        {timeOptions.map((time) => (
                                            <option key={time} value={time}>
                                                {time}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {/* Right Column */}
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
                                        End Time
                                    </label>
                                    <select
                                        required
                                        value={formData.end_time}
                                        onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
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
                                        <option value="">Select End Time</option>
                                        {timeOptions.map((time) => (
                                            <option key={time} value={time}>
                                                {time}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Action Buttons */}
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', paddingTop: '16px' }}>
                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    style={{
                                        padding: '10px 20px',
                                        backgroundColor: '#ffffff',
                                        color: '#374151',
                                        borderRadius: '6px',
                                        fontSize: '14px',
                                        fontWeight: '500',
                                        border: '1px solid #d1d5db',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease'
                                    }}
                                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f9fafb')}
                                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#ffffff')}
                                >
                                    Cancel
                                </button>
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
                                    Add Period
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}

export default Timetable

