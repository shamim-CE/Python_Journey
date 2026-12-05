from flask import Blueprint, jsonify
from backend.database import get_db_connection
db_routes = Blueprint('db_routes', __name__)


# Check database connection
@db_routes.route('/api/health', methods=['GET'])
def health():

    try:
        db = get_db_connection()

        if db.is_connected():

            db.close()

            return jsonify({
                "status": "success",
                "message": "Database connected successfully!"
            })

    except Exception as e:

        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500


# Get all tables
@db_routes.route('/api/tables', methods=['GET'])
def get_tables():

    db = get_db_connection()
    cursor = db.cursor()

    cursor.execute("SHOW FULL TABLES")

    tables = cursor.fetchall()

    cursor.close()
    db.close()

    result = []

    for table in tables:
        result.append({
            "table_name": table[0],
            "type": table[1]
        })

    return jsonify(result)


# Get table data
@db_routes.route('/api/tables/<table_name>', methods=['GET'])
def get_table_data(table_name):

    db = get_db_connection()
    cursor = db.cursor(dictionary=True)

    cursor.execute("SHOW FULL TABLES")

    allowed_tables = [row[0] for row in cursor.fetchall()]

    if table_name not in allowed_tables:

        cursor.close()
        db.close()

        return jsonify({
            "error": "Table not found"
        }), 404

    cursor.execute(f"SELECT * FROM `{table_name}` LIMIT 100")

    data = cursor.fetchall()

    cursor.close()
    db.close()

    return jsonify(data)