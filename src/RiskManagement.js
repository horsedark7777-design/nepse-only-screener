import React, { useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "nepseRiskManagement.v1";

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function numberValue(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function money(value) {
  if (!Number.isFinite(Number(value))) return "—";
  return Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export default function RiskManagement({ stocks = [] }) {
  const [saved] = useState(readSaved);

  const [capital, setCapital] = useState(
    () => saved.capital ?? 100000
  );
  const [riskPercent, setRiskPercent] = useState(
    () => saved.riskPercent ?? 5
  );
  const [costPercent, setCostPercent] = useState(
    () => saved.costPercent ?? 0
  );
  const [trades, setTrades] = useState(
    () => Array.isArray(saved.trades) ? saved.trades : []
  );

  const [symbol, setSymbol] = useState("");
  const [trigger, setTrigger] = useState("BUY");
  const [entryMode, setEntryMode] = useState("latest");
  const [manualEntry, setManualEntry] = useState("");
  const [targetEntry, setTargetEntry] = useState("");
  const [sizingStop, setSizingStop] = useState("");
  const [exitRule, setExitRule] = useState("manual");
  const [buyDate, setBuyDate] = useState(today());

  const [sellTradeId, setSellTradeId] = useState("");
  const [sellMode, setSellMode] = useState("latest");
  const [manualSell, setManualSell] = useState("");
  const [sellDate, setSellDate] = useState(today());
  const [message, setMessage] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ capital, riskPercent, costPercent, trades })
      );
    } catch {
      setMessage("Browser storage is unavailable. Export your records regularly.");
    }
  }, [capital, riskPercent, costPercent, trades]);

  useEffect(() => {
    if (!stocks.length) return;
    if (!stocks.some((item) => item.symbol === symbol)) {
      setSymbol(stocks[0].symbol || "");
    }
  }, [stocks, symbol]);

  const selectedStock = stocks.find((item) => item.symbol === symbol);

  const openTrades = trades.filter((trade) => trade.state === "OPEN");
  const closedTrades = trades.filter((trade) => trade.state === "CLOSED");

  const invested = openTrades.reduce(
    (sum, trade) => sum + trade.entryPrice * trade.quantity,
    0
  );
  const availableCapital = Math.max(0, numberValue(capital) - invested);

  const entryPrice = useMemo(() => {
    if (entryMode === "manual") return numberValue(manualEntry);
    if (entryMode === "target") return numberValue(targetEntry);
    return numberValue(
      selectedStock?.close ?? selectedStock?.ltp ?? selectedStock?.price
    );
  }, [entryMode, manualEntry, targetEntry, selectedStock]);

  const stopPrice = numberValue(sizingStop);
  const riskAmount = Math.max(0, numberValue(capital) * numberValue(riskPercent) / 100);
  const riskPerShare = entryPrice - stopPrice;

  const sharesByRisk =
    entryPrice > 0 && riskPerShare > 0
      ? Math.floor(riskAmount / riskPerShare)
      : 0;

  const sharesByCapital =
    entryPrice > 0
      ? Math.floor(availableCapital / entryPrice)
      : 0;

  const suggestedShares = Math.max(
    0,
    Math.min(sharesByRisk, sharesByCapital)
  );

  const actualSignal = String(selectedStock?.status || "").toUpperCase();
  const chosenSignal = trigger.toUpperCase();
  const signalMatches =
    chosenSignal === "WATCHLIST"
      ? actualSignal.includes("WATCH")
      : actualSignal.includes(chosenSignal);

  const selectedHistogram = numberValue(selectedStock?.histogram);

  const selectedSellTrade = openTrades.find(
    (trade) => trade.id === sellTradeId
  );

  const sellPrice = useMemo(() => {
    if (sellMode === "manual") return numberValue(manualSell);
    const stock = stocks.find(
      (item) => item.symbol === selectedSellTrade?.symbol
    );
    return numberValue(stock?.close ?? stock?.ltp ?? stock?.price);
  }, [sellMode, manualSell, stocks, selectedSellTrade]);

  const closedProfit = closedTrades.reduce(
    (sum, trade) => sum + numberValue(trade.netPnl),
    0
  );

  function recordBuy() {
    setMessage("");

    if (!selectedStock) {
      setMessage("Select a stock first.");
      return;
    }
    if (!entryPrice || entryPrice <= 0) {
      setMessage("Enter a valid entry price.");
      return;
    }
    if (!stopPrice || stopPrice <= 0 || stopPrice >= entryPrice) {
      setMessage("Enter a sizing stop price below the planned entry price.");
      return;
    }
    if (!suggestedShares) {
      setMessage("No shares fit the current risk limit and available capital. Check your capital, entry price and stop price.");
      return;
    }

    const trade = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      symbol: selectedStock.symbol,
      trigger,
      signalAtEntry: selectedStock.status || "Unknown",
      entryMode,
      entryPrice,
      sizingStop: stopPrice,
      exitRule,
      quantity: suggestedShares,
      buyDate: buyDate || today(),
      sellDate: "",
      exitPrice: 0,
      grossPnl: 0,
      netPnl: 0,
      state: "OPEN",
      estimatedCostPercent: numberValue(costPercent),
      histogramAtEntry: selectedHistogram,
    };

    setTrades((previous) => [trade, ...previous]);
    setSellTradeId(trade.id);
    setMessage(
      `BUY journal entry saved: ${trade.symbol}, ${trade.quantity} shares. No broker order was placed.`
    );
  }

  function recordSell() {
    setMessage("");

    if (!selectedSellTrade) {
      setMessage("Select an open trade to sell.");
      return;
    }
    if (!sellPrice || sellPrice <= 0) {
      setMessage("Enter a valid selling price.");
      return;
    }

    const tradeToClose = selectedSellTrade;
    const grossPnl =
      (sellPrice - tradeToClose.entryPrice) * tradeToClose.quantity;
    const costRate = numberValue(costPercent) / 100;
    const estimatedCosts =
      (tradeToClose.entryPrice * tradeToClose.quantity +
        sellPrice * tradeToClose.quantity) * costRate;
    const netPnl = grossPnl - estimatedCosts;

    setTrades((previous) =>
      previous.map((trade) =>
        trade.id === tradeToClose.id
          ? {
              ...trade,
              state: "CLOSED",
              sellDate: sellDate || today(),
              exitPrice: sellPrice,
              grossPnl,
              estimatedCosts,
              netPnl,
            }
          : trade
      )
    );

    setMessage(
      `SELL journal entry saved for ${tradeToClose.symbol}. Estimated net P/L: NPR ${money(netPnl)}.`
    );
  }

  function deleteTrade(id) {
    if (!window.confirm("Delete this trade record permanently?")) return;
    setTrades((previous) => previous.filter((trade) => trade.id !== id));
    setMessage("Trade record deleted.");
  }

  function exportTrades() {
    const content = JSON.stringify(
      { capital, riskPercent, costPercent, trades },
      null,
      2
    );
    const blob = new Blob([content], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `nepse-risk-journal-${today()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage("Risk settings and trade journal exported.");
  }

  return (
    <section className="panel risk-panel">
      <div className="risk-heading">
        <div>
          <span className="eyebrow">POSITION SIZING · TRADE JOURNAL</span>
          <h2>Risk Management</h2>
          <p className="risk-subtitle">
            Plan trades and record results. This tool does not place orders or
            monitor prices continuously.
          </p>
        </div>
        <button type="button" className="risk-secondary" onClick={exportTrades}>
          Export journal
        </button>
      </div>

      <div className="risk-metrics">
        <div className="risk-metric">
          <span>Total trading capital (NPR)</span>
          <strong>{money(capital)}</strong>
        </div>
        <div className="risk-metric">
          <span>Risk budget per trade</span>
          <strong>NPR {money(riskAmount)}</strong>
        </div>
        <div className="risk-metric">
          <span>Capital allocated to open trades</span>
          <strong>NPR {money(invested)}</strong>
        </div>
        <div className="risk-metric">
          <span>Available capital</span>
          <strong>NPR {money(availableCapital)}</strong>
        </div>
      </div>

      <div className="risk-settings-grid">
        <label>
          Total trading capital (NPR)
          <input
            type="number"
            min="0"
            value={capital}
            onChange={(event) => setCapital(event.target.value)}
          />
        </label>
        <label>
          Risk per trade (%)
          <input
            type="number"
            min="0.1"
            max="100"
            step="0.1"
            value={riskPercent}
            onChange={(event) => setRiskPercent(event.target.value)}
          />
        </label>
        <label>
          Optional estimated transaction cost (% per side)
          <input
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={costPercent}
            onChange={(event) => setCostPercent(event.target.value)}
          />
        </label>
      </div>

      <div className="risk-warning">
        Your selected default risk is 5% of capital per trade. That is
        aggressive: several losing trades can reduce capital quickly. The
        calculation is a planning estimate, not a guaranteed maximum loss.
      </div>

      <div className="risk-divider" />
      <h3>BUY planning</h3>

      {!stocks.length && (
        <p className="risk-warning">
          No screener stocks are available yet. Load the screener data first.
        </p>
      )}

      <div className="risk-form-grid">
        <label>
          Stock
          <select value={symbol} onChange={(event) => setSymbol(event.target.value)}>
            {stocks.map((stock) => (
              <option key={stock.symbol} value={stock.symbol}>
                {stock.symbol}
              </option>
            ))}
          </select>
        </label>

        <label>
          BUY trigger category
          <select value={trigger} onChange={(event) => setTrigger(event.target.value)}>
            <option value="WATCHLIST">WATCHLIST</option>
            <option value="BUY">BUY</option>
            <option value="STRONG BUY">STRONG BUY</option>
            <option value="MUST BUY">MUST BUY</option>
          </select>
        </label>

        <label>
          Entry price method
          <select value={entryMode} onChange={(event) => setEntryMode(event.target.value)}>
            <option value="latest">Latest available price</option>
            <option value="manual">Manual Buy Price</option>
            <option value="target">Specified target entry price</option>
          </select>
        </label>

        {entryMode === "manual" && (
          <label>
            Manual Buy Price (NPR)
            <input
              type="number"
              min="0"
              value={manualEntry}
              onChange={(event) => setManualEntry(event.target.value)}
              placeholder="Enter your planned buy price"
            />
          </label>
        )}

        {entryMode === "target" && (
          <label>
            Target entry price (NPR)
            <input
              type="number"
              min="0"
              value={targetEntry}
              onChange={(event) => setTargetEntry(event.target.value)}
              placeholder="Price level you want to buy at"
            />
          </label>
        )}

        <label>
          Stop price for position sizing (NPR)
          <input
            type="number"
            min="0"
            value={sizingStop}
            onChange={(event) => setSizingStop(event.target.value)}
            placeholder="Must be below entry price"
          />
        </label>

        <label>
          Planned exit rule
          <select value={exitRule} onChange={(event) => setExitRule(event.target.value)}>
            <option value="manual">Manual stop-loss price</option>
            <option value="macd-red">MACD histogram turns green to red</option>
          </select>
        </label>

        <label>
          Planned BUY date
          <input type="date" value={buyDate} onChange={(event) => setBuyDate(event.target.value)} />
        </label>
      </div>

      {selectedStock && (
        <div className="risk-signal-note">
          <span>
            Current screener signal: <strong>{selectedStock.status || "Unknown"}</strong>
          </span>
          <span>
            Latest histogram:{" "}
            <strong className={selectedHistogram >= 0 ? "risk-positive" : "risk-negative"}>
              {money(selectedHistogram)}
            </strong>
          </span>
          <span className={signalMatches ? "risk-positive" : "risk-muted"}>
            {signalMatches
              ? "Selected trigger matches the current signal."
              : "Selected trigger does not currently match the screener signal."}
          </span>
        </div>
      )}

      {entryMode === "target" && (
        <p className="risk-warning">
          The target entry price is a planned level only. This version does not
          watch the market or automatically place a BUY when that price is reached.
        </p>
      )}

      {exitRule === "macd-red" && (
        <p className="risk-warning">
          The MACD reversal rule is saved with the trade. Automatic crossover
          monitoring and automatic selling are not active in this version.
          Enter a stop price above for position sizing even when using this rule.
        </p>
      )}

      <div className="risk-calculation">
        <div>
          <span>Planned entry price</span>
          <strong>NPR {money(entryPrice)}</strong>
        </div>
        <div>
          <span>Risk budget</span>
          <strong>NPR {money(riskAmount)}</strong>
        </div>
        <div>
          <span>Risk per share</span>
          <strong>
            {riskPerShare > 0 ? `NPR ${money(riskPerShare)}` : "Enter a valid stop"}
          </strong>
        </div>
        <div>
          <span>Shares allowed by risk</span>
          <strong>{sharesByRisk.toLocaleString("en-IN")}</strong>
        </div>
        <div>
          <span>Shares allowed by capital</span>
          <strong>{sharesByCapital.toLocaleString("en-IN")}</strong>
        </div>
        <div className="risk-final-calculation">
          <span>Suggested share quantity</span>
          <strong>{suggestedShares.toLocaleString("en-IN")}</strong>
        </div>
      </div>

      <p className="risk-small">
        Quantity is the lower of the risk-based and capital-based share limits.
        The calculation excludes gap risk, slippage, taxes and fees unless you
        enter an estimated cost percentage. It does not guarantee the planned loss limit.
      </p>

      <button type="button" className="risk-primary" onClick={recordBuy} disabled={!stocks.length}>
        Record planned BUY
      </button>

      <div className="risk-divider" />
      <h3>SELL / close an open trade</h3>

      {!openTrades.length ? (
        <p className="risk-muted">
          No open trades yet. Record a planned BUY above to start a trade journal entry.
        </p>
      ) : (
        <>
          <div className="risk-form-grid">
            <label>
              Open trade
              <select
                value={sellTradeId}
                onChange={(event) => setSellTradeId(event.target.value)}
              >
                <option value="">Select an open trade</option>
                {openTrades.map((trade) => (
                  <option key={trade.id} value={trade.id}>
                    {trade.symbol} · {trade.quantity} shares · Entry NPR {money(trade.entryPrice)}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Sell price method
              <select value={sellMode} onChange={(event) => setSellMode(event.target.value)}>
                <option value="latest">Latest available price</option>
                <option value="manual">Manual Sell Price</option>
              </select>
            </label>

            {sellMode === "manual" && (
              <label>
                Manual Sell Price (NPR)
                <input
                  type="number"
                  min="0"
                  value={manualSell}
                  onChange={(event) => setManualSell(event.target.value)}
                  placeholder="Enter actual or planned sell price"
                />
              </label>
            )}

            <label>
              Planned SELL date
              <input type="date" value={sellDate} onChange={(event) => setSellDate(event.target.value)} />
            </label>
          </div>

          {selectedSellTrade && sellPrice > 0 && (
            <div className="risk-calculation">
              <div>
                <span>Selected position</span>
                <strong>{selectedSellTrade.symbol}</strong>
              </div>
              <div>
                <span>Share quantity</span>
                <strong>{selectedSellTrade.quantity}</strong>
              </div>
              <div>
                <span>Estimated gross P/L</span>
                <strong className={
                  (sellPrice - selectedSellTrade.entryPrice) >= 0
                    ? "risk-positive"
                    : "risk-negative"
                }>
                  NPR {money((sellPrice - selectedSellTrade.entryPrice) * selectedSellTrade.quantity)}
                </strong>
              </div>
            </div>
          )}

          <button type="button" className="risk-primary" onClick={recordSell}>
            Record SELL and calculate P/L
          </button>
        </>
      )}

      {message && <p className="risk-message">{message}</p>}

      <div className="risk-divider" />
      <div className="risk-heading">
        <h3>Trade journal</h3>
        <span className="risk-muted">
          {openTrades.length} open · {closedTrades.length} closed
        </span>
      </div>

      <div className="risk-metrics">
        <div className="risk-metric">
          <span>Closed-trade net P/L (estimated)</span>
          <strong className={closedProfit >= 0 ? "risk-positive" : "risk-negative"}>
            NPR {money(closedProfit)}
          </strong>
        </div>
      </div>

      {trades.length === 0 ? (
        <p className="risk-muted">Your saved trade records will appear here.</p>
      ) : (
        <div className="risk-table-wrap">
          <table className="risk-table">
            <thead>
              <tr>
                <th>Stock</th>
                <th>State</th>
                <th>Trigger</th>
                <th>Buy date</th>
                <th>Entry</th>
                <th>Stop for sizing</th>
                <th>Shares</th>
                <th>Exit rule</th>
                <th>Sell date</th>
                <th>Exit price</th>
                <th>Net P/L</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {trades.map((trade) => (
                <tr key={trade.id}>
                  <td>{trade.symbol}</td>
                  <td>{trade.state}</td>
                  <td>{trade.trigger}</td>
                  <td>{trade.buyDate}</td>
                  <td>{money(trade.entryPrice)}</td>
                  <td>{money(trade.sizingStop)}</td>
                  <td>{trade.quantity}</td>
                  <td>{trade.exitRule === "macd-red" ? "MACD green → red" : "Manual stop"}</td>
                  <td>{trade.sellDate || "—"}</td>
                  <td>{trade.state === "CLOSED" ? money(trade.exitPrice) : "—"}</td>
                  <td className={
                    trade.state === "CLOSED"
                      ? trade.netPnl >= 0 ? "risk-positive" : "risk-negative"
                      : ""
                  }>
                    {trade.state === "CLOSED" ? money(trade.netPnl) : "—"}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="risk-delete"
                      onClick={() => deleteTrade(trade.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="risk-small">
        Records are saved in this browser on this computer. Use Export journal
        to keep a separate copy. Clearing browser site data may remove saved records.
        Estimated transaction costs are simplified and are not an official NEPSE fee calculation.
      </p>
    </section>
  );
}
