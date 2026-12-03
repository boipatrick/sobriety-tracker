# Daymark Firestore Security Specification

## Data Invariants
1. All recovery data under `/users/{userId}` belongs strictly to the authenticated and email-verified user whose `request.auth.uid == userId`.
2. Collection-wide listing (`list`) on `/users` is forbidden to prevent user enumeration or PII exposure.
3. Document ID `{userId}` must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
4. `uid` and `createdAt` are immutable after document creation.
5. `createdAt` and `updatedAt` must match `request.time` on creation, and `updatedAt` must match `request.time` on update.
6. Every map and list has explicit key allowlists and size bounds (`trackers <= 25`, `streakHistory <= 200`, `customNotes <= 100`, `avatarDataUrl <= 150000`, `profileName <= 32`, `recipientEmail <= 254`).

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/user123`.
2. Authenticated user `userA` reading `/users/userB`.
3. Authenticated user `userA` listing `/users` collection.
4. Authenticated user `userA` with `email_verified: false` writing `/users/userA`.
5. Creating `/users/userA` with `uid: "userB"` (identity spoofing).
6. Creating `/users/userA` with a shadow field `isAdmin: true` (shadow field injection).
7. Updating `/users/userA` with a shadow field `extra: 1` (update-gap shadow write).
8. Updating `/users/userA` while altering `uid` or `createdAt` (immutable field mutation).
9. Creating `/users/userA` with forged past `createdAt` timestamp instead of `request.time`.
10. Creating `/users/userA` with `trackers` exceeding 25 entries or `customNotes` exceeding 100 entries.
11. Creating `/users/userA` with `autoTracker.scheduleTime: "99:99"` (invalid regex pattern).
12. Writing to an arbitrary unlisted path `/other/doc` (blocked by global default-deny rule).
