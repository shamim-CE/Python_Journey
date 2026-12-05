from datetime import date, datetime, timedelta
from flask import Blueprint, jsonify, request
from backend.database import get_db_connection

appointment_bp = Blueprint("appointment_bp", __name__)

VALID_STATUSES = {"Pending", "Confirmed", "Completed", "Cancelled"}


def generate_next_appointment_code(cursor):
    """ডেটাবেস থেকে সর্বশেষ AP-XX কোড দেখে পরের কোড (যেমন AP-02) তৈরি করে।"""
    cursor.execute(
        "SELECT appointment_code FROM appointments WHERE appointment_code LIKE 'AP-%' ORDER BY appointment_id DESC LIMIT 1"
    )
    row = cursor.fetchone()
    if not row:
        return "AP-01"
    last_code = row[0] if isinstance(row, (tuple, list)) else row.get("appointment_code", "")
    try:
        num = int(str(last_code).split("-")[-1]) + 1
    except ValueError:
        num = 1
    return f"AP-{num:02d}"


def generate_next_patient_code(cursor):
    """ডেটাবেস থেকে সর্বশেষ PT-XX কোড দেখে পরের রোগী কোড (যেমন PT-02) তৈরি করে।"""
    cursor.execute(
        "SELECT patient_code FROM patients WHERE patient_code LIKE 'PT-%' ORDER BY patient_id DESC LIMIT 1"
    )
    row = cursor.fetchone()
    if not row:
        return "PT-01"
    last_code = row[0] if isinstance(row, (tuple, list)) else row.get("patient_code", "")
    try:
        num = int(str(last_code).split("-")[-1]) + 1
    except ValueError:
        num = 1
    return f"PT-{num:02d}"


def resolve_patient_id(cursor, patient_ref):
    """patient_code, numeric patient_id, regd_no বা patient_name থেকে patient_id বের করে।"""
    if patient_ref is None:
        return None
    ref_str = str(patient_ref).strip()
    if not ref_str:
        return None

    cursor.execute("SELECT patient_id FROM patients WHERE patient_code = %s", (ref_str,))
    row = cursor.fetchone()
    if row:
        return row[0] if isinstance(row, (tuple, list)) else row["patient_id"]

    if ref_str.isdigit():
        cursor.execute(
            "SELECT patient_id FROM patients WHERE patient_id = %s OR regd_no = %s",
            (int(ref_str), ref_str),
        )
        row = cursor.fetchone()
        if row:
            return row[0] if isinstance(row, (tuple, list)) else row["patient_id"]

    first_token = ref_str.split()[0].strip(" -|")
    if first_token and first_token != ref_str:
        cursor.execute("SELECT patient_id FROM patients WHERE patient_code = %s", (first_token,))
        row = cursor.fetchone()
        if row:
            return row[0] if isinstance(row, (tuple, list)) else row["patient_id"]

    cursor.execute("SELECT patient_id FROM patients WHERE LOWER(patient_name) = LOWER(%s) LIMIT 1", (ref_str,))
    row = cursor.fetchone()
    if row:
        return row[0] if isinstance(row, (tuple, list)) else row["patient_id"]

    return None


def resolve_dentist_id(cursor, dentist_ref):
    """dentist_code, numeric dentist_id বা dentist_name থেকে dentist_id বের করে।"""
    if dentist_ref is None:
        return None
    ref_str = str(dentist_ref).strip()
    if not ref_str:
        return None

    cursor.execute("SELECT dentist_id FROM dentists WHERE dentist_code = %s", (ref_str,))
    row = cursor.fetchone()
    if row:
        return row[0] if isinstance(row, (tuple, list)) else row["dentist_id"]

    if ref_str.isdigit():
        cursor.execute("SELECT dentist_id FROM dentists WHERE dentist_id = %s", (int(ref_str),))
        row = cursor.fetchone()
        if row:
            return row[0] if isinstance(row, (tuple, list)) else row["dentist_id"]

    first_token = ref_str.split()[0].strip(" -|")
    if first_token and first_token != ref_str:
        cursor.execute("SELECT dentist_id FROM dentists WHERE dentist_code = %s", (first_token,))
        row = cursor.fetchone()
        if row:
            return row[0] if isinstance(row, (tuple, list)) else row["dentist_id"]

    cursor.execute("SELECT dentist_id FROM dentists WHERE LOWER(dentist_name) = LOWER(%s) LIMIT 1", (ref_str,))
    row = cursor.fetchone()
    if row:
        return row[0] if isinstance(row, (tuple, list)) else row["dentist_id"]

    return None


def parse_start_end(payload):
    """
    ফর্ম থেকে আসা date, time, duration অথবা appointment_start ও appointment_end
    থেকে MySQL উপযোগী 'YYYY-MM-DD HH:MM:SS' স্ট্রিং তৈরি করে।
    """
    start_raw = payload.get("appointment_start") or payload.get("start")
    end_raw = payload.get("appointment_end") or payload.get("end")

    if start_raw:
        start_dt = datetime.fromisoformat(str(start_raw).replace("T", " ").strip())
    else:
        date_str = str(payload.get("date") or payload.get("appointment_date") or "").strip()
        time_str = str(payload.get("time") or payload.get("appointment_time") or "09:00").strip()
        if not date_str:
            raise ValueError("Appointment date is required.")
        if len(time_str) == 5:
            time_str = f"{time_str}:00"
        start_dt = datetime.strptime(f"{date_str} {time_str}", "%Y-%m-%d %H:%M:%S")

    if end_raw:
        end_dt = datetime.fromisoformat(str(end_raw).replace("T", " ").strip())
    else:
        duration_mins = payload.get("duration") or payload.get("duration_minutes") or 30
        try:
            mins = int(duration_mins)
            if mins <= 0:
                mins = 30
        except (ValueError, TypeError):
            mins = 30
        end_dt = start_dt + timedelta(minutes=mins)

    if end_dt <= start_dt:
        raise ValueError("End time must be after start time.")

    return start_dt.strftime("%Y-%m-%d %H:%M:%S"), end_dt.strftime("%Y-%m-%d %H:%M:%S"), start_dt


@appointment_bp.route("/api/appointments", methods=["GET"])
def get_appointments():
    """রোগী ও ডেন্টিস্টের নামসহ সব অ্যাপয়েন্টমেন্টের তালিকা রিটার্ন করে।"""
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute("""
            SELECT
                a.appointment_id,
                a.appointment_code,
                a.patient_id,
                p.patient_code,
                p.patient_name,
                a.dentist_id,
                d.dentist_code,
                d.dentist_name,
                a.appointment_start,
                a.appointment_end,
                a.visit_type,
                a.appointment_status,
                a.notes
            FROM appointments a
            JOIN patients p ON a.patient_id = p.patient_id
            JOIN dentists d ON a.dentist_id = d.dentist_id
            ORDER BY a.appointment_start DESC, a.appointment_id DESC
        """)
        rows = cursor.fetchall()

        data = []
        for r in rows:
            start_dt = r["appointment_start"]
            end_dt = r["appointment_end"]
            if isinstance(start_dt, str):
                start_dt = datetime.fromisoformat(start_dt)
            if isinstance(end_dt, str):
                end_dt = datetime.fromisoformat(end_dt)

            duration_mins = max(15, int((end_dt - start_dt).total_seconds() // 60)) if start_dt and end_dt else 30
            date_part = start_dt.strftime("%Y-%m-%d") if start_dt else ""
            time_part = start_dt.strftime("%H:%M") if start_dt else ""

            data.append({
                "id": r["appointment_code"],
                "dbId": r["appointment_id"],
                "patientId": r["patient_code"],
                "patientName": r["patient_name"],
                "doctorId": r["dentist_code"],
                "doctorName": r["dentist_name"],
                "date": date_part,
                "time": time_part,
                "duration": duration_mins,
                "start": start_dt.strftime("%Y-%m-%d %H:%M:%S") if start_dt else "",
                "end": end_dt.strftime("%Y-%m-%d %H:%M:%S") if end_dt else "",
                "type": r["visit_type"],
                "status": r["appointment_status"],
                "notes": r["notes"] or "",
            })

        return jsonify({"success": True, "data": data}), 200
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@appointment_bp.route("/api/appointments", methods=["POST"])
def create_appointment():
    """নতুন অ্যাপয়েন্টমেন্ট তৈরি করে এবং ওভারল্যাপ হলে ট্রিগারের এরর ফেরত দেয়।"""
    payload = request.get_json(silent=True) or {}
    patient_ref = (
        payload.get("patientId")
        or payload.get("patient_id")
        or payload.get("patient")
        or payload.get("patientCode")
        or payload.get("patient_code")
    )
    dentist_ref = (
        payload.get("doctorId")
        or payload.get("dentistId")
        or payload.get("dentist_id")
        or payload.get("doctor")
        or payload.get("dentist")
        or payload.get("dentistCode")
        or payload.get("dentist_code")
    )
    visit_type = str(payload.get("type") or payload.get("visit_type") or "Dental Checkup").strip()
    status = str(payload.get("status") or payload.get("appointment_status") or "Pending").strip()
    notes = str(payload.get("notes") or "").strip() or None

    if status not in VALID_STATUSES:
        status = "Pending"

    if not patient_ref or not dentist_ref:
        return jsonify({"success": False, "message": "Patient and Dentist are required."}), 400

    conn = None
    cursor = None
    try:
        start_str, end_str, _ = parse_start_end(payload)

        conn = get_db_connection()
        cursor = conn.cursor()

        patient_id = resolve_patient_id(cursor, patient_ref)
        dentist_id = resolve_dentist_id(cursor, dentist_ref)

        if not patient_id:
            return jsonify({"success": False, "message": "Selected patient was not found in database."}), 404
        if not dentist_id:
            return jsonify({"success": False, "message": "Selected dentist was not found in database."}), 404

        code = generate_next_appointment_code(cursor)

        cursor.execute(
            """
            INSERT INTO appointments (
                appointment_code, patient_id, dentist_id,
                appointment_start, appointment_end,
                visit_type, appointment_status, notes
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (code, patient_id, dentist_id, start_str, end_str, visit_type, status, notes),
        )
        conn.commit()
        return jsonify({"success": True, "id": code, "message": "Appointment booked."}), 201
    except ValueError as ve:
        return jsonify({"success": False, "message": str(ve)}), 400
    except Exception as e:
        if conn:
            conn.rollback()
        err_msg = str(e)
        if "overlapping appointment" in err_msg.lower() or "45000" in err_msg:
            return jsonify({
                "success": False,
                "message": "Dentist already has an overlapping appointment at this time."
            }), 409
        return jsonify({"success": False, "message": err_msg}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@appointment_bp.route("/api/appointments/<appointment_code>", methods=["PUT"])
def update_appointment(appointment_code):
    """বিদ্যমান অ্যাপয়েন্টমেন্ট আপডেট করে।"""
    payload = request.get_json(silent=True) or {}
    patient_ref = (
        payload.get("patientId")
        or payload.get("patient_id")
        or payload.get("patient")
        or payload.get("patientCode")
        or payload.get("patient_code")
    )
    dentist_ref = (
        payload.get("doctorId")
        or payload.get("dentistId")
        or payload.get("dentist_id")
        or payload.get("doctor")
        or payload.get("dentist")
        or payload.get("dentistCode")
        or payload.get("dentist_code")
    )
    visit_type = str(payload.get("type") or payload.get("visit_type") or "Dental Checkup").strip()
    status = str(payload.get("status") or payload.get("appointment_status") or "Pending").strip()
    notes = str(payload.get("notes") or "").strip() or None

    if status not in VALID_STATUSES:
        status = "Pending"

    conn = None
    cursor = None
    try:
        start_str, end_str, _ = parse_start_end(payload)

        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            "SELECT appointment_id, patient_id, dentist_id FROM appointments WHERE appointment_code = %s",
            (appointment_code,),
        )
        existing = cursor.fetchone()
        if not existing:
            return jsonify({"success": False, "message": "Appointment not found."}), 404

        patient_id = resolve_patient_id(cursor, patient_ref) if patient_ref else existing["patient_id"]
        dentist_id = resolve_dentist_id(cursor, dentist_ref) if dentist_ref else existing["dentist_id"]

        if not patient_id or not dentist_id:
            return jsonify({"success": False, "message": "Invalid patient or dentist reference."}), 400

        cursor.execute(
            """
            UPDATE appointments
            SET patient_id = %s,
                dentist_id = %s,
                appointment_start = %s,
                appointment_end = %s,
                visit_type = %s,
                appointment_status = %s,
                notes = %s
            WHERE appointment_code = %s
            """,
            (patient_id, dentist_id, start_str, end_str, visit_type, status, notes, appointment_code),
        )
        conn.commit()
        return jsonify({"success": True, "message": "Appointment updated."}), 200
    except ValueError as ve:
        return jsonify({"success": False, "message": str(ve)}), 400
    except Exception as e:
        if conn:
            conn.rollback()
        err_msg = str(e)
        if "overlapping appointment" in err_msg.lower() or "45000" in err_msg:
            return jsonify({
                "success": False,
                "message": "Dentist already has an overlapping appointment at this time."
            }), 409
        return jsonify({"success": False, "message": err_msg}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@appointment_bp.route("/api/portal/book-appointment", methods=["POST"])
def create_portal_appointment():
    """পেশেন্ট পোর্টাল থেকে আসা অ্যাপয়েন্টমেন্ট বুকিং সংরক্ষণ করে।"""
    payload = request.get_json(silent=True) or {}
    patient_name = str(payload.get("patient_name") or payload.get("name") or "").strip()
    phone = str(payload.get("phone") or payload.get("mobile_phone") or "").strip()
    dentist_ref = (
        payload.get("dentist_id")
        or payload.get("dentistId")
        or payload.get("doctorId")
        or payload.get("dentist")
        or payload.get("doctor")
    )
    visit_type = str(
        payload.get("visit_type")
        or payload.get("service")
        or payload.get("type")
        or "Dental Checkup"
    ).strip()
    notes = str(payload.get("notes") or payload.get("reason") or "Booked via Patient Portal").strip()

    if not patient_name or not phone or not dentist_ref:
        return jsonify({
            "success": False,
            "error": "Patient name, phone, and dentist are required."
        }), 400

    conn = None
    cursor = None
    try:
        start_str, end_str, _ = parse_start_end(payload)

        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        # mobile_phone দিয়ে রোগী খুঁজুন; না থাকলে বাধ্যতামূলক কলামসহ নতুন রোগী তৈরি করুন
        cursor.execute(
            "SELECT patient_id, patient_code FROM patients WHERE mobile_phone = %s LIMIT 1",
            (phone,),
        )
        patient = cursor.fetchone()
        if patient:
            patient_id = patient["patient_id"]
            patient_code = patient["patient_code"]
        else:
            cursor.execute("SELECT patient_code FROM patients WHERE patient_code LIKE 'PT-%' ORDER BY patient_id DESC LIMIT 1")
            p_row = cursor.fetchone()
            if not p_row:
                patient_code = "PT-01"
            else:
                last_p = p_row[0] if isinstance(p_row, (tuple, list)) else p_row.get("patient_code", "")
                try:
                    patient_code = f"PT-{int(str(last_p).split('-')[-1]) + 1:02d}"
                except ValueError:
                    patient_code = "PT-01"

            cursor.execute("SELECT regd_no FROM patients ORDER BY patient_id DESC LIMIT 1")
            r_row = cursor.fetchone()
            if not r_row:
                regd_no = "10001"
            else:
                last_r = r_row[0] if isinstance(r_row, (tuple, list)) else r_row.get("regd_no", "")
                digits = "".join(ch for ch in str(last_r) if ch.isdigit())
                try:
                    regd_no = f"{int(digits) + 1:05d}"[:5]
                except ValueError:
                    regd_no = "10001"

            reg_date = date.today().strftime("%Y-%m-%d")
            cursor.execute(
                """
                INSERT INTO patients (
                    patient_code, regd_no, patient_name, mobile_phone, registration_date
                )
                VALUES (%s, %s, %s, %s, %s)
                """,
                (patient_code, regd_no, patient_name, phone, reg_date),
            )
            patient_id = cursor.lastrowid

        dentist_id = resolve_dentist_id(cursor, dentist_ref)
        if not dentist_id:
            conn.rollback()
            return jsonify({
                "success": False,
                "error": "Selected dentist was not found in database."
            }), 404

        appt_code = generate_next_appointment_code(cursor)
        cursor.execute(
            """
            INSERT INTO appointments (
                appointment_code, patient_id, dentist_id,
                appointment_start, appointment_end,
                visit_type, appointment_status, notes
            )
            VALUES (%s, %s, %s, %s, %s, %s, 'Pending', %s)
            """,
            (appt_code, patient_id, dentist_id, start_str, end_str, visit_type, notes),
        )
        conn.commit()

        return jsonify({
            "success": True,
            "message": "Appointment booked successfully!",
            "id": appt_code,
            "appointment_code": appt_code,
            "appointment_id": cursor.lastrowid,
            "patient_id": patient_id,
            "patient_code": patient_code,
        }), 201
    except ValueError as ve:
        if conn:
            conn.rollback()
        return jsonify({"success": False, "error": str(ve)}), 400
    except Exception as e:
        if conn:
            conn.rollback()
        err_msg = str(e)
        if "overlapping appointment" in err_msg.lower() or "45000" in err_msg:
            return jsonify({
                "success": False,
                "error": "Dentist already has an overlapping appointment at this time."
            }), 409
        return jsonify({"success": False, "error": err_msg}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()