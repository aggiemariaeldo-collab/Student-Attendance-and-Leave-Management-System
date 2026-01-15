"""
Script to run the insert_dummy_students_faculty.sql file
"""
import pymysql
import os

# Database Configuration - matching app.py
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = os.getenv("DB_PASSWORD", "")
DB_NAME = os.getenv("DB_NAME", "attendance_db")

# Force empty password for AMPPS/XAMPP default setup
if not DB_PASSWORD:
    DB_PASSWORD = ""

def run_insert_script():
    try:
        # Connect to database - don't pass password parameter if it's empty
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
        
        print("Reading SQL file...")
        with open('insert_dummy_students_faculty.sql', 'r', encoding='utf-8') as f:
            sql_file = f.read()
        
        # Remove comments and clean up the SQL
        # First, remove full-line comments
        lines = []
        for line in sql_file.split('\n'):
            stripped = line.strip()
            # Skip empty lines and full-line comments
            if not stripped or stripped.startswith('--'):
                continue
            # Skip USE statements
            if stripped.upper().startswith('USE '):
                continue
            # Remove inline comments (everything after --)
            if '--' in line:
                line = line[:line.index('--')]
            lines.append(line.strip())
        
        # Join all lines and split by semicolon
        full_sql = ' '.join(lines)
        statements = [s.strip() for s in full_sql.split(';') if s.strip()]
        
        print(f"Executing {len(statements)} SQL statements...")
        executed = 0
        skipped = 0
        
        for i, statement in enumerate(statements, 1):
            if not statement:
                continue
            try:
                cursor.execute(statement)
                connection.commit()
                executed += 1
                if i % 10 == 0:
                    print(f"  Processed {i}/{len(statements)} statements...")
            except Exception as e:
                # Skip if data already exists (duplicate key errors)
                if 'Duplicate entry' in str(e) or 'Duplicate key' in str(e):
                    skipped += 1
                    if skipped <= 5:  # Only show first 5 skipped messages
                        print(f"⚠️  Skipping duplicate entry: {str(e)[:80]}")
                else:
                    print(f"⚠️  Error executing statement {i}: {str(e)[:100]}")
                    print(f"   Statement preview: {statement[:80]}...")
        
        print(f"\n✅ SQL script executed successfully!")
        print(f"   - Executed: {executed} statements")
        print(f"   - Skipped (duplicates): {skipped} statements")
        
        # Display summary
        cursor.execute("SELECT COUNT(*) as count FROM tbl_faculty WHERE status = 'active'")
        faculty_count = cursor.fetchone()['count']
        
        cursor.execute("SELECT COUNT(*) as count FROM tbl_students WHERE status = 'active'")
        student_count = cursor.fetchone()['count']
        
        cursor.execute("SELECT COUNT(*) as count FROM tbl_faculty_course_allocation WHERE status = 'active'")
        allocation_count = cursor.fetchone()['count']
        
        print(f"\n📊 Database Summary:")
        print(f"   - Active Faculty: {faculty_count}")
        print(f"   - Active Students: {student_count}")
        print(f"   - Course Allocations: {allocation_count}")
        
        cursor.close()
        connection.close()
        
    except FileNotFoundError:
        print("❌ Error: insert_dummy_students_faculty.sql file not found!")
        print("   Make sure the SQL file is in the same directory as this script.")
    except Exception as e:
        print(f"❌ Error: {str(e)}")
        import traceback
        traceback.print_exc()

if __name__ == '__main__':
    run_insert_script()

