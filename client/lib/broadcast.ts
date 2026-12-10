import type { MarketTick } from './markets';
import type { TradingState } from './trading';
import type { ChartDrawing } from './drawings';

export const ZAPLINE_BROADCAST_CHANNEL = 'zapline-local-sync-v1';
export const LEADER_HEARTBEAT_MS = 1500;
export const LEADER_LEASE_MS = 4500;

export interface LeaderLease {
  leaderId: string;
  expiresAt: number;
}

export interface LeaderElectionState {
  tabId: string;
  lease: LeaderLease | null;
}

export type ZaplineBroadcastMessage =
  | {
      type: 'TAB_HELLO';
      senderId: string;
      ts: number;
    }
  | {
      type: 'LEADER_HEARTBEAT';
      senderId: string;
      expiresAt: number;
      ts: number;
    }
  | {
      type: 'LEADER_RESIGN';
      senderId: string;
      ts: number;
    }
  | {
      type: 'TICKS_UPDATE';
      senderId: string;
      ticks: Record<string, MarketTick>;
      sources?: { crypto: string; nifty: string };
      ts: number;
    }
  | {
      type: 'TRADING_STATE_SYNC';
      senderId: string;
      trading: TradingState;
      ts: number;
    }
  | {
      type: 'FAVORITES_SYNC';
      senderId: string;
      favorites: string[];
      ts: number;
    }
  | {
      type: 'FEED_CONFIG_SYNC';
      senderId: string;
      isFeedLive: boolean;
      tickIntervalMs: number;
      ts: number;
    }
  | {
      type: 'DRAWINGS_SYNC';
      senderId: string;
      symbol: string;
      drawings: ChartDrawing[];
      ts: number;
    }
  | {
      type: 'REQUEST_REFRESH';
      senderId: string;
      ts: number;
    };

export function createTabId(now = Date.now(), randomHex?: string): string {
  const rand = randomHex ?? Math.random().toString(16).slice(2, 10);
  return `tab-${now.toString(36)}-${rand}`;
}

export function isLeaseActive(lease: LeaderLease | null, now: number): boolean {
  return lease !== null && now < lease.expiresAt;
}

export function isTabLeader(state: LeaderElectionState, now: number): boolean {
  return isLeaseActive(state.lease, now) && state.lease?.leaderId === state.tabId;
}

/**
 * Pure deterministic leader election reducer:
 * - If no lease or lease expired, current tab claims leadership.
 * - On simultaneous claim conflict, lexicographically smaller tabId wins deterministically.
 */
export function evaluateElectionTick(
  state: LeaderElectionState,
  now: number,
  leaseDurationMs = LEADER_LEASE_MS
): { state: LeaderElectionState; claimed: boolean } {
  if (!isLeaseActive(state.lease, now) || state.lease?.leaderId === state.tabId) {
    return {
      state: {
        ...state,
        lease: { leaderId: state.tabId, expiresAt: now + leaseDurationMs },
      },
      claimed: true,
    };
  }
  return { state, claimed: false };
}

export function applyRemoteLeaderMessage(
  state: LeaderElectionState,
  message: Extract<ZaplineBroadcastMessage, { type: 'LEADER_HEARTBEAT' | 'LEADER_RESIGN' }>,
  now: number
): LeaderElectionState {
  if (message.senderId === state.tabId) return state;

  if (message.type === 'LEADER_RESIGN') {
    if (state.lease?.leaderId === message.senderId) {
      return { ...state, lease: null };
    }
    return state;
  }

  // LEADER_HEARTBEAT from remote tab
  const currentActive = isLeaseActive(state.lease, now);
  if (!currentActive) {
    return {
      ...state,
      lease: { leaderId: message.senderId, expiresAt: message.expiresAt },
    };
  }

  if (state.lease?.leaderId === message.senderId) {
    return {
      ...state,
      lease: { leaderId: message.senderId, expiresAt: message.expiresAt },
    };
  }

  // Deterministic tie-breaker on split-brain startup: smaller tabId wins
  if (state.lease && message.senderId < state.lease.leaderId) {
    return {
      ...state,
      lease: { leaderId: message.senderId, expiresAt: message.expiresAt },
    };
  }

  return state;
}

export function isValidBroadcastMessage(raw: unknown): raw is ZaplineBroadcastMessage {
  if (!raw || typeof raw !== 'object') return false;
  const msg = raw as Record<string, unknown>;
  if (typeof msg.type !== 'string' || typeof msg.senderId !== 'string' || typeof msg.ts !== 'number') {
    return false;
  }
  return (
    msg.type === 'TAB_HELLO' ||
    msg.type === 'LEADER_HEARTBEAT' ||
    msg.type === 'LEADER_RESIGN' ||
    msg.type === 'TICKS_UPDATE' ||
    msg.type === 'TRADING_STATE_SYNC' ||
    msg.type === 'FAVORITES_SYNC' ||
    msg.type === 'FEED_CONFIG_SYNC' ||
    msg.type === 'DRAWINGS_SYNC' ||
    msg.type === 'REQUEST_REFRESH'
  );
}

export type ZaplineBroadcastPayload = ZaplineBroadcastMessage extends infer M
  ? M extends ZaplineBroadcastMessage
    ? Omit<M, 'senderId' | 'ts'>
    : never
  : never;

export interface TabSyncBusHandle {
  tabId: string;
  isLeader: () => boolean;
  broadcast: (message: ZaplineBroadcastPayload) => void;
  close: () => void;
}

export interface TabSyncBusCallbacks {
  onLeaderChange: (isLeader: boolean) => void;
  onMessage: (message: ZaplineBroadcastMessage) => void;
}

/**
 * Browser BroadcastChannel coordinator that elects a single leader tab to hold
 * live exchange connections and synchronizes market ticks + trading state locally
 * across all open tabs without hitting the server.
 */
export function createZaplineTabBus(callbacks: TabSyncBusCallbacks): TabSyncBusHandle {
  const tabId = createTabId();
  let election: LeaderElectionState = { tabId, lease: null };
  let lastLeaderStatus = false;

  const notifyLeaderStatus = (now = Date.now()) => {
    const next = isTabLeader(election, now);
    if (next !== lastLeaderStatus) {
      lastLeaderStatus = next;
      callbacks.onLeaderChange(next);
    }
  };

  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    election = evaluateElectionTick(election, Date.now()).state;
    notifyLeaderStatus();
    return {
      tabId,
      isLeader: () => true,
      broadcast: () => {},
      close: () => {},
    };
  }

  const channel = new BroadcastChannel(ZAPLINE_BROADCAST_CHANNEL);

  const post = (msg: ZaplineBroadcastMessage) => {
    try {
      channel.postMessage(msg);
    } catch {
      // Channel may already be closed during unload
    }
  };

  const broadcast: TabSyncBusHandle['broadcast'] = (partial) => {
    const full = {
      ...partial,
      senderId: tabId,
      ts: Date.now(),
    } as ZaplineBroadcastMessage;
    post(full);
  };

  const tryClaimOrRenew = () => {
    const now = Date.now();
    const res = evaluateElectionTick(election, now);
    election = res.state;
    if (res.claimed && election.lease) {
      post({
        type: 'LEADER_HEARTBEAT',
        senderId: tabId,
        expiresAt: election.lease.expiresAt,
        ts: now,
      });
    }
    notifyLeaderStatus(now);
  };

  channel.onmessage = (event: MessageEvent) => {
    if (!isValidBroadcastMessage(event.data)) return;
    const msg = event.data;
    if (msg.senderId === tabId) return;

    const now = Date.now();
    if (msg.type === 'LEADER_HEARTBEAT' || msg.type === 'LEADER_RESIGN') {
      election = applyRemoteLeaderMessage(election, msg, now);
      if (msg.type === 'LEADER_RESIGN' && election.lease === null) {
        // Immediately attempt election when previous leader closes
        tryClaimOrRenew();
      } else {
        notifyLeaderStatus(now);
      }
      return;
    }

    if (msg.type === 'TAB_HELLO' && isTabLeader(election, now) && election.lease) {
      // Immediately announce leadership so the new tab stays a follower without polling the server
      post({
        type: 'LEADER_HEARTBEAT',
        senderId: tabId,
        expiresAt: election.lease.expiresAt,
        ts: now,
      });
    }

    callbacks.onMessage(msg);
  };

  // Announce presence first; wait briefly (120ms) for an existing leader's heartbeat before claiming
  post({ type: 'TAB_HELLO', senderId: tabId, ts: Date.now() });

  const initialTimer = window.setTimeout(() => {
    tryClaimOrRenew();
  }, 120);

  const heartbeatTimer = window.setInterval(() => {
    tryClaimOrRenew();
  }, LEADER_HEARTBEAT_MS);

  const handleUnload = () => {
    if (isTabLeader(election, Date.now())) {
      post({ type: 'LEADER_RESIGN', senderId: tabId, ts: Date.now() });
    }
  };

  window.addEventListener('beforeunload', handleUnload);
  window.addEventListener('pagehide', handleUnload);

  return {
    tabId,
    isLeader: () => isTabLeader(election, Date.now()),
    broadcast,
    close: () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(heartbeatTimer);
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
      handleUnload();
      channel.close();
    },
  };
}
