try:
    from portal_ui.patient_utils import generate_next_patient_code
except ImportError:
    from patient_utils import generate_next_patient_code

import datetime
import logging
import re
from flask import Blueprint, jsonify, request
from mysql.connector import Error

try:
    from backend.database import get_db_connection
except ImportError:
    from database import get_db_connection


logger = logging.getLogger("smile_n_shine.patient_routes")

patient_routes = Blueprint("patient_routes", __name__)

PATIENT_CODE_PATTERN = re.compile(r"^[A-Za-z0-9\-]{2,20}$")
REGD_NO_PATTERN = re.compile(r"^\d{5}$")
ALLOWED_STATUSES = {"Active", "Inactive"}
ALLOWED_SEX = {"", "Male", "Female", "Other", "Prefer not to say"}
ALLOWED_BLOOD_GROUPS = {"Unknown", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"}
ALLOWED_YES_NO_UNKNOWN = {"", "No", "Yes", "Unknown"}
ALLOWED_PREGNANCY = {"", "No", "Yes", "Not applicable", "Unknown"}


def _format_date(val):
    if val is None:
        return ""
    return val.isoformat() if hasattr(val, "isoformat") else str(val)


def _parse_optional_date(val, field_name: str):
    if val is None:
        return None
    text = str(val).strip()
    if not text:
        return None
    try:
        return datetime.date.fromisoformat(text)
    except ValueError as exc:
        raise ValueError(f"Invalid date format for {field_name}. Use YYYY-MM-DD.") from exc


def _parse_optional_age(val):
    if val is None or str(val).strip() == "":
        return None
    try:
        age = int(val)
    except (ValueError, TypeError) as exc:
        raise ValueError("Age must be a valid integer.") from exc
    if age < 0 or age > 130:
        raise ValueError("Age must be between 0 and 130.")
    return age


def _map_patient_record(row: dict) -> dict:
    history_notes = [
        item
        for item in [
            f"Chief complaint: {row['chief_complaint']}" if row.get("chief_complaint") else None,
            f"Allergies: {row['drug_allergy']}" if row.get("drug_allergy") else None,
            f"Medical history: {row['other_medical_history']}" if row.get("other_medical_history") else None,
            f"Initial diagnosis: {row['initial_diagnosis']}" if row.get("initial_diagnosis") else None,
        ]
        if item
    ]

    return {
        "dbId": row.get("patient_id"),
        "id": row.get("patient_code", ""),
        "regdNo": row.get("regd_no", ""),
        "name": row.get("patient_name", ""),
        "gender": row.get("sex") or "",
        "dob": _format_date(row.get("date_of_birth")),
        "age": row.get("age_at_registration") if row.get("age_at_registration") is not None else "",
        "address": row.get("address") or "",
        "telephone": row.get("telephone") or "",
        "phone": row.get("mobile_phone", ""),
        "email": row.get("email") or "",
        "blood": row.get("blood_group") or "Unknown",
        "status": row.get("patient_status", "Active"),
        "date": _format_date(row.get("registration_date")),
        "consentDate": _format_date(row.get("consent_date")),
        "patientSignature": row.get("patient_signature_name") or "",
        "chiefComplaint": row.get("chief_complaint") or "",
        "examination": row.get("examination_notes") or "",
        "medication": row.get("current_medication") or "",
        "allergy": row.get("drug_allergy") or "",
        "diabetes": row.get("diabetes") or "",
        "asthma": row.get("asthma") or "",
        "hepatitis": row.get("hepatitis") or "",
        "hypertension": row.get("hypertension") or "",
        "bleeding": row.get("bleeding_disorder") or "",
        "tuberculosis": row.get("tuberculosis") or "",
        "pregnancy": row.get("pregnancy_status") or "",
        "otherHistory": row.get("other_medical_history") or "",
        "diagnosis": row.get("initial_diagnosis") or "",
        "treatmentPlan": row.get("initial_treatment_plan") or "",
        "history": " | ".join(history_notes) if history_notes else "No medical history recorded.",
    }


def _fetch_patients(patient_code: str = "", status: str = "", search: str = ""):
    sql = """
        SELECT
            p.patient_id,
            p.patient_code,
            p.regd_no,
            p.linked_user_id,
            p.patient_name,
            p.sex,
            p.date_of_birth,
            p.age_at_registration,
            p.address,
            p.telephone,
            p.mobile_phone,
            p.email,
            p.blood_group,
            p.patient_status,
            p.registration_date,
            p.consent_date,
            p.patient_signature_name,
            m.chief_complaint,
            m.examination_notes,
            m.current_medication,
            m.drug_allergy,
            m.diabetes,
            m.asthma,
            m.hepatitis,
            m.hypertension,
            m.bleeding_disorder,
            m.tuberculosis,
            m.pregnancy_status,
            m.other_medical_history,
            m.initial_diagnosis,
            m.initial_treatment_plan
        FROM patients p
        LEFT JOIN patient_medical_profiles m
            ON m.patient_id = p.patient_id
        WHERE 1 = 1
    """
    params = []

    if patient_code:
        sql += " AND p.patient_code = %s"
        params.append(patient_code)

    if status:
        sql += " AND p.patient_status = %s"
        params.append(status)

    if search:
        sql += """
            AND (
                p.patient_name LIKE %s
                OR p.patient_code LIKE %s
                OR p.regd_no LIKE %s
                OR p.mobile_phone LIKE %s
                OR p.email LIKE %s
            )
        """
        pattern = f"%{search}%"
        params.extend([pattern, pattern, pattern, pattern, pattern])

    sql += " ORDER BY p.patient_id DESC"

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(sql, params)
        rows = cursor.fetchall()
        return [_map_patient_record(r) for r in rows]
    finally:
        if cursor is not None:
            cursor.close()
        if conn is not None and conn.is_connected():
            conn.close()


def _validate_and_normalize_payload(payload: dict, is_update: bool = False, fallback_row: dict = None):
    if not isinstance(payload, dict):
        raise ValueError("Request body must be a valid JSON object.")

    fb = fallback_row or {}

    name = str(
        payload.get("name")
        if payload.get("name") is not None
        else (payload.get("patient_name") if payload.get("patient_name") is not None else (fb.get("patient_name") or ""))
    ).strip()

    phone = str(
        payload.get("phone")
        if payload.get("phone") is not None
        else (payload.get("mobile_phone") if payload.get("mobile_phone") is not None else (fb.get("mobile_phone") or ""))
    ).strip()

    raw_regd = (
        payload.get("regdNo")
        if payload.get("regdNo") is not None
        else (payload.get("regd_no") if payload.get("regd_no") is not None else (fb.get("regd_no") or ""))
    )
    regd_no = str(raw_regd).strip()

    if not name:
        raise ValueError("Patient name is required.")
    if len(name) > 150:
        raise ValueError("Patient name cannot exceed 150 characters.")

    if not phone:
        raise ValueError("Mobile phone number is required.")
    if len(phone) > 30:
        raise ValueError("Mobile phone number cannot exceed 30 characters.")

    if not REGD_NO_PATTERN.match(regd_no):
        raise ValueError("Regd No. must contain exactly 5 digits.")

    if is_update:
        raw_code = str(
            payload.get("id")
            or payload.get("patient_code")
            or fb.get("patient_code")
            or ""
        ).strip()
        if raw_code and not PATIENT_CODE_PATTERN.match(raw_code):
            raise ValueError("Invalid patient code format.")
        patient_code = raw_code or None
    else:
        raw_code = str(
            payload.get("id")
            or payload.get("patient_code")
            or ""
        ).strip()
        if raw_code and not PATIENT_CODE_PATTERN.match(raw_code):
            raise ValueError("Invalid patient code format.")
        patient_code = raw_code or None

    sex = str(
        payload.get("gender")
        if payload.get("gender") is not None
        else (payload.get("sex") if payload.get("sex") is not None else (fb.get("sex") or ""))
    ).strip()
    if sex not in ALLOWED_SEX:
        raise ValueError("Invalid sex value.")

    blood = str(
        payload.get("blood")
        if payload.get("blood") is not None
        else (payload.get("blood_group") if payload.get("blood_group") is not None else (fb.get("blood_group") or "Unknown"))
    ).strip()
    if not blood:
        blood = "Unknown"
    if blood not in ALLOWED_BLOOD_GROUPS:
        raise ValueError("Invalid blood group.")

    status = str(
        payload.get("status")
        if payload.get("status") is not None
        else (payload.get("patient_status") if payload.get("patient_status") is not None else (fb.get("patient_status") or "Active"))
    ).strip()
    if not status:
        status = "Active"
    if status not in ALLOWED_STATUSES:
        raise ValueError("Invalid status value.")

    age_source = (
        payload.get("age")
        if payload.get("age") is not None
        else (payload.get("age_at_registration") if payload.get("age_at_registration") is not None else fb.get("age_at_registration"))
    )
    age = _parse_optional_age(age_source)

    dob_source = (
        payload.get("dob")
        if payload.get("dob") is not None
        else (payload.get("date_of_birth") if payload.get("date_of_birth") is not None else fb.get("date_of_birth"))
    )
    dob = _parse_optional_date(dob_source, "dob")

    reg_source = (
        payload.get("date")
        if payload.get("date") is not None
        else (payload.get("registration_date") if payload.get("registration_date") is not None else fb.get("registration_date"))
    )
    reg_date = _parse_optional_date(reg_source, "date") or datetime.date.today()

    consent_source = (
        payload.get("consentDate")
        if payload.get("consentDate") is not None
        else (payload.get("consent_date") if payload.get("consent_date") is not None else fb.get("consent_date"))
    )
    consent_date = _parse_optional_date(consent_source, "consentDate")

    address_raw = payload.get("address") if payload.get("address") is not None else fb.get("address")
    address = str(address_raw or "").strip() or None

    telephone_raw = payload.get("telephone") if payload.get("telephone") is not None else fb.get("telephone")
    telephone = str(telephone_raw or "").strip() or None

    email_raw = payload.get("email") if payload.get("email") is not None else fb.get("email")
    email = str(email_raw or "").strip() or None
    if email and len(email) > 190:
        raise ValueError("Email cannot exceed 190 characters.")

    sig_raw = (
        payload.get("patientSignature")
        if payload.get("patientSignature") is not None
        else (payload.get("patient_signature_name") if payload.get("patient_signature_name") is not None else fb.get("patient_signature_name"))
    )
    patient_signature = str(sig_raw or "").strip() or None

    for key in ("diabetes", "asthma", "hepatitis", "hypertension", "bleeding", "tuberculosis"):
        val_source = payload.get(key) if payload.get(key) is not None else fb.get(key)
        val = str(val_source or "").strip()
        if val not in ALLOWED_YES_NO_UNKNOWN:
            raise ValueError(f"Invalid value for {key}.")

    preg_source = (
        payload.get("pregnancy")
        if payload.get("pregnancy") is not None
        else (payload.get("pregnancy_status") if payload.get("pregnancy_status") is not None else fb.get("pregnancy_status"))
    )
    pregnancy = str(preg_source or "").strip()
    if pregnancy not in ALLOWED_PREGNANCY:
        raise ValueError("Invalid pregnancy status value.")

    medical_data = {
        "chief_complaint": str(
            payload.get("chiefComplaint") if payload.get("chiefComplaint") is not None
            else (payload.get("chief_complaint") if payload.get("chief_complaint") is not None else (fb.get("chief_complaint") or ""))
        ).strip() or None,
        "examination_notes": str(
            payload.get("examination") if payload.get("examination") is not None
            else (payload.get("examination_notes") if payload.get("examination_notes") is not None else (fb.get("examination_notes") or ""))
        ).strip() or None,
        "current_medication": str(
            payload.get("medication") if payload.get("medication") is not None
            else (payload.get("current_medication") if payload.get("current_medication") is not None else (fb.get("current_medication") or ""))
        ).strip() or None,
        "drug_allergy": str(
            payload.get("allergy") if payload.get("allergy") is not None
            else (payload.get("drug_allergy") if payload.get("drug_allergy") is not None else (fb.get("drug_allergy") or ""))
        ).strip() or None,
        "diabetes": (
            str(payload.get("diabetes") if payload.get("diabetes") is not None else (fb.get("diabetes") or "")).strip() or None
        ),
        "asthma": (
            str(payload.get("asthma") if payload.get("asthma") is not None else (fb.get("asthma") or "")).strip() or None
        ),
        "hepatitis": (
            str(payload.get("hepatitis") if payload.get("hepatitis") is not None else (fb.get("hepatitis") or "")).strip() or None
        ),
        "hypertension": (
            str(payload.get("hypertension") if payload.get("hypertension") is not None else (fb.get("hypertension") or "")).strip() or None
        ),
        "bleeding_disorder": (
            str(
                payload.get("bleeding") if payload.get("bleeding") is not None
                else (payload.get("bleeding_disorder") if payload.get("bleeding_disorder") is not None else (fb.get("bleeding_disorder") or ""))
            ).strip() or None
        ),
        "tuberculosis": (
            str(payload.get("tuberculosis") if payload.get("tuberculosis") is not None else (fb.get("tuberculosis") or "")).strip() or None
        ),
        "pregnancy_status": (pregnancy or None),
        "other_medical_history": str(
            payload.get("otherHistory") if payload.get("otherHistory") is not None
            else (payload.get("other_medical_history") if payload.get("other_medical_history") is not None else (fb.get("other_medical_history") or ""))
        ).strip() or None,
        "initial_diagnosis": str(
            payload.get("diagnosis") if payload.get("diagnosis") is not None
            else (payload.get("initial_diagnosis") if payload.get("initial_diagnosis") is not None else (fb.get("initial_diagnosis") or ""))
        ).strip() or None,
        "initial_treatment_plan": str(
            payload.get("treatmentPlan") if payload.get("treatmentPlan") is not None
            else (payload.get("initial_treatment_plan") if payload.get("initial_treatment_plan") is not None else (fb.get("initial_treatment_plan") or ""))
        ).strip() or None,
    }

    patient_data = {
        "patient_code": patient_code,
        "regd_no": regd_no,
        "patient_name": name,
        "sex": sex or None,
        "date_of_birth": dob,
        "age_at_registration": age,
        "address": address,
        "telephone": telephone,
        "mobile_phone": phone,
        "email": email,
        "blood_group": blood,
        "patient_status": status,
        "registration_date": reg_date,
        "consent_date": consent_date,
        "patient_signature_name": patient_signature,
    }

    return patient_data, medical_data


def _upsert_medical_profile(cursor, patient_id: int, medical_data: dict):
    cursor.execute(
        "SELECT medical_profile_id FROM patient_medical_profiles WHERE patient_id = %s",
        (patient_id,),
    )
    existing = cursor.fetchone()

    if existing:
        cursor.execute(
            """
            UPDATE patient_medical_profiles
            SET
                chief_complaint = %s,
                examination_notes = %s,
                current_medication = %s,
                drug_allergy = %s,
                diabetes = %s,
                asthma = %s,
                hepatitis = %s,
                hypertension = %s,
                bleeding_disorder = %s,
                tuberculosis = %s,
                pregnancy_status = %s,
                other_medical_history = %s,
                initial_diagnosis = %s,
                initial_treatment_plan = %s
            WHERE patient_id = %s
            """,
            (
                medical_data["chief_complaint"],
                medical_data["examination_notes"],
                medical_data["current_medication"],
                medical_data["drug_allergy"],
                medical_data["diabetes"],
                medical_data["asthma"],
                medical_data["hepatitis"],
                medical_data["hypertension"],
                medical_data["bleeding_disorder"],
                medical_data["tuberculosis"],
                medical_data["pregnancy_status"],
                medical_data["other_medical_history"],
                medical_data["initial_diagnosis"],
                medical_data["initial_treatment_plan"],
                patient_id,
            ),
        )
    else:
        cursor.execute(
            """
            INSERT INTO patient_medical_profiles (
                patient_id,
                chief_complaint,
                examination_notes,
                current_medication,
                drug_allergy,
                diabetes,
                asthma,
                hepatitis,
                hypertension,
                bleeding_disorder,
                tuberculosis,
                pregnancy_status,
                other_medical_history,
                initial_diagnosis,
                initial_treatment_plan
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                patient_id,
                medical_data["chief_complaint"],
                medical_data["examination_notes"],
                medical_data["current_medication"],
                medical_data["drug_allergy"],
                medical_data["diabetes"],
                medical_data["asthma"],
                medical_data["hepatitis"],
                medical_data["hypertension"],
                medical_data["bleeding_disorder"],
                medical_data["tuberculosis"],
                medical_data["pregnancy_status"],
                medical_data["other_medical_history"],
                medical_data["initial_diagnosis"],
                medical_data["initial_treatment_plan"],
            ),
        )


@patient_routes.route("/api/patients", methods=["GET"])
def list_patients():
    status = (request.args.get("status") or "").strip()
    search = (request.args.get("q") or "").strip()

    if status and status not in ALLOWED_STATUSES:
        return jsonify({
            "success": False,
            "message": "Invalid status. Allowed values: Active, Inactive."
        }), 400

    if len(search) > 100:
        return jsonify({
            "success": False,
            "message": "Search query cannot exceed 100 characters."
        }), 400

    try:
        data = _fetch_patients(status=status, search=search)
        return jsonify({
            "success": True,
            "count": len(data),
            "data": data
        }), 200
    except Error as exc:
        logger.error("MySQL error in GET /api/patients: %s", exc)
        return jsonify({
            "success": False,
            "message": "Database error while fetching patients."
        }), 500
    except Exception as exc:
        logger.exception("Unexpected error in GET /api/patients: %s", exc)
        return jsonify({
            "success": False,
            "message": "Internal server error."
        }), 500


@patient_routes.route("/api/patients/<string:patient_code>", methods=["GET"])
def get_patient_by_code(patient_code: str):
    code = (patient_code or "").strip()

    if not PATIENT_CODE_PATTERN.match(code):
        return jsonify({
            "success": False,
            "message": "Invalid patient code format."
        }), 400

    try:
        records = _fetch_patients(patient_code=code)
        if not records:
            return jsonify({
                "success": False,
                "message": "Patient not found."
            }), 404

        return jsonify({
            "success": True,
            "count": 1,
            "data": records[0]
        }), 200
    except Error as exc:
        logger.error("MySQL error in GET /api/patients/%s: %s", code, exc)
        return jsonify({
            "success": False,
            "message": "Database error while fetching patient."
        }), 500
    except Exception as exc:
        logger.exception("Unexpected error in GET /api/patients/%s: %s", code, exc)
        return jsonify({
            "success": False,
            "message": "Internal server error."
        }), 500


@patient_routes.route("/api/patients", methods=["POST"])
def create_patient():
    try:
        body = request.get_json(silent=True)
        patient_data, medical_data = _validate_and_normalize_payload(body, is_update=False)
    except ValueError as exc:
        return jsonify({
            "success": False,
            "message": str(exc)
        }), 400

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT patient_id FROM patients WHERE regd_no = %s",
            (patient_data["regd_no"],),
        )
        if cursor.fetchone():
            return jsonify({
                "success": False,
                "message": "A patient with this Regd No. already exists."
            }), 409

        requested_code = patient_data["patient_code"]
        if requested_code:
            cursor.execute(
                "SELECT patient_id FROM patients WHERE patient_code = %s",
                (requested_code,),
            )
            if cursor.fetchone():
                return jsonify({
                    "success": False,
                    "message": "A patient with this Patient Code already exists."
                }), 409

        assigned_code = None
        inserted = False

        for _ in range(5):
            assigned_code = requested_code or generate_next_patient_code(cursor)
            try:
                cursor.execute(
                    """
                    INSERT INTO patients (
                        patient_code,
                        regd_no,
                        patient_name,
                        sex,
                        date_of_birth,
                        age_at_registration,
                        address,
                        telephone,
                        mobile_phone,
                        email,
                        blood_group,
                        patient_status,
                        registration_date,
                        consent_date,
                        patient_signature_name
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        assigned_code,
                        patient_data["regd_no"],
                        patient_data["patient_name"],
                        patient_data["sex"],
                        patient_data["date_of_birth"],
                        patient_data["age_at_registration"],
                        patient_data["address"],
                        patient_data["telephone"],
                        patient_data["mobile_phone"],
                        patient_data["email"],
                        patient_data["blood_group"],
                        patient_data["patient_status"],
                        patient_data["registration_date"],
                        patient_data["consent_date"],
                        patient_data["patient_signature_name"],
                    ),
                )
                inserted = True
                break
            except Error as insert_err:
                if insert_err.errno == 1062 and not requested_code:
                    continue
                raise

        if not inserted:
            return jsonify({
                "success": False,
                "message": "Could not generate a unique Patient Code. Please try again."
            }), 409

        new_patient_id = cursor.lastrowid
        _upsert_medical_profile(cursor, new_patient_id, medical_data)
        conn.commit()

        created_records = _fetch_patients(patient_code=assigned_code)
        return jsonify({
            "success": True,
            "message": "Patient registered successfully.",
            "data": created_records[0] if created_records else None
        }), 201

    except Error as exc:
        if conn is not None and conn.is_connected():
            conn.rollback()
        if exc.errno == 1062:
            return jsonify({
                "success": False,
                "message": "Duplicate Regd No. or Patient Code."
            }), 409
        logger.error("MySQL error in POST /api/patients: %s", exc)
        return jsonify({
            "success": False,
            "message": "Database error while creating patient."
        }), 500
    except Exception as exc:
        if conn is not None and conn.is_connected():
            conn.rollback()
        logger.exception("Unexpected error in POST /api/patients: %s", exc)
        return jsonify({
            "success": False,
            "message": "Internal server error."
        }), 500
    finally:
        if cursor is not None:
            cursor.close()
        if conn is not None and conn.is_connected():
            conn.close()


@patient_routes.route("/api/patients/<string:patient_code>", methods=["PUT"])
def update_patient(patient_code: str):
    code = (patient_code or "").strip()
    if not PATIENT_CODE_PATTERN.match(code):
        return jsonify({
            "success": False,
            "message": "Invalid patient code format."
        }), 400

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT p.*, m.chief_complaint, m.examination_notes, m.current_medication,
                   m.drug_allergy, m.diabetes, m.asthma, m.hepatitis, m.hypertension,
                   m.bleeding_disorder, m.tuberculosis, m.pregnancy_status,
                   m.other_medical_history, m.initial_diagnosis, m.initial_treatment_plan
            FROM patients p
            LEFT JOIN patient_medical_profiles m ON m.patient_id = p.patient_id
            WHERE p.patient_code = %s
            """,
            (code,),
        )
        existing_patient = cursor.fetchone()
        if not existing_patient:
            return jsonify({
                "success": False,
                "message": "Patient not found."
            }), 404

        body = request.get_json(silent=True) or {}
        if not body.get("id") and not body.get("patient_code"):
            body["id"] = code

        try:
            patient_data, medical_data = _validate_and_normalize_payload(
                body, is_update=True, fallback_row=existing_patient
            )
        except ValueError as exc:
            return jsonify({
                "success": False,
                "message": str(exc)
            }), 400

        patient_id = existing_patient["patient_id"]

        cursor.execute(
            "SELECT patient_id FROM patients WHERE regd_no = %s AND patient_id <> %s",
            (patient_data["regd_no"], patient_id),
        )
        if cursor.fetchone():
            return jsonify({
                "success": False,
                "message": "Another patient already uses this Regd No."
            }), 409

        reg_date = (
            existing_patient["registration_date"]
            if not (body.get("date") or body.get("registration_date"))
            else patient_data["registration_date"]
        )

        cursor.execute(
            """
            UPDATE patients
            SET
                regd_no = %s,
                patient_name = %s,
                sex = %s,
                date_of_birth = %s,
                age_at_registration = %s,
                address = %s,
                telephone = %s,
                mobile_phone = %s,
                email = %s,
                blood_group = %s,
                patient_status = %s,
                registration_date = %s,
                consent_date = %s,
                patient_signature_name = %s
            WHERE patient_id = %s
            """,
            (
                patient_data["regd_no"],
                patient_data["patient_name"],
                patient_data["sex"],
                patient_data["date_of_birth"],
                patient_data["age_at_registration"],
                patient_data["address"],
                patient_data["telephone"],
                patient_data["mobile_phone"],
                patient_data["email"],
                patient_data["blood_group"],
                patient_data["patient_status"],
                reg_date,
                patient_data["consent_date"],
                patient_data["patient_signature_name"],
                patient_id,
            ),
        )

        _upsert_medical_profile(cursor, patient_id, medical_data)
        conn.commit()

        updated_records = _fetch_patients(patient_code=code)
        return jsonify({
            "success": True,
            "message": "Patient updated successfully.",
            "data": updated_records[0] if updated_records else None
        }), 200

    except Error as exc:
        if conn is not None and conn.is_connected():
            conn.rollback()
        if exc.errno == 1062:
            return jsonify({
                "success": False,
                "message": "Duplicate Regd No. or Patient Code."
            }), 409
        logger.error("MySQL error in PUT /api/patients/%s: %s", code, exc)
        return jsonify({
            "success": False,
            "message": "Database error while updating patient."
        }), 500
    except Exception as exc:
        if conn is not None and conn.is_connected():
            conn.rollback()
        logger.exception("Unexpected error in PUT /api/patients/%s: %s", code, exc)
        return jsonify({
            "success": False,
            "message": "Internal server error."
        }), 500
    finally:
        if cursor is not None:
            cursor.close()
        if conn is not None and conn.is_connected():
            conn.close()