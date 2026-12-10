use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Side {
    Buy,
    Sell,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Order {
    pub id: String,
    pub symbol: String,
    pub side: Side,
    pub price_ticks: i64,
    pub quantity: f64,
    pub timestamp_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Fill {
    pub maker_order_id: String,
    pub taker_order_id: String,
    pub symbol: String,
    pub price_ticks: i64,
    pub quantity: f64,
}

pub struct OrderBook {
    pub symbol: String,
    pub bids: BTreeMap<i64, Vec<Order>>,
    pub asks: BTreeMap<i64, Vec<Order>>,
}

impl OrderBook {
    pub fn new(symbol: impl Into<String>) -> Self {
        Self {
            symbol: symbol.into(),
            bids: BTreeMap::new(),
            asks: BTreeMap::new(),
        }
    }

    pub fn submit_limit(&mut self, mut incoming: Order) -> Vec<Fill> {
        let mut fills = Vec::new();
        match incoming.side {
            Side::Buy => {
                while incoming.quantity > 1e-8 {
                    let best_ask = match self.asks.keys().next().copied() {
                        Some(p) if p <= incoming.price_ticks => p,
                        _ => break,
                    };
                    if let Some(level) = self.asks.get_mut(&best_ask) {
                        while incoming.quantity > 1e-8 && !level.is_empty() {
                            let maker = &mut level[0];
                            let traded = incoming.quantity.min(maker.quantity);
                            incoming.quantity -= traded;
                            maker.quantity -= traded;
                            fills.push(Fill {
                                maker_order_id: maker.id.clone(),
                                taker_order_id: incoming.id.clone(),
                                symbol: self.symbol.clone(),
                                price_ticks: best_ask,
                                quantity: traded,
                            });
                            if maker.quantity <= 1e-8 {
                                level.remove(0);
                            }
                        }
                        if level.is_empty() {
                            self.asks.remove(&best_ask);
                        }
                    }
                }
                if incoming.quantity > 1e-8 {
                    self.bids
                        .entry(incoming.price_ticks)
                        .or_default()
                        .push(incoming);
                }
            }
            Side::Sell => {
                while incoming.quantity > 1e-8 {
                    let best_bid = match self.bids.keys().next_back().copied() {
                        Some(p) if p >= incoming.price_ticks => p,
                        _ => break,
                    };
                    if let Some(level) = self.bids.get_mut(&best_bid) {
                        while incoming.quantity > 1e-8 && !level.is_empty() {
                            let maker = &mut level[0];
                            let traded = incoming.quantity.min(maker.quantity);
                            incoming.quantity -= traded;
                            maker.quantity -= traded;
                            fills.push(Fill {
                                maker_order_id: maker.id.clone(),
                                taker_order_id: incoming.id.clone(),
                                symbol: self.symbol.clone(),
                                price_ticks: best_bid,
                                quantity: traded,
                            });
                            if maker.quantity <= 1e-8 {
                                level.remove(0);
                            }
                        }
                        if level.is_empty() {
                            self.bids.remove(&best_bid);
                        }
                    }
                }
                if incoming.quantity > 1e-8 {
                    self.asks
                        .entry(incoming.price_ticks)
                        .or_default()
                        .push(incoming);
                }
            }
        }
        fills
    }
}

fn main() {
    let mut book = OrderBook::new("BTCUSDT");
    let _ = book.submit_limit(Order {
        id: "ask-1".into(),
        symbol: "BTCUSDT".into(),
        side: Side::Sell,
        price_ticks: 9425000,
        quantity: 0.5,
        timestamp_ms: 1733300000000,
    });
    let fills = book.submit_limit(Order {
        id: "bid-1".into(),
        symbol: "BTCUSDT".into(),
        side: Side::Buy,
        price_ticks: 9426000,
        quantity: 0.25,
        timestamp_ms: 1733300000010,
    });
    println!("Zapline Rust matching engine ready. Demo fills: {}", fills.len());
}
