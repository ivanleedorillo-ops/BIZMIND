# BIZMIND backup and recovery

Back up the MariaDB schema, `storage/app/sales-imports` and any files under `storage/app/private`. Keep the application key and required environment values in a separate approved secret backup. The original `APP_KEY` is required to decrypt stored provider credentials. Keep the source revision or release build and both lockfiles so the database can be opened with compatible code.

## Create a consistent backup

1. Record the release version, schema, cutoff time and database engine version. Quiesce writes for a consistent database and file snapshot. Drain active jobs, then pause the workflow worker, scheduler and HTTP writes during the snapshot window.
2. Write a logical dump to a new private backup directory. This Windows example uses a password prompt and assumes `D:\private-backups\bizmind` is an access-controlled folder outside the web root. Replace the schema and account with the intended installation’s values.

    ```powershell
    mariadb-dump --host=127.0.0.1 --user=bizmind_backup --password --single-transaction --quick --skip-lock-tables --skip-add-locks --skip-add-drop-table --result-file=D:/private-backups/bizmind/database.sql bizmind_dev
    tar -C storage/app -czf D:/private-backups/bizmind/private-files.tar.gz sales-imports private
    Get-FileHash D:/private-backups/bizmind/database.sql,D:/private-backups/bizmind/private-files.tar.gz -Algorithm SHA256
    ```

3. Check each command succeeded, record the SHA-256 values and verify the archive lists the expected directories. Only archive directories present in the installation. Encrypt and retain the backup under the agreed access and retention rules, with the key backup stored separately. Resume the application after both parts are recorded. [MariaDB logical backup options](https://mariadb.com/docs/server/clients-and-utilities/backup-restore-and-import-clients/mariadb-dump)

## Restore to a clean target

1. Provision an empty, isolated target schema and restore directory. Pause worker and scheduler startup, keep outbound mail and live AI disabled, and apply the backed-up application key and private configuration.
2. Compare the archive hashes, load the database and place the files back under the target installation’s `storage/app`. This example runs in PowerShell from the restore installation.

    ```powershell
    mariadb --host=127.0.0.1 --user=bizmind_restore --password --database=bizmind_restore --execute="source D:/private-backups/bizmind/database.sql"
    tar -C storage/app -xzf D:/private-backups/bizmind/private-files.tar.gz
    php artisan migrate:status
    ```

3. Confirm the correct app revision, compare tenant and committed-sale counts, and open an existing report with its original evidence and workflow history. Check that private upload hashes match the stored hashes. In a synthetic restore, validate that a staged import can still commit, and verify an encrypted credential placeholder can be decrypted with the restored key. Review any restored queued jobs before starting workers.
4. Record what was recovered and the backup age. Before a real cutover, review any later writes and authorize the traffic switch for the chosen target. Keep the original installation and its backup available during acceptance.

## Repeat the isolated rehearsal

On the project Windows setup, the drill creates a temporary MariaDB instance bound only to port **3317**, separate from the application’s runtime on port 3306. It uses synthetic records, creates a completed workflow and a ready CSV preview, and verifies both after restoring a dump and the private files. The temporary server shuts down at the end. The synthetic files stay under `.tooling`.

```powershell
py tests/Recovery/phase10-restore.py
```

The script defaults to the project’s portable PHP and `C:\xampp\mysql\bin`. `BIZMIND_DRILL_PHP` and `BIZMIND_DRILL_MARIADB_BIN` can point to equivalent local binaries. The test uses a temporary application key, a synthetic encrypted placeholder and empty scratch schemas. The production recovery time and data loss targets depend on the selected environment and backup schedule.
