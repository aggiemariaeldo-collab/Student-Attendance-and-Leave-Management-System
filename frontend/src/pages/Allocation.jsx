import { FiCopy } from 'react-icons/fi'

const Allocation = () => {
    return (
        <div className="p-6">
            <div className="mb-6">
                <h1 className="text-3xl font-bold text-gray-800 flex items-center gap-3">
                    <FiCopy className="text-blue-600" />
                    Allocation Management
                </h1>
                <p className="text-gray-600 mt-2">Manage faculty and course allocations</p>
            </div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <p className="text-gray-500">Allocation Management content will be implemented here.</p>
            </div>
        </div>
    )
}

export default Allocation





