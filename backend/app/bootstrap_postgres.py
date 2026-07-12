"""Create or rotate the limited PostgreSQL role used by the ResumeIQ app.

This runs from a trusted one-time deployment environment. It deliberately
never logs connection strings or passwords.
"""
from __future__ import annotations

import os
from urllib.parse import urlsplit, urlunsplit

import psycopg2
from psycopg2 import sql


def _required(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def _url_for_database(url: str, database_name: str) -> str:
    parsed = urlsplit(url)
    return urlunsplit((parsed.scheme, parsed.netloc, f"/{database_name}", parsed.query, parsed.fragment))


def main() -> None:
    admin_url = _required("POSTGRES_ADMIN_URL")
    app_password = _required("POSTGRES_APP_PASSWORD")
    app_role = _required("POSTGRES_APP_ROLE")
    database_name = _required("POSTGRES_DATABASE")

    with psycopg2.connect(admin_url) as connection:
        connection.autocommit = True
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (app_role,))
            role_attributes = sql.SQL(
                "NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS LOGIN PASSWORD %s"
            )
            if cursor.fetchone():
                cursor.execute(
                    sql.SQL("ALTER ROLE {} WITH {}").format(sql.Identifier(app_role), role_attributes),
                    (app_password,),
                )
            else:
                cursor.execute(
                    sql.SQL("CREATE ROLE {} WITH {}").format(sql.Identifier(app_role), role_attributes),
                    (app_password,),
                )

            cursor.execute(sql.SQL("ALTER DATABASE {} OWNER TO {}").format(sql.Identifier(database_name), sql.Identifier(app_role)))

    with psycopg2.connect(_url_for_database(admin_url, database_name)) as connection:
        connection.autocommit = True
        with connection.cursor() as cursor:
            cursor.execute(sql.SQL("ALTER SCHEMA public OWNER TO {}").format(sql.Identifier(app_role)))
            cursor.execute(sql.SQL("GRANT ALL ON SCHEMA public TO {}").format(sql.Identifier(app_role)))

    print("PostgreSQL application role is ready.")


if __name__ == "__main__":
    main()