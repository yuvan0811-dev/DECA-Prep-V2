# DECA Prep — Firestore Security Specification

## 1. Data Invariants

1. **Strict Ownership**: Every document under `/users/{userId}/exams/{examId}` and `/users/{userId}/attempts/{attemptId}` belongs solely to the verified authenticated user (`request.auth.uid == userId && request.auth.token.email_verified == true && data.userId == request.auth.uid`).
2. **Referential Integrity**: An `Attempt` cannot be created unless its parent `Exam` document (`/users/{userId}/exams/{examId}`) exists.
3. **Immutable Identity & Provenance**: `id`, `userId`, `sha256`, `filename`, `createdAtMs`, and `createdAt` on an `Exam`, and `id`, `userId`, `examId`, `mode`, `startedAtMs`, and `createdAt` on an `Attempt` can never be mutated after creation.
4. **Terminal State Locking**: Once an `Attempt` reaches `status == 'completed'`, all subsequent updates are denied.
5. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must equal server `request.time`.
6. **Volumetric & Schema Bounds**: No undocumented shadow keys are permitted; every string and array enforces explicit `.size()` upper bounds, and document IDs must match `^[a-zA-Z0-9_\-]+$`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)

1. **Unauthenticated Read/Write**: Read or write `/users/alice/exams/exam_1` with `request.auth == null`.
2. **Unverified Email Write**: Create an exam with `request.auth.uid == 'alice'` and `request.auth.token.email_verified == false`.
3. **Cross-Tenant Spoofing**: Signed in as `bob`, attempt to read/write `/users/alice/exams/exam_1`.
4. **Payload Owner Spoofing**: Signed in as `alice`, write to `/users/alice/exams/exam_1` with `{ userId: 'bob' }`.
5. **Shadow Field Injection**: Create or update an exam with extra undocumented key `{ isAdmin: true }`.
6. **ID Poisoning**: Write to `/users/alice/exams/bad..id$chars` or a 200-character document ID.
7. **Volumetric Exhaustion**: Write an exam with a 1,000-character `title` (> 200 max) or 300 `questions` (> 250 max).
8. **Orphaned Attempt**: Create `/users/alice/attempts/att_1` referencing nonexistent `examId: 'exam_missing'`.
9. **Client Timestamp Forgery**: Create an exam with client-supplied `createdAt` != `request.time`.
10. **Immutable Field Tampering**: Update an exam attempting to alter `sha256` or `createdAt`.
11. **Terminal State Violation**: Update an attempt whose existing `status` is `'completed'`.
12. **Type Poisoning**: Update an attempt setting `score` to a boolean or `mode` to `'cheating'`.
