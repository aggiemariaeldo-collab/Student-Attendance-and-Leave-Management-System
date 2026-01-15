import pymysql

conn = pymysql.connect(host='localhost', user='root', password='mysql', database='attendance_db')
cursor = conn.cursor()

cursor.execute('DESCRIBE student_details')
print('Table structure:')
for row in cursor.fetchall():
    print(row)

cursor.execute('SELECT * FROM student_details')
print('\nData in student_details:')
for row in cursor.fetchall():
    print(row)

conn.close()
