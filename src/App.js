
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  ColorType,
  CrosshairMode,
} from "lightweight-charts";
import "./App.css";
import RiskManagement from "./RiskManagement";

import BacktestPanel from "./BacktestPanel";
import ProfessionalChartPanel from "./ProfessionalChartPanel";
const API = "http://127.0.0.1:8001";

const PRICE_SOURCES = [
  "Close",
  "Open",
  "High",
  "Low",
  "HL2",
  "HLC3",
  "OHLC4",
];

function ema(values, period) {
  if (!values.length || period < 1) return [];
  const multiplier = 2 / (period + 1);
  const result = [];
  let previous = values[0];

  values.forEach((value, index) => {
    previous =
      index === 0
        ? value
        : value * multiplier + previous * (1 - multiplier);
    result.push(previous);
  });

  return result;
}

function sma(values, period) {
  return values.map((value, index) => {
    if (index < period - 1) return null;
    const slice = values.slice(index - period + 1, index + 1);
    return slice.reduce((sum, item) => sum + item, 0) / period;
  });
}

function getPrice(item, source) {
  switch (source) {
    case "Open":
      return item.open;
    case "High":
      return item.high;
    case "Low":
      return item.low;
    case "HL2":
      return (item.high + item.low) / 2;
    case "HLC3":
      return (item.high + item.low + item.close) / 3;
    case "OHLC4":
      return (item.open + item.high + item.low + item.close) / 4;
    case "Close":
    default:
      return item.close;
  }
}

function ChartPanel({ stock, fast, slow, signal, priceSource, timeframe }) {
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const wrapperRef = useRef(null);
  const priceRef = useRef(null);
  const macdRef = useRef(null);

  useEffect(() => {
    if (!stock) return;

    let cancelled = false;
    setHistory([]);
    setHistoryError("");
    setLoadingHistory(true);

    fetch(`${API}/history/${encodeURIComponent(stock.symbol)}?timeframe=${encodeURIComponent(timeframe)}`)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`API returned HTTP ${response.status}`);
        }
        return response.json();
      })
      .then((records) => {
        if (!Array.isArray(records)) {
          throw new Error("Unexpected history format.");
        }

        const valid = records
          .filter(
            (item) =>
              item.date &&
              Number.isFinite(Number(item.open)) &&
              Number.isFinite(Number(item.high)) &&
              Number.isFinite(Number(item.low)) &&
              Number.isFinite(Number(item.close))
          )
          .map((item) => ({
            time: item.date,
            open: Number(item.open),
            high: Number(item.high),
            low: Number(item.low),
            close: Number(item.close),
            volume: Math.max(0, Number(item.volume) || 0),
          }))
          .sort((a, b) => a.time.localeCompare(b.time));

        if (!cancelled) {
          setHistory(valid);
          if (!valid.length) {
            setHistoryError(
              "No valid historical price records were returned."
            );
          }
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setHistoryError(`Could not load chart: ${error.message}`);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [stock, timeframe]);

  useEffect(() => {
    if (!history.length || !priceRef.current || !macdRef.current) return;

    const timeKey = (time) => {
      if (time && typeof time === "object") {
        return `${time.year}-${time.month}-${time.day}`;
      }
      return String(time);
    };

    const getSize = (element) => ({
      width: Math.max(element?.clientWidth || 0, 300),
      height: Math.max(element?.clientHeight || 0, 120),
    });

    const priceSize = getSize(priceRef.current);
    const macdSize = getSize(macdRef.current);

    const commonOptions = {
      layout: {
        background: { type: ColorType.Solid, color: "#0b1120" },
        textColor: "#cbd5e1",
        fontFamily: "Arial, Helvetica, sans-serif",
      },
      grid: {
        vertLines: { color: "#1e293b" },
        horzLines: { color: "#1e293b" },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: "#334155" },
      timeScale: {
        borderColor: "#334155",
        timeVisible: false,
        rightOffset: 5,
      },
      handleScroll: true,
      handleScale: true,
    };

    const priceChart = createChart(priceRef.current, {
      ...commonOptions,
      width: priceSize.width,
      height: priceSize.height,
    });

    const macdChart = createChart(macdRef.current, {
      ...commonOptions,
      width: macdSize.width,
      height: macdSize.height,
    });

    const candles = priceChart.addSeries(CandlestickSeries, {
      upColor: "#16c784",
      downColor: "#ea3943",
      borderUpColor: "#16c784",
      borderDownColor: "#ea3943",
      wickUpColor: "#16c784",
      wickDownColor: "#ea3943",
    });

    candles.setData(
      history.map((item) => ({
        time: item.time,
        open: item.open,
        high: item.high,
        low: item.low,
        close: item.close,
      }))
    );

    const closes = history.map((item) => item.close);
    const dates = history.map((item) => item.time);

    const addMovingAverage = (period, color, title) => {
      const values = period === 200 ? sma(closes, period) : ema(closes, period);
      const series = priceChart.addSeries(LineSeries, {
        color,
        lineWidth: 2,
        title,
        lastValueVisible: true,
        priceLineVisible: false,
      });

      series.setData(
        values
          .map((value, index) =>
            value === null ? null : { time: dates[index], value }
          )
          .filter(Boolean)
      );
    };

    addMovingAverage(20, "#facc15", "EMA20");
    addMovingAverage(50, "#38bdf8", "EMA50");
    addMovingAverage(200, "#c084fc", "SMA200");

    const volumeSeries = priceChart.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });

    volumeSeries.setData(
      history.map((item) => ({
        time: item.time,
        value: item.volume,
        color:
          item.close >= item.open
            ? "rgba(22,199,132,0.45)"
            : "rgba(234,57,67,0.45)",
      }))
    );

    priceChart.priceScale("right").applyOptions({
      scaleMargins: { top: 0.08, bottom: 0.25 },
    });

    priceChart.priceScale("volume").applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    const fastPeriod = Math.max(1, Number(fast) || 12);
    const slowPeriod = Math.max(fastPeriod + 1, Number(slow) || 26);
    const signalPeriod = Math.max(1, Number(signal) || 9);

    // MACD keeps using the selected input source.
    const macdInput = history.map((item) => getPrice(item, priceSource));
    const fastValues = ema(macdInput, fastPeriod);
    const slowValues = ema(macdInput, slowPeriod);
    const macdValues = macdInput.map(
      (_, index) => fastValues[index] - slowValues[index]
    );
    const signalValues = ema(macdValues, signalPeriod);
    const histogramValues = macdValues.map(
      (value, index) => value - signalValues[index]
    );

    const macdLine = macdChart.addSeries(LineSeries, {
      color: "#38bdf8",
      lineWidth: 2,
      title: "MACD",
      priceLineVisible: false,
    });

    const signalLine = macdChart.addSeries(LineSeries, {
      color: "#facc15",
      lineWidth: 2,
      title: "Signal",
      priceLineVisible: false,
    });

    const histogram = macdChart.addSeries(HistogramSeries, {
      title: "Histogram",
      priceLineVisible: false,
    });

    macdLine.setData(
      macdValues.map((value, index) => ({ time: dates[index], value }))
    );
    signalLine.setData(
      signalValues.map((value, index) => ({ time: dates[index], value }))
    );
    histogram.setData(
      histogramValues.map((value, index) => ({
        time: dates[index],
        value,
        color: value >= 0 ? "#16c784" : "#ea3943",
      }))
    );

    // Start both charts on the same visible dates.
    priceChart.timeScale().fitContent();
    macdChart.timeScale().fitContent();

    let syncingRange = false;

    const syncRange = (source, target) => {
      if (syncingRange) return;

      const range = source.timeScale().getVisibleLogicalRange();
      if (!range) return;

      syncingRange = true;
      try {
        target.timeScale().setVisibleLogicalRange(range);
      } finally {
        syncingRange = false;
      }
    };

    const onPriceRangeChanged = () => syncRange(priceChart, macdChart);
    const onMacdRangeChanged = () => syncRange(macdChart, priceChart);

    priceChart.timeScale().subscribeVisibleLogicalRangeChange(onPriceRangeChanged);
    macdChart.timeScale().subscribeVisibleLogicalRangeChange(onMacdRangeChanged);

    const initialRange = priceChart.timeScale().getVisibleLogicalRange();
    if (initialRange) {
      syncingRange = true;
      try {
        macdChart.timeScale().setVisibleLogicalRange(initialRange);
      } finally {
        syncingRange = false;
      }
    }

    // Keep the crosshair dates aligned and show the corresponding indicator.
    const indexByTime = new Map(
      history.map((item, index) => [timeKey(item.time), index])
    );

    const onPriceCrosshair = (param) => {
      if (!param.time) {
        macdChart.clearCrosshairPosition();
        return;
      }

      const index = indexByTime.get(timeKey(param.time));
      if (index === undefined || !Number.isFinite(macdValues[index])) {
        macdChart.clearCrosshairPosition();
        return;
      }

      macdChart.setCrosshairPosition(
        macdValues[index],
        macdLine,
        param.time
      );
    };

    const onMacdCrosshair = (param) => {
      if (!param.time) {
        priceChart.clearCrosshairPosition();
        return;
      }

      const index = indexByTime.get(timeKey(param.time));
      if (index === undefined) {
        priceChart.clearCrosshairPosition();
        return;
      }

      const price = Number(history[index].close);
      if (!Number.isFinite(price)) {
        priceChart.clearCrosshairPosition();
        return;
      }

      priceChart.setCrosshairPosition(price, candles, param.time);
    };

    priceChart.subscribeCrosshairMove(onPriceCrosshair);
    macdChart.subscribeCrosshairMove(onMacdCrosshair);

    const resizeCharts = () => {
      if (!priceRef.current || !macdRef.current) return;

      const nextPriceSize = getSize(priceRef.current);
      const nextMacdSize = getSize(macdRef.current);

      priceChart.applyOptions(nextPriceSize);
      macdChart.applyOptions(nextMacdSize);
    };

    let observer;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(resizeCharts);
      observer.observe(priceRef.current);
      observer.observe(macdRef.current);
    }

    window.addEventListener("resize", resizeCharts);

    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener("resize", resizeCharts);

      priceChart.timeScale().unsubscribeVisibleLogicalRangeChange(onPriceRangeChanged);
      macdChart.timeScale().unsubscribeVisibleLogicalRangeChange(onMacdRangeChanged);
      priceChart.unsubscribeCrosshairMove(onPriceCrosshair);
      macdChart.unsubscribeCrosshairMove(onMacdCrosshair);

      priceChart.remove();
      macdChart.remove();
    };
  }, [history, fast, slow, signal, priceSource]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await wrapperRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      setHistoryError(`Fullscreen unavailable: ${error.message}`);
    }
  };

  return (
    <section className="chart-panel" ref={wrapperRef}>
      <div className="chart-heading">
        <div>
          <span className="eyebrow">HISTORICAL PRICE ANALYSIS</span>
          <h2>
            {stock.symbol} <span>Historical Chart</span>
          </h2>
          <p>
            Daily OHLCV history Ã‚Â· {history.length.toLocaleString()} records
          </p>
        </div>

        <button className="refresh-button" onClick={toggleFullscreen}>
          Ã¢â€ºÂ¶ Fullscreen chart
        </button>
      </div>

      <div className="chart-legend">
        <span className="legend-ema20">EMA20</span>
        <span className="legend-ema50">EMA50</span>
        <span className="legend-sma200">SMA200</span>
        <span className="legend-volume">Volume bars</span>
      </div>

      {loadingHistory && (
        <p className="chart-message">Loading historical chart...</p>
      )}

      {historyError && <p className="chart-error">{historyError}</p>}

      <div className="chart-stack">
        <div className="price-chart-pane">
          <div className="chart-subheading">
            Candlesticks, moving averages and volume
          </div>
          <div className="price-chart" ref={priceRef} />
        </div>

        <div className="macd-chart-pane">
          <div className="chart-subheading">
            MACD ({fast}, {slow}, {signal}) Ã‚Â· Source: {priceSource}
          </div>
          <div className="macd-chart" ref={macdRef} />
        </div>
      </div>

      <p className="chart-footnote">
        Historical data only. MACD uses the selected input source.
        EMA20, EMA50 and SMA200 use closing prices.
      </p>
    </section>
  );
}

function App() {
  const [data, setData] = useState([]);
  const [fast, setFast] = useState(12);
  const [slow, setSlow] = useState(26);
  const [signal, setSignal] = useState(9);
  const [priceSource, setPriceSource] = useState("Close");
  const [timeframe, setTimeframe] = useState("1D");
  const [status, setStatus] = useState("ALL");

  // NEW: MACD histogram direction filter
  const [histogramFilter, setHistogramFilter] = useState("ALL");

  const [aboveSma, setAboveSma] = useState(false);
  const [volumeConfirmed, setVolumeConfirmed] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [latestDate, setLatestDate] = useState("");
  const [selected, setSelected] = useState(null);

  const loadStocks = useCallback(async () => {
    if (
      Number(fast) <= 0 ||
      Number(slow) <= 0 ||
      Number(signal) <= 0
    ) {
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
        price_source: priceSource,
        timeframe: timeframe,
      });

      if (status !== "ALL") params.set("status", status);
      if (aboveSma) params.set("above_sma200", "YES");
      if (volumeConfirmed) params.set("volume_confirmed", "YES");

      const response = await fetch(
        `${API}/screener?${params.toString()}`
      );

      if (!response.ok) {
        throw new Error(`API returned HTTP ${response.status}`);
      }

      const result = await response.json();

      if (!Array.isArray(result.results)) {
        throw new Error(
          "Unexpected API response. Please check the NEPSE API."
        );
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
  }, [
    fast,
    slow,
    signal,
    priceSource,
    timeframe,
    status,
    aboveSma,
    volumeConfirmed,
  ]);

  useEffect(() => {
    loadStocks();
  }, [loadStocks]);

  // Apply the histogram filter to the latest histogram returned by the API.
  const histogramStocks = data.filter((stock) => {
    const value = Number(stock.histogram);

    if (!Number.isFinite(value)) return false;

    if (histogramFilter === "ABOVE") return value > 0;
    if (histogramFilter === "BELOW") return value < 0;

    return true;
  });

  // Search works together with the histogram filter.
  const filteredStocks = histogramStocks.filter((stock) =>
    String(stock.symbol || "")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const formatNumber = (value) => {
    if (
      value === null ||
      value === undefined ||
      !Number.isFinite(Number(value))
    ) {
      return "Ã¢â‚¬â€";
    }

    return Number(value).toLocaleString("en-US", {
      maximumFractionDigits: 2,
    });
  };

  const formatPrice = (value) => {
    if (
      value === null ||
      value === undefined ||
      !Number.isFinite(Number(value))
    ) {
      return "Ã¢â‚¬â€";
    }

    return Number(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const buyCount = histogramStocks.filter(
    (s) => ["MUST BUY", "STRONG BUY", "BUY"].includes(s.status)
  ).length;

  const aboveCount = histogramStocks.filter(
    (s) => s.above_sma200 === true
  ).length;

  const volumeCount = histogramStocks.filter(
    (s) => s.volume_confirmed === true
  ).length;

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <div className="eyebrow">TECHNICAL MARKET ANALYSIS</div>
          <h1>
            NEPSE <span>STOCK SCREENER</span>
          </h1>
          <p className="subtitle">
            MACD signals Ã‚Â· Moving averages Ã‚Â· Volume confirmation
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
            <strong>{histogramStocks.length}</strong>
            <small>After selected filters</small>
          </div>

          <div className="summary-card">
            <span>Confirmed Buy Signals</span>
            <strong className="green">{buyCount}</strong>
            <small>Must Buy, Strong Buy and Buy</small>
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

            <button
              className="refresh-button"
              onClick={loadStocks}
              disabled={loading}
            >
              {loading ? "Loading..." : "Ã¢â€ Â» Refresh data"}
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
              MACD Input Source
              <select
                value={priceSource}
                onChange={(e) => setPriceSource(e.target.value)}
              >
                {PRICE_SOURCES.map((source) => (
                  <option key={source} value={source}>
                    {source}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Timeframe
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value)}
              >
                <option value="1D">1D - Daily</option>
                <option value="1W">1W - Weekly</option>
                <option value="1M">1M - Monthly</option>
              </select>
            </label>

            <label>
              Signal filter
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="ALL">All signals</option>
                <option value="MUST_BUY">Must Buy</option>
                <option value="STRONG_BUY">Strong Buy</option>
                <option value="BUY">Buy</option>
                <option value="WATCHLIST_TO_BUY">Watchlist to Buy</option>
                <option value="NEUTRAL">Neutral</option>
                <option value="WATCHLIST_TO_SELL">Watchlist to Sell</option>
                <option value="SELL">Sell</option>
                <option value="STRONG_SELL">Strong Sell</option>
                <option value="MUST_SELL">Must Sell</option>
              </select>
            </label>

            {/* NEW: histogram direction selector */}
            <label>
              MACD Histogram Filter
              <select
                value={histogramFilter}
                onChange={(e) => setHistogramFilter(e.target.value)}
              >
                <option value="ALL">All histograms</option>
                <option value="ABOVE">Above zero (+)</option>
                <option value="BELOW">Below zero (-)</option>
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

            <button
              className="apply-button"
              onClick={loadStocks}
              disabled={loading}
            >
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
                {latestDate
                  ? `Data date: ${latestDate}`
                  : "Historical NEPSE data"}
                {" Ã‚Â· "}Showing {filteredStocks.length} stocks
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
                  <th>Signal Reason</th>
                </tr>
              </thead>

              <tbody>
                {filteredStocks.map((stock) => (
                  <tr
                    key={stock.symbol}
                    onClick={() => setSelected(stock)}
                    className={
                      selected?.symbol === stock.symbol
                        ? "selected-row"
                        : ""
                    }
                  >
                    <td className="symbol-cell">{stock.symbol}</td>
                    <td>{stock.date || "Ã¢â‚¬â€"}</td>
                    <td>{formatPrice(stock.close)}</td>
                    <td>{formatNumber(stock.macd)}</td>
                    <td>{formatNumber(stock.signal)}</td>

                    <td
                      className={
                        Number(stock.histogram) > 0
                          ? "green"
                          : Number(stock.histogram) < 0
                            ? "red"
                            : "neutral"
                      }
                    >
                      {formatNumber(stock.histogram)}
                    </td>

                    <td>{formatPrice(stock.ema20)}</td>
                    <td>{formatPrice(stock.ema50)}</td>
                    <td>{formatPrice(stock.sma200)}</td>
                    <td>{formatNumber(stock.volume)}</td>
                    <td>{formatNumber(stock.volume_sma20)}</td>

                    <td>
                      <span
                        className={
                          stock.above_sma200 ? "pill yes" : "pill no"
                        }
                      >
                        {stock.has_sma200
                          ? stock.above_sma200
                            ? "YES"
                            : "NO"
                          : "N/A"}
                      </span>
                    </td>

                    <td>
                      <span
                        className={
                          stock.volume_confirmed ? "pill yes" : "pill no"
                        }
                      >
                        {stock.volume_confirmed ? "YES" : "NO"}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`pill signal-${String(
                          stock.status || "neutral"
                        ).toLowerCase().replace(/\s+/g, "-")}`}
                      >
                        {stock.status || "?"}
                      </span>
                    </td>
                    <td className="signal-reason-cell">
                      {stock.signal_reason || "No signal explanation available."}
                    </td>
                  </tr>
                ))}

                {!loading && filteredStocks.length === 0 && (
                  <tr>
                    <td colSpan="15" className="empty-cell">
                      {error
                        ? "Waiting for API connection..."
                        : "No stocks match your search or filters."}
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
                <h3>
                  {selected.symbol}{" "}
                  <span>Ã‚Â· NPR {formatPrice(selected.close)}</span>
                </h3>
                <p>Latest available record: {selected.date || "Ã¢â‚¬â€"}</p>
              </div>

              <div className="detail-metric">
                <span>MACD histogram</span>
                <strong>{formatNumber(selected.histogram)}</strong>
              </div>

              <div className="detail-metric">
                <span>Records available</span>
                <strong>{formatNumber(selected.history_records)}</strong>
              </div>

              <button
                className="close-button"
                onClick={() => setSelected(null)}
              >
                Close
              </button>
            </div>
          )}
        </section>

        {selected && (
          <ChartPanel
            key={selected.symbol}
            stock={selected}
            fast={fast}
            slow={slow}
            signal={signal}
            priceSource={priceSource}
            timeframe={timeframe}
          />
        )}

        <RiskManagement stocks={filteredStocks} />
      <BacktestPanel />

        <footer>
          <p>
            NEPSE Screener Ã‚Â· Historical data, not a live feed. Latest
            available data date is shown above. MACD BUY is not a guarantee
            of future returns.
          </p>
        </footer>
      </main>
    </div>
  );
}

export default App;


