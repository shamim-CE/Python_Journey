from datetime import datetime
from flask import Blueprint, jsonify, request
from backend.database import get_db_connection

billing_bp = Blueprint("billing_bp", __name__)


def _row_val(row, *keys, default=None):
    """Dictionary বা tuple/list রো থেকে প্রথম পাওয়া মান রিটার্ন করে।"""
    if isinstance(row, dict):
        for k in keys:
            if k in row and row[k] is not None:
                return row[k]
        return default
    if isinstance(row, (tuple, list)):
        idx = keys[0] if keys and isinstance(keys[0], int) else 0
        return row[idx] if len(row) > idx else default
    return default


def _get_table_columns(cursor, table_name):
    """টেবিলে বাস্তবে কোন কোন কলাম আছে তার সেট রিটার্ন করে।"""
    cursor.execute(f"SHOW COLUMNS FROM {table_name}")
    cols = cursor.fetchall()
    result = set()
    for c in cols:
        name = _row_val(c, "Field", "field", 0)
        if name:
            result.add(str(name))
    return result


def _pick_col(available_cols, candidates):
    """সম্ভাব্য কলাম নামের তালিকা থেকে টেবিলে থাকা প্রথম কলামটি বেছে নেয়।"""
    for col in candidates:
        if col in available_cols:
            return col
    return None


def _resolve_patient_id(cursor, ref):
    if ref is None:
        return None
    s = str(ref).strip()
    if not s:
        return None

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


def _next_invoice_code(cursor):
    cursor.execute(
        "SELECT invoice_code FROM invoices WHERE invoice_code LIKE 'INV-%' ORDER BY 1 DESC LIMIT 1"
    )
    row = cursor.fetchone()
    if not row:
        return "INV-01"
    last = str(_row_val(row, "invoice_code", 0) or "")
    try:
        num = int(last.split("-")[-1]) + 1
    except ValueError:
        num = 1
    return f"INV-{num:02d}"
# ... আপনার আগের _row_val, _get_table_columns, _pick_col হেল্পারগুলো এখানে থাকবে ...


def _generate_unique_invoice_code(cursor, cols, prefix="INV"):
    code_col = _pick_col(cols, ["invoice_code", "code"])
    if not code_col:
        return None

    cursor.execute(
        f"SELECT {code_col} FROM invoices WHERE {code_col} LIKE %s",
        (f"{prefix}-%",),
    )
    rows = cursor.fetchall()
    max_num = 0
    for r in rows:
        val = str(_row_val(r, code_col, 0) or "").strip()
        if "-" in val:
            tail = val.split("-")[-1]
            if tail.isdigit():
                max_num = max(max_num, int(tail))

    candidate_num = max_num + 1
    while True:
        candidate = f"{prefix}-{candidate_num:02d}"
        cursor.execute(f"SELECT 1 FROM invoices WHERE {code_col} = %s LIMIT 1", (candidate,))
        if not cursor.fetchone():
            return candidate
        candidate_num += 1

def _generate_unique_invoice_code(cursor, cols, prefix="INV"):
    code_col = _pick_col(cols, ["invoice_code", "code"])
    if not code_col:
        return None

    cursor.execute(
        f"SELECT {code_col} FROM invoices WHERE {code_col} LIKE %s",
        (f"{prefix}-%",),
    )
    rows = cursor.fetchall()
    max_num = 0
    for r in rows:
        val = str(_row_val(r, code_col, 0) or "").strip()
        if "-" in val:
            tail = val.split("-")[-1]
            if tail.isdigit():
                max_num = max(max_num, int(tail))

    candidate_num = max_num + 1
    while True:
        candidate = f"{prefix}-{candidate_num:02d}"
        cursor.execute(f"SELECT 1 FROM invoices WHERE {code_col} = %s LIMIT 1", (candidate,))
        if not cursor.fetchone():
            return candidate
        candidate_num += 1

@billing_bp.route("/api/invoices", methods=["GET"])
def get_invoices():
    """রোগীর তথ্যসহ সব ইনভয়েস / বিলিং রেকর্ড রিটার্ন করে।"""
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        p_cols = _get_table_columns(cursor, "patients")
        p_pk = _pick_col(p_cols, ["patient_id", "id"]) or "patient_id"
        p_code_col = _pick_col(p_cols, ["patient_code", "code"])
        p_name_col = _pick_col(p_cols, ["patient_name", "name", "full_name"])

        select_parts = ["i.*"]
        if p_code_col:
            select_parts.append(f"p.`{p_code_col}` AS patient_code")
        if p_name_col:
            select_parts.append(f"p.`{p_name_col}` AS patient_name")

        cursor.execute(f"""
            SELECT {", ".join(select_parts)}
            FROM invoices i
            LEFT JOIN patients p ON i.patient_id = p.`{p_pk}`
            ORDER BY 1 DESC
        """)
        rows = cursor.fetchall()
        data = []

        for idx, r in enumerate(rows, start=1):
            code = str(
                _row_val(r, "invoice_code", "code", default=f"INV-{idx:02d}")
                or f"INV-{idx:02d}"
            )
            dt_val = _row_val(r, "invoice_date", "created_at", "date")
            date_str = (
                dt_val.strftime("%Y-%m-%d")
                if hasattr(dt_val, "strftime")
                else (str(dt_val)[:10] if dt_val else datetime.now().strftime("%Y-%m-%d"))
            )

            total_amt = float(
                _row_val(
                    r,
                    "total_amount",
                    "amount",
                    "total",
                    "bill_amount",
                    "grand_total",
                    "subtotal",
                    "fee",
                    default=0,
                )
                or 0
            )
            paid_amt = float(
                _row_val(
                    r,
                    "paid_amount",
                    "paid",
                    "amount_paid",
                    "received_amount",
                    "advance_amount",
                    "advance",
                    default=0,
                )
                or 0
            )
            due_amt = max(0.0, total_amt - paid_amt)

            raw_status = _row_val(r, "payment_status", "status", "invoice_status", default="")
            status = str(raw_status or "").strip()
            if not status:
                if total_amt > 0 and due_amt <= 0:
                    status = "Paid"
                elif paid_amt > 0:
                    status = "Partial"
                else:
                    status = "Unpaid"

            p_code_val = _row_val(r, "patient_code", default="") or ""
            p_name_val = _row_val(r, "patient_name", default="") or ""
            raw_pid = _row_val(r, "patient_id", default="") or ""

            data.append({
                "id": code,
                "dbId": _row_val(r, "invoice_id", "id", default=idx),
                "patientId": p_code_val or str(raw_pid),
                "patientCode": p_code_val,
                "patientName": p_name_val or (f"{p_code_val} (ID: {raw_pid})" if p_code_val else str(raw_pid)),
                "description": str(_row_val(r, "description", "service_name", "notes", default="") or ""),
                "totalAmount": total_amt,
                "amount": total_amt,
                "paidAmount": paid_amt,
                "paid": paid_amt,
                "dueAmount": due_amt,
                "balance": due_amt,
                "paymentMethod": str(_row_val(r, "payment_method", "method", default="Cash") or "Cash"),
                "status": status,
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

@billing_bp.route("/api/invoices", methods=["POST"])
def create_invoice():
    """নতুন ইনভয়েস / পেমেন্ট রেকর্ড টেবিলের আসল কলাম অনুযায়ী ডেটাবেসে সংরক্ষণ করে।"""
    payload = request.get_json(silent=True) or {}

    patient_ref = (
        payload.get("patientId")
        or payload.get("patient_id")
        or payload.get("patientCode")
        or payload.get("patient_code")
        or payload.get("patient")
    )
    description = str(
        payload.get("description") or payload.get("service") or payload.get("notes") or "Dental Service"
    ).strip()
    payment_method = str(
        payload.get("paymentMethod") or payload.get("payment_method") or payload.get("method") or "Cash"
    ).strip()
    date_str = str(
        payload.get("date") or payload.get("invoice_date") or datetime.now().strftime("%Y-%m-%d")
    ).strip()

    # আইটেম লিস্ট থাকলে সেখান থেকেও অ্যামাউন্ট হিসাব করার ফলব্যাক
    items = payload.get("items") if isinstance(payload.get("items"), list) else []
    items_total = 0.0
    for it in items:
        if isinstance(it, dict):
            qty = float(it.get("qty") or it.get("quantity") or 1)
            price = float(it.get("price") or it.get("rate") or it.get("amount") or it.get("fee") or 0)
            items_total += max(0.0, qty * price)

    raw_total = (
        payload.get("totalAmount")
        if payload.get("totalAmount") is not None
        else payload.get("total_amount")
        if payload.get("total_amount") is not None
        else payload.get("amount")
        if payload.get("amount") is not None
        else payload.get("total")
        if payload.get("total") is not None
        else payload.get("billAmount")
        if payload.get("billAmount") is not None
        else items_total
    )

    raw_paid = (
        payload.get("paidAmount")
        if payload.get("paidAmount") is not None
        else payload.get("paid_amount")
        if payload.get("paid_amount") is not None
        else payload.get("paid")
        if payload.get("paid") is not None
        else payload.get("amountPaid")
        if payload.get("amountPaid") is not None
        else 0
    )

    try:
        total_amount = float(raw_total or 0)
    except (ValueError, TypeError):
        total_amount = 0.0

    try:
        paid_amount = float(raw_paid or 0)
    except (ValueError, TypeError):
        paid_amount = 0.0

    if not patient_ref or total_amount <= 0:
        return jsonify({
            "success": False,
            "message": "Patient and valid total amount (> 0) are required."
        }), 400

    due_amount = max(0.0, total_amount - paid_amount)
    status = str(payload.get("status") or payload.get("payment_status") or "").strip()
    if not status:
        if paid_amount >= total_amount:
            status = "Paid"
        elif paid_amount > 0:
            status = "Partial"
        else:
            status = "Unpaid"

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        patient_id = _resolve_patient_id(cursor, patient_ref)
        if not patient_id:
            return jsonify({"success": False, "message": "Selected patient was not found in database."}), 404

        cols = _get_table_columns(cursor, "invoices")
        code_col = _pick_col(cols, ["invoice_code", "code"])
        code = _generate_unique_invoice_code(cursor, cols, "INV") or _next_invoice_code(cursor)

        insert_pairs = []
        if code_col and code:
            insert_pairs.append((code_col, code))
        if "patient_id" in cols:
            insert_pairs.append(("patient_id", patient_id))

        desc_col = _pick_col(cols, ["description", "service_name", "notes"])
        if desc_col:
            insert_pairs.append((desc_col, description))

        total_col = _pick_col(
            cols,
            ["total_amount", "amount", "total", "bill_amount", "grand_total", "subtotal", "fee"]
        )
        if total_col:
            insert_pairs.append((total_col, total_amount))

        paid_col = _pick_col(cols, ["paid_amount", "paid", "amount_paid"])
        if paid_col:
            insert_pairs.append((paid_col, paid_amount))

        due_col = _pick_col(cols, ["due_amount", "due", "balance", "balance_due"])
        if due_col:
            insert_pairs.append((due_col, due_amount))

        method_col = _pick_col(cols, ["payment_method", "method"])
        if method_col:
            insert_pairs.append((method_col, payment_method))

        status_col = _pick_col(cols, ["payment_status", "status"])
        if status_col:
            insert_pairs.append((status_col, status))

        date_col = _pick_col(cols, ["invoice_date", "date", "created_at"])
        if date_col:
            insert_pairs.append((date_col, date_str))

        if not insert_pairs:
            return jsonify({"success": False, "message": "No compatible columns found in invoices table."}), 500

        col_names = ", ".join(c for c, _ in insert_pairs)
        placeholders = ", ".join(["%s"] * len(insert_pairs))
        values = [v for _, v in insert_pairs]

        try:
            cursor.execute(f"INSERT INTO invoices ({col_names}) VALUES ({placeholders})", values)
            conn.commit()
        except Exception as db_err:
            if getattr(db_err, "errno", None) == 1062 and code_col:
                conn.rollback()
                code = _generate_unique_invoice_code(cursor, cols, "INV") or _next_invoice_code(cursor)
                insert_pairs = [(c, code if c == code_col else v) for c, v in insert_pairs]
                values = [v for _, v in insert_pairs]
                cursor.execute(f"INSERT INTO invoices ({col_names}) VALUES ({placeholders})", values)
                conn.commit()
            else:
                raise

        return jsonify({
            "success": True,
            "id": code,
            "data": {
                "id": code,
                "patientId": str(patient_ref),
                "totalAmount": total_amount,
                "paidAmount": paid_amount,
                "dueAmount": due_amount,
                "status": status,
                "date": date_str,
            },
            "message": "Invoice saved in database."
        }), 201
    except Exception as e:
        if conn:
            conn.rollback()
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()
@billing_bp.route("/api/invoices/<invoice_code>/pay", methods=["PUT"])
def record_invoice_payment(invoice_code):
    """বিদ্যমান ইনভয়েসে নতুন পেমেন্ট যোগ করে টেবিলের আসল কলাম অনুযায়ী আপডেট করে।"""
    payload = request.get_json(silent=True) or {}
    try:
        add_payment = float(payload.get("amount") or payload.get("paidAmount") or 0)
    except (ValueError, TypeError):
        add_payment = 0.0

    if add_payment <= 0:
        return jsonify({"success": False, "message": "Payment amount must be greater than zero."}), 400

    payment_method = str(payload.get("paymentMethod") or payload.get("payment_method") or "Cash").strip()

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cols = _get_table_columns(cursor, "invoices")
        code_col = _pick_col(cols, ["invoice_code", "code"]) or "invoice_code"
        cursor.execute(f"SELECT * FROM invoices WHERE {code_col} = %s", (invoice_code,))
        inv = cursor.fetchone()
        if not inv:
            return jsonify({"success": False, "message": "Invoice not found."}), 404

        total_amt = float(
            _row_val(inv, "total_amount", "amount", "total", "bill_amount", "subtotal", "fee", default=0) or 0
        )
        current_paid = float(_row_val(inv, "paid_amount", "paid", default=0) or 0)
        new_paid = min(total_amt, current_paid + add_payment)
        new_due = max(0.0, total_amt - new_paid)
        new_status = "Paid" if new_paid >= total_amt else ("Partial" if new_paid > 0 else "Unpaid")

        set_pairs = []
        paid_col = _pick_col(cols, ["paid_amount", "paid"])
        if paid_col:
            set_pairs.append((paid_col, new_paid))

        due_col = _pick_col(cols, ["due_amount", "due", "balance_due"])
        if due_col:
            set_pairs.append((due_col, new_due))

        method_col = _pick_col(cols, ["payment_method", "method"])
        if method_col:
            set_pairs.append((method_col, payment_method))

        status_col = _pick_col(cols, ["payment_status", "status"])
        if status_col:
            set_pairs.append((status_col, new_status))

        if not set_pairs:
            return jsonify({"success": False, "message": "No updatable payment columns found."}), 500

        set_clause = ", ".join(f"{c} = %s" for c, _ in set_pairs)
        values = [v for _, v in set_pairs] + [invoice_code]

        cursor.execute(f"UPDATE invoices SET {set_clause} WHERE {code_col} = %s", values)
        conn.commit()
        return jsonify({
            "success": True,
            "message": "Payment recorded.",
            "paidAmount": new_paid,
            "dueAmount": new_due,
            "status": new_status,
        }), 200
    except Exception as e:
        if conn:
            conn.rollback()
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()
@billing_bp.route("/api/invoices/<invoice_code>", methods=["PUT"])
def update_invoice(invoice_code):
    """বিদ্যমান ইনভয়েসের তথ্য এডিট করে ডেটাবেস আপডেট করে।"""
    payload = request.get_json(silent=True) or {}
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cols = _get_table_columns(cursor, "invoices")
        code_col = _pick_col(cols, ["invoice_code", "code"]) or "invoice_code"
        cursor.execute(f"SELECT * FROM invoices WHERE {code_col} = %s", (invoice_code,))
        existing = cursor.fetchone()
        if not existing:
            return jsonify({"success": False, "message": "Invoice not found."}), 404

        current_total = float(
            _row_val(existing, "total_amount", "amount", "total", "bill_amount", "subtotal", "fee", default=0) or 0
        )
        current_paid = float(_row_val(existing, "paid_amount", "paid", default=0) or 0)
        current_desc = str(_row_val(existing, "description", "service_name", "notes", default="") or "")
        current_method = str(_row_val(existing, "payment_method", "method", default="Cash") or "Cash")

        description = str(
            payload.get("description") if payload.get("description") is not None
            else (payload.get("service") if payload.get("service") is not None else current_desc)
        ).strip()

        try:
            total_amount = float(
                payload.get("totalAmount") if payload.get("totalAmount") is not None
                else (payload.get("amount") if payload.get("amount") is not None else current_total)
            )
        except (ValueError, TypeError):
            total_amount = current_total

        try:
            paid_amount = float(
                payload.get("paidAmount") if payload.get("paidAmount") is not None
                else (payload.get("paid") if payload.get("paid") is not None else current_paid)
            )
        except (ValueError, TypeError):
            paid_amount = current_paid

        if total_amount < 0 or paid_amount < 0:
            return jsonify({"success": False, "message": "Amounts cannot be negative."}), 400

        payment_method = str(
            payload.get("paymentMethod") or payload.get("payment_method") or payload.get("method") or current_method
        ).strip()
        due_amount = max(0.0, total_amount - paid_amount)

        status = str(payload.get("status") or payload.get("payment_status") or "").strip()
        if not status:
            if paid_amount >= total_amount and total_amount > 0:
                status = "Paid"
            elif paid_amount > 0:
                status = "Partial"
            else:
                status = "Unpaid"

        set_pairs = []
        desc_col = _pick_col(cols, ["description", "service_name", "notes"])
        if desc_col:
            set_pairs.append((desc_col, description))

        total_col = _pick_col(cols, ["total_amount", "amount", "total", "bill_amount", "subtotal", "fee"])
        if total_col:
            set_pairs.append((total_col, total_amount))

        paid_col = _pick_col(cols, ["paid_amount", "paid"])
        if paid_col:
            set_pairs.append((paid_col, paid_amount))

        due_col = _pick_col(cols, ["due_amount", "due", "balance_due"])
        if due_col:
            set_pairs.append((due_col, due_amount))

        method_col = _pick_col(cols, ["payment_method", "method"])
        if method_col:
            set_pairs.append((method_col, payment_method))

        status_col = _pick_col(cols, ["payment_status", "status"])
        if status_col:
            set_pairs.append((status_col, status))

        if "date" in payload and payload["date"]:
            date_col = _pick_col(cols, ["invoice_date", "date"])
            if date_col:
                set_pairs.append((date_col, str(payload["date"]).strip()))

        if not set_pairs:
            return jsonify({"success": False, "message": "No updatable columns found."}), 500

        set_clause = ", ".join(f"{c} = %s" for c, _ in set_pairs)
        values = [v for _, v in set_pairs] + [invoice_code]

        cursor.execute(f"UPDATE invoices SET {set_clause} WHERE {code_col} = %s", values)
        conn.commit()
        return jsonify({"success": True, "message": "Invoice updated in database."}), 200
    except Exception as e:
        if conn:
            conn.rollback()
        return jsonify({"success": False, "message": str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()