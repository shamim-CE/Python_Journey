from flask import Flask, jsonify, request
from flask_cors import CORS

from routes.database_routes import db_routes
from routes.patient_routes import patient_routes
from backend.routes.dentist_routes import dentist_bp
from backend.routes.appointment_routes import appointment_bp
from backend.routes.treatment_routes import treatment_bp
from backend.routes.billing_routes import billing_bp
from backend.routes.dashboard_routes import dashboard_bp
from backend.routes.report_routes import report_bp
from routes.portal_routes import portal_bp

app = Flask(__name__)

CORS(app)

app.register_blueprint(dentist_bp)
app.register_blueprint(db_routes)
app.register_blueprint(patient_routes)
app.register_blueprint(appointment_bp)
app.register_blueprint(treatment_bp)
app.register_blueprint(billing_bp)
app.register_blueprint(dashboard_bp)
app.register_blueprint(report_bp)
app.register_blueprint(portal_bp)


@app.route("/")
def home():
    return {
        "project": "SMILE n' SHINE",
        "message": "Dental Clinic Backend Running",
    }


@app.route("/api/portal/availability", methods=["GET"])
def portal_appointments_availability():
    dentist_id = request.args.get("dentistId", type=int)
    date_str = request.args.get("date", "")
    duration = request.args.get("duration", 45, type=int)

    slots = [
        {"time": "19:00", "endTime": "19:30", "available": True},
        {"time": "19:30", "endTime": "20:00", "available": True},
        {"time": "20:00", "endTime": "20:30", "available": True},
        {"time": "20:30", "endTime": "21:00", "available": True},
        {"time": "21:00", "endTime": "21:30", "available": True},
        {"time": "21:30", "endTime": "22:00", "available": True},
    ]
    return jsonify({"available": True, "slots": slots}), 200


@app.route("/favicon.ico")
def favicon():
    return "", 204


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True,
    )