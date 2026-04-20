import csv
import io
import sys
from pathlib import Path

import pymysql
import pytest

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / 'backend'

if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import importlib

app_module = importlib.import_module('backend.app')

flask_app = app_module.app


FIELD_NAMES = [
    'Employee ID',
    'First Name',
    'Last Name',
    'Email',
    'Phone',
    'Department Name',
    'Designation',
    'Qualification',
    'Specialization',
    'Date of Joining',
    'Date of Leaving',
    'Status'
]


def build_csv(rows):
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=FIELD_NAMES)
    writer.writeheader()
    for row in rows:
        writer.writerow(row)
    return buffer.getvalue()


@pytest.fixture
def client():
    flask_app.config['TESTING'] = True
    with flask_app.test_client() as client:
        yield client


@pytest.fixture
def patch_db(monkeypatch):
    class DummyCursor:
        def __init__(self):
            self.last_query = ''

        def execute(self, query, params=None):
            self.last_query = query

        def fetchall(self):
            if 'tbl_departments' in self.last_query:
                return [{'department_id': 1, 'department_name': 'Computer Science'}]
            return []

        def fetchone(self):
            return None

        def close(self):
            pass

    class DummyConnection:
        def cursor(self):
            return DummyCursor()

        def commit(self):
            pass

        def close(self):
            pass

        def rollback(self):
            pass

    monkeypatch.setattr(app_module, 'get_db_connection', lambda: DummyConnection())


def post_csv(client, csv_text):
    return client.post(
        '/api/faculty/bulk-upload',
        data={'file': (io.BytesIO(csv_text.encode('utf-8')), 'faculty.csv')},
        content_type='multipart/form-data'
    )


def test_bulk_upload_success(client, monkeypatch, patch_db):
    rows = [{
        'Employee ID': 'EMP001',
        'First Name': 'Priya',
        'Last Name': 'Sharma',
        'Email': 'priya.sharma@example.com',
        'Phone': '9876543210',
        'Department Name': 'Computer Science',
        'Designation': 'Lecturer',
        'Qualification': 'M.Tech',
        'Specialization': 'Data Science',
        'Date of Joining': '2026-01-15',
        'Date of Leaving': '',
        'Status': 'active'
    }]
    created = []

    def fake_create(conn, cursor, data):
        created.append(data)
        return ({'faculty_id': 1, 'first_name': data['first_name'], 'last_name': data['last_name']}, data['email'], 'password123', True)

    monkeypatch.setattr(app_module, '_create_faculty_record', fake_create)
    monkeypatch.setattr(app_module, '_send_faculty_welcome_email', lambda *args, **kwargs: None)

    response = post_csv(client, build_csv(rows))
    assert response.status_code == 200

    payload = response.get_json()
    assert payload['inserted'] == 1
    assert payload['failed'] == 0
    assert created and created[0]['first_name'] == 'Priya'


def test_bulk_upload_invalid_department(client, monkeypatch, patch_db):
    rows = [{
        'Employee ID': 'EMP002',
        'First Name': 'Amit',
        'Last Name': 'Kumar',
        'Email': 'amit.kumar@example.com',
        'Phone': '9123456780',
        'Department Name': '',
        'Designation': 'Assistant Professor',
        'Qualification': 'Ph.D',
        'Specialization': 'AI',
        'Date of Joining': '2026-02-01',
        'Date of Leaving': '',
        'Status': 'active'
    }]

    monkeypatch.setattr(app_module, '_create_faculty_record', lambda *args, **kwargs: ({}, '', '', False))
    monkeypatch.setattr(app_module, '_send_faculty_welcome_email', lambda *args, **kwargs: None)

    response = post_csv(client, build_csv(rows))
    assert response.status_code == 200

    payload = response.get_json()
    assert payload['inserted'] == 0
    assert payload['failed'] == 1
    assert 'Department Name is required' in payload['error_rows'][0]['reason']


def test_bulk_upload_insert_error(client, monkeypatch, patch_db):
    rows = [{
        'Employee ID': 'EMP003',
        'First Name': 'Rekha',
        'Last Name': 'Patel',
        'Email': 'rekha.patel@example.com',
        'Phone': '9012345678',
        'Department Name': 'Computer Science',
        'Designation': 'Lecturer',
        'Qualification': 'M.Sc',
        'Specialization': 'Networks',
        'Date of Joining': '2026-03-10',
        'Date of Leaving': '',
        'Status': 'active'
    }]

    def raising_create(*args, **kwargs):
        raise pymysql.IntegrityError(1062, "Duplicate entry")

    monkeypatch.setattr(app_module, '_create_faculty_record', raising_create)
    monkeypatch.setattr(app_module, '_send_faculty_welcome_email', lambda *args, **kwargs: None)

    response = post_csv(client, build_csv(rows))
    assert response.status_code == 200

    payload = response.get_json()
    assert payload['inserted'] == 0
    assert payload['failed'] == 1
    assert 'Database error' in payload['error_rows'][0]['reason']
