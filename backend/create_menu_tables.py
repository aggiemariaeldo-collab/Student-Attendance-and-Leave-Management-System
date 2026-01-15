"""
Script to create menu tables and populate with initial data
"""
import pymysql
import os
from dotenv import load_dotenv

load_dotenv()

# Database Configuration
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = os.getenv("DB_PASSWORD", "")
DB_NAME = os.getenv("DB_NAME", "attendance_db")

def create_menu_tables():
    try:
        # Connect to database
        connection = pymysql.connect(
            host=DB_HOST,
            user=DB_USER,
            password=DB_PASSWORD,
            database=DB_NAME,
            charset='utf8mb4',
            cursorclass=pymysql.cursors.DictCursor
        )
        
        cursor = connection.cursor()
        
        print("Creating menus table...")
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS menus (
                id INT PRIMARY KEY AUTO_INCREMENT,
                menu_name VARCHAR(100) NOT NULL,
                menu_label VARCHAR(100) NOT NULL,
                icon VARCHAR(50) NOT NULL,
                route VARCHAR(200) NOT NULL,
                display_order INT NOT NULL,
                parent_id INT NULL,
                is_active TINYINT(1) DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (parent_id) REFERENCES menus(id) ON DELETE CASCADE
            )
        """)
        
        print("Creating menu_permissions table...")
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS menu_permissions (
                id INT PRIMARY KEY AUTO_INCREMENT,
                menu_id INT NOT NULL,
                user_type ENUM('admin', 'teacher', 'student') NOT NULL,
                can_view TINYINT(1) DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (menu_id) REFERENCES menus(id) ON DELETE CASCADE,
                UNIQUE KEY unique_menu_user (menu_id, user_type)
            )
        """)
        
        connection.commit()
        
        # Check if menus already exist
        cursor.execute("SELECT COUNT(*) as count FROM menus")
        result = cursor.fetchone()
        
        if result['count'] == 0:
            print("Inserting menu data...")
            
            # Insert main menus
            menus = [
                ('academic', 'Academic', 'FiCalendar', '/academic', 1, None),
                ('batch', 'Batch', 'FiUsers', '/batch', 2, None),
                ('department', 'Department', 'FiGrid', '/department', 3, None),
                ('semester', 'Semester', 'FiLayers', '/semester', 4, None),
                ('program', 'Program', 'FiBookOpen', '/program', 5, None),
                ('course', 'Course', 'FiBook', '/course', 6, None),
                ('faculty', 'Faculty', 'FiUserCheck', '/faculty', 7, None),
                ('student', 'Student', 'FiUsers', '/student', 8, None),
                ('allocation', 'Allocation', 'FiCopy', '/allocation', 9, None),
                ('timetable', 'Timetable', 'FiClock', '/timetable', 10, None),
                ('attendance', 'Attendance', 'FiCheckSquare', '/attendance', 11, None),
                ('leave', 'Leave', 'FiFileText', '/leave', 12, None),
                ('reports', 'Report and Analytics', 'FiBarChart2', '/reports', 13, None),
                ('notification', 'Notification', 'FiBell', '/notification', 14, None),
            ]
            
            cursor.executemany("""
                INSERT INTO menus (menu_name, menu_label, icon, route, display_order, parent_id)
                VALUES (%s, %s, %s, %s, %s, %s)
            """, menus)
            
            connection.commit()
            
            # Get allocation menu id for submenus
            cursor.execute("SELECT id FROM menus WHERE menu_name = 'allocation'")
            allocation_id = cursor.fetchone()['id']
            
            # Insert sub-menus for Allocation
            submenus = [
                ('faculty_course', 'Faculty Course', 'FiLink', '/allocation/faculty-course', 1, allocation_id),
                ('batch_coordinator', 'Batch Coordinator', 'FiUserPlus', '/allocation/batch-coordinator', 2, allocation_id),
            ]
            
            cursor.executemany("""
                INSERT INTO menus (menu_name, menu_label, icon, route, display_order, parent_id)
                VALUES (%s, %s, %s, %s, %s, %s)
            """, submenus)
            
            connection.commit()
            
            print("Assigning menu permissions...")
            
            # Get all menu IDs
            cursor.execute("SELECT id FROM menus")
            menu_ids = [row['id'] for row in cursor.fetchall()]
            
            # Admin: All menus
            admin_perms = [(menu_id, 'admin', 1) for menu_id in menu_ids]
            cursor.executemany("""
                INSERT INTO menu_permissions (menu_id, user_type, can_view)
                VALUES (%s, %s, %s)
            """, admin_perms)
            
            # Teacher: Limited menus
            cursor.execute("""
                SELECT id FROM menus 
                WHERE menu_name IN ('course', 'student', 'timetable', 'attendance', 'leave', 'reports')
            """)
            teacher_menu_ids = [row['id'] for row in cursor.fetchall()]
            teacher_perms = [(menu_id, 'teacher', 1) for menu_id in teacher_menu_ids]
            cursor.executemany("""
                INSERT INTO menu_permissions (menu_id, user_type, can_view)
                VALUES (%s, %s, %s)
            """, teacher_perms)
            
            # Student: Limited menus
            cursor.execute("""
                SELECT id FROM menus 
                WHERE menu_name IN ('attendance', 'leave', 'timetable', 'notification')
            """)
            student_menu_ids = [row['id'] for row in cursor.fetchall()]
            student_perms = [(menu_id, 'student', 1) for menu_id in student_menu_ids]
            cursor.executemany("""
                INSERT INTO menu_permissions (menu_id, user_type, can_view)
                VALUES (%s, %s, %s)
            """, student_perms)
            
            connection.commit()
            print("✅ Menu tables created and populated successfully!")
        else:
            print("✅ Menu tables already exist with data")
        
        cursor.close()
        connection.close()
        
    except Exception as e:
        print(f"❌ Error: {str(e)}")
        raise

if __name__ == '__main__':
    create_menu_tables()
