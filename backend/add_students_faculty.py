"""
Script to add students and faculty to the database
"""
import pymysql
import os
from dotenv import load_dotenv

load_dotenv()

# Database Configuration
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = os.getenv("DB_PASSWORD", "").strip()  # Ensure empty string if not set
DB_NAME = os.getenv("DB_NAME", "attendance_db")

# Force empty password for AMPPS/XAMPP default setup
if not DB_PASSWORD:
    DB_PASSWORD = ""

def add_students_faculty():
    try:
        # Connect to database
        # For AMPPS/XAMPP, root user typically has no password
        # Don't pass password parameter at all if it's empty
        if DB_PASSWORD and DB_PASSWORD.strip():
            connection = pymysql.connect(
                host=DB_HOST,
                user=DB_USER,
                password=DB_PASSWORD,
                database=DB_NAME,
                charset='utf8mb4',
                cursorclass=pymysql.cursors.DictCursor
            )
        else:
            # No password - don't pass password parameter
            connection = pymysql.connect(
                host=DB_HOST,
                user=DB_USER,
                database=DB_NAME,
                charset='utf8mb4',
                cursorclass=pymysql.cursors.DictCursor
            )
        
        cursor = connection.cursor()
        
        print("Reading SQL files...")
        # Read both SQL files
        with open('add_students_faculty.sql', 'r', encoding='utf-8') as f:
            sql_file1 = f.read()
        
        try:
            with open('add_more_dummy_data.sql', 'r', encoding='utf-8') as f:
                sql_file2 = f.read()
            sql_file = sql_file1 + '\n' + sql_file2
        except FileNotFoundError:
            print("⚠️  add_more_dummy_data.sql not found, using only add_students_faculty.sql")
            sql_file = sql_file1
        
        # Split SQL file into individual statements
        statements = [s.strip() for s in sql_file.split(';') if s.strip() and not s.strip().startswith('--')]
        
        print("Executing SQL statements...")
        for statement in statements:
            if statement:
                try:
                    cursor.execute(statement)
                    connection.commit()
                except Exception as e:
                    # Skip if data already exists (duplicate key errors)
                    if 'Duplicate entry' in str(e) or 'Duplicate key' in str(e):
                        print(f"⚠️  Skipping duplicate entry: {str(e)[:100]}")
                        continue
                    else:
                        print(f"⚠️  Error executing statement: {str(e)[:100]}")
                        print(f"   Statement: {statement[:100]}...")
        
        print("\n✅ Students and Faculty added successfully!")
        
        # Display summary
        cursor.execute("SELECT COUNT(*) as count FROM tbl_faculty WHERE status = 'active'")
        faculty_count = cursor.fetchone()['count']
        
        cursor.execute("SELECT COUNT(*) as count FROM tbl_students WHERE status = 'active'")
        student_count = cursor.fetchone()['count']
        
        cursor.execute("SELECT COUNT(*) as count FROM tbl_faculty_course_allocation WHERE status = 'active'")
        allocation_count = cursor.fetchone()['count']
        
        print(f"\n📊 Summary:")
        print(f"   - Active Faculty: {faculty_count}")
        print(f"   - Active Students: {student_count}")
        print(f"   - Course Allocations: {allocation_count}")
        
        cursor.close()
        connection.close()
        
    except FileNotFoundError:
        print("❌ Error: add_students_faculty.sql file not found!")
        print("   Make sure the SQL file is in the same directory as this script.")
    except Exception as e:
        print(f"❌ Error: {str(e)}")
        import traceback
        traceback.print_exc()

if __name__ == '__main__':
    add_students_faculty()

