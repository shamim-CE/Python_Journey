def generate_next_patient_code(cursor):
    cursor.execute("""
        SELECT patient_code
        FROM patients
        WHERE patient_code REGEXP '^PT-[0-9]+$'
        ORDER BY CAST(SUBSTRING(patient_code, 4) AS UNSIGNED) DESC
        LIMIT 1
    """)
    row = cursor.fetchone()

    next_num = 1
    if row:
        last_code = row["patient_code"] if isinstance(row, dict) else row[0]
        try:
            next_num = int(str(last_code).split("-", 1)[1]) + 1
        except (IndexError, ValueError):
            next_num = 1

    return f"PT-{next_num:02d}"