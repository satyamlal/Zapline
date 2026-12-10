import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRemoteLeaderMessage,
  createTabId,
  evaluateElectionTick,
  isTabLeader,
  isValidBroadcastMessage,
  LEADER_LEASE_MS,
  type LeaderElectionState,
} from './broadcast';

test('single tab claims leadership when no active lease exists', () => {
  const now = 10000;
  const initial: LeaderElectionState = { tabId: 'tab-a', lease: null };
  const res = evaluateElectionTick(initial, now);

  assert.equal(res.claimed, true);
  assert.equal(isTabLeader(res.state, now), true);
  assert.equal(res.state.lease?.expiresAt, now + LEADER_LEASE_MS);
});

test('follower tab respects active remote leader heartbeat and does not claim leadership', () => {
  const now = 20000;
  let follower: LeaderElectionState = { tabId: 'tab-z', lease: null };
  follower = applyRemoteLeaderMessage(
    follower,
    { type: 'LEADER_HEARTBEAT', senderId: 'tab-a', expiresAt: now + LEADER_LEASE_MS, ts: now },
    now
  );

  assert.equal(isTabLeader(follower, now), false);
  const tick = evaluateElectionTick(follower, now + 500);
  assert.equal(tick.claimed, false);
  assert.equal(tick.state.lease?.leaderId, 'tab-a');
});

test('split-brain conflict resolves deterministically to lexicographically smaller tabId', () => {
  const now = 30000;
  let tabB: LeaderElectionState = {
    tabId: 'tab-b',
    lease: { leaderId: 'tab-b', expiresAt: now + LEADER_LEASE_MS },
  };
  let tabA: LeaderElectionState = {
    tabId: 'tab-a',
    lease: { leaderId: 'tab-a', expiresAt: now + LEADER_LEASE_MS },
  };

  // tab-b hears from tab-a -> yields because 'tab-a' < 'tab-b'
  tabB = applyRemoteLeaderMessage(
    tabB,
    { type: 'LEADER_HEARTBEAT', senderId: 'tab-a', expiresAt: now + LEADER_LEASE_MS, ts: now },
    now
  );
  // tab-a hears from tab-b -> keeps leadership because 'tab-a' < 'tab-b'
  tabA = applyRemoteLeaderMessage(
    tabA,
    { type: 'LEADER_HEARTBEAT', senderId: 'tab-b', expiresAt: now + LEADER_LEASE_MS, ts: now },
    now
  );

  assert.equal(isTabLeader(tabA, now), true);
  assert.equal(isTabLeader(tabB, now), false);
  assert.equal(tabB.lease?.leaderId, 'tab-a');
});

test('follower promotes immediately on LEADER_RESIGN or after lease expiry', () => {
  const now = 40000;
  let follower: LeaderElectionState = {
    tabId: 'tab-b',
    lease: { leaderId: 'tab-a', expiresAt: now + LEADER_LEASE_MS },
  };

  // Explicit resignation
  follower = applyRemoteLeaderMessage(
    follower,
    { type: 'LEADER_RESIGN', senderId: 'tab-a', ts: now + 100 },
    now + 100
  );
  assert.equal(follower.lease, null);

  const promoted = evaluateElectionTick(follower, now + 100);
  assert.equal(promoted.claimed, true);
  assert.equal(isTabLeader(promoted.state, now + 100), true);

  // Lease expiration failover
  const staleFollower: LeaderElectionState = {
    tabId: 'tab-c',
    lease: { leaderId: 'tab-a', expiresAt: now + 1000 },
  };
  const expiredPromo = evaluateElectionTick(staleFollower, now + 1500);
  assert.equal(expiredPromo.claimed, true);
  assert.equal(isTabLeader(expiredPromo.state, now + 1500), true);
});

test('message validator accepts valid sync packets and rejects malformed payloads', () => {
  const id = createTabId(12345, 'abcd');
  assert.equal(id, 'tab-9ix-abcd');
  assert.equal(isValidBroadcastMessage({ type: 'TAB_HELLO', senderId: id, ts: 1 }), true);
  assert.equal(
    isValidBroadcastMessage({ type: 'TICKS_UPDATE', senderId: id, ts: 2, ticks: {} }),
    true
  );
  assert.equal(isValidBroadcastMessage({ type: 'UNKNOWN', senderId: id, ts: 3 }), false);
  assert.equal(isValidBroadcastMessage(null), false);
});
