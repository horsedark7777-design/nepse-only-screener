
import React, { useState } from "react";

const API = "http://127.0.0.1:8000";

const panelStyle = {
  background: "#111c2c",
  border: "1px solid #28384d",
  borderRadius: 12,
  padding: 16,
  marginBottom: 15,
  color: "#e7edf7",
};

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  background: "#0c1727",
  color: "#e7edf7",
  border: "1px solid #28384d",
  borderRadius: 7,
  padding: 9,
};

const buttonStyle = {
  background: "#1765a7",
  color: "#ffffff",
  border: "1px solid #3289d2",
  borderRadius: 7,
  padding: "10px 15px",
  cursor: "pointer",
  fontWeight: 700,
};

function money(value) {
  const number = Number(value);
  return Number.isFinite(number)
    ? number.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "—";
}

function percent(value) {
  const number = Number(value);
  return Number.isFinite(number) ? `${number.toFixed(2)}%` : "—";
}

function ResultMetric({ label, value, color }) {
  return (
    <div
      style={{
        background: "#172438",
        border: "1px solid #28384d",
        borderRadius: 9,
        padding: 12,
        minWidth: 0,
      }}
    >
      <div style={{ color: "#91a2b8", fontSize: 12 }}>{label}</div>
      <div
        style={{
          color: color || "#e7edf7",
          fontSize: 20,
          fontWeight: 800,
          marginTop: 7,
          overflowWrap: "anywhere",
        }}
      >
        {value}
      </div>
    </div>
  );
}

export default function BacktestPanel({ symbol, settings }) {
  const [capital, setCapital] = useState("10000");
  const [fee, setFee] = useState("0.1");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function runBacktest() {
    const startingCapital = Number(capital);
    const feePct = Number(fee);

    if (!symbol) {
      setError("Select a stock first.");
      return;
    }

    if (
      !Number.isFinite(startingCapital) ||
      startingCapital <= 0 ||
      startingCapital > 1000000000
    ) {
      setError("Enter starting capital greater than 0 and no more than 1,000,000,000.");
      return;
    }

    if (!Number.isFinite(feePct) || feePct < 0 || feePct > 5) {
      setError("Fee must be between 0 and 5 percent.");
      return;
    }

    const query = new URLSearchParams({
      timeframe: settings.timeframe,
      fast: String(settings.fast),
      slow: String(settings.slow),
      signal: String(settings.signal),
      price_source: settings.priceSource,
      ma_type: settings.maType,
      initial_capital: String(startingCapital),
      fee_pct: String(feePct),
    });

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch(
        `${API}/backtest/${encodeURIComponent(symbol)}?${query.toString()}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || `Request failed (${response.status})`);
      }

      setResult(data);
    } catch (err) {
      setError(
        `${err.message || "Unable to run backtest"}. Check that the backend is running.`
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section style={panelStyle}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h2 style={{ margin: "0 0 7px", fontSize: 18 }}>
            Historical Strategy Backtest
          </h2>
          <div style={{ color: "#91a2b8", fontSize: 12, lineHeight: 1.6 }}>
            Test MACD crossover entries and exits against historical prices.
          </div>
        </div>
        <div style={{ color: "#56aaff", fontWeight: 800 }}>
          {symbol || "No stock selected"}
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
          gap: 12,
          marginTop: 16,
        }}
      >
        <label style={{ color: "#91a2b8", fontSize: 12 }}>
          Starting capital (USD)
          <input
            style={{ ...inputStyle, marginTop: 6 }}
            type="number"
            min="1"
            max="1000000000"
            value={capital}
            onChange={(event) => setCapital(event.target.value)}
          />
        </label>

        <label style={{ color: "#91a2b8", fontSize: 12 }}>
          Fee per side (%)
          <input
            style={{ ...inputStyle, marginTop: 6 }}
            type="number"
            min="0"
            max="5"
            step="0.01"
            value={fee}
            onChange={(event) => setFee(event.target.value)}
          />
        </label>

        <div
          style={{
            background: "#172438",
            borderRadius: 8,
            padding: 10,
            fontSize: 12,
          }}
        >
          <div style={{ color: "#91a2b8" }}>Timeframe</div>
          <strong>{settings.timeframe}</strong>
          <div style={{ color: "#91a2b8", marginTop: 7 }}>MACD settings</div>
          <strong>
            {settings.fast} / {settings.slow} / {settings.signal}
          </strong>
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <button
          style={{ ...buttonStyle, opacity: loading ? 0.65 : 1 }}
          onClick={runBacktest}
          disabled={loading}
        >
          {loading ? "Running backtest..." : `Run Backtest — ${symbol}`}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            marginTop: 14,
            padding: 12,
            borderRadius: 8,
            background: "#461d2b",
            color: "#ffd9e0",
            fontSize: 13,
            overflowWrap: "anywhere",
          }}
        >
          {error}
        </div>
      )}

      {result && (
        <div style={{ marginTop: 20 }}>
          <h3 style={{ fontSize: 15 }}>Backtest Results</h3>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
              gap: 10,
            }}
          >
            <ResultMetric
              label="Final equity"
              value={money(result.final_equity)}
            />
            <ResultMetric
              label="Strategy return"
              value={percent(result.total_return_pct)}
              color={Number(result.total_return_pct) >= 0 ? "#24d6a0" : "#ff657a"}
            />
            <ResultMetric
              label="Buy & hold return"
              value={percent(result.buy_hold_return_pct)}
            />
            <ResultMetric
              label="Completed trades"
              value={result.completed_trades ?? "—"}
            />
            <ResultMetric
              label="Win rate"
              value={percent(result.win_rate_pct)}
            />
            <ResultMetric
              label="Maximum drawdown"
              value={percent(result.max_drawdown_pct)}
              color="#ff657a"
            />
          </div>

          <div
            style={{
              marginTop: 12,
              color: "#91a2b8",
              fontSize: 12,
              lineHeight: 1.8,
            }}
          >
            <div>
              <strong style={{ color: "#e7edf7" }}>Test period:</strong>{" "}
              {result.first_date || "—"} to {result.last_date || "—"}
            </div>
            <div>
              <strong style={{ color: "#e7edf7" }}>Bars tested:</strong>{" "}
              {result.bars_tested ?? "—"}
            </div>
            <div>
              <strong style={{ color: "#e7edf7" }}>Winning / losing trades:</strong>{" "}
              {result.winning_trades ?? "—"} / {result.losing_trades ?? "—"}
            </div>
            <div>
              <strong style={{ color: "#e7edf7" }}>Compared with buy & hold:</strong>{" "}
              {percent(result.outperformance_pct_points)} percentage points
            </div>
          </div>

          {Array.isArray(result.trades) && result.trades.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <h3 style={{ fontSize: 14 }}>Completed Trades</h3>
              <div style={{ overflowX: "auto", maxHeight: 360 }}>
                <table
                  style={{
                    borderCollapse: "collapse",
                    width: "100%",
                    minWidth: 650,
                    fontSize: 12,
                    whiteSpace: "nowrap",
                  }}
                >
                  <thead>
                    <tr style={{ background: "#202f44" }}>
                      {[
                        "Entry date",
                        "Exit date",
                        "Entry cost",
                        "Exit value",
                        "Profit",
                        "Return",
                      ].map((heading) => (
                        <th
                          key={heading}
                          style={{
                            padding: 10,
                            textAlign: "right",
                            borderBottom: "1px solid #28384d",
                          }}
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.trades.map((trade, index) => (
                      <tr key={`${trade.entry_date}-${index}`}>
                        <td style={{ padding: 9 }}>{trade.entry_date}</td>
                        <td style={{ padding: 9 }}>{trade.exit_date}</td>
                        <td style={{ padding: 9, textAlign: "right" }}>
                          {money(trade.entry_cost)}
                        </td>
                        <td style={{ padding: 9, textAlign: "right" }}>
                          {money(trade.exit_value)}
                        </td>
                        <td
                          style={{
                            padding: 9,
                            textAlign: "right",
                            color: Number(trade.profit) >= 0 ? "#24d6a0" : "#ff657a",
                          }}
                        >
                          {money(trade.profit)}
                        </td>
                        <td
                          style={{
                            padding: 9,
                            textAlign: "right",
                            color: Number(trade.return_pct) >= 0 ? "#24d6a0" : "#ff657a",
                          }}
                        >
                          {percent(trade.return_pct)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div
            style={{
              marginTop: 14,
              color: "#91a2b8",
              fontSize: 11,
              lineHeight: 1.7,
            }}
          >
            Educational historical simulation, not investment advice. Results
            depend on the data and assumptions used. Past performance does not
            predict future results.
          </div>
        </div>
      )}
    </section>
  );
}
