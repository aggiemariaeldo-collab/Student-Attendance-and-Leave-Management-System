#!/bin/bash
#
# Convenience script to run all seed steps locally.
# Usage:
#   cd /Applications/XAMPP/xamppfiles/htdocs/attendance-management/backend
#   sudo bash scripts/run_all_seeds.sh
#
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SQL_FILE="$ROOT_DIR/scripts/seed_timetable_entries.sql"
PY_SEED="$ROOT_DIR/scripts/seed_sample_courses_timetable.py"

DB_USER="${DB_USER:-root}"
DB_PASS="${DB_PASSWORD:-}"
DB_NAME="${DB_NAME:-attendance_db}"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"

echo "Running seed steps (SQL + Python). This will NOT modify application logic."
echo "Using DB: ${DB_NAME} @ ${DB_HOST}:${DB_PORT} (user: ${DB_USER})"

# Check MySQL is running
if ! pgrep -x mysqld >/dev/null 2>&1; then
  echo "MySQL server does not appear to be running. Attempting to start XAMPP MySQL..."
  if [ -x "/Applications/XAMPP/xamppfiles/xampp" ]; then
    sudo /Applications/XAMPP/xamppfiles/xampp startmysql || true
    sleep 2
  fi
fi

if ! pgrep -x mysqld >/dev/null 2>&1; then
  echo "MySQL still not running. Please start MySQL (XAMPP) and re-run this script."
  exit 1
fi

# Run SQL seed
if [ -f "$SQL_FILE" ]; then
  echo "Importing SQL seed: $SQL_FILE"
  if [ -z "$DB_PASS" ]; then
    mysql -u "$DB_USER" -h "$DB_HOST" -P "$DB_PORT" "$DB_NAME" < "$SQL_FILE"
  else
    mysql -u "$DB_USER" -p"$DB_PASS" -h "$DB_HOST" -P "$DB_PORT" "$DB_NAME" < "$SQL_FILE"
  fi
else
  echo "SQL seed file not found: $SQL_FILE"
fi

# Run Python seed
if [ -f "$PY_SEED" ]; then
  echo "Running Python seed: $PY_SEED"
  # Export env vars for Python script
  export DB_HOST="$DB_HOST"
  export DB_PORT="$DB_PORT"
  export DB_USER="$DB_USER"
  export DB_PASSWORD="$DB_PASS"
  export DB_NAME="$DB_NAME"
  python3 "$PY_SEED"
else
  echo "Python seed not found: $PY_SEED"
fi

echo "Seed steps completed."


