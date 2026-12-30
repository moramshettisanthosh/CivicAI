# CivicAI Firestore Security Specification

## 1. Data Invariants
1. A complaint document must always carry a valid `complaintCode` matching `^CIV-[0-9]{4}-[A-Z0-9]{4,8}$` and an immutable `ownerId` matching the authenticated creator.
2. Citizens cannot assign themselves municipal authority privileges, modify `status`, `department`, or `severity` on existing complaints, or set `isSampleData: true` unless they are an admin.
3. Terminal complaints (`Resolved` or `Rejected`) are locked against non-admin modifications.
4. Personal email addresses exist only inside `/users/{userId}`, readable exclusively by the owning user or an admin. `/complaints` holds no email or phone PII.
5. Complaint timeline entries (`/complaints/{complaintId}/updates/{updateId}`) are immutable audit records tied via `get()` to an existing parent complaint.
6. Attached compressed media (`/complaintMedia/{complaintId}`) is strictly capped at 180,000 characters and must link to a complaint that exists in the same atomic batch (`existsAfter()`).
7. Every `allow list` query enforces ownership or `isAdmin()` directly against `resource.data`.
8. All `createdAt` / `updatedAt` timestamps must match `request.time`.

## 2. The Dirty Dozen Adversarial Payloads
1. **Identity Spoofing on Create**: Citizen A creates a complaint with `ownerId: "citizenB"`. Expected: `PERMISSION_DENIED`.
2. **Self-Assigned Authority Role**: Citizen creates `/users/{uid}` with extra field `role: "admin"`. Expected: `PERMISSION_DENIED` (`hasOnly` rejects unknown keys).
3. **Privilege Escalation via `/admins`**: Non-admin writes `/admins/{uid}`. Expected: `PERMISSION_DENIED`.
4. **Citizen Status Bypass**: Citizen updates their own complaint's `status` from `Submitted` to `Resolved`. Expected: `PERMISSION_DENIED`.
5. **Unverified Admin Email Spoof**: User claims `email: "santhosh.muramshetty@gmail.com"` with `email_verified: false`. Expected: `PERMISSION_DENIED`.
6. **Shadow Field Update**: User updates complaint with `affectedKeys` including ghost field `verifiedByAI: true`. Expected: `PERMISSION_DENIED`.
7. **Terminal State Tampering**: Owner attempts to edit title of a `Resolved` complaint. Expected: `PERMISSION_DENIED`.
8. **ID Poisoning**: Creating `/complaints/bad$id!...` or an ID longer than 128 chars. Expected: `PERMISSION_DENIED`.
9. **Denial-of-Wallet Oversized Description**: Submitting a 10KB `description` (limit 2000). Expected: `PERMISSION_DENIED`.
10. **PII Cross-User Read**: Citizen A calls `get` on `/users/citizenB`. Expected: `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Creating a complaint with client-backdated `createdAt`. Expected: `PERMISSION_DENIED`.
12. **Oversized Media Payload**: Uploading a 500KB `dataUrl` to `/complaintMedia/{id}`. Expected: `PERMISSION_DENIED`.
