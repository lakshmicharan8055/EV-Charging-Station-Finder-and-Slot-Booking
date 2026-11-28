# ChargeSpot Security Specification (Eight Pillars & Dirty Dozen Payloads)

## 1. Data Invariants
1. **Identity & Email Verification**: All write operations require `request.auth != null` and `request.auth.token.email_verified == true`.
2. **RBAC Privilege Isolation**: Non-admin users cannot create a `/users/{userId}` document with `role == 'admin'` unless their verified email is `"ravirajaravula@gmail.com"`. Non-admin users cannot modify their `role` field on update.
3. **PII Isolation**: `/users/{userId}` and `/bookings/{bookingId}` contain PII (`email`, `userEmail`) and can only be read (`get`/`list`) by the document owner (`request.auth.uid`) or a verified Admin (`isAdmin()`).
4. **Non-PII Availability Split**: `/occupied_slots/{slotId}` stores only non-PII slot interval data (`stationId`, `chargerId`, `date`, `startTime`, `durationMinutes`, `status`, `userId`, `bookingId`) and must be atomically paired (`existsAfter`) with `/bookings/{bookingId}` on creation.
5. **Station Catalog Integrity**: Only verified Admins (`isAdmin()`) can create, update, or delete `/stations/{stationId}`.
6. **Terminal State & Immutability**: Once a `/bookings/{bookingId}` or `/occupied_slots/{slotId}` reaches `status == 'cancelled'` or `status == 'completed'`, non-admin users cannot mutate it further. Immutable fields (`id`, `userId`, `stationId`, `createdAt`) cannot change on update.
7. **Temporal Integrity**: All `createdAt` on create and `updatedAt` on create/update must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Self-Assigned Admin Escalation**: Authenticated user `uid_attacker` creates `/users/uid_attacker` with `role: "admin"` and email `"attacker@example.com"`.
2. **Shadow Field Injection on User Profile**: Authenticated user updates `/users/uid_user` adding ghost key `isSuperAdmin: true`.
3. **Unverified Email Spoofing**: Token with `email: "ravirajaravula@gmail.com"` but `email_verified: false` attempts to write to `/stations/st_1`.
4. **Cross-User PII Read on Users**: Authenticated user `uid_1` attempts `get` on `/users/uid_2`.
5. **Cross-User PII Scraping on Bookings**: Authenticated user `uid_1` attempts `list` on `/bookings` without filtering `resource.data.userId == request.auth.uid`.
6. **Booking Identity Spoofing**: Authenticated user `uid_1` creates `/bookings/bk_1` with `userId: "uid_victim"`.
7. **Orphaned Booking (Non-Existent Station)**: Authenticated user creates `/bookings/bk_1` referencing `stationId: "st_nonexistent"` where `/stations/st_nonexistent` does not exist.
8. **Orphaned Slot Lock (Missing Atomic Booking)**: Authenticated user creates `/occupied_slots/bk_1` without creating `/bookings/bk_1` in the same atomic batch (`!existsAfter`).
9. **Terminal State Re-Activation**: Authenticated user updates a cancelled booking (`/bookings/bk_1` with `existing().status == 'cancelled'`) back to `status: 'confirmed'`.
10. **Client Timestamp Forgery**: Authenticated user creates `/bookings/bk_1` with a past or future `createdAt` timestamp instead of `request.time`.
11. **Denial-of-Wallet Oversized String**: Authenticated user creates `/bookings/bk_1` with a 5,000-character `stationName`.
12. **Unauthorized Station Creation**: Standard user (`role == 'user'`) attempts to create or delete `/stations/st_malicious`.
