package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"sync"
	"time"
)

type MarketTick struct {
	Symbol    string  `json:"symbol"`
	Category  string  `json:"category"`
	Price     float64 `json:"price"`
	Change24h float64 `json:"change24h"`
	Volume24h float64 `json:"volume24h"`
	Source    string  `json:"source"`
	Timestamp int64   `json:"timestamp"`
}

type binanceTickerRow struct {
	Symbol             string `json:"symbol"`
	LastPrice          string `json:"lastPrice"`
	PriceChangePercent string `json:"priceChangePercent"`
	QuoteVolume        string `json:"quoteVolume"`
	CloseTime          int64  `json:"closeTime"`
}

type yahooChartResp struct {
	Chart struct {
		Result []struct {
			Meta struct {
				RegularMarketPrice  float64 `json:"regularMarketPrice"`
				ChartPreviousClose  float64 `json:"chartPreviousClose"`
				RegularMarketVolume float64 `json:"regularMarketVolume"`
				RegularMarketTime   int64   `json:"regularMarketTime"`
			} `json:"meta"`
		} `json:"result"`
	} `json:"chart"`
}

type FeedHub struct {
	mu        sync.RWMutex
	client    *http.Client
	ticks     map[string]MarketTick
	redisAddr string
}

func NewFeedHub(redisAddr string) *FeedHub {
	return &FeedHub{
		client:    &http.Client{Timeout: 8 * time.Second},
		ticks:     make(map[string]MarketTick),
		redisAddr: redisAddr,
	}
}

// publishRedisRESP writes snapshot & publishes tick updates to Redis via RESP2 TCP without extra deps.
func (h *FeedHub) publishRedisRESP(key string, payload []byte) {
	if h.redisAddr == "" {
		return
	}
	conn, err := net.DialTimeout("tcp", h.redisAddr, 600*time.Millisecond)
	if err != nil {
		return
	}
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(600 * time.Millisecond))

	setCmd := fmt.Sprintf("*5\r\n$3\r\nSET\r\n$%d\r\n%s\r\n$%d\r\n%s\r\n$2\r\nPX\r\n$4\r\n3000\r\n",
		len(key), key, len(payload), string(payload))
	pubCmd := fmt.Sprintf("*3\r\n$7\r\nPUBLISH\r\n$20\r\nzapline:ticks:stream\r\n$%d\r\n%s\r\n",
		len(payload), string(payload))
	_, _ = conn.Write([]byte(setCmd + pubCmd))
}

func (h *FeedHub) pollOnce() {
	symbols := `["BTCUSDT","ETHUSDT","SOLUSDT","BNBUSDT","XRPUSDT","ADAUSDT","AVAXUSDT","DOGEUSDT","LINKUSDT","DOTUSDT"]`
	binanceURL := "https://data-api.binance.vision/api/v3/ticker/24hr?symbols=" + url.QueryEscape(symbols)
	if resp, err := h.client.Get(binanceURL); err == nil {
		defer resp.Body.Close()
		var rows []binanceTickerRow
		if err := json.NewDecoder(resp.Body).Decode(&rows); err == nil {
			h.mu.Lock()
			for _, r := range rows {
				price, err1 := strconv.ParseFloat(r.LastPrice, 64)
				chg, _ := strconv.ParseFloat(r.PriceChangePercent, 64)
				vol, _ := strconv.ParseFloat(r.QuoteVolume, 64)
				if err1 != nil || price <= 0 {
					continue
				}
				h.ticks[r.Symbol] = MarketTick{
					Symbol:    r.Symbol,
					Category:  "crypto",
					Price:     price,
					Change24h: chg,
					Volume24h: vol,
					Source:    "Binance Spot",
					Timestamp: r.CloseTime,
				}
			}
			h.mu.Unlock()
		}
	}

	req, err := http.NewRequest("GET", "https://query1.finance.yahoo.com/v8/finance/chart/%5ENSEI?interval=1m&range=1d", nil)
	if err == nil {
		req.Header.Set("User-Agent", "Mozilla/5.0 ZaplineMarketFeed/1.0")
		if resp, err := h.client.Do(req); err == nil {
			defer resp.Body.Close()
			var y yahooChartResp
			if err := json.NewDecoder(resp.Body).Decode(&y); err == nil && len(y.Chart.Result) > 0 {
				meta := y.Chart.Result[0].Meta
				if meta.RegularMarketPrice > 0 {
					chg := 0.0
					if meta.ChartPreviousClose > 0 {
						chg = ((meta.RegularMarketPrice - meta.ChartPreviousClose) / meta.ChartPreviousClose) * 100
					}
					h.mu.Lock()
					h.ticks["NIFTY50"] = MarketTick{
						Symbol:    "NIFTY50",
						Category:  "index",
						Price:     meta.RegularMarketPrice,
						Change24h: chg,
						Volume24h: meta.RegularMarketVolume,
						Source:    "NSE / Yahoo Finance",
						Timestamp: meta.RegularMarketTime * 1000,
					}
					h.mu.Unlock()
				}
			}
		}
	}

	h.mu.RLock()
	snapshot, err := json.Marshal(h.ticks)
	h.mu.RUnlock()
	if err == nil && len(snapshot) > 2 {
		go h.publishRedisRESP("zapline:go:tickers", snapshot)
	}
}

func (h *FeedHub) StartLivePoller() {
	h.pollOnce()
	ticker := time.NewTicker(3 * time.Second)
	go func() {
		for range ticker.C {
			h.pollOnce()
		}
	}()
}

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8081"
	}
	redisAddr := os.Getenv("REDIS_ADDR")

	hub := NewFeedHub(redisAddr)
	hub.StartLivePoller()

	http.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(map[string]string{
			"status":  "ok",
			"service": "zapline-market-feed-go",
		})
	})

	http.HandleFunc("/api/ticks", func(w http.ResponseWriter, r *http.Request) {
		hub.mu.RLock()
		defer hub.mu.RUnlock()
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "public, max-age=1, s-maxage=2, stale-while-revalidate=8")
		w.Header().Set("CDN-Cache-Control", "public, max-age=2, stale-while-revalidate=8")
		_ = json.NewEncoder(w).Encode(hub.ticks)
	})

	log.Printf("Zapline Go live market-feed listening on :%s (redis=%s)", port, redisAddr)
	log.Fatal(http.ListenAndServe(":"+port, nil))
}
