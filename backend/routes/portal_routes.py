try:
    from portal_ui.patient_utils import generate_next_patient_code
except ImportError:
    from patient_utils import generate_next_patient_code

from datetime import date
import os
import secrets
from flask import Blueprint, jsonify, request, send_from_directory
from mysql.connector import IntegrityError
from werkzeug.security import check_password_hash
from database import get_db_connection

portal_bp = Blueprint("portal_bp", __name__)

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PORTAL_DIST_DIR = os.path.join(BASE_DIR, "portal_ui", "dist")


def _next_regd_no(cursor):
    cursor.execute("SELECT regd_no FROM patients ORDER BY patient_id DESC LIMIT 1")
    row = cursor.fetchone()
    if not row or not row.get("regd_no"):
        return "10001"
    raw = str(row["regd_no"]).strip()
    digits = "".join(ch for ch in raw if ch.isdigit())
    try:
        nxt = int(digits) + 1
    except ValueError:
        nxt = 10001
    return f"{nxt:05d}"[:5]


def _normalize_sex(val):
    if not val:
        return "Other"
    v = str(val).strip().lower()
    mapping = {
        "male": "Male",
        "m": "Male",
        "female": "Female",
        "f": "Female",
        "other": "Other",
        "prefer not to say": "Prefer not to say",
    }
    return mapping.get(v, "Other")


@portal_bp.route("/portal", defaults={"subpath": ""})
@portal_bp.route("/portal/<path:subpath>")
def serve_portal(subpath):
    if not os.path.exists(PORTAL_DIST_DIR):
        return jsonify({"error": "Portal build not found. Run `npm run build` first."}), 404

    full_path = os.path.join(PORTAL_DIST_DIR, subpath)
    if subpath and os.path.isfile(full_path):
        return send_from_directory(PORTAL_DIST_DIR, subpath)

    index_file = os.path.join(PORTAL_DIST_DIR, "index.html")
    if os.path.isfile(index_file):
        return send_from_directory(PORTAL_DIST_DIR, "index.html")

    return jsonify({"error": "index.html not found in portal_ui/dist"}), 404


# ১. Patient Registration (সঠিক MySQL কলাম অনুযায়ী)
@portal_bp.route("/api/portal/register", methods=["POST"])
def register_patient():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or data.get("full_name") or data.get("patient_name") or "").strip()
    phone = (data.get("phone") or data.get("mobile_phone") or "").strip()
    email = (data.get("email") or "").strip()
    sex = _normalize_sex(data.get("gender") or data.get("sex"))
    age_raw = data.get("age") or data.get("age_at_registration")

    try:
        age = int(age_raw) if age_raw not in (None, "") else None
    except (ValueError, TypeError):
        age = None

    if not name or not phone:
        return jsonify({"error": "Name and phone number are required."}), 400

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT patient_id, patient_code, regd_no, patient_name, mobile_phone, email
            FROM patients
            WHERE mobile_phone = %s
            LIMIT 1
            """,
            (phone,),
        )
        existing = cursor.fetchone()
        if existing:
            return jsonify({
                "success": True,
                "message": "Patient already registered with this phone number.",
                "patient": {
                    "id": existing["patient_id"],
                    "patient_id": existing["patient_id"],
                    "patient_code": existing["patient_code"],
                    "regd_no": existing["regd_no"],
                    "name": existing["patient_name"],
                    "phone": existing["mobile_phone"],
                    "email": existing["email"],
                },
                "token": f"patient-{existing['patient_id']}-{secrets.token_hex(8)}",
            }), 200

        reg_date = date.today().strftime("%Y-%m-%d")
        inserted = False
        patient_code = None
        regd_no = None

        for _ in range(5):
            patient_code = generate_next_patient_code(cursor)
            regd_no = _next_regd_no(cursor)
            try:
                cursor.execute(
                    """
                    INSERT INTO patients (
                        patient_code, regd_no, patient_name, sex,
                        age_at_registration, mobile_phone, email, registration_date
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (patient_code, regd_no, name, sex, age, phone, email or None, reg_date),
                )
                conn.commit()
                inserted = True
                break
            except IntegrityError:
                conn.rollback()
                continue

        if not inserted:
            return jsonify({
                "success": False,
                "error": "Could not generate a unique patient code or registration number. Please try again.",
            }), 409

        patient_id = cursor.lastrowid

        return jsonify({
            "success": True,
            "message": "Patient registration successful!",
            "patient": {
                "id": patient_id,
                "patient_id": patient_id,
                "patient_code": patient_code,
                "regd_no": regd_no,
                "name": name,
                "phone": phone,
                "email": email,
            },
            "token": f"patient-{patient_id}-{secrets.token_hex(8)}",
        }), 201
    except Exception as e:
        if conn:
            conn.rollback()
        return jsonify({"success": False, "error": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


# ২. Patient Login (ফোন নম্বর দিয়ে যাচাই)
@portal_bp.route("/api/portal/login", methods=["POST"])
def login_patient():
    data = request.get_json(silent=True) or {}
    phone = (data.get("phone") or data.get("mobile_phone") or data.get("username") or "").strip()

    if not phone:
        return jsonify({"error": "Phone number is required."}), 400

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT patient_id, patient_code, regd_no, patient_name, mobile_phone, email
            FROM patients
            WHERE mobile_phone = %s
            LIMIT 1
            """,
            (phone,),
        )
        patient = cursor.fetchone()
        if not patient:
            return jsonify({"error": "No patient found with this phone number. Please register first."}), 404

        return jsonify({
            "success": True,
            "message": "Login successful!",
            "patient": {
                "id": patient["patient_id"],
                "patient_id": patient["patient_id"],
                "patient_code": patient["patient_code"],
                "regd_no": patient["regd_no"],
                "name": patient["patient_name"],
                "phone": patient["mobile_phone"],
                "email": patient["email"],
            },
            "token": f"patient-{patient['patient_id']}-{secrets.token_hex(8)}",
        }), 200
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


# ৩. Admin Login (ডাটাবেসের users টেবিল + ডিফল্ট অ্যাডমিন সাপোর্টসহ)
@portal_bp.route("/api/portal/admin/login", methods=["POST"])
def portal_admin_login():
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or data.get("email") or "").strip()
    password = (data.get("password") or "").strip()

    if not username or not password:
        return jsonify({"error": "Username/email and password are required."}), 400

    if username in ("admin", "admin@smilenshine.com") and password == "admin123":
        return jsonify({
            "success": True,
            "message": "Admin login successful",
            "user": {"username": username, "role": "Admin"},
            "token": f"admin-{secrets.token_hex(12)}",
            "redirect_url": "/",
        }), 200

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute("SHOW TABLES LIKE 'users'")
        if cursor.fetchone():
            cursor.execute(
                """
                SELECT * FROM users
                WHERE username = %s OR email = %s
                LIMIT 1
                """,
                (username, username),
            )
            user = cursor.fetchone()
            if user:
                stored_pw = user.get("password_hash") or user.get("password") or ""
                is_valid = False
                if stored_pw.startswith(("pbkdf2:", "scrypt:", "argon2:")):
                    is_valid = check_password_hash(stored_pw, password)
                else:
                    is_valid = (stored_pw == password)

                if is_valid:
                    return jsonify({
                        "success": True,
                        "message": "Admin login successful",
                        "user": {
                            "id": user.get("user_id") or user.get("id"),
                            "username": user.get("username") or username,
                            "role": user.get("role") or "Admin",
                        },
                        "token": f"admin-{secrets.token_hex(12)}",
                        "redirect_url": "/",
                    }), 200
    except Exception:
        pass
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    return jsonify({"error": "Invalid admin credentials"}), 401


# ৪. Send Message / Public Contact
@portal_bp.route("/api/public/contact", methods=["POST"])
@portal_bp.route("/api/portal/contact", methods=["POST"])
@portal_bp.route("/api/contact", methods=["POST"])
@portal_bp.route("/api/messages", methods=["POST"])
def submit_public_message():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip()
    phone = (data.get("phone") or data.get("mobile_phone") or "").strip()
    subject = (data.get("subject") or "Website Inquiry").strip()
    message = (data.get("message") or data.get("text") or "").strip()

    if not name or not message:
        return jsonify({"success": False, "error": "Name and message are required."}), 400

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS contact_messages (
                id INT AUTO_INCREMENT PRIMARY KEY,
                sender_name VARCHAR(150) NOT NULL,
                email VARCHAR(150),
                phone VARCHAR(50),
                subject VARCHAR(200),
                message TEXT NOT NULL,
                is_read TINYINT(1) DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        cursor.execute(
            """
            INSERT INTO contact_messages (sender_name, email, phone, subject, message)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (name, email or None, phone or None, subject, message),
        )
        conn.commit()
        return jsonify({
            "success": True,
            "message": "Thank you! Your message has been sent to the clinic.",
        }), 201
    except Exception as e:
        if conn:
            conn.rollback()
        return jsonify({"success": False, "error": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@portal_bp.route("/api/admin/messages", methods=["GET"])
@portal_bp.route("/api/messages", methods=["GET"])
def get_admin_messages():
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            """
            CREATE TABLE IF NOT EXISTS contact_messages (
                id INT AUTO_INCREMENT PRIMARY KEY,
                sender_name VARCHAR(150) NOT NULL,
                email VARCHAR(150),
                phone VARCHAR(50),
                subject VARCHAR(200),
                message TEXT NOT NULL,
                is_read TINYINT(1) DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        cursor.execute("SELECT * FROM contact_messages ORDER BY created_at DESC, id DESC")
        messages = cursor.fetchall() or []
        for m in messages:
            if m.get("created_at") is not None:
                m["created_at"] = str(m["created_at"])
        return jsonify({"success": True, "messages": messages}), 200
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()