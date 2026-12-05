import mysql.connector


def get_db_connection():

    db = mysql.connector.connect(
        host='127.0.0.1',
        port=3306,
        database='smile_n_shine_db',
        user='root',
        password=''
    )

    return db
