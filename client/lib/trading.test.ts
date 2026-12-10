import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_ZAP_BALANCE,
  createInitialTradingState,
  validateOrder,
  placeOrder,
  closePosition,
  processPriceTickForAccount,
  addPriceAlert,
  computeAccountMetrics,
} from './trading';

test('order validation rejects zero qty and insufficient ZAP balance', () => {
  const state = createInitialTradingState();
  const badQty = validateOrder(state, {
    symbol: 'BTCUSDT',
    side: 'buy',
    type: 'market',
    quantity: 0,
    leverage: 2,
  }, 96000);
  assert.equal(badQty.valid, false);

  const tooBig = validateOrder(state, {
    symbol: 'BTCUSDT',
    side: 'buy',
    type: 'market',
    quantity: 100,
    leverage: 1,
  }, 96000);
  assert.equal(tooBig.valid, false);
});

test('market buy opens position, deducts margin+fee, and closing realizes exact P&L', () => {
  const base = {
    ...createInitialTradingState(),
    balance: INITIAL_ZAP_BALANCE,
    positions: [],
    pendingOrders: [],
    tradeHistory: [],
    alerts: [],
  };

  const res = placeOrder(
    base,
    { symbol: 'NIFTY50', side: 'buy', type: 'market', quantity: 2, leverage: 5 },
    24000,
    1000
  );
  assert.equal(res.error, undefined);
  assert.equal(res.state.positions.length, 1);

  // Notional = 48,000, Margin = 9,600, Fee = 24
  assert.equal(res.state.positions[0].margin, 9600);
  assert.ok(Math.abs(res.state.balance - (INITIAL_ZAP_BALANCE - 9624)) < 1e-6);

  // Price rises to 25,000 (+2,000 gross profit, exit fee = 25 -> +1,975 realized)
  const closed = closePosition(res.state, res.state.positions[0].id, 25000, 2000);
  assert.equal(closed.state.positions.length, 0);
  assert.ok(Math.abs(closed.realizedPnl - 1975) < 1e-6);
  assert.ok(Math.abs(closed.state.balance - (INITIAL_ZAP_BALANCE - 24 + 1975)) < 1e-6);
});

test('limit order auto-fills on tick and price alerts trigger accurately', () => {
  const base = {
    ...createInitialTradingState(),
    balance: INITIAL_ZAP_BALANCE,
    positions: [],
    pendingOrders: [],
    tradeHistory: [],
    alerts: [],
  };

  const placed = placeOrder(
    base,
    { symbol: 'ETHUSDT', side: 'buy', type: 'limit', quantity: 1, price: 3500, leverage: 2 },
    3650,
    1000
  );
  assert.equal(placed.state.pendingOrders.length, 1);
  assert.equal(placed.state.positions.length, 0);

  const withAlert = addPriceAlert(placed.state, 'ETHUSDT', 3520, 3650, 1100);
  assert.equal(withAlert.alerts[0].condition, 'below');

  // Tick above limit -> stays pending
  const tick1 = processPriceTickForAccount(withAlert, 'ETHUSDT', 3600, 1200);
  assert.equal(tick1.state.pendingOrders.length, 1);
  assert.equal(tick1.state.alerts[0].triggered, false);

  // Tick at 3490 -> triggers alert AND fills buy limit
  const tick2 = processPriceTickForAccount(tick1.state, 'ETHUSDT', 3490, 1300);
  assert.equal(tick2.state.pendingOrders.length, 0);
  assert.equal(tick2.state.positions.length, 1);
  assert.equal(tick2.state.alerts[0].triggered, true);

  const metrics = computeAccountMetrics(tick2.state, { ETHUSDT: 3590 });
  assert.ok(metrics.unrealizedPnl > 99);
});
