# Security Specification — The Great Awakening Fellowship

## 1. Data Invariants
1. A visitor submitting a testimony via `/testimonies/{testimonyId}` can ONLY create a document with `status == 'pending'`, no shadow fields, no admin metadata (`approvedBy`, `approvedAt`), optional bounded image data URL `photoUrl` (`<= 180000` chars, strictly `data:image/(jpeg|png|webp);base64,...` or empty string), and exact server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
2. Paired private submission details (`age`, `phone`, `email`, `howHeard`, `invitedBy`) are stored separately in `/testimonyMeta/{testimonyId}` so they are **never** exposed in public reads even after a testimony is approved.
3. Public creation of `/testimonyMeta/{testimonyId}` requires valid bounds (`age` integer 5–120, `phone` 7–30 chars matching `^\+?[0-9\s()\-]{7,30}$`, lowercase valid `email` 5–254 chars, `howHeard` 2–200 chars, `invitedBy` 2–120 chars, `createdAt == request.time`) AND requires a paired `/testimonies/{testimonyId}` document to exist in the same atomic batch (`existsAfter`).
4. Public readers (unauthenticated or non-admin signed-in users) can ONLY `get` or `list` documents in `/testimonies` where `status == 'approved'`. Pending and rejected testimonies, plus ALL documents in `/testimonyMeta` and `/admins`, are strictly unreadable to non-admins.
5. Only a verified admin (`isAdmin()`: `request.auth != null && request.auth.token.email_verified == true` and either email matches the bootstrapped owner `jkpem44@gmail.com` or an `/admins/{email}` document exists) can read pending/rejected testimonies, view `/testimonyMeta`, edit testimony fields (including removing/replacing `photoUrl`), approve/unpublish/reject, or delete testimonies and metadata.
6. On any update to `/testimonies/{testimonyId}` or `/testimonyMeta/{testimonyId}`, `createdAt` is immutable and only allowlisted fields may change.
7. `/admins/{adminEmail}` contains email PII and is strictly readable, listable, creatable, updatable, and deletable ONLY by verified admins. Document ID must equal `incoming().email` and match a valid lowercase email pattern.

## 2. Attack Payloads Blocked
1. Public create attempting `status: "approved"` -> DENIED
2. Public create with shadow field `isVerified: true` -> DENIED
3. Public create injecting `approvedBy: "jkpem44@gmail.com"` -> DENIED
4. Public create with client-forged `createdAt` timestamp -> DENIED
5. Public create with oversized `photoUrl` (> 180,000 chars) or non-image `javascript:`/`http:` URL -> DENIED
6. Public create on `/testimonyMeta/{id}` without a paired `/testimonies/{id}` doc -> DENIED
7. Unauthenticated or non-admin `get`/`list` on `/testimonyMeta` (protects member age, phone, email & referrals) -> DENIED
8. Unauthenticated or non-admin `get`/`list` on pending/rejected `/testimonies` -> DENIED
9. Public create with invalid `age` (< 5, > 120, or string), malformed `phone`, or invalid `email` -> DENIED
10. Unverified email (`email_verified: false`) matching `jkpem44@gmail.com` trying to read `/admins` or `/testimonyMeta` -> DENIED
11. Admin `update` mutating immutable `createdAt` -> DENIED
12. Non-admin trying to add themselves to `/admins/{theirEmail}` -> DENIED
