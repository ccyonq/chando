# Chando Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **No Self-Commanding**: A profile owner (`ownerUid`) can NEVER create a command targeting their own profile (`commanderUid != ownerUid`).
2. **Proof-Only Replies**: A command cannot contain any text reply field; transitioning from `in_progress` to `completed` requires a valid non-empty `proofImageUrl` and can only be performed by `ownerUid`.
3. **Zero Fake EXP Manipulation**: Users cannot directly edit their own `ownerExp`, `commanderExp`, `completedCount`, `acceptedCount`, or `declinedCount`. EXP mutations (`+10` owner / `+5` commander) MUST occur atomically in the same batch as creating/deleting a verified `commands/{commandId}/likes/{likerUid}` document on a `completed` command where `likerUid != ownerUid`.
4. **PII Isolation**: User email addresses live strictly in `/users_private/{uid}` and are never readable by any other authenticated or unauthenticated user.
5. **Terminal State Locking**: Once a command reaches `declined`, no further updates are permitted. Once a command reaches `completed`, its `status`, `text`, and `proofImageUrl` are permanently locked (only atomic `likesCount` increments/decrements are allowed).
6. **Username Uniqueness & Immutability**: Once claimed in `/usernames/{username}`, a username cannot be overwritten by another user.
7. **Recipient-Only Notifications**: Users can only read, mark read, or delete notifications where `recipientUid == request.auth.uid`.
8. **Atomic Follow & Self-Follow Prevention**: Users cannot follow themselves (`followerUid != followingUid`), and creating/deleting `/profiles/{uid}/following/{targetUid}` must atomically synchronize `followingCount` and `followersCount`.
9. **Boundary Tag Allowlist**: `profile.boundaryTags` is strictly bounded to max 3 items and only values from `['noface', 'nonudity', 'noviolence']`.
10. **Official `@chando` Onboarding Dare**: Newly registered users may create at most one deterministic welcome command (`welcome_${uid}`) and notification (`ntf_welcome_${uid}`) addressed to themselves from the verified `@chando` account UID, restricted strictly to the static English/Thai onboarding dare allowlist.
11. **Pre-Publish Proof Moderation**: Unapproved photo proofs reside strictly in `/proof_reviews/{commandId}` readable only by the proof owner and the verified official `@chando` admin. Only `isAdmin()` may transition a command to `completed` with a public `proofImageUrl` or deny it back to `rejected`.
12. **Admin-Only Banning**: Only `isAdmin()` may update `banned`, `banReason`, and `bannedAt` on `/profiles/{uid}`. Banned users are denied all write operations across commands, proof reviews, likes, and follows.
13. **Active Dare Cooldown Lock**: `/command_locks/{commanderUid}__{ownerUid}` enforces that a commander cannot create a new dare for the same target while an existing dare is `pending` or `in_progress` with `deadlineAt > request.time`.
14. **User Blocking**: Creating `/profiles/{uid}/blocked/{targetUid}` prevents `targetUid` from sending commands, liking proofs, or following `uid`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Self-Command Bypass**: User `alice` creates `/commands/cmd1` with `{ ownerUid: "alice", commanderUid: "alice", text: "Post to my own feed" }`.
2. **Direct EXP Inflation**: User `alice` updates `/profiles/alice` with `{ ownerExp: 99999, updatedAt: serverTimestamp() }`.
3. **Self-Like EXP Farming**: User `alice` creates `/commands/cmd_owned_by_alice/likes/alice` to farm `+10` owner EXP.
4. **Shadow Field Injection**: User `alice` updates `/profiles/alice` with `{ displayName: "Alice", isAdmin: true, updatedAt: serverTimestamp() }`.
5. **Text Reply Injection**: Owner `alice` updates `/commands/cmd1` to `completed` with extra key `{ replyText: "Haha done!", proofImageUrl: "https://..." }`.
6. **State Shortcutting**: Owner `alice` jumps `/commands/cmd1` directly from `pending` to `completed` without accepting (`in_progress`) first.
7. **Terminal State Re-opening**: Owner `alice` updates a `declined` command back to `in_progress`.
8. **Unauthorized Proof Upload**: Visitor `bob` uploads `proofImageUrl` to `alice`'s command.
9. **PII Cross-User Read**: User `bob` reads `/users_private/alice`.
10. **Commander Badge Spoofing**: User `bob` (with `commanderExp: 10`) creates a command claiming `commanderExpSnapshot: 500`.
11. **Oversized Payload / Resource Poisoning**: User `bob` submits a command with `text` length 250 (> 200 max) or an invalid document ID containing spaces/symbols.
12. **Client Timestamp Forgery**: User `bob` creates a command with a backdated client timestamp `createdAt: Timestamp.fromMillis(1000)` instead of `serverTimestamp()`.
