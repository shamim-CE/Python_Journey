from flask import Blueprint, jsonify, request
from backend.database import get_db_connection  # আপনার database.py-এর কানেকশন ফাংশন নাম অনুযায়ী রাখুন

dentist_bp = Blueprint("dentist_bp", __name__)


def generate_next_dentist_code(cursor):
    """ডেটাবেস থেকে সর্বশেষ DR-XX কোড দেখে পরের কোড (যেমন DR-04) তৈরি করে।"""
    cursor.execute(
        "SELECT dentist_code FROM dentists WHERE dentist_code LIKE 'DR-%' ORDER BY dentist_id DESC LIMIT 1"
    )
    row = cursor.fetchone()
    if not row:
        return "DR-01"
    last_code = row[0] if isinstance(row, (tuple, list)) else row.get("dentist_code", "")
    try:
        num = int(str(last_code).split("-")[-1]) + 1
    except ValueError:
        num = 1
    return f"DR-{num:02d}"


@dentist_bp.route("/api/dentists", methods=["GET"])
def get_dentists():
    """সব ডেন্টিস্টের তালিকা (UI-এর সাথে মিলিয়ে id, name, specialty, phone, status আকারে) রিটার্ন করে।"""
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute("""
            SELECT
                dentist_id,
                dentist_code,
                dentist_name,
                specialty,
                phone,
                dentist_status
            FROM dentists
            ORDER BY dentist_id ASC
        """)
        rows = cursor.fetchall()

        data = [
            {
                "id": r["dentist_code"],
                "dbId": r["dentist_id"],
                "name": r["dentist_name"],
                "specialty": r["specialty"],
                "phone": r["phone"] or "",
                "schedule": "Clinic hours",
                "status": r["dentist_status"],
            }
            for r in rows
        ]
        return jsonify({"success": True, "data": data}), 200
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@dentist_bp.route("/api/dentists", methods=["POST"])
def create_dentist():
    """নতুন ডেন্টিস্ট তৈরি করে।"""
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name", "")).strip()
    specialty = str(payload.get("specialty", "")).strip()
    phone = str(payload.get("phone", "")).strip() or None
    status = payload.get("status", "Active")
    if status not in ("Active", "Inactive"):
        status = "Active"

    if not name or not specialty:
        return jsonify({"success": False, "message": "Name and specialty are required."}), 400

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        code = generate_next_dentist_code(cursor)

        cursor.execute(
            """
            INSERT INTO dentists (dentist_code, dentist_name, specialty, phone, dentist_status)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (code, name, specialty, phone, status),
        )
        conn.commit()
        return jsonify({"success": True, "id": code, "message": "Dentist added."}), 201
    except Exception as e:
        if conn:
            conn.rollback()
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@dentist_bp.route("/api/dentists/<dentist_code>", methods=["PUT"])
def update_dentist(dentist_code):
    """বিদ্যমান ডেন্টিস্টের তথ্য আপডেট করে।"""
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name", "")).strip()
    specialty = str(payload.get("specialty", "")).strip()
    phone = str(payload.get("phone", "")).strip() or None
    status = payload.get("status", "Active")
    if status not in ("Active", "Inactive"):
        status = "Active"

    if not name or not specialty:
        return jsonify({"success": False, "message": "Name and specialty are required."}), 400

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE dentists
            SET dentist_name = %s,
                specialty = %s,
                phone = %s,
                dentist_status = %s
            WHERE dentist_code = %s
            """,
            (name, specialty, phone, status, dentist_code),
        )
        if cursor.rowcount == 0:
            return jsonify({"success": False, "message": "Dentist not found."}), 404
        conn.commit()
        return jsonify({"success": True, "message": "Dentist updated."}), 200
    except Exception as e:
        if conn:
            conn.rollback()
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()