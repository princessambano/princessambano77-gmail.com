# Anahawon SafeCommunity — Security Specification

## 1. Data Invariants
1. **Identity & RA 10173 Privacy**: Every `/users/{userId}` document must have `uid == request.auth.uid` on creation, `privacyConsentAccepted == true`, and must default `role` to `'resident'` unless created by the verified bootstrapped admin (`princessambano77@gmail.com` with `email_verified == true`). PII (`email`, `phone`) is readable only by the document owner or a Barangay Admin.
2. **Incident Ownership & Status Integrity**: Every `/incidents/{incidentId}` document must be created with `reporterId == request.auth.uid`, `status == 'Pending'`, and server-enforced `createdAt == request.time`. Residents cannot self-verify or assign reports. Once `status == 'Resolved'`, non-admin updates are blocked.
3. **Role-Scoped Mutations**:
   - `resident`: May create incidents (`Pending`), read own incidents, read public alerts/centers/hazards/guides/hotlines, and read/mark-read own notifications.
   - `responder` (Tanod): May view assigned incidents (`assignedToUid == request.auth.uid`) and update only `status`, `remarks`, `updatedAt` on assigned reports (`Assigned -> In Progress -> Resolved`).
   - `bdrrmc` (BDRRMC Officer): May manage `/evacuationCenters`, `/hazards`, `/disasterGuides`, `/announcements`, `/hotlines`, and verify/update disaster incidents.
   - `admin` (Barangay Admin): Full management across `/users` (role assignment), `/responders`, `/incidents`, `/announcements`, `/evacuationCenters`, `/hazards`, `/disasterGuides`, and `/hotlines`.
4. **No Client Query Delegation**: All `allow list` rules on PII/private collections (`/users`, `/incidents`, `/notifications`) enforce `resource.data` ownership or verified staff role checks in rules.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Role Escalation on Registration**: Resident creates `/users/uid1` with `role: "admin"`.
2. **Consent Bypass**: Resident creates `/users/uid1` with `privacyConsentAccepted: false`.
3. **Ghost Field Injection on User Update**: Resident updates `/users/uid1` adding `role: "bdrrmc"` or `isAdmin: true`.
4. **Cross-User PII Read**: Resident A attempts `get` or `list` on `/users/uid2`.
5. **Email Spoofing Admin Bypass**: Unverified user (`email_verified: false`) claims `princessambano77@gmail.com` to access admin privileges.
6. **Incident Identity Spoofing**: Resident A creates `/incidents/inc1` with `reporterId: "residentB"`.
7. **Incident Status Shortcutting**: Resident creates `/incidents/inc1` with `status: "Resolved"` or updates own report to `"Verified"`.
8. **Post-Resolution Tampering**: Tanod/Responder attempts to edit `/incidents/inc1` after `status == "Resolved"`.
9. **Unassigned Responder Write**: Tanod B attempts to update `/incidents/inc1` assigned to Tanod A.
10. **Resident Creating Critical Alert**: Resident attempts to write `/announcements/ann1` with `severity: "critical"`.
11. **Oversized String / Resource Poisoning**: User submits `description` > 1500 chars or document ID > 128 chars or invalid characters.
12. **Timestamp Forgery**: Client creates `/incidents/inc1` with backdated `createdAt` instead of `serverTimestamp()`.
