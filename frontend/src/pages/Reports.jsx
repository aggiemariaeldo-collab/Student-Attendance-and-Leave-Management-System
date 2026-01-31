import { FiBarChart2 } from 'react-icons/fi'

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

export default Reports





