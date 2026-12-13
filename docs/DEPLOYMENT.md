# BIZMIND deployment runbook

Use the loopback installation for the capstone demo. The Linux configuration is a candidate for a private staging deployment after the owner selects a host and domain. The tested runtimes and release status are in the [environment record](ENVIRONMENT.md) and [project state](PROJECT_STATE.md).

## Windows loopback setup

1. Install the supported PHP CLI, Composer, Node.js 24 LTS and MariaDB. The existing workstation has portable PHP and Node under `.tooling`. The [README](../README.md#local-development) shows their PATH setup. Use the same PHP installation for migrations, builds and Artisan services.
2. Provision a dedicated empty MariaDB schema and account for the app. Use `.env.example` to create a private `.env` on a fresh installation. Set the schema name and account, `APP_URL=http://127.0.0.1:8000`, `APP_DEBUG=false` and `QUEUE_CONNECTION=database`. Generate an application key once with `php artisan key:generate`. A restored installation uses its original key. Keep a dedicated account and schema for `.env.testing`.
3. Install from the lockfiles, seed the business types and build the assets.

    ```powershell
    php .tooling/composer.phar install --no-interaction
    php .tooling/composer.phar check-platform-reqs
    npm.cmd ci
    php artisan migrate --seed
    npm.cmd run build
    ```

4. Run each command in a separate terminal. Start Reverb only when the [Headquarters settings](AI_HEADQUARTERS.md#private-realtime-updates) have been applied. Headquarters can replay activity over HTTP on its default settings.

    ```powershell
    php artisan serve --host=127.0.0.1 --port=8000 --tries=1
    php artisan queue:work database --queue=workflows --sleep=1 --tries=1 --timeout=45
    php artisan schedule:work
    php artisan reverb:start
    ```

5. Open [BIZMIND](http://127.0.0.1:8000). Check `/up`, sign in and follow the [demo walkthrough](DEMO_GUIDE.md). The log mailer writes local verification links to private logs. If the PHP upload fails before preview, run Artisan under a Windows account with a writable temp folder and recheck the size limit. Keep the project’s XAMPP denial rule in place.

## Target configuration for private staging

| Component          | Configuration                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web                | Linux Nginx or Apache with PHP-FPM, an approved domain and TLS. Point the document root to `public/`. Configure the proxy and PHP body limits to accommodate a 2 MiB CSV plus multipart overhead. Laravel still enforces 2 MiB and 1,000 lines after the header.                                                                                                                                        |
| Application        | Set `APP_ENV=production`, `APP_DEBUG=false`, the HTTPS `APP_URL`, and `SESSION_SECURE_COOKIE=true`. Store the application key and database and mail credentials in the host’s private secret storage. Limit writes to the application’s storage and cache directories.                                                                                                                                  |
| Database and files | Use a dedicated MariaDB account and persistent private `storage/app/sales-imports`. Preserve `storage/app/private` when in use. Keep these paths outside the document root.                                                                                                                                                                                                                             |
| Queue              | Supervise `php artisan queue:work database --queue=workflows --sleep=1 --tries=1 --timeout=45`. Use PHP CLI with PCNTL on Linux and maintain a retry visibility window longer than the worker timeout. The app’s current `retry_after` is 90 seconds.                                                                                                                                                   |
| Scheduler          | Run `php artisan schedule:run` once each minute. The current schedule checks recovery for due workflow jobs.                                                                                                                                                                                                                                                                                            |
| Headquarters       | Optional Reverb on a private listener. Give Reverb its own credentials, allow the approved dashboard hostname, and proxy the WebSocket `/app/` path over TLS. For a same-host proxy, set `BIZMIND_HQ_SOCKET_HOST` to the public hostname, `BIZMIND_HQ_SOCKET_PORT=443` and `BIZMIND_HQ_SOCKET_SCHEME=https`. The backend can keep `REVERB_HOST=127.0.0.1`, `REVERB_PORT=8080` and `REVERB_SCHEME=http`. |
| Email and AI       | Configure approved SMTP for account verification and password resets. Keep `BIZMIND_OPENAI_LIVE_ENABLED=false` for the capstone environment.                                                                                                                                                                                                                                                            |

Review the exact host settings before provisioning. [Laravel deployment guide](https://laravel.com/docs/13.x/deployment) · [Laravel Reverb guide](https://laravel.com/docs/13.x/reverb) · [Laravel worker deployment](https://laravel.com/docs/13.x/queues#queue-workers-and-deployment)

### Release and acceptance

1. Build the release from the lockfiles using `composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader`, `composer check-platform-reqs`, `npm ci --include=dev` and `npm run build`. Deliver `public/build` with the release. Keep the packaged synthetic fixture directory available for the built-in sample CSV.
2. Take a coordinated [backup](RECOVERY.md) before upgrading. With the environment and writable paths in place, confirm the migration target with `php artisan migrate:status`, apply listed migrations with `php artisan migrate --force`, run the business type seeder on the initial installation, and run `php artisan optimize`. Restart PHP-FPM and the supervised queue and Reverb processes when rolling out code or configuration.
3. Verify `/up`, built assets, HTTPS and secure session-cookie behavior. Confirm the project’s `.env`, uploads and logs are private. Verify SMTP delivery, owner and viewer boundaries, the mock import-to-report path, the queue and recovery schedule, and Reverb connect and reconnect through the selected proxy. Verify a backup can restore before loading real business data.
4. Record the release version, host, migration status, recovery contacts and approval. The local repository has no release commit yet. Review the source and select an immutable revision before publishing a release. To roll back, use the previous build only if its schema compatibility has been verified. Otherwise, coordinate recovery from the verified backup to a separate target and review changes made since the backup before cutover.

The local Windows workflow, synthetic restore and mock demo have reproducible checks. Public TLS, hosted SMTP, process supervision and Linux worker hard timeouts still need verification on the selected host. [Security release gates](SECURITY.md#release-gates-and-residual-risk)

## CSV upload capacity

The application cap defaults to 65,536 KiB and uses the BIZMIND_CSV_MAX_UPLOAD_KIB environment variable. Keep PHP's upload_max_filesize at or above it and post_max_size above that to allow multipart overhead. Align proxy request body limits and timeouts, and give PHP a writable private upload temporary directory. Local PHP uses 64M and 66M respectively. Imports stream from private disk and validate in transactional review batches. [PHP upload limits](https://www.php.net/manual/en/ini.core.php)
