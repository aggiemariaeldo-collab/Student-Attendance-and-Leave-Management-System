"""
Script to create the attendance database and all tables
Based on the project documentation schema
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

def create_database_and_tables():
    try:
        # First, connect without database to create it
        print("Connecting to MySQL server...")
        connection = pymysql.connect(
            host=DB_HOST,
            user=DB_USER,
            password=DB_PASSWORD,
            charset='utf8mb4',
            cursorclass=pymysql.cursors.DictCursor
        )
        
        cursor = connection.cursor()
        
        # Create database if not exists
        print(f"Creating database '{DB_NAME}' if not exists...")
        cursor.execute(f"CREATE DATABASE IF NOT EXISTS {DB_NAME} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci")
        connection.commit()
        
        # Select the database
        cursor.execute(f"USE {DB_NAME}")
        print(f"Using database '{DB_NAME}'")
        
        # Read and execute the SQL schema file
        schema_file = os.path.join(os.path.dirname(__file__), 'database_schema.sql')
        
        if not os.path.exists(schema_file):
            print(f"Error: Schema file not found at {schema_file}")
            return False
        
        print(f"Reading schema from {schema_file}...")
        with open(schema_file, 'r', encoding='utf-8') as f:
            sql_content = f.read()
        
        # Split SQL content by semicolon and execute each statement
        # Remove comments and empty statements
        statements = [stmt.strip() for stmt in sql_content.split(';') if stmt.strip() and not stmt.strip().startswith('--')]
        
        print("Creating tables...")
        for i, statement in enumerate(statements, 1):
            if statement and not statement.upper().startswith('CREATE DATABASE') and not statement.upper().startswith('USE'):
                try:
                    cursor.execute(statement)
                    # Extract table name if it's a CREATE TABLE statement
                    if 'CREATE TABLE' in statement.upper():
                        table_name = statement.split('IF NOT EXISTS')[1].split('(')[0].strip() if 'IF NOT EXISTS' in statement.upper() else statement.split('TABLE')[1].split('(')[0].strip()
                        print(f"  ✓ Created table: {table_name}")
                except Exception as e:
                    print(f"  ✗ Error executing statement {i}: {str(e)}")
                    print(f"    Statement: {statement[:100]}...")
        
        connection.commit()
        print("\n✅ Database and all tables created successfully!")
        
        # Show created tables
        cursor.execute("SHOW TABLES")
        tables = cursor.fetchall()
        print(f"\nCreated {len(tables)} tables:")
        for table in tables:
            table_name = list(table.values())[0]
            cursor.execute(f"SELECT COUNT(*) as count FROM {table_name}")
            count = cursor.fetchone()['count']
            print(f"  - {table_name} ({count} records)")
        
        cursor.close()
        connection.close()
        
        return True
        
    except Exception as e:
        print(f"❌ Error: {str(e)}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == '__main__':
    print("=" * 60)
    print("Student Attendance and Leave Management System")
    print("Database Creation Script")
    print("=" * 60)
    print()
    
    success = create_database_and_tables()
    
    if success:
        print("\n" + "=" * 60)
        print("Database setup completed successfully!")
        print("=" * 60)
    else:
        print("\n" + "=" * 60)
        print("Database setup failed. Please check the errors above.")
        print("=" * 60)





