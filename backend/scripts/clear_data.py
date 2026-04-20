#!/usr/bin/env python3
"""
Script to delete all data from tables except:
- tbl_academic_years
- tbl_login
- tbl_faculty
- tbl_students
"""

import sys
import os

# Add parent directory to path to import app config
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass  # Continue without .env file if there's a permission issue

import pymysql

# Database Configuration (same as app.py)
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = ""  # XAMPP MySQL doesn't use password
DB_NAME = os.getenv("DB_NAME", "attendance_db")

# Tables to KEEP (do not delete data from these)
KEEP_TABLES = {
    'tbl_academic_years',
    'tbl_login',
    'tbl_faculty',
    'tbl_students'
}

def get_db_connection():
    """Get database connection using same method as app.py"""
    conn_kwargs = dict(
        user=DB_USER,
        database=DB_NAME,
        charset='utf8mb4',
        cursorclass=pymysql.cursors.DictCursor
    )
    
    # Try XAMPP socket first, fallback to TCP
    xampp_socket_path = '/Applications/XAMPP/xamppfiles/var/mysql/mysql.sock'
    if os.path.exists(xampp_socket_path):
        conn_kwargs["unix_socket"] = xampp_socket_path
    else:
        conn_kwargs["host"] = DB_HOST
        conn_kwargs["port"] = DB_PORT
    
    if DB_PASSWORD and DB_PASSWORD.strip():
        conn_kwargs["password"] = DB_PASSWORD
    
    return pymysql.connect(**conn_kwargs)

def main():
    # Check for --yes flag to skip confirmation
    skip_confirmation = '--yes' in sys.argv or '-y' in sys.argv
    
    print("=" * 60)
    print("Data Cleanup Script")
    print("=" * 60)
    print(f"\nThis will DELETE ALL DATA from all tables EXCEPT:")
    for table in sorted(KEEP_TABLES):
        print(f"  ✓ {table}")
    print("\nTables that will be CLEARED:")
    
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # Get all tables in the database
        cursor.execute("SHOW TABLES")
        all_tables = [list(row.values())[0] for row in cursor.fetchall()]
        
        # Filter tables to delete
        tables_to_delete = [t for t in all_tables if t not in KEEP_TABLES]
        
        if not tables_to_delete:
            print("  (No tables to clear)")
            cursor.close()
            conn.close()
            return
        
        for table in sorted(tables_to_delete):
            print(f"  ✗ {table}")
        
        # Confirm (unless --yes flag is used)
        if not skip_confirmation:
            print("\n" + "=" * 60)
            response = input("\nAre you sure you want to proceed? (yes/no): ").strip().lower()
            if response != 'yes':
                print("Operation cancelled.")
                cursor.close()
                conn.close()
                return
        else:
            print("\n" + "=" * 60)
            print("Proceeding with deletion (--yes flag detected)...")
        
        print("\nStarting deletion...")
        
        # Disable foreign key checks temporarily
        cursor.execute("SET FOREIGN_KEY_CHECKS = 0")
        
        deleted_count = 0
        for table in tables_to_delete:
            try:
                # Get row count before deletion
                cursor.execute(f"SELECT COUNT(*) as cnt FROM `{table}`")
                count_before = cursor.fetchone()['cnt']
                
                # Delete all data
                cursor.execute(f"DELETE FROM `{table}`")
                rows_deleted = cursor.rowcount
                
                print(f"  ✓ {table}: Deleted {rows_deleted} row(s)")
                deleted_count += rows_deleted
            except Exception as e:
                print(f"  ✗ {table}: Error - {str(e)}")
        
        # Re-enable foreign key checks
        cursor.execute("SET FOREIGN_KEY_CHECKS = 1")
        
        # Commit changes
        conn.commit()
        
        print("\n" + "=" * 60)
        print(f"✓ Deletion complete! Total rows deleted: {deleted_count}")
        print("=" * 60)
        
        cursor.close()
        conn.close()
        
    except Exception as e:
        print(f"\n✗ Error: {str(e)}")
        sys.exit(1)

if __name__ == '__main__':
    main()

