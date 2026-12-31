# Restoring a backup

A backup is one file: `backups/ortex-<date>.json` (every Saturday 13:00, or `npm run backup`). It holds every table. It does not hold passwords, two-step codes, or uploaded files (photos, logos, attachments, which live in Supabase Storage).

## Check that a backup can be restored

```
npm run restore:check                 # the newest one
npm run restore:check -- backups/ortex-2026-12-31-15-26-57.json
```

It builds the database from the migrations in memory, loads the file into it and compares every row. Nothing on the live project is read or changed. It takes a few seconds. Run it after a migration that drops or renames a column, and once a month.

## A real restore

Only ever into a NEW, empty project: the script refuses a database that already holds invoices, customers, quotations or payments, and the project the backup came from.

1. Create a new project in the Supabase dashboard, region Sydney. Keep its database password.
2. Apply every migration: `npm run provision -- <new-ref>`.
3. Load the backup (dashboard, Connect, "Session pooler" gives the address):
   `npm run restore -- backups/ortex-<date>.json --db "postgres://postgres.<new-ref>:<password>@<host>:5432/postgres"`
   It is all or nothing: on any problem it says which table, and nothing is written.
4. Set the edge function secrets and deploy the functions (`.ortex/infra/`), and the Vault secrets the notifications use.
5. Point the apps at the new project: the Supabase address and public key in the Admin and Web environments (Vercel) and in the phone app, which then needs a new release.
6. Everyone signs in with "Forgot password": sign-in accounts are made again with the same emails, without passwords.
7. Put the photos back in Storage, or upload them again.

Keep one copy of the newest backup off this computer: a backup beside the thing it protects is lost with it.
