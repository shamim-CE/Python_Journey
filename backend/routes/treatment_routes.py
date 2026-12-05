from datetime import datetime
from flask import Blueprint, jsonify, request
from backend.database import get_db_connection

treatment_bp = Blueprint("treatment_bp", __name__)


def _row_val(row, *keys, default=None):
    """Dictionary বা tuple/list রো থেকে প্রথম পাওয়া মান রিটার্ন করে।"""
    if isinstance(row, dict):
        for k in keys:
            if k in row and row[k] is not None:
                return row[k]
        return default
    if isinstance(row, (tuple, list)):
        idx = keys[0] if keys and isinstance(keys[0], int) else 0
        return row[idx] if len(row) > idx else default
    return default


def _table_cols(cursor, table_name):
    """টেবিলে বাস্তবে কোন কোন কলাম আছে তার সেট রিটার্ন করে।"""
    cursor.execute(f"SHOW COLUMNS FROM {table_name}")
    rows = cursor.fetchall()
    cols = set()
    for r in rows:
        name = _row_val(r, "Field", "field", 0)
        if name:
            cols.add(str(name))
    return cols


def _pick_first(cols, candidates):
    """সম্ভাব্য কলাম নামের তালিকা থেকে টেবিলে থাকা প্রথম কলামটি বেছে নেয়।"""
    for c in candidates:
        if c in cols:
            return c
    return None


def _resolve_patient_id(cursor, ref):
    if not ref:
        return None
    s = str(ref).strip()

    cursor.execute("SELECT patient_id FROM patients WHERE patient_code = %s", (s,))
    r = cursor.fetchone()
    if r:
        return _row_val(r, "patient_id", 0)

    if s.isdigit():
        cursor.execute("SELECT patient_id FROM patients WHERE patient_id = %s", (int(s),))
        r = cursor.fetchone()
        if r:
            return _row_val(r, "patient_id", 0)

    first_token = s.split()[0].strip(" -|()[]")
    if first_token and first_token != s:
        cursor.execute("SELECT patient_id FROM patients WHERE patient_code = %s", (first_token,))
        r = cursor.fetchone()
        if r:
            return _row_val(r, "patient_id", 0)

    if "(" in s and ")" in s:
        inside = s.split("(", 1)[1].split(")", 1)[0].strip()
        if inside:
            cursor.execute("SELECT patient_id FROM patients WHERE patient_code = %s", (inside,))
            r = cursor.fetchone()
            if r:
                return _row_val(r, "patient_id", 0)

    cursor.execute("SELECT patient_id FROM patients WHERE LOWER(patient_name) = LOWER(%s) LIMIT 1", (s,))
    r = cursor.fetchone()
    return _row_val(r, "patient_id", 0) if r else None


def _resolve_dentist_id(cursor, ref):
    if not ref:
        return None
    s = str(ref).strip()

    cursor.execute("SELECT dentist_id FROM dentists WHERE dentist_code = %s", (s,))
    r = cursor.fetchone()
    if r:
        return _row_val(r, "dentist_id", 0)

    if s.isdigit():
        cursor.execute("SELECT dentist_id FROM dentists WHERE dentist_id = %s", (int(s),))
        r = cursor.fetchone()
        if r:
            return _row_val(r, "dentist_id", 0)

    first_token = s.split()[0].strip(" -|()[]")
    if first_token and first_token != s:
        cursor.execute("SELECT dentist_id FROM dentists WHERE dentist_code = %s", (first_token,))
        r = cursor.fetchone()
        if r:
            return _row_val(r, "dentist_id", 0)

    if "(" in s and ")" in s:
        inside = s.split("(", 1)[1].split(")", 1)[0].strip()
        if inside:
            cursor.execute("SELECT dentist_id FROM dentists WHERE dentist_code = %s", (inside,))
            r = cursor.fetchone()
            if r:
                return _row_val(r, "dentist_id", 0)

    cursor.execute("SELECT dentist_id FROM dentists WHERE LOWER(dentist_name) = LOWER(%s) LIMIT 1", (s,))
    r = cursor.fetchone()
    return _row_val(r, "dentist_id", 0) if r else None


def _next_code(cursor, table, code_col, prefix):
    cursor.execute(
        f"SELECT {code_col} FROM {table} WHERE {code_col} LIKE %s ORDER BY 1 DESC LIMIT 1",
        (f"{prefix}-%",),
    )
    row = cursor.fetchone()
    if not row:
        return f"{prefix}-01"
    last = str(_row_val(row, code_col, 0) or "")
    try:
        num = int(last.split("-")[-1]) + 1
    except ValueError:
        num = 1
    return f"{prefix}-{num:02d}"


# =========================================================
# A. TREATMENT CATALOG
# =========================================================

@treatment_bp.route("/api/treatment-catalog", methods=["GET"])
def get_treatment_catalog():
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute("SELECT * FROM treatment_catalog ORDER BY 1 ASC")
        rows = cursor.fetchall()
        data = []
        for idx, r in enumerate(rows, start=1):
            code = _row_val(r, "catalog_code", "treatment_code", "code") or f"TC-{idx:02d}"
            name = _row_val(r, "treatment_name", "service_name", "name", "title") or ""
            category = _row_val(r, "category", "treatment_category", "type") or "General"
            fee = float(_row_val(r, "default_fee", "base_fee", "fee", "price", "cost", default=0) or 0)
            notes = _row_val(r, "description", "notes", default="") or ""
            data.append({
                "id": code,
                "dbId": _row_val(r, "catalog_id", "treatment_catalog_id", "id", default=idx),
                "name": name,
                "category": category,
                "fee": fee,
                "notes": notes,
            })
        return jsonify({"success": True, "data": data}), 200
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@treatment_bp.route("/api/treatment-catalog", methods=["POST"])
def create_treatment_catalog():
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name") or payload.get("treatment_name") or "").strip()
    category = str(payload.get("category") or "General").strip()
    notes = str(payload.get("notes") or payload.get("description") or "").strip() or None
    try:
        fee = float(payload.get("fee") if payload.get("fee") is not None else (payload.get("default_fee") or 0))
    except (ValueError, TypeError):
        fee = 0.0

    if not name:
        return jsonify({"success": False, "message": "Treatment catalog name is required."}), 400

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        code = _next_code(cursor, "treatment_catalog", "catalog_code", "TC")
        cursor.execute(
            """
            INSERT INTO treatment_catalog (catalog_code, treatment_name, category, default_fee, description)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (code, name, category, fee, notes),
        )
        conn.commit()
        return jsonify({"success": True, "id": code, "message": "Treatment catalog item added."}), 201
    except Exception as e:
        if conn:
            conn.rollback()
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


# =========================================================
# B. TREATMENTS
# =========================================================

@treatment_bp.route("/api/treatments", methods=["GET"])
def get_treatments():
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute("""
            SELECT
                t.*,
                p.patient_code,
                p.patient_name,
                d.dentist_code,
                d.dentist_name
            FROM treatments t
            LEFT JOIN patients p ON t.patient_id = p.patient_id
            LEFT JOIN dentists d ON t.dentist_id = d.dentist_id
            ORDER BY 1 DESC
        """)
        rows = cursor.fetchall()
        data = []
        for idx, r in enumerate(rows, start=1):
            code = _row_val(r, "treatment_code", "code") or f"TR-{idx:02d}"
            dt_val = _row_val(r, "treatment_date", "created_at", "date")
            date_str = (
                dt_val.strftime("%Y-%m-%d")
                if hasattr(dt_val, "strftime")
                else (str(dt_val)[:10] if dt_val else datetime.now().strftime("%Y-%m-%d"))
            )
            data.append({
                "id": code,
                "dbId": _row_val(r, "treatment_id", "id", default=idx),
                "patientId": _row_val(r, "patient_code") or str(_row_val(r, "patient_id", default="")),
                "patientName": _row_val(r, "patient_name", default=""),
                "doctorId": _row_val(r, "dentist_code") or str(_row_val(r, "dentist_id", default="")),
                "doctorName": _row_val(r, "dentist_name", default=""),
                "name": _row_val(r, "treatment_name", "name", "procedure_name", "service_name", default=""),
                "tooth": _row_val(r, "tooth_no", "tooth", "tooth_number", default="") or "",
                "fee": float(_row_val(r, "fee", "cost", "amount", "price", default=0) or 0),
                "status": _row_val(r, "treatment_status", "status", default="Planned"),
                "date": date_str,
                "notes": _row_val(r, "notes", "remarks", default="") or "",
            })
        return jsonify({"success": True, "data": data}), 200
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@treatment_bp.route("/api/treatments", methods=["POST"])
def create_treatment():
    payload = request.get_json(silent=True) or {}
    patient_ref = (
        payload.get("patientId")
        or payload.get("patient_id")
        or payload.get("patient")
        or payload.get("patientName")
        or payload.get("patient_name")
    )
    dentist_ref = (
        payload.get("doctorId")
        or payload.get("dentistId")
        or payload.get("dentist_id")
        or payload.get("doctor")
        or payload.get("dentist")
        or payload.get("dentistName")
        or payload.get("doctorName")
        or payload.get("dentist_name")
    )
    name = str(
        payload.get("name")
        or payload.get("treatment_name")
        or payload.get("treatmentName")
        or payload.get("treatment")
        or payload.get("procedure")
        or payload.get("service")
        or payload.get("serviceName")
        or payload.get("title")
        or ""
    ).strip()

    tooth = str(payload.get("tooth") or payload.get("tooth_no") or payload.get("toothNo") or "").strip() or None
    status = str(payload.get("status") or payload.get("treatment_status") or "Planned").strip()
    notes = str(payload.get("notes") or payload.get("remarks") or "").strip() or None
    date_str = str(
        payload.get("date") or payload.get("treatment_date") or payload.get("treatmentDate") or datetime.now().strftime("%Y-%m-%d")
    ).strip()

    try:
        fee = float(
            payload.get("fee")
            if payload.get("fee") is not None
            else (payload.get("cost") or payload.get("amount") or payload.get("price") or 0)
        )
    except (ValueError, TypeError):
        fee = 0.0

    if not patient_ref or not dentist_ref:
        return jsonify({"success": False, "message": "Patient and Dentist name/ID are required."}), 400
    if not name:
        return jsonify({"success": False, "message": "Treatment name is required."}), 400

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        patient_id = _resolve_patient_id(cursor, patient_ref)
        dentist_id = _resolve_dentist_id(cursor, dentist_ref)

        if not patient_id:
            return jsonify({"success": False, "message": "Selected patient was not found in database."}), 404
        if not dentist_id:
            return jsonify({"success": False, "message": "Selected dentist was not found in database."}), 404

        cols = _table_cols(cursor, "treatments")
        code = _next_code(cursor, "treatments", "treatment_code", "TR")

        pairs = []
        code_col = _pick_first(cols, ["treatment_code", "code"])
        if code_col:
            pairs.append((code_col, code))
        if "patient_id" in cols:
            pairs.append(("patient_id", patient_id))
        if "dentist_id" in cols:
            pairs.append(("dentist_id", dentist_id))

        name_col = _pick_first(cols, ["treatment_name", "name", "procedure_name", "service_name"])
        if name_col:
            pairs.append((name_col, name))

        tooth_col = _pick_first(cols, ["tooth_no", "tooth", "tooth_number"])
        if tooth_col:
            pairs.append((tooth_col, tooth))

        fee_col = _pick_first(cols, ["fee", "cost", "amount", "price"])
        if fee_col:
            pairs.append((fee_col, fee))

        status_col = _pick_first(cols, ["treatment_status", "status"])
        if status_col:
            pairs.append((status_col, status))

        date_col = _pick_first(cols, ["treatment_date", "date", "created_at"])
        if date_col:
            pairs.append((date_col, date_str))

        notes_col = _pick_first(cols, ["notes", "remarks"])
        if notes_col:
            pairs.append((notes_col, notes))

        if not pairs:
            return jsonify({"success": False, "message": "No matching columns in treatments table."}), 500

        col_sql = ", ".join(c for c, _ in pairs)
        val_sql = ", ".join(["%s"] * len(pairs))
        vals = [v for _, v in pairs]

        cursor.execute(f"INSERT INTO treatments ({col_sql}) VALUES ({val_sql})", vals)
        conn.commit()
        return jsonify({"success": True, "id": code, "message": "Treatment saved in database."}), 201
    except Exception as e:
        if conn:
            conn.rollback()
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@treatment_bp.route("/api/treatments/<treatment_code>", methods=["PUT"])
def update_treatment(treatment_code):
    payload = request.get_json(silent=True) or {}
    name = str(
        payload.get("name")
        or payload.get("treatment_name")
        or payload.get("treatmentName")
        or payload.get("treatment")
        or ""
    ).strip()
    tooth = str(payload.get("tooth") or payload.get("tooth_no") or payload.get("toothNo") or "").strip() or None
    status = str(payload.get("status") or payload.get("treatment_status") or "Planned").strip()
    notes = str(payload.get("notes") or payload.get("remarks") or "").strip() or None

    try:
        fee = float(
            payload.get("fee")
            if payload.get("fee") is not None
            else (payload.get("cost") or payload.get("amount") or payload.get("price") or 0)
        )
    except (ValueError, TypeError):
        fee = 0.0

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cols = _table_cols(cursor, "treatments")
        code_col = _pick_first(cols, ["treatment_code", "code"]) or "treatment_code"
        cursor.execute(f"SELECT * FROM treatments WHERE {code_col} = %s", (treatment_code,))
        existing = cursor.fetchone()
        if not existing:
            return jsonify({"success": False, "message": "Treatment not found."}), 404

        current_name = str(_row_val(existing, "treatment_name", "name", "procedure_name", default="") or "")
        final_name = name or current_name

        set_pairs = []
        name_col = _pick_first(cols, ["treatment_name", "name", "procedure_name", "service_name"])
        if name_col:
            set_pairs.append((name_col, final_name))

        tooth_col = _pick_first(cols, ["tooth_no", "tooth", "tooth_number"])
        if tooth_col:
            set_pairs.append((tooth_col, tooth))

        fee_col = _pick_first(cols, ["fee", "cost", "amount", "price"])
        if fee_col:
            set_pairs.append((fee_col, fee))

        status_col = _pick_first(cols, ["treatment_status", "status"])
        if status_col:
            set_pairs.append((status_col, status))

        notes_col = _pick_first(cols, ["notes", "remarks"])
        if notes_col:
            set_pairs.append((notes_col, notes))

        if not set_pairs:
            return jsonify({"success": False, "message": "No updatable columns in treatments table."}), 500

        set_sql = ", ".join(f"{c} = %s" for c, _ in set_pairs)
        vals = [v for _, v in set_pairs] + [treatment_code]

        cursor.execute(f"UPDATE treatments SET {set_sql} WHERE {code_col} = %s", vals)
        conn.commit()
        return jsonify({"success": True, "message": "Treatment updated in database."}), 200
    except Exception as e:
        if conn:
            conn.rollback()
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


# =========================================================
# C. PRESCRIPTIONS
# =========================================================

@treatment_bp.route("/api/prescriptions", methods=["GET"])
def get_prescriptions():
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute("""
            SELECT
                pr.*,
                p.patient_code,
                p.patient_name,
                d.dentist_code,
                d.dentist_name
            FROM prescriptions pr
            LEFT JOIN patients p ON pr.patient_id = p.patient_id
            LEFT JOIN dentists d ON pr.dentist_id = d.dentist_id
            ORDER BY 1 DESC
        """)
        rows = cursor.fetchall()
        data = []
        for idx, r in enumerate(rows, start=1):
            code = _row_val(r, "prescription_code", "code") or f"RX-{idx:02d}"
            dt_val = _row_val(r, "prescription_date", "created_at", "date")
            date_str = (
                dt_val.strftime("%Y-%m-%d")
                if hasattr(dt_val, "strftime")
                else (str(dt_val)[:10] if dt_val else datetime.now().strftime("%Y-%m-%d"))
            )
            data.append({
                "id": code,
                "dbId": _row_val(r, "prescription_id", "id", default=idx),
                "patientId": _row_val(r, "patient_code") or str(_row_val(r, "patient_id", default="")),
                "patientName": _row_val(r, "patient_name", default=""),
                "doctorId": _row_val(r, "dentist_code") or str(_row_val(r, "dentist_id", default="")),
                "doctorName": _row_val(r, "dentist_name", default=""),
                "medicine": _row_val(r, "medicine_name", "medication", "medicine", "drug_name", default=""),
                "dosage": _row_val(r, "dosage", "dose", default=""),
                "duration": _row_val(r, "duration", "days", default=""),
                "instructions": _row_val(r, "instructions", "notes", "directions", default="") or "",
                "date": date_str,
            })
        return jsonify({"success": True, "data": data}), 200
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@treatment_bp.route("/api/prescriptions", methods=["POST"])
def create_prescription():
    payload = request.get_json(silent=True) or {}
    patient_ref = (
        payload.get("patientId")
        or payload.get("patient_id")
        or payload.get("patient")
        or payload.get("patientName")
        or payload.get("patient_name")
    )
    dentist_ref = (
        payload.get("doctorId")
        or payload.get("dentistId")
        or payload.get("dentist_id")
        or payload.get("doctor")
        or payload.get("dentist")
        or payload.get("dentistName")
        or payload.get("doctorName")
    )
    medicine = str(
        payload.get("medicine")
        or payload.get("medicine_name")
        or payload.get("medicineName")
        or payload.get("medication")
        or ""
    ).strip()
    dosage = str(payload.get("dosage") or payload.get("dose") or "").strip()
    duration = str(payload.get("duration") or payload.get("days") or "").strip()
    instructions = str(payload.get("instructions") or payload.get("notes") or payload.get("directions") or "").strip() or None
    date_str = str(
        payload.get("date") or payload.get("prescription_date") or payload.get("prescriptionDate") or datetime.now().strftime("%Y-%m-%d")
    ).strip()

    if not patient_ref or not medicine:
        return jsonify({"success": False, "message": "Patient and medicine are required."}), 400

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        patient_id = _resolve_patient_id(cursor, patient_ref)
        dentist_id = _resolve_dentist_id(cursor, dentist_ref)

        if not patient_id:
            return jsonify({"success": False, "message": "Selected patient was not found in database."}), 404

        cols = _table_cols(cursor, "prescriptions")
        code = _next_code(cursor, "prescriptions", "prescription_code", "RX")

        pairs = []
        code_col = _pick_first(cols, ["prescription_code", "code"])
        if code_col:
            pairs.append((code_col, code))
        if "patient_id" in cols:
            pairs.append(("patient_id", patient_id))
        if "dentist_id" in cols:
            pairs.append(("dentist_id", dentist_id))

        med_col = _pick_first(cols, ["medicine_name", "medication", "medicine", "drug_name"])
        if med_col:
            pairs.append((med_col, medicine))

        dose_col = _pick_first(cols, ["dosage", "dose"])
        if dose_col:
            pairs.append((dose_col, dosage))

        dur_col = _pick_first(cols, ["duration", "days"])
        if dur_col:
            pairs.append((dur_col, duration))

        inst_col = _pick_first(cols, ["instructions", "notes", "directions"])
        if inst_col:
            pairs.append((inst_col, instructions))

        date_col = _pick_first(cols, ["prescription_date", "date", "created_at"])
        if date_col:
            pairs.append((date_col, date_str))

        if not pairs:
            return jsonify({"success": False, "message": "No matching columns in prescriptions table."}), 500

        col_sql = ", ".join(c for c, _ in pairs)
        val_sql = ", ".join(["%s"] * len(pairs))
        vals = [v for _, v in pairs]

        cursor.execute(f"INSERT INTO prescriptions ({col_sql}) VALUES ({val_sql})", vals)
        conn.commit()
        return jsonify({"success": True, "id": code, "message": "Prescription saved in database."}), 201
    except Exception as e:
        if conn:
            conn.rollback()
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()