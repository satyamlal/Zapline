# Zapline

**Zapline** is a Royal Violet multi-screen **stock and crypto paper-trading terminal** built with Next.js, React, and Tailwind CSS, backed by an optional Go market feed, Rust matching engine, and Redis/PostgreSQL cache layer.

## What This Project Is About

- **Multi-Screen Trading Terminal (`/trade`)**: Interactive candlestick and line charts with TradingView-style drawing tools, technical indicators, live watchlist (NIFTY 50 + 50 crypto pairs), order book, and instant order ticket.
- **Virtual `ZAP` Paper Trading (`/portfolio`)**: Risk-free simulated trading wallet (`ZAP` balance), open positions tracking, equity curve, realized/unrealized PnL, and order history.
- **Live Markets Explorer (`/markets`)**: Real-time market overview covering the NIFTY 50 benchmark and 50 crypto pairs with 24h changes, highs/lows, and volume.
- **High-Performance Architecture**: Next.js App Router frontend with an in-memory/Redis market cache (`server/cache/redis.ts`) and optional standalone Go (`market-feed-go`) and Rust (`matching-engine-rust`) microservices.

---

## Screenshots

### 1. Landing & Live Preview (`/`)
![Zapline Home](docs/screenshots/home.png)

### 2. Multi-Screen Trading Terminal (`/trade`)
![Zapline Trading Terminal](docs/screenshots/terminal.png)

### 3. Live Markets Explorer (`/markets`)
![Zapline Markets](docs/screenshots/markets.png)

### 4. Portfolio & Virtual ZAP Wallet (`/portfolio`)
![Zapline Portfolio](docs/screenshots/portfolio.png)
