from flask import Blueprint, jsonify
from backend.database import get_db_connection

dashboard_bp = Blueprint("dashboard_bp", __name__)


def _scalar(cursor, query, params=(), default=0):
    cursor.execute(query, params)
    row = cursor.fetchone()
    if not row:
        return default
    val = row[0] if isinstance(row, (tuple, list)) else next(iter(row.values()), default)
    return val if val is not None else default


@dashboard_bp.route("/api/dashboard-stats", methods=["GET"])
def get_dashboard_stats():
    """ড্যাশবোর্ডের মূল সংখ্যা ও আয়ের সারসংক্ষেপ রিটার্ন করে।"""
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        total_patients = _scalar(cursor, "SELECT COUNT(*) FROM patients", default=0)
        total_dentists = _scalar(cursor, "SELECT COUNT(*) FROM dentists", default=0)
        total_appointments = _scalar(cursor, "SELECT COUNT(*) FROM appointments", default=0)
        pending_appointments = _scalar(
            cursor,
            "SELECT COUNT(*) FROM appointments WHERE LOWER(appointment_status) IN ('pending', 'scheduled', 'confirmed')",
            default=0,
        )
        total_treatments = _scalar(cursor, "SELECT COUNT(*) FROM treatments", default=0)
        total_prescriptions = _scalar(cursor, "SELECT COUNT(*) FROM prescriptions", default=0)

        try:
            total_billed = float(_scalar(cursor, "SELECT COALESCE(SUM(total_amount), 0) FROM invoices", default=0) or 0)
            total_paid = float(_scalar(cursor, "SELECT COALESCE(SUM(paid_amount), 0) FROM invoices", default=0) or 0)
        except Exception:
            total_billed = 0.0
            total_paid = 0.0

        total_due = max(0.0, total_billed - total_paid)

        return jsonify({
            "success": True,
            "data": {
                "totalPatients": int(total_patients),
                "totalDentists": int(total_dentists),
                "totalAppointments": int(total_appointments),
                "pendingAppointments": int(pending_appointments),
                "totalTreatments": int(total_treatments),
                "totalPrescriptions": int(total_prescriptions),
                "totalBilled": total_billed,
                "totalPaid": total_paid,
                "totalDue": total_due,
            },
        }), 200
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@dashboard_bp.route("/api/<resource>/<code>", methods=["DELETE"])
def delete_record(resource, code):
    """নির্দিষ্ট রিসোর্স (patients, dentists, appointments, treatments, prescriptions, invoices) থেকে রেকর্ড ডিলিট করে।"""
    resource_map = {
        "patients": ("patients", "patient_code"),
        "dentists": ("dentists", "dentist_code"),
        "appointments": ("appointments", "appointment_code"),
        "treatments": ("treatments", "treatment_code"),
        "prescriptions": ("prescriptions", "prescription_code"),
        "invoices": ("invoices", "invoice_code"),
    }

    if resource not in resource_map:
        return jsonify({"success": False, "message": "Unsupported resource type."}), 400

    table_name, code_col = resource_map[resource]
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(f"DELETE FROM {table_name} WHERE {code_col} = %s", (code,))
        if cursor.rowcount == 0:
            conn.rollback()
            return jsonify({"success": False, "message": "Record not found in database."}), 404
        conn.commit()
        return jsonify({"success": True, "message": "Record deleted from database."}), 200
    except Exception as e:
        if conn:
            conn.rollback()
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()