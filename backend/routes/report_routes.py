from datetime import datetime
from flask import Blueprint, jsonify
from backend.database import get_db_connection

report_bp = Blueprint("report_bp", __name__)


def _get_table_columns(cursor, table_name):
    cursor.execute(f"SHOW COLUMNS FROM `{table_name}`")
    rows = cursor.fetchall()
    cols = []
    for r in rows:
        if isinstance(r, dict):
            col = r.get("Field") or r.get("field")
        else:
            col = r[0]
        if col:
            cols.append(str(col))
    return cols


def _pick_col(cols, candidates):
    lower_map = {c.lower(): c for c in cols}
    for cand in candidates:
        if cand.lower() in lower_map:
            return lower_map[cand.lower()]
    return None


def _row_val(row, *keys, default=None):
    if not isinstance(row, dict):
        return default
    lower_row = {str(k).lower(): v for k, v in row.items()}
    for k in keys:
        lk = str(k).lower()
        if lk in lower_row and lower_row[lk] is not None:
            return lower_row[lk]
    return default


def _safe_fetch_all(cursor, query, params=None):
    try:
        cursor.execute(query, params or ())
        return cursor.fetchall() or []
    except Exception:
        return []


@report_bp.route("/api/reports/summary", methods=["GET"])
def get_reports_summary():
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        # 1. Patients summary
        patient_cols = _get_table_columns(cursor, "patients")
        sex_col = _pick_col(patient_cols, ["sex", "gender"])
        status_col = _pick_col(patient_cols, ["patient_status", "status"])
        patient_rows = _safe_fetch_all(cursor, "SELECT * FROM patients")

        total_patients = len(patient_rows)
        active_patients = 0
        male_patients = 0
        female_patients = 0

        for p in patient_rows:
            st = str(_row_val(p, status_col, "patient_status", "status", default="Active") or "").strip().lower()
            if st != "inactive":
                active_patients += 1
            sx = str(_row_val(p, sex_col, "sex", "gender", default="") or "").strip().lower()
            if sx == "male":
                male_patients += 1
            elif sx == "female":
                female_patients += 1

        # 2. Appointments summary
        appt_rows = _safe_fetch_all(cursor, "SELECT * FROM appointments")
        total_appointments = len(appt_rows)
        appt_status_counts = {
            "Confirmed": 0,
            "Pending": 0,
            "Completed": 0,
            "Cancelled": 0,
        }
        for a in appt_rows:
            raw_st = str(_row_val(a, "status", "appointment_status", default="Confirmed") or "").strip().lower()
            if "cancel" in raw_st:
                appt_status_counts["Cancelled"] += 1
            elif "pend" in raw_st:
                appt_status_counts["Pending"] += 1
            elif "complet" in raw_st or "done" in raw_st:
                appt_status_counts["Completed"] += 1
            else:
                appt_status_counts["Confirmed"] += 1

        # 3. Financial summary from invoices
        inv_rows = _safe_fetch_all(cursor, "SELECT * FROM invoices")
        total_invoiced = 0.0
        payments_received = 0.0

        for inv in inv_rows:
            tot = float(
                _row_val(inv, "total_amount", "amount", "total", "bill_amount", "subtotal", "fee", default=0) or 0
            )
            paid = float(_row_val(inv, "paid_amount", "paid", default=0) or 0)
            total_invoiced += max(0.0, tot)
            payments_received += max(0.0, paid)

        outstanding_balance = max(0.0, total_invoiced - payments_received)
        collection_rate = round((payments_received / total_invoiced) * 100, 1) if total_invoiced > 0 else 0.0

        return jsonify({
            "success": True,
            "generatedAt": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "kpis": {
                "registeredPatients": total_patients,
                "appointments": total_appointments,
                "revenueRecorded": round(payments_received, 2),
                "outstanding": round(outstanding_balance, 2),
            },
            "appointmentStatus": appt_status_counts,
            "financialSummary": {
                "totalInvoiced": round(total_invoiced, 2),
                "paymentsReceived": round(payments_received, 2),
                "outstandingBalance": round(outstanding_balance, 2),
                "collectionRate": collection_rate,
            },
            "patientOverview": {
                "activePatients": active_patients,
                "femalePatients": female_patients,
                "malePatients": male_patients,
            },
        }), 200
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()


@report_bp.route("/api/reports/export-data", methods=["GET"])
def export_reports_data():
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        tables = [
            "patients",
            "appointments",
            "treatments",
            "prescriptions",
            "invoices",
            "dentists",
        ]
        result = {}
        for t in tables:
            result[t] = _safe_fetch_all(cursor, f"SELECT * FROM `{t}`")

        return jsonify({"success": True, "data": result}), 200
    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()