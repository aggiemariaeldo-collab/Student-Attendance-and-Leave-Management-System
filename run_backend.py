#!/usr/bin/env python3
"""Run the Flask backend from the project root. Usage: python run_backend.py"""
import os
import sys

# Run from the directory where this script lives (project root)
ROOT = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.join(ROOT, 'backend')
APP_PY = os.path.join(BACKEND_DIR, 'app.py')

if not os.path.isfile(APP_PY):
    print(f"Error: app.py not found at {APP_PY}")
    sys.exit(1)

os.chdir(BACKEND_DIR)
sys.path.insert(0, BACKEND_DIR)
os.execv(sys.executable, [sys.executable, APP_PY] + sys.argv[1:])
