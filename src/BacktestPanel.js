import React, { useState } from "react";

const API = "http://127.0.0.1:8001";

const BUY = [
  "WATCHLIST TO BUY",
  "BUY",
  "STRONG BUY",
  "MUST BUY"
];
const SELL = [
  "WATCHLIST TO SELL",
  "SELL",
  "STRONG SELL",
  "MUST SELL"
];

const today = new Date();
const dateText = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fiveYearsAgo = new Date();
fiveYearsAgo.setFullYear(fiveYearsAgo.getFullYear() - 5);

const fieldStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "9px",
  borderRadius: 6,
  border: "1px solid #555",
  background: "#171717",
  color: "#fff"
};
const labelStyle = {
  display: "block",
  fontSize: 13,
  marginBottom: 5,
  color: "inherit"
};
const cardStyle = {
  padding: 14,
  border: "1px solid #5555",
  borderRadius: 9,
  minWidth: 0
};

function Metric({ label, value }) {
  return (
    <div style={cardStyle}>
      <div style={{ fontSize: 12, opacity: 0.75 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, marginTop: 6, overflowWrap: "anywhere" }}>
        {value}
      </div>
    </div>
  );
}

function ReturnsTable({ title, rows }) {
  return (
    <div style={{ marginTop: 18 }}>
      <h3>{title}</h3>
      {!rows?.length ? <p>No period results.</p> : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }}>
            <thead>
              <tr>
                {["Period", "Start Equity", "End Equity", "P/L", "Return %"].map(h =>
                  <th key={h} style={{ padding: 8, textAlign: "right", borderBottom: "1px solid #777" }}>{h}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.period}-${i}`}>
                  <td style={{ padding: 8 }}>{r.period}</td>
                  <td style={{ padding: 8, textAlign: "right" }}>{Number(r.start_equity).toLocaleString()}</td>
                  <td style={{ padding: 8, textAlign: "right" }}>{Number(r.end_equity).toLocaleString()}</td>
                  <td style={{ padding: 8, textAlign: "right" }}>{Number(r.pnl).toLocaleString()}</td>
                  <td style={{ padding: 8, textAlign: "right" }}>{r.return_pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function BacktestPanel() {
  const [form, setForm] = useState({
    start_date: dateText(fiveYearsAgo),
    end_date: dateText(today),
    starting_capital: "1000000",
    symbols: "ALL",
    fast: "12",
    slow: "26",
    signal: "9",
    price_source: "CLOSE",
    compounding: true,
    risk_management: true,
    risk_per_trade_pct: "1",
    allocation_pct: "10",
    stop_loss_pct: "5",
    take_profit_pct: "0",
    fee_pct: "0.4",
    slippage_pct: "0.1",
    max_positions: "10"
  });
  const [buySignals, setBuySignals] = useState(["BUY", "STRONG BUY", "MUST BUY"]);
  const [sellSignals, setSellSignals] = useState(["SELL", "STRONG SELL", "MUST SELL"]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [section, setSection] = useState("monthly");

  const update = (key, value) => setForm(prev => ({ ...prev, [key]: value }));
  const toggle = (list, setList, item) =>
    setList(prev => prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]);

  async function runBacktest(e) {
    e.preventDefault();
    setError("");
    setResult(null);
    if (!buySignals.length && !sellSignals.length) {
      setError("Select at least one buy or sell signal.");
      return;
    }
    if (form.end_date < form.start_date) {
      setError("End date must be on or after start date.");
      return;
    }
    if (form.risk_management && Number(form.stop_loss_pct) <= 0) {
      setError("Risk Management requires a stop-loss greater than 0%.");
      return;
    }
    setLoading(true);
    try {
      const payload = {
        ...form,
        starting_capital: Number(form.starting_capital),
        symbols: form.symbols.split(",").map(s => s.trim().toUpperCase()).filter(Boolean),
        fast: Number(form.fast),
        slow: Number(form.slow),
        signal: Number(form.signal),
        risk_per_trade_pct: Number(form.risk_per_trade_pct),
        allocation_pct: Number(form.allocation_pct),
        stop_loss_pct: Number(form.stop_loss_pct),
        take_profit_pct: Number(form.take_profit_pct),
        fee_pct: Number(form.fee_pct),
        slippage_pct: Number(form.slippage_pct),
        max_positions: Number(form.max_positions),
        buy_signals: buySignals,
        sell_signals: sellSignals
      };
      const response = await fetch(`${API}/backtest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || `Request failed (${response.status})`);
      setResult(body);
      setSection("monthly");
    } catch (err) {
      setError(`${err.message}. Check that the NEPSE API is running on port 8001.`);
    } finally {
      setLoading(false);
    }
  }

  const money = n => `NPR ${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const summary = result?.summary;

  return (
    <section style={{ margin: "24px 0", padding: 18, border: "1px solid #7776", borderRadius: 12 }}>
      <h2 style={{ marginTop: 0 }}>NEPSE Portfolio Backtesting</h2>
      <p style={{ opacity: 0.8, fontSize: 13 }}>
        Historical simulation only. Signals are calculated from historical candles and orders execute at the next available session's open.
      </p>

      <form onSubmit={runBacktest}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          {[
            ["Start date", "start_date", "date"],
            ["End date", "end_date", "date"],
            ["Starting capital (NPR)", "starting_capital", "number"],
            ["Symbols (ALL or comma-separated)", "symbols", "text"],
            ["MACD fast", "fast", "number"],
            ["MACD slow", "slow", "number"],
            ["MACD signal", "signal", "number"],
            ["Allocation per position (%)", "allocation_pct", "number"],
            ["Risk per trade (%)", "risk_per_trade_pct", "number"],
            ["Stop-loss (%)", "stop_loss_pct", "number"],
            ["Take-profit (%) — 0 disables", "take_profit_pct", "number"],
            ["Transaction fee (%) per side", "fee_pct", "number"],
            ["Slippage (%) per side", "slippage_pct", "number"],
            ["Maximum open positions", "max_positions", "number"]
          ].map(([label, key, type]) => (
            <label key={key} style={labelStyle}>
              {label}
              <input
                required
                type={type}
                value={form[key]}
                min={type === "number" ? 0 : undefined}
                step={type === "number" ? "any" : undefined}
                onChange={e => update(key, e.target.value)}
                style={fieldStyle}
              />
            </label>
          ))}

          <label style={labelStyle}>
            MACD price source
            <select value={form.price_source} onChange={e => update("price_source", e.target.value)} style={fieldStyle}>
              {["CLOSE", "OPEN", "HIGH", "LOW", "HL2", "HLC3", "OHLC4"].map(x => <option key={x}>{x}</option>)}
            </select>
          </label>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 18, margin: "18px 0" }}>
          <label><input type="checkbox" checked={form.compounding} onChange={e => update("compounding", e.target.checked)} /> Compounding ON</label>
          <label><input type="checkbox" checked={form.risk_management} onChange={e => update("risk_management", e.target.checked)} /> Risk Management ON</label>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 16 }}>
          {[[BUY, buySignals, setBuySignals, "Buy signals"], [SELL, sellSignals, setSellSignals, "Sell signals"]].map(([options, selected, setter, title]) => (
            <div key={title} style={cardStyle}>
              <strong>{title}</strong>
              {options.map(s => (
                <label key={s} style={{ display: "block", marginTop: 10, fontSize: 13 }}>
                  <input type="checkbox" checked={selected.includes(s)} onChange={() => toggle(selected, setter, s)} /> {s}
                </label>
              ))}
            </div>
          ))}
        </div>

        <button type="submit" disabled={loading} style={{
          marginTop: 18, padding: "12px 20px", border: 0, borderRadius: 7,
          cursor: loading ? "wait" : "pointer", fontWeight: 700
        }}>
          {loading ? "Running backtest..." : "Run Backtest"}
        </button>
      </form>

      {error && <div role="alert" style={{ marginTop: 16, padding: 12, border: "1px solid #c44", borderRadius: 7, color: "#e66" }}>{error}</div>}

      {summary && (
        <div style={{ marginTop: 24 }}>
          <h3>Backtest Results</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 10 }}>
            <Metric label="Final equity" value={money(summary.final_equity)} />
            <Metric label="Net profit / loss" value={money(summary.net_profit)} />
            <Metric label="Total return" value={`${summary.total_return_pct}%`} />
            <Metric label="Maximum drawdown" value={`${summary.max_drawdown_pct}%`} />
            <Metric label="Closed trades" value={summary.closed_trades} />
            <Metric label="Win rate" value={`${summary.win_rate_pct}%`} />
            <Metric label="Open positions" value={summary.open_positions} />
            <Metric label="Stocks tested" value={summary.symbols_tested} />
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 20 }}>
            {[
              ["monthly", "Monthly returns"],
              ["quarterly", "Quarterly returns"],
              ["annual", "Annual returns"],
              ["trades", "Trade history"],
              ["open", "Open positions"],
              ["equity", "Equity curve"]
            ].map(([key, title]) => (
              <button type="button" key={key} onClick={() => setSection(key)}
                style={{ padding: "8px 12px", cursor: "pointer", fontWeight: section === key ? 700 : 400 }}>
                {title}
              </button>
            ))}
          </div>

          {section === "monthly" && <ReturnsTable title="Monthly performance" rows={result.monthly_returns} />}
          {section === "quarterly" && <ReturnsTable title="Quarterly performance" rows={result.quarterly_returns} />}
          {section === "annual" && <ReturnsTable title="Annual performance" rows={result.annual_returns} />}

          {section === "trades" && (
            <div style={{ overflowX: "auto", marginTop: 16 }}>
              <h3>Closed trades</h3>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead><tr>{["Symbol", "Entry", "Exit", "Shares", "Entry price", "Exit price", "P/L", "Return %", "Reason"].map(h => <th key={h} style={{ padding: 7, textAlign: "left", borderBottom: "1px solid #777" }}>{h}</th>)}</tr></thead>
                <tbody>{result.trades.map((t, i) => <tr key={`${t.symbol}-${t.entry_date}-${i}`}>
                  {[t.symbol, t.entry_date, t.exit_date, t.shares, t.entry_price, t.exit_price, t.pnl, t.return_pct, t.exit_reason].map((v, j) => <td key={j} style={{ padding: 7, borderBottom: "1px solid #7773" }}>{v}</td>)}
                </tr>)}</tbody>
              </table>
              {!result.trades.length && <p>No closed trades for the selected settings.</p>}
            </div>
          )}

          {section === "open" && (
            <div style={{ overflowX: "auto", marginTop: 16 }}>
              <h3>Open positions</h3>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead><tr>{["Symbol", "Entry date", "Shares", "Entry price", "Last price", "Unrealized P/L"].map(h => <th key={h} style={{ padding: 7, textAlign: "left", borderBottom: "1px solid #777" }}>{h}</th>)}</tr></thead>
                <tbody>{result.open_positions.map((p, i) => <tr key={`${p.symbol}-${i}`}>
                  {[p.symbol, p.entry_date, p.shares, p.entry_price, p.last_price, p.unrealized_pnl].map((v, j) => <td key={j} style={{ padding: 7 }}>{v}</td>)}
                </tr>)}</tbody>
              </table>
              {!result.open_positions.length && <p>No open positions at the end of this test.</p>}
            </div>
          )}

          {section === "equity" && (
            <div style={{ overflowX: "auto", marginTop: 16 }}>
              <h3>Daily equity curve</h3>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead><tr>{["Date", "Cash", "Market value", "Total equity", "Drawdown %"].map(h => <th key={h} style={{ padding: 7, textAlign: "right", borderBottom: "1px solid #777" }}>{h}</th>)}</tr></thead>
                <tbody>{result.equity_curve.map((r, i) => <tr key={`${r.date}-${i}`}>
                  {[r.date, Number(r.cash).toLocaleString(), Number(r.market_value).toLocaleString(), Number(r.equity).toLocaleString(), r.drawdown_pct].map((v, j) => <td key={j} style={{ padding: 7, textAlign: j === 0 ? "left" : "right" }}>{v}</td>)}
                </tr>)}</tbody>
              </table>
            </div>
          )}

          <ul style={{ fontSize: 12, opacity: 0.8, marginTop: 18 }}>
            {result.notes?.map((n, i) => <li key={i}>{n}</li>)}
          </ul>
        </div>
      )}
    </section>
  );
}
