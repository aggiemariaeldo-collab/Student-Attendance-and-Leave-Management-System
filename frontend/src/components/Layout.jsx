import Sidebar from './Sidebar'
import Header from './Header'

const Layout = ({ children, userName }) => {

    return (
        <div style={{ margin: 0, padding: 0, minHeight: '100vh', backgroundColor: '#f5f5f5', width: '100%' }}>
            <Header userName={userName || 'Admin User'} />
            <Sidebar />
            
            {/* Main Content Area */}
            <main 
                style={{ 
                    marginLeft: '256px', 
                    paddingTop: '64px', 
                    paddingBottom: '24px',
                    paddingLeft: '24px',
                    paddingRight: '24px',
                    backgroundColor: '#f5f5f5', 
                    minHeight: 'calc(100vh - 64px)',
                    width: 'calc(100% - 256px)'
                }}
            >
                <div style={{ backgroundColor: '#f5f5f5', minHeight: '100%' }}>
                    {children}
                </div>
            </main>
        </div>
    )
}

export default Layout
