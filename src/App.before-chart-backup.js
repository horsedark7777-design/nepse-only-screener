import React, { useCallback, useEffect, useState } from "react";
import "./App.css";

const API = "http://127.0.0.1:8001";

function App() {
  const [data, setData] = useState([]);
  const [fast, setFast] = useState(12);
  const [slow, setSlow] = useState(26);
  const [signal, setSignal] = useState(9);
  const [status, setStatus] = useState("ALL");
  const [aboveSma, setAboveSma] = useState(false);
  const [volumeConfirmed, setVolumeConfirmed] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [latestDate, setLatestDate] = useState("");
  const [selected, setSelected] = useState(null);

  const loadStocks = useCallback(async () => {
    if (Number(fast) <= 0 || Number(slow) <= 0 || Number(signal) <= 0) {
      setError("MACD settings must be greater than zero.");
      return;
    }
    if (Number(fast) >= Number(slow)) {
      setError("MACD Fast must be smaller than MACD Slow.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        fast: String(fast),
        slow: String(slow),
        signal: String(signal),
      });

      if (status !== "ALL") params.set("status", status);
      if (aboveSma) params.set("above_sma200", "YES");
      if (volumeConfirmed) params.set("volume_confirmed", "YES");

      const response = await fetch(`${API}/screener?${params.toString()}`);
      if (!response.ok) {
        throw new Error(`API returned HTTP ${response.status}`);
      }

      const result = await response.json();
      if (!Array.isArray(result.results)) {
        throw new Error("Unexpected API response. Please check the NEPSE API.");
      }

      setData(result.results);
      setLatestDate(
        result.results.length > 0 ? result.results[0].date || "" : ""
      );
      setSelected(null);
    } catch (err) {
      setError(
        "Cannot connect to the NEPSE API. Make sure the API is running at " +
          "http://127.0.0.1:8001. Details: " +
          err.message
      );
    } finally {
      setLoading(false);
    }
  }, [fast, slow, signal, status, aboveSma, volumeConfirmed]);

  useEffect(() => {
    loadStocks();
  }, [loadStocks]);

  const filteredStocks = data.filter((stock) =>
    String(stock.symbol || "").toLowerCase().includes(search.toLowerCase())
  );

  const formatNumber = (value) => {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }
    return Number(value).toLocaleString("en-US", {
      maximumFractionDigits: 2,
    });
  };

  const formatPrice = (value) => {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) {
      return "—";
    }
    return Number(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const buyCount = data.filter((s) => s.status === "BUY").length;
  const aboveCount = data.filter((s) => s.above_sma200 === true).length;
  const volumeCount = data.filter((s) => s.volume_confirmed === true).length;

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <div className="eyebrow">TECHNICAL MARKET ANALYSIS</div>
          <h1>NEPSE <span>STOCK SCREENER</span></h1>
          <p className="subtitle">
            MACD signals · Moving averages · Volume confirmation
          </p>
        </div>
        <div className="market-status">
          <span className="status-dot"></span>
          LOCAL API
          <small>Port 8001</small>
        </div>
      </header>

      <main>
        <section className="summary-grid">
          <div className="summary-card">
            <span>Matching stocks</span>
            <strong>{data.length}</strong>
            <small>After selected filters</small>
          </div>
          <div className="summary-card">
            <span>MACD BUY signals</span>
            <strong className="green">{buyCount}</strong>
            <small>MACD above signal line</small>
          </div>
          <div className="summary-card">
            <span>Above SMA200</span>
            <strong>{aboveCount}</strong>
            <small>Among matching stocks</small>
          </div>
          <div className="summary-card">
            <span>Volume confirmed</span>
            <strong>{volumeCount}</strong>
            <small>Volume above its 20-day average</small>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Screener settings</h2>
              <p>Change your indicators and apply filters.</p>
            </div>
            <button className="refresh-button" onClick={loadStocks} disabled={loading}>
              {loading ? "Loading..." : "↻ Refresh data"}
            </button>
          </div>

          <div className="controls">
            <label>
              MACD Fast
              <input
                type="number"
                min="1"
                value={fast}
                onChange={(e) => setFast(e.target.value)}
              />
            </label>
            <label>
              MACD Slow
              <input
                type="number"
                min="2"
                value={slow}
                onChange={(e) => setSlow(e.target.value)}
              />
            </label>
            <label>
              MACD Signal
              <input
                type="number"
                min="1"
                value={signal}
                onChange={(e) => setSignal(e.target.value)}
              />
            </label>
            <label>
              Signal filter
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="ALL">All signals</option>
                <option value="BUY">BUY</option>
                <option value="WATCH">WATCH</option>
              </select>
            </label>
          </div>

          <div className="filter-row">
            <label className="check-label">
              <input
                type="checkbox"
                checked={aboveSma}
                onChange={(e) => setAboveSma(e.target.checked)}
              />
              Price above SMA200
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={volumeConfirmed}
                onChange={(e) => setVolumeConfirmed(e.target.checked)}
              />
              Volume confirmation
            </label>
            <button className="apply-button" onClick={loadStocks} disabled={loading}>
              Apply filters
            </button>
          </div>
        </section>

        {error && (
          <div className="error-box">
            <strong>Connection or settings issue</strong>
            <p>{error}</p>
          </div>
        )}

        <section className="panel table-panel">
          <div className="panel-heading table-heading">
            <div>
              <h2>Stock results</h2>
              <p>
                {latestDate ? `Data date: ${latestDate}` : "Historical NEPSE data"}
                {" · "}
                Showing {filteredStocks.length} stocks
              </p>
            </div>
            <input
              className="search-box"
              type="search"
              placeholder="Search symbol..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Date</th>
                  <th>Close (NPR)</th>
                  <th>MACD</th>
                  <th>Signal</th>
                  <th>Histogram</th>
                  <th>EMA20</th>
                  <th>EMA50</th>
                  <th>SMA200</th>
                  <th>Volume</th>
                  <th>Vol. Avg 20</th>
                  <th>Above SMA200</th>
                  <th>Vol. Confirmed</th>
                  <th>Signal</th>
                </tr>
              </thead>
              <tbody>
                {filteredStocks.map((stock) => (
                  <tr
                    key={stock.symbol}
                    onClick={() => setSelected(stock)}
                    className={selected?.symbol === stock.symbol ? "selected-row" : ""}
                  >
                    <td className="symbol-cell">{stock.symbol}</td>
                    <td>{stock.date || "—"}</td>
                    <td>{formatPrice(stock.close)}</td>
                    <td>{formatNumber(stock.macd)}</td>
                    <td>{formatNumber(stock.signal)}</td>
                    <td className={Number(stock.histogram) >= 0 ? "green" : "red"}>
                      {formatNumber(stock.histogram)}
                    </td>
                    <td>{formatPrice(stock.ema20)}</td>
                    <td>{formatPrice(stock.ema50)}</td>
                    <td>{formatPrice(stock.sma200)}</td>
                    <td>{formatNumber(stock.volume)}</td>
                    <td>{formatNumber(stock.volume_sma20)}</td>
                    <td>
                      <span className={stock.above_sma200 ? "pill yes" : "pill no"}>
                        {stock.has_sma200
                          ? stock.above_sma200 ? "YES" : "NO"
                          : "N/A"}
                      </span>
                    </td>
                    <td>
                      <span className={stock.volume_confirmed ? "pill yes" : "pill no"}>
                        {stock.volume_confirmed ? "YES" : "NO"}
                      </span>
                    </td>
                    <td>
                      <span className={stock.status === "BUY" ? "pill buy" : "pill watch"}>
                        {stock.status || "—"}
                      </span>
                    </td>
                  </tr>
                ))}
                {!loading && filteredStocks.length === 0 && (
                  <tr>
                    <td colSpan="14" className="empty-cell">
                      {error ? "Waiting for API connection..." : "No stocks match your search or filters."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {selected && (
            <div className="selected-details">
              <div>
                <span className="eyebrow">SELECTED STOCK</span>
                <h3>{selected.symbol} <span>· NPR {formatPrice(selected.close)}</span></h3>
                <p>Latest available record: {selected.date || "—"}</p>
              </div>
              <div className="detail-metric">
                <span>MACD histogram</span>
                <strong>{formatNumber(selected.histogram)}</strong>
              </div>
              <div className="detail-metric">
                <span>Records available</span>
                <strong>{formatNumber(selected.history_records)}</strong>
              </div>
              <button className="close-button" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
          )}
        </section>

        <footer>
          <p>
            NEPSE Screener · Historical data, not a live feed. Latest available
            data date is shown above. MACD BUY is not a guarantee of future returns.
          </p>
        </footer>
      </main>
    </div>
  );
}

export default App;
