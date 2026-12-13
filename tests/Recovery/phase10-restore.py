"""Rehearse BIZMIND recovery on an isolated Windows MariaDB server."""

import base64
import os
import secrets
import shutil
import socket
import subprocess
import tempfile
import time
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
PORT = 3317
SOURCE = "bizmind_phase10_source"
RESTORE = "bizmind_phase10_restore"
PHP = Path(os.environ.get("BIZMIND_DRILL_PHP", ROOT / ".tooling/php-8.3.37/php.exe"))
MARIA = Path(os.environ.get("BIZMIND_DRILL_MARIADB_BIN", "C:/xampp/mysql/bin"))


def run(executable, args, *, env=None, show_output=False):
    result = subprocess.run(
        [str(executable), *map(str, args)], cwd=ROOT, env=env, text=True,
        capture_output=True, timeout=60, creationflags=subprocess.CREATE_NO_WINDOW,
    )
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or result.stdout.strip() or f"{Path(executable).name} failed")
    if show_output:
        print(result.stdout.strip(), flush=True)
    return result.stdout.strip()


def main():
    with socket.socket() as port_check:
        port_check.bind(("127.0.0.1", PORT))

    tooling = ROOT / ".tooling"
    tooling.mkdir(exist_ok=True)
    scratch = Path(tempfile.mkdtemp(prefix="phase10-restore-", dir=tooling))
    data = scratch / "mariadb"
    root_password = secrets.token_hex(24)
    user_password = secrets.token_hex(24)
    app_key = "base64:" + base64.b64encode(secrets.token_bytes(32)).decode("ascii")
    client_args = ["--no-defaults", "--protocol=tcp", "--host=127.0.0.1", f"--port={PORT}"]
    root_env = {**os.environ, "MYSQL_PWD": root_password}
    run(MARIA / "mariadb-install-db.exe", [f"--datadir={data}", f"--port={PORT}", f"--password={root_password}", "--silent"])

    with (scratch / "server.log").open("wb") as log:
        server = subprocess.Popen([
            str(MARIA / "mariadbd.exe"), "--no-defaults", f"--basedir={MARIA.parent}", f"--datadir={data}",
            f"--port={PORT}", "--bind-address=127.0.0.1", f"--log-error={scratch / 'mariadb-error.log'}",
        ], cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, creationflags=subprocess.CREATE_NO_WINDOW)
        try:
            def sql(query, database=None):
                args = [*client_args, "--user=root", "--batch", "--skip-column-names", "--execute", query]
                if database:
                    args.extend(["--database", database])
                return run(MARIA / "mariadb.exe", args, env=root_env)

            deadline = time.monotonic() + 20
            while True:
                if server.poll() is not None or time.monotonic() >= deadline:
                    raise RuntimeError(f"Isolated MariaDB startup failed. See {scratch / 'mariadb-error.log'}")
                try:
                    if sql("SELECT @@port;") == str(PORT):
                        break
                except RuntimeError:
                    time.sleep(0.3)

            sql(
                f"CREATE DATABASE `{SOURCE}` CHARACTER SET utf8mb4; "
                f"CREATE DATABASE `{RESTORE}` CHARACTER SET utf8mb4; "
                f"CREATE USER 'phase10_drill'@'127.0.0.1' IDENTIFIED BY '{user_password}'; "
                f"GRANT ALL ON `{SOURCE}`.* TO 'phase10_drill'@'127.0.0.1'; "
                f"GRANT ALL ON `{RESTORE}`.* TO 'phase10_drill'@'127.0.0.1';"
            )

            def app_env(schema, storage):
                for directory in ("app", "framework/cache/data", "framework/sessions", "framework/views", "logs"):
                    (storage / directory).mkdir(exist_ok=True, parents=True)
                return {
                    **os.environ, "APP_ENV": "testing", "APP_KEY": app_key, "APP_DEBUG": "false",
                    "APP_CONFIG_CACHE": str(scratch / "unused-config.php"), "LARAVEL_STORAGE_PATH": str(storage),
                    "DB_CONNECTION": "mariadb", "DB_HOST": "127.0.0.1", "DB_PORT": str(PORT),
                    "DB_DATABASE": schema, "DB_USERNAME": "phase10_drill", "DB_PASSWORD": user_password, "DB_URL": "",
                    "BIZMIND_OPENAI_LIVE_ENABLED": "false", "BIZMIND_HQ_REALTIME": "false",
                    "CACHE_STORE": "array", "MAIL_MAILER": "array", "SESSION_DRIVER": "array",
                    "BCRYPT_ROUNDS": "4",
                }

            source_storage = scratch / "source-storage"
            restore_storage = scratch / "restore-storage"
            source_env = app_env(SOURCE, source_storage)
            restore_env = app_env(RESTORE, restore_storage)
            fixture = ROOT / "tests/Recovery/phase10-fixture.php"
            run(PHP, ["artisan", "migrate", "--seed", "--no-interaction"], env=source_env)
            run(PHP, [fixture, "seed"], env=source_env, show_output=True)

            dump = scratch / "synthetic-db.sql"
            run(MARIA / "mariadb-dump.exe", [
                *client_args, "--user=root", "--single-transaction", "--quick", "--skip-lock-tables",
                "--skip-add-locks", "--skip-add-drop-table", f"--result-file={dump}", SOURCE,
            ], env=root_env)
            shutil.copytree(source_storage / "app/sales-imports", restore_storage / "app/sales-imports")
            sql(f"source {dump.as_posix()}", RESTORE)
            run(PHP, [fixture, "verify"], env=restore_env, show_output=True)
            print(f"Recovery drill passed on loopback port {PORT}. Kept synthetic results under {scratch.name}.", flush=True)
        finally:
            if server.poll() is None:
                try:
                    sql("SHUTDOWN;")
                    server.wait(timeout=10)
                except (RuntimeError, subprocess.TimeoutExpired):
                    server.terminate()
                    server.wait(timeout=10)


if __name__ == "__main__":
    main()
