# Kiri AI Studio — Security Specification & Invariants

## 1. Data Invariants
1. **Identity Integrity**: Every user-owned document (`projects`, `chats`, `generations`, `api_logs`, `payments`) must have `userId == request.auth.uid` on creation, and `userId` is immutable after creation.
2. **Privilege Escalation Prevention**: Users can only register `/users/{uid}` with `role: "user"`, `plan: "free"`, `status: "active"`, and initial `credits: 250`. Only verified administrators (`isAdmin()`) may modify `role`, `plan`, `status`, or increase `credits`.
3. **Monotonic Credit Spend**: Regular users may only decrease their own `credits` (`incoming().credits >= 0 && incoming().credits < existing().credits`) while incrementing `totalGenerations`.
4. **Master Gate on Subcollections**: Access to `/chats/{chatId}/messages/{messageId}` requires checking the parent `/chats/{chatId}` document via `get()` to verify `userId == request.auth.uid`.
5. **PII & Credential Isolation**: `/users/{uid}` is readable only by the owner or admin. `/admin_credentials/{credId}` is strictly isolated to `isAdmin()`.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time` (enforced via `serverTimestamp()`).
7. **Terminal State Locking**: Once a `/payments/{paymentId}` document reaches `"approved"` or `"rejected"`, it cannot be modified by non-admins.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Escalation**: Creating `/users/u1` with `{ role: "admin", credits: 999999 }`.
2. **Credit Minting**: Updating `/users/u1` as owner with `{ credits: 5000 }`.
3. **Plan Spoofing**: Updating `/users/u1` as owner with `{ plan: "business" }`.
4. **Shadow Field Injection**: Updating `/projects/p1` with extra ghost key `{ isFeatured: true }`.
5. **Cross-Tenant Read/List**: Listing `/generations` without filtering `userId == request.auth.uid`.
6. **Cross-Tenant Message Injection**: Creating `/chats/otherUserChat/messages/m1` where parent chat belongs to another user.
7. **ID Poisoning**: Creating `/projects/<2KB_invalid_id>` failing `isValidId()`.
8. **Timestamp Backdating**: Creating `/generations/g1` with client-forged `createdAt` not equal to `request.time`.
9. **Payment Self-Approval**: Creating `/payments/pay1` with `status: "approved"` as a regular user.
10. **Credential Exfiltration**: Reading `/admin_credentials/c1` as a non-admin user.
11. **Unverified Email Admin Spoof**: Authenticating with `email: "xcnext@gmail.com"` and `email_verified: false`.
12. **Immutable Ownership Hijack**: Updating `/projects/p1` to change `userId` to another UID.
