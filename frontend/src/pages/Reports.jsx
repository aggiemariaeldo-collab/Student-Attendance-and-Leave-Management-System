import { FiBarChart2, FiDownload, FiFileText } from 'react-icons/fi'
import { FiSearch } from 'react-icons/fi'
import { FiPlus } from 'react-icons/fi'
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import './Reports.css'

const ATTENDANCE_REPORT_API = 'http://127.0.0.1:5001/api/reports/attendance'
const API_BASE = 'http://127.0.0.1:5001'

const toLocalDateInput = (date) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

const Reports = () => {
    return (
        <div className="p-6">
            <div className="mb-6">
                <h1 className="text-3xl font-bold text-gray-800 flex items-center gap-3">
                    <FiBarChart2 className="text-blue-600" />
                    Report and Analytics
                </h1>
                <p className="text-gray-600 mt-2">Generate comprehensive reports and analytics</p>
            </div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <p className="text-gray-500">Report and Analytics content will be implemented here.</p>
            </div>
        </div>
    )
}

const AttnReportTable = ({ dateCols, studentRows, onSendMail, sendingStudentId, holidayDates = [] }) => {
    const LOW_ATTENDANCE_THRESHOLD = 80
    const holidaySet = useMemo(() => new Set(holidayDates || []), [holidayDates])
    const isDateHoliday = (dateStr) => {
        const d = new Date(dateStr + 'T12:00:00')
        const day = d.getDay()
        if (day === 0) return true
        if (day === 6) return true
        return holidaySet.has(dateStr)
    }
    return (
    <div className="overflow-x-auto">
        <div className="px-3 py-2 mb-2 text-sm text-gray-600 border border-gray-100 rounded-md bg-gray-50">
            <strong>Legend:</strong>{' '}
            <span className="text-green-700 font-medium">P</span> = Present (4–5 periods attended) &nbsp;|&nbsp;
            <span className="text-red-700 font-medium">A</span> = Absent (0–3 periods attended) &nbsp;|&nbsp;
            <span className="text-amber-700 font-medium">L</span> = Leave &nbsp;|&nbsp;
            <span className="text-gray-700 font-medium">H</span> = Holiday
        </div>
        <table className="w-full text-sm border border-gray-100">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                    <th className="px-3 py-2 text-left">Student</th>
                    <th className="px-3 py-2 text-left">Batch</th>
                    <th className="px-3 py-2 text-left">Class</th>
                    <th className="px-3 py-2 text-center">Avg (%)</th>
                    {dateCols.map((date) => (
                        <th key={date} className="px-3 py-2 text-center">
                            {date.slice(-2)}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
                {studentRows.length === 0 ? (
                    <tr>
                        <td colSpan={4 + dateCols.length} className="px-3 py-4 text-center text-gray-500">
                            No attendance data for selected filters.
                        </td>
                    </tr>
                ) : (
                    studentRows.map((row, idx) => {
                        const isLowAttendance = row.averageAttendance < LOW_ATTENDANCE_THRESHOLD
                        return (
                        <tr
                            key={`${row.student_name}-${idx}`}
                            className={isLowAttendance ? 'report-row-low' : ''}
                        >
                            <td className="px-3 py-2">{row.student_name}</td>
                            <td className="px-3 py-2">{row.batch_name}</td>
                            <td className="px-3 py-2">{row.class_name}</td>
                            <td className="px-3 py-2 text-center">
                                <div className="text-sm font-semibold">
                                    {row.averageAttendance?.toFixed?.(2) || row.averageAttendance}%
                                </div>
                                {isLowAttendance && onSendMail && (
                                    <button
                                        type="button"
                                        className="report-mail-btn"
                                        onClick={() => onSendMail(row.student_id)}
                                        disabled={sendingStudentId === row.student_id}
                                    >
                                        {sendingStudentId === row.student_id ? 'Sending...' : 'Send Mail'}
                                    </button>
                                )}
                            </td>
                            {dateCols.map((date) => {
                                const isHoliday = isDateHoliday(date)
                                const status = row.statuses[date]
                                const info = row.periodInfo && row.periodInfo[date]
                                const attended = info?.attended ?? 0
                                const total = info?.total ?? 5
                                let tooltip = ''
                                let displayStatus = status
                                let badgeClass = ''
                                let titleText = ''
                                if (isHoliday) {
                                    displayStatus = 'H'
                                    badgeClass = 'holiday'
                                    titleText = 'Holiday'
                                    tooltip = 'Holiday'
                                } else {
                                    if (status === 'L') {
                                        badgeClass = 'leave'
                                        titleText = 'Leave'
                                        tooltip = 'Leave'
                                    } else if (status === 'P') {
                                        badgeClass = 'present'
                                        titleText = 'Present'
                                        tooltip = `Present ${attended} out of ${total} periods`
                                    } else if (status === 'A') {
                                        badgeClass = 'absent'
                                        titleText = 'Absent'
                                        tooltip = `Present ${attended} out of ${total} periods`
                                    } else if (total > 0) {
                                        tooltip = `Present ${attended} out of ${total} periods`
                                    }
                                }
                                return (
                                    <td
                                        key={date}
                                        className="px-3 py-2 text-center attendance-status-cell"
                                        title={tooltip || undefined}
                                    >
                                        {displayStatus ? (
                                            <span className={`attendance-badge ${badgeClass}`} title={titleText || tooltip}>
                                                {displayStatus}
                                            </span>
                                        ) : ''}
                                    </td>
                                )
                            })}
                        </tr>
                    )})
                )}
            </tbody>
        </table>
    </div>
    )
}

const ReportsAttendance = (props) => {
    const { user } = useAuth()
    const isStudent = (user?.userType || '').toLowerCase() === 'student'
    const isHod = (user?.userType || '').toLowerCase() === 'hod'
    const studentId = user?.studentId || user?.student_id || user?.id || user?.user_id || null
    const [departments, setDepartments] = useState([])
    const [programs, setPrograms] = useState([])
    const [batches, setBatches] = useState([])
    const [classes, setClasses] = useState([])
    const [selectedMonth, setSelectedMonth] = useState(toLocalDateInput(new Date()).slice(0, 7))
    const initialDept = isHod ? (user?.facultyDepartment || '') : ''
    const [filterDepartment, setFilterDepartment] = useState(initialDept)
    const [filterProgram, setFilterProgram] = useState('')
    const [filterBatch, setFilterBatch] = useState('')
    const [filterClass, setFilterClass] = useState('')
    const [reportRows, setReportRows] = useState([])
    const [studentSummaryMap, setStudentSummaryMap] = useState({})
    const [holidayDates, setHolidayDates] = useState([])
    const [loading, setLoading] = useState(false)
    const [apiError, setApiError] = useState('')
    const [sendingStudentId, setSendingStudentId] = useState(null)
    const [reportType, setReportType] = useState(isStudent ? 'subject' : 'daywise')
    const [subjectRows, setSubjectRows] = useState([])
    const [absentRows, setAbsentRows] = useState([])
  const [fromDateFilter, setFromDateFilter] = useState('')
  const [toDateFilter, setToDateFilter] = useState('')
  const [studentSearch, setStudentSearch] = useState('')

    useEffect(() => {
        const loadMeta = async () => {
            try {
                const [deptRes, progRes, batchRes, classRes] = await Promise.all([
                    fetch('http://127.0.0.1:5001/api/departments'),
                    fetch('http://127.0.0.1:5001/api/programs'),
                    fetch('http://127.0.0.1:5001/api/batches'),
                    fetch('http://127.0.0.1:5001/api/classes')
                ])
                const [deptData, progData, batchData, classData] = await Promise.all([
                    deptRes.json(), progRes.json(), batchRes.json(), classRes.json()
                ])
                setDepartments(Array.isArray(deptData) ? deptData.filter(d => d.status === 'active') : [])
                setPrograms(Array.isArray(progData) ? progData.filter(p => p.status === 'active') : [])
                setBatches(Array.isArray(batchData) ? batchData : [])
                setClasses(Array.isArray(classData) ? classData : [])
            } catch (error) {
                console.error('Report metadata load error:', error)
            }
        }

        loadMeta()
    }, [])

    const availablePrograms = useMemo(() => {
        if (!filterDepartment) return programs
        return programs.filter(prog => String(prog.department_id) === filterDepartment)
    }, [filterDepartment, programs])

    const availableBatches = useMemo(() => {
        if (filterProgram) {
            return batches.filter(batch => String(batch.program_id) === filterProgram)
        }
        return batches
    }, [filterProgram, batches])

    const availableClasses = useMemo(() => {
        if (filterBatch) {
            return classes.filter(cls => String(cls.batch_id) === filterBatch)
        }
        return classes
    }, [filterBatch, classes])

    const dateCols = useMemo(() => {
        if (!selectedMonth) return []
        const [year, mo] = selectedMonth.split('-').map(Number)
        const start = new Date(year, mo - 1, 1)
        const end = new Date(year, mo, 0)
        const dates = []
        for (let d = start.getDate(); d <= end.getDate(); d++) {
            const day = String(d).padStart(2, '0')
            dates.push(`${selectedMonth}-${day}`)
        }
        return dates
    }, [selectedMonth])

    const studentRows = useMemo(() => {
        const map = {}
        reportRows.forEach((row) => {
            const key = row.student_id
            const summary = studentSummaryMap[row.student_id] || {}
            if (!map[key]) {
                map[key] = {
                    student_id: row.student_id,
                    student_name: row.student_name,
                    batch_name: row.batch_name,
                    class_name: row.class_name,
                    statuses: {},
                    periodInfo: {},
                    averageAttendance: summary.average_attendance || 0,
                    student_email: summary.student_email,
                    coordinator_email: summary.coordinator_email
                }
            }
            map[key].statuses[row.date] = row.final_status
            map[key].periodInfo[row.date] = { attended: row.periods_attended ?? 0, total: row.periods_total ?? 0 }
        })
        return Object.values(map)
    }, [reportRows, studentSummaryMap])

    // Apply student search filter
    const filteredByStudent = useMemo(() => {
        const term = (studentSearch || '').trim().toLowerCase()
        if (!term) return studentRows
        return studentRows.filter((row) => {
            const name = (row.student_name || '').toLowerCase()
            // register number may be present in summary map; fall back to empty string
            const reg = (studentSummaryMap[row.student_id]?.register_number || '').toLowerCase()
            return name.includes(term) || reg.includes(term)
        })
    }, [studentRows, studentSearch, studentSummaryMap])

    // Apply from/to date filter within the selected month
    const filteredDateCols = useMemo(() => {
        if (!fromDateFilter && !toDateFilter) return dateCols
        return dateCols.filter((d) => {
            if (fromDateFilter && d < fromDateFilter) return false
            if (toDateFilter && d > toDateFilter) return false
            return true
        })
    }, [dateCols, fromDateFilter, toDateFilter])

    // Ensure statuses for filtered students still work with filtered dates
    const filteredStudentRows = useMemo(
        () => filteredByStudent,
        [filteredByStudent]
    )

    const formatCsvValue = (value) => `"${String(value || '').replace(/"/g, '""')}"`

    const isDateHolidayExport = (dateStr) => {
        const d = new Date(dateStr + 'T12:00:00')
        if (d.getDay() === 0 || d.getDay() === 6) return true
        return (holidayDates || []).includes(dateStr)
    }

    const downloadCsv = () => {
        if (!dateCols.length) return
        const header = ['Student', 'Batch', 'Class', ...dateCols.map((date) => date.slice(-2))].join(',')
        const rows = studentRows.map((row) => {
            const cells = [
                row.student_name,
                row.batch_name,
                row.class_name,
                ...dateCols.map((date) => isDateHolidayExport(date) ? 'H' : (row.statuses[date] || ''))
            ]
            return cells.map(formatCsvValue).join(',')
        })
        const csvContent = [header, ...rows].join('\r\n')
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `attendance-${selectedMonth}.csv`
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        URL.revokeObjectURL(url)
    }

    const buildExportHtml = () => {
        const headerCells = ['Student', 'Batch', 'Class', ...dateCols.map((date) => date.slice(-2))]
        const rows = studentRows.map((row) => {
            const cells = [
                row.student_name,
                row.batch_name,
                row.class_name,
                ...dateCols.map((date) => isDateHolidayExport(date) ? 'H' : (row.statuses[date] || ''))
            ]
            return `<tr>${cells
                .map((cell, idx) => `<td style="border:1px solid #ccc;padding:6px;text-align:center;">${cell}</td>`)
                .join('')}</tr>`
        })
        return `
            <table style="border-collapse:collapse;width:100%;font-size:12px;">
                <thead>
                    <tr>
                        ${headerCells
                            .map((cell) => `<th style="border:1px solid #ccc;padding:8px;text-align:center;font-weight:600;">${cell}</th>`)
                            .join('')}
                    </tr>
                </thead>
                <tbody>
                    ${rows.join('') || `<tr><td colspan="${headerCells.length}" style="border:1px solid #ccc;padding:6px;text-align:center;">No data</td></tr>`}
                </tbody>
            </table>`
    }

    const downloadPdf = () => {
        const htmlContent = `
            <html>
                <head>
                    <title>Attendance Report</title>
                    <style>
                        body { font-family: Arial, sans-serif; margin: 24px; color: #111; }
                        h2 { margin-bottom: 16px; }
                    </style>
                </head>
                <body>
                    <h2>Attendance Report - ${selectedMonth}</h2>
                    ${buildExportHtml()}
                </body>
            </html>
        `
        const printWindow = window.open('', '_blank')
        if (!printWindow) return
        printWindow.document.write(htmlContent)
        printWindow.document.close()
        printWindow.focus()
        printWindow.print()
    }

    const fetchReport = async () => {
        setLoading(true)
        setApiError('')
        try {
            const params = new URLSearchParams({
                month: selectedMonth,
                department_id: filterDepartment,
                program_id: filterProgram,
                batch_id: filterBatch,
                class_id: filterClass
            })
            const response = await fetch(`${ATTENDANCE_REPORT_API}?${params.toString()}`)
            const text = await response.text()
            let data = {}
            try { data = text ? JSON.parse(text) : {} } catch (e) {
                console.error('Failed to parse attendance report response as JSON', text)
                setApiError('Invalid response from server')
                return
            }
            if (response.ok) {
                console.log('Attendance report data:', data)
                setReportRows(Array.isArray(data.rows) ? data.rows : [])
                const summaryMap = {}
                if (Array.isArray(data.student_summary)) {
                    data.student_summary.forEach((item) => {
                        summaryMap[item.student_id] = item
                    })
                }
                setStudentSummaryMap(summaryMap)
                setHolidayDates(Array.isArray(data.holiday_dates) ? data.holiday_dates : [])
            } else {
                const msg = data.error || data.message || 'Failed to load report'
                console.error('Attendance report error', msg)
                setApiError(msg)
            }
        } catch (error) {
            console.error('Attendance report fetch error', error)
            setApiError(error.message || 'Network error')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchReport()
    }, [selectedMonth, filterDepartment, filterProgram, filterBatch, filterClass])

    useEffect(() => {
        // If student and selecting subject or absent, fetch specific endpoints
        if (!isStudent) return
        const semesterId = user?.current_semester || user?.currentSemester || user?.semester_id || null
        const fetchSubject = async () => {
            try {
                if (!studentId) {
                    console.warn('No studentId available for subject fetch', user)
                    setSubjectRows([])
                    return
                }
                const q = new URLSearchParams({ student_id: studentId })
                if (semesterId) q.set('semester_id', semesterId)
                const url = `${API_BASE}/api/student/subject-attendance?${q.toString()}`
                console.debug('Fetching student subject attendance:', url)
                const res = await fetch(url)
                const text = await res.text()
                let json = {}
                try { json = text ? JSON.parse(text) : {} } catch (parseErr) {
                    console.error('Failed to parse subject-attendance response', text, parseErr)
                    setSubjectRows([])
                    return
                }
                if (res.ok) {
                    console.debug('subject-attendance response', json)
                    setSubjectRows(Array.isArray(json) ? json : json || [])
                } else {
                    console.error('subject-attendance error', json)
                    setSubjectRows([])
                }
            } catch (e) { console.error('subject fetch', e); setSubjectRows([]) }
        }
        const fetchAbsent = async () => {
            try {
                const res = await fetch(`${API_BASE}/api/student/absent-report?student_id=${studentId}`)
                if (res.ok) {
                    const json = await res.json()
                    setAbsentRows(json || [])
                } else setAbsentRows([])
            } catch (e) { console.error('absent fetch', e); setAbsentRows([]) }
        }
        if (reportType === 'subject') fetchSubject()
        if (reportType === 'absent') fetchAbsent()
    }, [isStudent, reportType, studentId])

    const sendLowAttendanceMail = async (studentId) => {
        if (!studentId) return
        setSendingStudentId(studentId)
        try {
            const response = await fetch('http://127.0.0.1:5001/api/reports/attendance/notify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ student_id: studentId, month: selectedMonth })
            })
            const result = await response.json()
            if (!response.ok) {
                throw new Error(result.error || 'Failed to send email')
            }
            alert(result.message || 'Notification sent successfully.')
        } catch (error) {
            console.error('Send mail error', error)
            alert(error.message || 'Unable to send mail.')
        } finally {
            setSendingStudentId(null)
        }
    }

    return (
        <div className="p-6">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-800 flex items-center gap-3">
                        <FiBarChart2 className="text-blue-600" />
                        Monthly Attendance Overview
                    </h1>
                    <p className="text-gray-600 mt-1">
                        Complete day-wise attendance tracking for the selected month
                    </p>
                </div>
                <div className="report-action-group">
                    <button
                        type="button"
                        className="report-action-btn report-action-btn--excel"
                        onClick={downloadCsv}
                        aria-label="Download attendance in Excel"
                    >
                        <FiDownload />
                    </button>
                    <button
                        type="button"
                        className="report-action-btn report-action-btn--pdf"
                        onClick={downloadPdf}
                        aria-label="Download attendance in PDF"
                    >
                        <FiFileText />
                    </button>
                </div>
            </div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 space-y-4">
                {!isStudent && (
                <div className="attendance-report-filters">
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 mb-1">Month</label>
                        <input
                            type="month"
                            value={selectedMonth}
                            onChange={(e) => setSelectedMonth(e.target.value)}
                            className="w-full border border-gray-300 rounded-md px-3 py-2"
                        />
                    </div>
                    {!isHod && (
                        <div>
                            <label className="block text-xs font-semibold text-gray-500 mb-1">Department</label>
                            <select
                                value={filterDepartment}
                                onChange={(e) => {
                                    setFilterDepartment(e.target.value)
                                    setFilterProgram('')
                                    setFilterBatch('')
                                    setFilterClass('')
                                }}
                                className="w-full border border-gray-300 rounded-md px-3 py-2"
                            >
                                <option value="">All Departments</option>
                                {departments.map(dept => (
                                    <option key={dept.department_id} value={dept.department_id}>{dept.department_name}</option>
                                ))}
                            </select>
                        </div>
                    )}
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 mb-1">Program</label>
                        <select
                            value={filterProgram}
                            onChange={(e) => {
                                setFilterProgram(e.target.value)
                                setFilterBatch('')
                                setFilterClass('')
                            }}
                            className="w-full border border-gray-300 rounded-md px-3 py-2"
                        >
                            <option value="">All Programs</option>
                            {availablePrograms.map(prog => (
                                <option key={prog.program_id} value={prog.program_id}>{prog.program_name}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 mb-1">Batch</label>
                        <select
                            value={filterBatch}
                            onChange={(e) => {
                                setFilterBatch(e.target.value)
                                setFilterClass('')
                            }}
                            className="w-full border border-gray-300 rounded-md px-3 py-2"
                        >
                            <option value="">All Batches</option>
                            {availableBatches.map(batch => (
                                <option key={batch.batch_id} value={batch.batch_id}>{batch.batch_name}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 mb-1">Class</label>
                        <select
                            value={filterClass}
                            onChange={(e) => setFilterClass(e.target.value)}
                            className="w-full border border-gray-300 rounded-md px-3 py-2"
                        >
                            <option value="">All Classes</option>
                            {availableClasses.map(cls => (
                                <option key={cls.class_id} value={cls.class_id}>{cls.class_name}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 mb-1">From Date</label>
                        <input
                            type="date"
                            value={fromDateFilter}
                            onChange={(e) => {
                                const val = e.target.value
                                setFromDateFilter(val)
                                if (val) {
                                    const month = val.slice(0, 7)
                                    if (month !== selectedMonth) {
                                        setSelectedMonth(month)
                                    }
                                }
                            }}
                            className="w-full border border-gray-300 rounded-md px-3 py-2"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 mb-1">To Date</label>
                        <input
                            type="date"
                            value={toDateFilter}
                            onChange={(e) => {
                                const val = e.target.value
                                setToDateFilter(val)
                                if (val) {
                                    const month = val.slice(0, 7)
                                    if (month !== selectedMonth) {
                                        setSelectedMonth(month)
                                    }
                                }
                            }}
                            className="w-full border border-gray-300 rounded-md px-3 py-2"
                        />
                    </div>
                    <div className="flex-1 min-w-[220px]">
                        <label className="block text-xs font-semibold text-gray-500 mb-1">Search Student</label>
                        <div className="relative">
                            <FiSearch
                                size={14}
                                className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400"
                            />
                            <input
                                type="text"
                                value={studentSearch}
                                onChange={(e) => setStudentSearch(e.target.value)}
                                placeholder="Name or register no..."
                                className="w-full border border-gray-300 rounded-md pl-7 pr-3 py-2 text-sm"
                            />
                        </div>
                    </div>
                </div>
                )}
                {isStudent && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <label className="block text-xs font-semibold text-gray-500 mb-1">Report Type</label>
                        <select value={reportType} onChange={(e) => setReportType(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2">
                            <option value="subject">Subject-wise Attendance</option>
                            <option value="absent">Absent Report</option>
                        </select>
                    </div>
                )}
                <div className="border border-gray-100 rounded-lg attendance-report-table">
                    {loading ? (
                        <div className="px-3 py-4 text-sm text-center text-gray-500">Loading attendance...</div>
                    ) : isStudent && reportType === 'subject' ? (
                        subjectRows.length === 0 ? (
                            <div className="px-3 py-4 text-sm text-center text-gray-500">No attendance records found.</div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm border border-gray-100">
                                    <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                                        <tr>
                                            <th className="px-3 py-2 text-left">Course Name</th>
                                            <th className="px-3 py-2 text-center">Total Sessions</th>
                                            <th className="px-3 py-2 text-center">Total Present</th>
                                            <th className="px-3 py-2 text-center">Total Absent</th>
                                            <th className="px-3 py-2 text-center">Attendance %</th>
                                        </tr>
                                    </thead>
                                    <tbody className="bg-white divide-y divide-gray-100">
                                        {subjectRows.map((s) => (
                                            <tr key={s.course_id}>
                                                <td className="px-3 py-2">{s.course_name}</td>
                                                <td className="px-3 py-2 text-center">{s.total_conducted}</td>
                                                <td className="px-3 py-2 text-center">{s.total_present + s.total_leave}</td>
                                                <td className="px-3 py-2 text-center">{s.total_absent}</td>
                                                <td className="px-3 py-2 text-center">{s.attendance_percentage}%</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )
                    ) : isStudent && reportType === 'absent' ? (
                        absentRows.length === 0 ? (
                            <div className="px-3 py-4 text-sm text-center text-gray-500">No absent records found.</div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm border border-gray-100">
                                    <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                                        <tr>
                                            <th className="px-3 py-2 text-left">Course Name</th>
                                            <th className="px-3 py-2 text-left">Date of Absence</th>
                                            <th className="px-3 py-2 text-left">Period / Session</th>
                                            <th className="px-3 py-2 text-left">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="bg-white divide-y divide-gray-100">
                                        {absentRows.map((a, idx) => (
                                            <tr key={idx}>
                                                <td className="px-3 py-2">{a.course_name}</td>
                                                <td className="px-3 py-2">{new Date(a.date).toLocaleDateString()}</td>
                                                <td className="px-3 py-2">{a.period}</td>
                                                <td className="px-3 py-2">{a.status}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )
                    ) : (
                        <>
                            {apiError && (
                                <div className="px-3 py-4 text-sm text-center text-red-600">{apiError}</div>
                            )}
                            <AttnReportTable
                            dateCols={filteredDateCols}
                            studentRows={filteredStudentRows}
                            onSendMail={sendLowAttendanceMail}
                            sendingStudentId={sendingStudentId}
                            holidayDates={holidayDates}
                        />
                        </>
                    )}
                </div>
            </div>
        </div>
    )
}

Reports.Attendance = ReportsAttendance

export default Reports





