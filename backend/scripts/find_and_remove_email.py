#!/usr/bin/env python3
"""
Search the attendance_db for a given email value and remove it wherever it occurs.

- For most tables/columns, the email value is cleared by setting the column to NULL.
- For tbl_login.user_name, matching rows are deleted (since that column is NOT NULL
  and is exactly what blocks new logins).

Matches (table / column / primary key) are printed to stdout.
"""

import os
import pymysql

DB_NAME = os.getenv("DB_NAME", "attendance_db")
DB_USER = os.getenv("DB_USER", "root")
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_PASSWORD = os.getenv("DB_PASSWORD", "")

TARGET_EMAIL = "ananyaelizebetharun@gmail.com"


def get_connection():
    conn_kwargs = dict(
        user=DB_USER,
        database=DB_NAME,
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
    )
    sock = "/Applications/XAMPP/xamppfiles/var/mysql/mysql.sock"
    if os.path.exists(sock):
        conn_kwargs["unix_socket"] = sock
    else:
        conn_kwargs["host"] = DB_HOST
        conn_kwargs["port"] = DB_PORT
    if DB_PASSWORD and str(DB_PASSWORD).strip():
        conn_kwargs["password"] = DB_PASSWORD
    return pymysql.connect(**conn_kwargs)


def main():
    email = TARGET_EMAIL.strip()
    if not email:
        print("No email configured in TARGET_EMAIL")
        return

    conn = get_connection()
    cur = conn.cursor()

    try:
        # Find all character columns in this schema
        cur.execute(
            """
            SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = %s
              AND DATA_TYPE IN ('varchar', 'char', 'text', 'mediumtext', 'longtext')
            """,
            (DB_NAME,),
        )
        columns = cur.fetchall()

        if not columns:
            print("No candidate columns found.")
            return

        print(f"Searching for email '{email}' across database '{DB_NAME}'...")
        matches = []

        for col in columns:
            table = col["TABLE_NAME"]
            column = col["COLUMN_NAME"]

            # Quick skip system tables if any accidentally included
            if table.startswith("INFORMATION_SCHEMA"):
                continue

            query = f"SELECT * FROM `{table}` WHERE LOWER(TRIM(`{column}`)) = LOWER(%s)"
            try:
                cur.execute(query, (email,))
                rows = cur.fetchall()
            except Exception as exc:
                # Some views or special tables might fail; skip them
                print(f"Skipping {table}.{column} due to error: {exc}")
                continue

            if not rows:
                continue

            # Get primary key column (if any)
            cur.execute(
                """
                SELECT COLUMN_NAME
                FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
                WHERE TABLE_SCHEMA = %s
                  AND TABLE_NAME = %s
                  AND CONSTRAINT_NAME = 'PRIMARY'
                ORDER BY ORDINAL_POSITION
                """,
                (DB_NAME, table),
            )
            pk_row = cur.fetchone()
            pk_col = pk_row["COLUMN_NAME"] if pk_row else None

            for row in rows:
                pk_val = row.get(pk_col) if pk_col else None
                matches.append((table, column, pk_col, pk_val))

        if not matches:
            print("No occurrences found.")
            return

        print("Found occurrences:")
        for table, column, pk_col, pk_val in matches:
            if pk_col:
                print(f"- {table}.{column} (PK {pk_col}={pk_val})")
            else:
                print(f"- {table}.{column} (no primary key)")

        # Now remove the email value
        removed = 0
        deleted_login_rows = 0

        for table, column, pk_col, pk_val in matches:
            try:
                if table == "tbl_login" and column == "user_name":
                    # Delete login rows entirely
                    if pk_col and pk_val is not None:
                        del_sql = f"DELETE FROM `{table}` WHERE `{pk_col}` = %s"
                        cur.execute(del_sql, (pk_val,))
                    else:
                        del_sql = f"DELETE FROM `{table}` WHERE LOWER(TRIM(`{column}`)) = LOWER(%s)"
                        cur.execute(del_sql, (email,))
                    deleted_login_rows += cur.rowcount
                else:
                    # Clear the column value to NULL
                    if pk_col and pk_val is not None:
                        upd_sql = (
                            f"UPDATE `{table}` SET `{column}` = NULL "
                            f"WHERE `{pk_col}` = %s"
                        )
                        cur.execute(upd_sql, (pk_val,))
                    else:
                        upd_sql = (
                            f"UPDATE `{table}` SET `{column}` = NULL "
                            f"WHERE LOWER(TRIM(`{column}`)) = LOWER(%s)"
                        )
                        cur.execute(upd_sql, (email,))
                    removed += cur.rowcount
            except Exception as exc:
                print(f"Failed to update {table}.{column}: {exc}")

        conn.commit()
        print(
            f"Completed. Cleared email in {removed} field(s), "
            f"deleted {deleted_login_rows} login row(s)."
        )
    finally:
        cur.close()
        conn.close()


if __name__ == "__main__":
    main()

