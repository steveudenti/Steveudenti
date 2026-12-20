# Security Specification — ClearSweep Field

## 1. Data Invariants
1. There is exactly **one Owner**, recorded in the singleton document `/organization/primary`. Only the first verified user to sign in can create `/organization/primary` (guarded by `!exists(/organization/primary)`).
2. Unlisted Gmail accounts **cannot** sign in as Manager, Owner, or Cleaner, and cannot read or write `/sites`, `/cleaners`, `/teamManagers`, `/submissions`, or `/reports`.
3. Only the **Owner** can add, pause, restore, or remove managers in `/teamManagers/{emailKey}`, and only the **Owner** can transfer ownership to an existing active manager (updating `/organization/primary` and swapping roles in an atomic batch).
4. Both the **Owner** and active **Managers** (`isStaff()`) can create/edit/delete job sites, toggle/schedule auto-send summaries, add/pause/remove cleaners, review submissions, and send/log email summaries.
5. Cleaners are stored in `/cleaners/{cleanerId}` where `cleanerId` is the normalized email key. Only an **active** cleaner (`isOrgCleaner()`) can read sites and create/edit their own `'local'` submissions.
6. All email-based checks enforce `request.auth.token.email_verified == true`.
7. All string lengths, array sizes, and document IDs are strictly bounded; `previewSrc` is capped at `250000` chars.
8. Timestamps (`createdAt`, `updatedAt`, `sentAt`) are validated against `request.time`.

## 2. Attack Payloads That Must Fail with PERMISSION_DENIED
1. **Random Gmail user trying to access `/sites` or create a site** — not in `/organization/primary` or `/teamManagers`.
2. **Second user trying to overwrite `/organization/primary`** — rejected because `orgExists()` is true and caller is not current owner.
3. **Manager trying to add/remove another manager in `/teamManagers`** — rejected because only `isOrgOwner()` may write `/teamManagers`.
4. **Manager trying to transfer ownership** — rejected on `/organization/primary`.
5. **Owner trying to transfer ownership to an email not in active `/teamManagers`** — rejected by `exists` + `active == true` check.
6. **Unauthenticated read on `/sites/job-1`** — missing `request.auth`.
7. **Unverified email spoof** — `email_verified: false`.
8. **Cleaner creating a site or toggling `dailySummaryEnabled`** — not `isStaff()`.
9. **Cleaner self-promotion in `/cleaners` or `/teamManagers`** — rejected.
10. **Orphaned submission or spoofed `submittedByUid`** — rejected.
11. **Oversized `previewSrc` (`> 250000` chars)** — rejected.
12. **Client-forged `createdAt`/`updatedAt`/`sentAt`** — rejected against `request.time`.
