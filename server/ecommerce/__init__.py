import pymysql

pymysql.install_as_MySQLdb()

# Django 4.2+ requires mysqlclient >= 2.2.1; PyMySQL’s shim reports an older API version.
import MySQLdb  # noqa: E402 — installed by pymysql.install_as_MySQLdb()

MySQLdb.version_info = (2, 2, 1, "final", 0)
