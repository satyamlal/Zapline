export type OrderSide = 'buy' | 'sell';
export type OrderType = 'market' | 'limit' | 'stop';

export interface Position {
  id: string;
  symbol: string;
  side: OrderSide;
  quantity: number;
  entryPrice: number;
  leverage: number;
  margin: number;
  takeProfit?: number;
  stopLoss?: number;
  openedAt: number;
}

export interface PendingOrder {
  id: string;
  symbol: string;
  side: OrderSide;
  type: Exclude<OrderType, 'market'>;
  quantity: number;
  triggerPrice: number;
  leverage: number;
  takeProfit?: number;
  stopLoss?: number;
  createdAt: number;
}

export interface TradeRecord {
  id: string;
  symbol: string;
  side: OrderSide;
  action: 'open' | 'close';
  quantity: number;
  price: number;
  leverage: number;
  fee: number;
  realizedPnl: number;
  timestamp: number;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  targetPrice: number;
  condition: 'above' | 'below';
  triggered: boolean;
  createdAt: number;
  triggeredAt?: number;
}

export interface OrderRequest {
  symbol: string;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  price?: number;
  leverage: number;
  takeProfit?: number;
  stopLoss?: number;
}

export interface TradingState {
  balance: number; // Available virtual ZAP currency
  positions: Position[];
  pendingOrders: PendingOrder[];
  tradeHistory: TradeRecord[];
  alerts: PriceAlert[];
  walletConnected: boolean;
  walletAddress: string;
}

export const INITIAL_ZAP_BALANCE = 100000;
export const TRADING_FEE_RATE = 0.0005; // 0.05%

export function createInitialTradingState(): TradingState {
  return {
    balance: INITIAL_ZAP_BALANCE,
    positions: [],
    pendingOrders: [],
    tradeHistory: [],
    alerts: [],
    walletConnected: true,
    walletAddress: '0x3f4a...9c7e',
  };
}

export function calcPositionUnrealizedPnl(pos: Position, currentPrice: number): number {
  const diff = pos.side === 'buy' ? currentPrice - pos.entryPrice : pos.entryPrice - currentPrice;
  return diff * pos.quantity;
}

export function validateOrder(
  state: TradingState,
  req: OrderRequest,
  currentPrice: number
): { valid: true; requiredMargin: number; fee: number; execPrice: number } | { valid: false; error: string } {
  if (!req.symbol) return { valid: false, error: 'Select a valid market symbol.' };
  if (!Number.isFinite(req.quantity) || req.quantity <= 0) {
    return { valid: false, error: 'Order quantity must be greater than zero.' };
  }
  if (!Number.isFinite(req.leverage) || req.leverage < 1 || req.leverage > 20) {
    return { valid: false, error: 'Leverage must be between 1x and 20x.' };
  }

  const execPrice = req.type === 'market' ? currentPrice : (req.price ?? 0);
  if (!Number.isFinite(execPrice) || execPrice <= 0) {
    return { valid: false, error: 'Enter a valid positive trigger price.' };
  }

  const notional = execPrice * req.quantity;
  const requiredMargin = notional / req.leverage;
  const fee = notional * TRADING_FEE_RATE;
  const totalNeeded = requiredMargin + fee;

  if (totalNeeded > state.balance) {
    return {
      valid: false,
      error: `Insufficient ZAP balance. Need ${totalNeeded.toFixed(2)} ZAP, available ${state.balance.toFixed(2)} ZAP.`,
    };
  }

  return { valid: true, requiredMargin, fee, execPrice };
}

export function placeOrder(
  state: TradingState,
  req: OrderRequest,
  currentPrice: number,
  nowMs = Date.now()
): { state: TradingState; error?: string; message?: string } {
  const check = validateOrder(state, req, currentPrice);
  if (!check.valid) {
    return { state, error: check.error };
  }

  const idSuffix = `${nowMs}-${Math.floor(Math.random() * 10000)}`;

  if (req.type !== 'market') {
    const order: PendingOrder = {
      id: `ord-${idSuffix}`,
      symbol: req.symbol,
      side: req.side,
      type: req.type,
      quantity: req.quantity,
      triggerPrice: check.execPrice,
      leverage: req.leverage,
      takeProfit: req.takeProfit,
      stopLoss: req.stopLoss,
      createdAt: nowMs,
    };
    return {
      state: {
        ...state,
        pendingOrders: [order, ...state.pendingOrders],
      },
      message: `${req.type.toUpperCase()} ${req.side.toUpperCase()} placed for ${req.quantity} ${req.symbol} @ ${check.execPrice}`,
    };
  }

  const position: Position = {
    id: `pos-${idSuffix}`,
    symbol: req.symbol,
    side: req.side,
    quantity: req.quantity,
    entryPrice: check.execPrice,
    leverage: req.leverage,
    margin: check.requiredMargin,
    takeProfit: req.takeProfit,
    stopLoss: req.stopLoss,
    openedAt: nowMs,
  };

  const record: TradeRecord = {
    id: `trd-${idSuffix}`,
    symbol: req.symbol,
    side: req.side,
    action: 'open',
    quantity: req.quantity,
    price: check.execPrice,
    leverage: req.leverage,
    fee: check.fee,
    realizedPnl: 0,
    timestamp: nowMs,
  };

  return {
    state: {
      ...state,
      balance: Math.max(0, state.balance - check.requiredMargin - check.fee),
      positions: [position, ...state.positions],
      tradeHistory: [record, ...state.tradeHistory].slice(0, 120),
    },
    message: `Filled ${req.side.toUpperCase()} ${req.quantity} ${req.symbol} @ ${check.execPrice}`,
  };
}

export function closePosition(
  state: TradingState,
  positionId: string,
  currentPrice: number,
  nowMs = Date.now()
): { state: TradingState; realizedPnl: number } {
  const target = state.positions.find((p) => p.id === positionId);
  if (!target) return { state, realizedPnl: 0 };

  const grossPnl = calcPositionUnrealizedPnl(target, currentPrice);
  const fee = currentPrice * target.quantity * TRADING_FEE_RATE;
  const realizedPnl = grossPnl - fee;
  const returnedCash = Math.max(0, target.margin + realizedPnl);

  const record: TradeRecord = {
    id: `trd-close-${nowMs}-${Math.floor(Math.random() * 10000)}`,
    symbol: target.symbol,
    side: target.side,
    action: 'close',
    quantity: target.quantity,
    price: currentPrice,
    leverage: target.leverage,
    fee,
    realizedPnl,
    timestamp: nowMs,
  };

  return {
    state: {
      ...state,
      balance: state.balance + returnedCash,
      positions: state.positions.filter((p) => p.id !== positionId),
      tradeHistory: [record, ...state.tradeHistory].slice(0, 120),
    },
    realizedPnl,
  };
}

export function cancelPendingOrder(state: TradingState, orderId: string): TradingState {
  return {
    ...state,
    pendingOrders: state.pendingOrders.filter((o) => o.id !== orderId),
  };
}

export function addPriceAlert(
  state: TradingState,
  symbol: string,
  targetPrice: number,
  currentPrice: number,
  nowMs = Date.now()
): TradingState {
  const condition: 'above' | 'below' = targetPrice >= currentPrice ? 'above' : 'below';
  const alert: PriceAlert = {
    id: `alt-${nowMs}-${Math.floor(Math.random() * 10000)}`,
    symbol,
    targetPrice,
    condition,
    triggered: false,
    createdAt: nowMs,
  };
  return {
    ...state,
    alerts: [alert, ...state.alerts],
  };
}

export function removePriceAlert(state: TradingState, alertId: string): TradingState {
  return {
    ...state,
    alerts: state.alerts.filter((a) => a.id !== alertId),
  };
}

export function processPriceTickForAccount(
  state: TradingState,
  symbol: string,
  price: number,
  nowMs = Date.now()
): { state: TradingState; events: string[] } {
  let nextState = state;
  const events: string[] = [];

  // 1. Evaluate pending limit/stop orders for this symbol
  const remainingOrders: PendingOrder[] = [];
  const ordersToFill: PendingOrder[] = [];

  for (const order of nextState.pendingOrders) {
    if (order.symbol !== symbol) {
      remainingOrders.push(order);
      continue;
    }
    const shouldFill =
      (order.type === 'limit' && order.side === 'buy' && price <= order.triggerPrice) ||
      (order.type === 'limit' && order.side === 'sell' && price >= order.triggerPrice) ||
      (order.type === 'stop' && order.side === 'buy' && price >= order.triggerPrice) ||
      (order.type === 'stop' && order.side === 'sell' && price <= order.triggerPrice);

    if (shouldFill) {
      ordersToFill.push(order);
    } else {
      remainingOrders.push(order);
    }
  }

  if (ordersToFill.length > 0) {
    nextState = { ...nextState, pendingOrders: remainingOrders };
    for (const ord of ordersToFill) {
      const filled = placeOrder(
        nextState,
        {
          symbol: ord.symbol,
          side: ord.side,
          type: 'market',
          quantity: ord.quantity,
          leverage: ord.leverage,
          takeProfit: ord.takeProfit,
          stopLoss: ord.stopLoss,
        },
        price,
        nowMs
      );
      if (!filled.error) {
        nextState = filled.state;
        events.push(`${ord.type.toUpperCase()} ${ord.side.toUpperCase()} ${ord.symbol} filled @ ${price}`);
      }
    }
  }

  // 2. Evaluate TP/SL on open positions
  const toClose: { id: string; reason: string }[] = [];
  for (const pos of nextState.positions) {
    if (pos.symbol !== symbol) continue;
    if (pos.side === 'buy') {
      if (pos.takeProfit && price >= pos.takeProfit) toClose.push({ id: pos.id, reason: 'TP' });
      else if (pos.stopLoss && price <= pos.stopLoss) toClose.push({ id: pos.id, reason: 'SL' });
    } else {
      if (pos.takeProfit && price <= pos.takeProfit) toClose.push({ id: pos.id, reason: 'TP' });
      else if (pos.stopLoss && price >= pos.stopLoss) toClose.push({ id: pos.id, reason: 'SL' });
    }
  }
  for (const item of toClose) {
    const res = closePosition(nextState, item.id, price, nowMs);
    nextState = res.state;
    events.push(`${item.reason} hit on ${symbol} (${res.realizedPnl >= 0 ? '+' : ''}${res.realizedPnl.toFixed(2)} ZAP)`);
  }

  // 3. Evaluate Price Alerts
  let alertsChanged = false;
  const updatedAlerts = nextState.alerts.map((a) => {
    if (a.triggered || a.symbol !== symbol) return a;
    const hit =
      (a.condition === 'above' && price >= a.targetPrice) ||
      (a.condition === 'below' && price <= a.targetPrice);
    if (hit) {
      alertsChanged = true;
      events.push(`Alert triggered: ${symbol} crossed ${a.targetPrice}`);
      return { ...a, triggered: true, triggeredAt: nowMs };
    }
    return a;
  });
  if (alertsChanged) {
    nextState = { ...nextState, alerts: updatedAlerts };
  }

  return { state: nextState, events };
}

export interface AccountMetrics {
  availableBalance: number;
  marginUsed: number;
  unrealizedPnl: number;
  realizedPnl: number;
  equity: number;
  winRate: number;
  closedTrades: number;
}

export function computeAccountMetrics(
  state: TradingState,
  priceMap: Record<string, number>
): AccountMetrics {
  let marginUsed = 0;
  let unrealizedPnl = 0;

  for (const pos of state.positions) {
    marginUsed += pos.margin;
    const price = priceMap[pos.symbol] ?? pos.entryPrice;
    unrealizedPnl += calcPositionUnrealizedPnl(pos, price);
  }

  const closed = state.tradeHistory.filter((t) => t.action === 'close');
  const realizedPnl = closed.reduce((sum, t) => sum + t.realizedPnl, 0);
  const wins = closed.filter((t) => t.realizedPnl > 0).length;
  const winRate = closed.length > 0 ? (wins / closed.length) * 100 : 0;

  return {
    availableBalance: state.balance,
    marginUsed,
    unrealizedPnl,
    realizedPnl,
    equity: state.balance + marginUsed + unrealizedPnl,
    winRate,
    closedTrades: closed.length,
  };
}
