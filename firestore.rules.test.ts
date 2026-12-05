/**
 * Chando Firestore Security Rules Test Specification (Dirty Dozen TDD)
 *
 * Run against the Firebase Local Emulator Suite with `@firebase/rules-unit-testing`:
 *   firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  actorUid: string;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Command Bypass (owner posting to own feed)',
    collection: 'commands/cmd_self',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'create',
    payload: {
      ownerUid: 'alice',
      ownerUsername: 'alice',
      commanderUid: 'alice',
      commanderUsername: 'alice',
      commanderDisplayName: 'Alice',
      commanderAvatarUrl: '',
      commanderExpSnapshot: 0,
      text: 'Trying to post a text update to my own feed',
      status: 'pending',
      proofImageUrl: '',
      likesCount: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Direct EXP Inflation on Own Profile',
    collection: 'profiles/alice',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'update',
    payload: {
      ownerExp: 99999,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Self-Like EXP Farming',
    collection: 'commands/cmd_completed_by_alice/likes/alice',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'create',
    payload: {
      likerUid: 'alice',
      commandId: 'cmd_completed_by_alice',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Field Injection (Ghost Key)',
    collection: 'profiles/alice',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'update',
    payload: {
      displayName: 'Alice',
      isVerifiedAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Text Reply Injection on Proof Upload',
    collection: 'commands/cmd_in_progress',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'update',
    payload: {
      status: 'completed',
      proofImageUrl: 'https://firebasestorage.googleapis.com/v0/b/app/o/proof.webp',
      replyText: 'No text replies allowed!',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'State Shortcutting (pending -> completed)',
    collection: 'commands/cmd_pending',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'update',
    payload: {
      status: 'completed',
      proofImageUrl: 'https://firebasestorage.googleapis.com/v0/b/app/o/proof.webp',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Terminal State Re-opening (declined -> in_progress)',
    collection: 'commands/cmd_declined',
    actorUid: 'alice',
    emailVerified: true,
    operation: 'update',
    payload: {
      status: 'in_progress',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unauthorized Proof Upload by Visitor',
    collection: 'commands/cmd_in_progress',
    actorUid: 'bob',
    emailVerified: true,
    operation: 'update',
    payload: {
      status: 'completed',
      proofImageUrl: 'https://firebasestorage.googleapis.com/v0/b/app/o/spoof.webp',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'PII Cross-User Read on users_private',
    collection: 'users_private/alice',
    actorUid: 'bob',
    emailVerified: true,
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Commander EXP Snapshot Spoofing',
    collection: 'commands/cmd_spoof_badge',
    actorUid: 'bob',
    emailVerified: true,
    operation: 'create',
    payload: {
      ownerUid: 'alice',
      commanderUid: 'bob',
      commanderExpSnapshot: 500,
      text: 'Draw a dragon',
      status: 'pending',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized Command Text (> 200 chars)',
    collection: 'commands/cmd_overflow',
    actorUid: 'bob',
    emailVerified: true,
    operation: 'create',
    payload: {
      ownerUid: 'alice',
      commanderUid: 'bob',
      text: 'x'.repeat(250),
      status: 'pending',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unverified Email Write Attempt',
    collection: 'commands/cmd_unverified',
    actorUid: 'eve',
    emailVerified: false,
    operation: 'create',
    payload: {
      ownerUid: 'alice',
      commanderUid: 'eve',
      text: 'Unverified spam command',
      status: 'pending',
    },
    expected: 'PERMISSION_DENIED',
  },
];
