
import BacktestPanel from "./BacktestPanel";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createChart,
  CandlestickSeries,
  LineSeries,
  HistogramSeries,
  ColorType,
  CrosshairMode,
} from "lightweight-charts";

const API = "http://127.0.0.1:8000";
const TIMEFRAMES = ["30M", "1H", "1D", "1W", "1M"];

const DEFAULT_SETTINGS = {
  timeframe: "1D",
  priceSource: "Close",
  maType: "EMA",
  fast: 12,
  slow: 26,
  signal: 9,
};

const C = {
  bg: "#0b1220",
  panel: "#111c2c",
  panel2: "#172438",
  border: "#28384d",
  text: "#e7edf7",
  muted: "#91a2b8",
  green: "#24d6a0",
  red: "#ff657a",
  blue: "#56aaff",
  yellow: "#f5c75e",
  purple: "#b9a0ff",
};

const styles = `
*{box-sizing:border-box}
html,body,#root{margin:0;min-height:100%;background:${C.bg};color:${C.text};font-family:Inter,Arial,Helvetica,sans-serif}
body{margin:0}
button,input,select{font:inherit}
button,select,input{background:#0c1727;color:${C.text};border:1px solid ${C.border};border-radius:7px;padding:9px 11px}
button{cursor:pointer;font-weight:700}
button:hover{border-color:${C.blue}}
button:disabled{opacity:.55;cursor:wait}
.page{min-height:100vh;background:${C.bg};padding:20px}
.header{display:flex;justify-content:space-between;align-items:center;gap:15px;flex-wrap:wrap;margin-bottom:18px}
.brand{display:flex;align-items:center;gap:12px}
.logo{width:43px;height:43px;border-radius:12px;background:linear-gradient(135deg,#1b82df,#27d8a1);display:grid;place-items:center;color:#061322;font-weight:1000;font-size:21px}
h1{font-size:25px;letter-spacing:.7px;margin:0}
h2{font-size:17px;margin:0 0 7px}
h3{font-size:14px;margin:0 0 13px}
.muted{font-size:12px;color:${C.muted};line-height:1.6}
.toolbar,.filters{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.primary{background:#1765a7;border-color:#3289d2}
.panel{background:${C.panel};border:1px solid ${C.border};border-radius:12px;padding:15px;margin-bottom:15px;min-width:0}
.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:9px;margin-bottom:15px}
.metric{background:${C.panel};border:1px solid ${C.border};border-radius:10px;padding:12px;min-width:0}
.metricValue{font-size:21px;font-weight:800;margin-top:7px;overflow-wrap:anywhere}
.filters{margin:14px 0}
.filters input{min-width:160px}
.settingsGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:12px}
.field{display:flex;flex-direction:column;gap:6px;font-size:12px;color:${C.muted}}
.field input,.field select{width:100%;min-width:0}
.sectionHead{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
.tableWrap{width:100%;overflow:auto;max-height:570px;border:1px solid ${C.border};border-radius:8px}
table{border-collapse:collapse;width:100%;min-width:1050px;font-size:12px;white-space:nowrap}
th{position:sticky;top:0;background:#202f44;color:#cbd9e9;z-index:2;padding:11px 10px;text-align:right;border-bottom:1px solid ${C.border}}
th:first-child,td:first-child{text-align:left}
td{padding:10px;border-bottom:1px solid #243348;text-align:right}
tbody tr{cursor:pointer}
tbody tr:hover td{background:#1b2b40}
tbody tr.selected td{background:#193650}
.symbol{background:transparent;border:0;padding:2px;color:${C.blue};font-weight:900}
.pill{display:inline-block;border:1px solid currentColor;border-radius:6px;padding:4px 8px;font-size:10px;font-weight:900;white-space:nowrap}
.chartHead{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:10px}
.legend{display:flex;gap:11px;flex-wrap:wrap;font-size:11px;font-weight:700}
.chartBox{width:100%;height:350px}
.smallChart{height:145px}
.chartLabel{font-size:10px;letter-spacing:.8px;font-weight:900;color:#b8c9dd;margin:13px 0 5px}
.twoCol{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(280px,1fr);gap:15px;align-items:start}
.infoGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.info{border:1px solid ${C.border};background:${C.panel2};border-radius:8px;padding:11px;min-width:0}
.infoLabel{font-size:11px;color:${C.muted};margin-bottom:7px}
.infoValue{font-size:15px;font-weight:800;overflow-wrap:anywhere}
.empty{padding:28px;text-align:center;color:${C.muted};font-size:13px}
.error{background:#461d2b;border:1px solid #8d354b;color:#ffd9e0;padding:12px;border-radius:8px;margin-bottom:14px;font-size:12px}
.note{font-size:11px;line-height:1.6;color:${C.muted};margin-top:12px}
@media(max-width:1000px){.twoCol{grid-template-columns:minmax(0,1fr)}}
@media(max-width:600px){.page{padding:9px}h1{font-size:20px}.panel{padding:10px}.chartBox{height:290px}}
`;

function num(value, fallback = NaN) {
  if (value === null || value === undefined || value === "") return fallback;
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

function fmt(value, digits = 2) {
  const n = num(value);
  return Number.isFinite(n)
    ? n.toLocaleString("en-US", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })
    : "â€”";
}

function compact(value) {
  const n = num(value);
  return Number.isFinite(n)
    ? new Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits: 2,
      }).format(n)
    : "â€”";
}

function arrayOf(data) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== "object") return [];
  for (const key of ["stocks", "results", "data", "history", "candles", "items", "rows"]) {
    if (Array.isArray(data[key])) return data[key];
  }
  return [];
}

function unwrap(data) {
  if (!data || typeof data !== "object") return {};
  for (const key of ["current", "stock", "result", "data"]) {
    if (data[key] && typeof data[key] === "object" && !Array.isArray(data[key])) {
      return { ...data, ...data[key] };
    }
  }
  return data;
}

function normalizeTime(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number" || /^\d+(\.\d+)?$/.test(String(value))) {
    let t = Number(value);
    if (!Number.isFinite(t)) return null;
    if (t > 1e12) t /= 1000;
    return Math.floor(t);
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : Math.floor(parsed / 1000);
}

function normalizeHistory(rows) {
  if (!Array.isArray(rows)) return [];
  const normalized = rows.map((r) => {
    const time = normalizeTime(r.time ?? r.timestamp ?? r.date ?? r.datetime);
    const open = num(r.open ?? r.Open);
    const high = num(r.high ?? r.High);
    const low = num(r.low ?? r.Low);
    const close = num(r.close ?? r.Close ?? r.price);

    if (time === null || ![open, high, low, close].every(Number.isFinite)) {
      return null;
    }

    return {
      time,
      open,
      high,
      low,
      close,
      volume: Math.max(0, num(r.volume ?? r.Volume, 0)),
      ema20: num(r.ema20 ?? r.EMA20),
      ema50: num(r.ema50 ?? r.EMA50),
      sma200: num(r.sma200 ?? r.SMA200),
      volume_ma20: num(r.volume_ma20 ?? r.volumeMA20),
      macd: num(r.macd ?? r.MACD),
      signal: num(r.signal ?? r.macd_signal ?? r.signal_line),
      histogram: num(r.histogram ?? r.macd_histogram),
    };
  }).filter(Boolean).sort((a, b) => a.time - b.time);

  const unique = new Map();
  normalized.forEach((candle) => unique.set(candle.time, candle));
  return Array.from(unique.values());
}

function settingsQuery(s) {
  return new URLSearchParams({
    timeframe: s.timeframe,
    fast: String(s.fast),
    slow: String(s.slow),
    signal: String(s.signal),
    price_source: s.priceSource,
    ma_type: s.maType,
  }).toString();
}

async function fetchJson(url, signal) {
  const response = await fetch(url, { signal });
  const body = await response.text();
  let data;

  try {
    data = body ? JSON.parse(body) : {};
  } catch {
    throw new Error(`Unreadable API response (${response.status}).`);
  }

  if (!response.ok) {
    throw new Error(data.detail || data.message || `Request failed (${response.status}).`);
  }
  return data;
}

function macdStatus(row) {
  const macd = num(row.macd);
  const signal = num(row.signal ?? row.macd_signal);

  if (!Number.isFinite(macd) || !Number.isFinite(signal)) return "WAITING";
  if (macd > signal) return "BULLISH";
  if (macd < signal) return "BEARISH";
  return "NEUTRAL";
}

function statusColor(status) {
  if (status === "BULLISH") return C.green;
  if (status === "BEARISH") return C.red;
  return C.yellow;
}

function Pill({ status }) {
  const color = statusColor(status);
  return (
    <span className="pill" style={{ color, background: `${color}12` }}>
      {status}
    </span>
  );
}

function Metric({ label, value, color }) {
  return (
    <div className="metric">
      <div className="muted">{label}</div>
      <div className="metricValue" style={{ color: color || C.text }}>{value}</div>
    </div>
  );
}

function ChartPanel({ candles, loading, symbol, timeframe }) {
  const priceRef = useRef(null);
  const volumeRef = useRef(null);
  const macdRef = useRef(null);
  const fullscreenRef = useRef(null);
  const lastTouchRef = useRef(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = async () => {
    const element = fullscreenRef.current;
    if (!element) return;
    try {
      if (document.fullscreenElement === element) {
        await document.exitFullscreen();
      } else if (!document.fullscreenElement) {
        await element.requestFullscreen();
      }
    } catch (error) {
      console.error("Could not open full screen:", error);
    }
  };

  const handleTouchEnd = () => {
    const now = Date.now();
    if (now - lastTouchRef.current < 350) {
      lastTouchRef.current = 0;
      toggleFullscreen();
    } else {
      lastTouchRef.current = now;
    }
  };

  useEffect(() => {
    const updateFullscreen = () => {
      setIsFullscreen(document.fullscreenElement === fullscreenRef.current);
    };
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);

  useEffect(() => {
    if (!priceRef.current || !volumeRef.current || !macdRef.current || !candles.length) {
      return undefined;
    }

    const createPanel = (element, height) => createChart(element, {
      width: Math.max(300, element.clientWidth || 700),
      height,
      layout: {
        background: { type: ColorType.Solid, color: C.bg },
        textColor: C.muted,
        fontFamily: "Arial, sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "#1c293a" },
        horzLines: { color: "#1c293a" },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: C.border },
      timeScale: {
        borderColor: C.border,
        timeVisible: timeframe === "30M" || timeframe === "1H",
        secondsVisible: false,
        rightOffset: 4,
      },
      handleScroll: true,
      handleScale: true,
    });

    const priceChart = createPanel(priceRef.current, 350);
    const volumeChart = createPanel(volumeRef.current, 145);
    const macdChart = createPanel(macdRef.current, 155);

    const candleSeries = priceChart.addSeries(CandlestickSeries, {
      upColor: C.green,
      downColor: C.red,
      borderUpColor: C.green,
      borderDownColor: C.red,
      wickUpColor: C.green,
      wickDownColor: C.red,
    });

    const line = (chart, title, color, width = 2) =>
      chart.addSeries(LineSeries, {
        title,
        color,
        lineWidth: width,
        lastValueVisible: false,
        priceLineVisible: false,
      });

    const ema20 = line(priceChart, "EMA20", C.blue);
    const ema50 = line(priceChart, "EMA50", C.yellow);
    const sma200 = line(priceChart, "SMA200", C.purple);

    const volumeBars = volumeChart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false,
    });

    volumeChart.priceScale("").applyOptions({
      scaleMargins: { top: 0.08, bottom: 0 },
    });

    const volumeAverage = line(volumeChart, "Volume MA20", C.yellow);
    const macdLine = line(macdChart, "MACD", C.blue);
    const signalLine = line(macdChart, "Signal", C.yellow);
    const histogram = macdChart.addSeries(HistogramSeries, {
      title: "Histogram",
      lastValueVisible: false,
      priceLineVisible: false,
    });

    const lineData = (key) => candles
      .filter((c) => Number.isFinite(c[key]))
      .map((c) => ({ time: c.time, value: c[key] }));

    candleSeries.setData(candles.map(({ time, open, high, low, close }) => ({
      time, open, high, low, close,
    })));
    ema20.setData(lineData("ema20"));
    ema50.setData(lineData("ema50"));
    sma200.setData(lineData("sma200"));

    volumeBars.setData(candles.map((c) => ({
      time: c.time,
      value: c.volume,
      color: c.close >= c.open ? `${C.green}99` : `${C.red}99`,
    })));
    volumeAverage.setData(lineData("volume_ma20"));
    macdLine.setData(lineData("macd"));
    signalLine.setData(lineData("signal"));
    histogram.setData(candles.filter((c) => Number.isFinite(c.histogram)).map((c) => ({
      time: c.time,
      value: c.histogram,
      color: c.histogram >= 0 ? C.green : C.red,
    })));

    [priceChart, volumeChart, macdChart].forEach((chart) => chart.timeScale().fitContent());

    let syncing = false;
    const sync = (source, targets) => {
      source.timeScale().subscribeVisibleLogicalRangeChange((range) => {
        if (!range || syncing) return;
        syncing = true;
        targets.forEach((target) => {
          try {
            target.timeScale().setVisibleLogicalRange(range);
          } catch {
            // Ignore a range that cannot yet be applied.
          }
        });
        syncing = false;
      });
    };

    sync(priceChart, [volumeChart, macdChart]);
    sync(volumeChart, [priceChart, macdChart]);
    sync(macdChart, [priceChart, volumeChart]);

    const charts = [
      [priceChart, priceRef.current, 350],
      [volumeChart, volumeRef.current, 145],
      [macdChart, macdRef.current, 155],
    ];

    const observer = new ResizeObserver(() => {
      const full = document.fullscreenElement === fullscreenRef.current;
      const heights = full
        ? [Math.max(280, window.innerHeight * 0.46), Math.max(120, window.innerHeight * 0.18), Math.max(140, window.innerHeight * 0.20)]
        : [350, 145, 155];

      charts.forEach(([chart, element], index) => {
        if (element) {
          const height = heights[index];
          element.style.height = `${height}px`;
          chart.applyOptions({
            width: Math.max(300, element.clientWidth || 700),
            height,
          });
        }
      });
    });

    [priceRef.current, volumeRef.current, macdRef.current].forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => {
      observer.disconnect();
      charts.forEach(([chart]) => {
        try {
          chart.remove();
        } catch {
          // Already disposed.
        }
      });
    };
  }, [candles, timeframe]);

  return (
    <section ref={fullscreenRef} className="panel chartFullscreenPanel" onDoubleClick={toggleFullscreen} onTouchEnd={handleTouchEnd}>
      <div className="chartHead">
        <div>
          <h2>{symbol} â€” Price & Technical Charts</h2>
          <div className="muted">
            {timeframe} Â· Scroll to zoom Â· Drag to move
          </div>
        </div>
        <div className="legend">
          <button type="button" onClick={toggleFullscreen}>
            {isFullscreen ? "Exit Full Screen" : "⛶ Full Screen"}
          </button>
          <span style={{ color: C.blue }}>EMA20</span>
          <span style={{ color: C.yellow }}>EMA50</span>
          <span style={{ color: C.purple }}>SMA200</span>
        </div>
      </div>

      {loading ? (
        <div className="empty">Loading chart dataâ€¦</div>
      ) : !candles.length ? (
        <div className="empty">No chart history is available for this selection.</div>
      ) : (
        <>
          <div ref={priceRef} className="chartBox" />
          <div className="chartLabel">VOLUME Â· VOLUME MA20</div>
          <div ref={volumeRef} className="chartBox smallChart" />
          <div className="chartLabel">MODIFIED MACD Â· SIGNAL Â· HISTOGRAM</div>
          <div ref={macdRef} className="chartBox smallChart" />
        </>
      )}
    </section>
  );
}

export default function App() {
  // Draft settings change locally. The API is called only after Apply.
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [draft, setDraft] = useState(DEFAULT_SETTINGS);
  const [stocks, setStocks] = useState([]);
  const [selectedSymbol, setSelectedSymbol] = useState("AAPL");
  const [detail, setDetail] = useState(null);
  const [history, setHistory] = useState([]);
  const [loadingStocks, setLoadingStocks] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [macdFilter, setMacdFilter] = useState("ALL");
  const [histogramFilter, setHistogramFilter] = useState("ALL");
  const [trendFilter, setTrendFilter] = useState("ALL");
  const [volumeFilter, setVolumeFilter] = useState("ALL");
  const [emaTrendFilter, setEmaTrendFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("histogram");
  const [sortDirection, setSortDirection] = useState("desc");
  const [showSettings, setShowSettings] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const requestId = useRef(0);

  const updateDraft = (key, value) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
  };

  const loadStocks = useCallback(async (activeSettings) => {
    const id = ++requestId.current;
    setLoadingStocks(true);
    setError("");

    try {
      const data = await fetchJson(`${API}/screener?${settingsQuery(activeSettings)}`);
      if (id !== requestId.current) return;

      const rows = arrayOf(data);
      setStocks(rows);
      setLastUpdated(new Date());

      if (rows.length && !rows.some((r) => r.symbol === selectedSymbol)) {
        setSelectedSymbol(rows[0].symbol);
      }
    } catch (e) {
      if (e.name !== "AbortError") {
        setError(`${e.message} Check that the backend is running at ${API}.`);
      }
    } finally {
      if (id === requestId.current) setLoadingStocks(false);
    }
  }, [selectedSymbol]);

  const loadSelectedStock = useCallback(async (symbol, activeSettings) => {
    if (!symbol) return;
    setLoadingHistory(true);

    try {
      const query = settingsQuery(activeSettings);
      const [detailData, historyData] = await Promise.all([
        fetchJson(`${API}/stock/${encodeURIComponent(symbol)}?${query}`),
        fetchJson(`${API}/stock/${encodeURIComponent(symbol)}/history?${query}`),
      ]);

      setDetail(unwrap(detailData));
      const rows = arrayOf(historyData);
      setHistory(normalizeHistory(
        rows.length ? rows : historyData?.history || []
      ));
    } catch (e) {
      setDetail(null);
      setHistory([]);
      setError(`${e.message} Could not load ${symbol} chart history.`);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    loadStocks(settings);
  }, [settings, loadStocks]);

  useEffect(() => {
    loadSelectedStock(selectedSymbol, settings);
  }, [selectedSymbol, settings, loadSelectedStock]);

  const screenedStocks = useMemo(() => {
    let rows = stocks.map((row) => ({
      ...row,
      macd_status: macdStatus(row),
    }));

    if (search.trim()) {
      const query = search.trim().toUpperCase();
      rows = rows.filter((r) => String(r.symbol || "").toUpperCase().includes(query));
    }

    if (macdFilter !== "ALL") {
      rows = rows.filter((r) => r.macd_status === macdFilter);
    }

    if (histogramFilter !== "ALL") {
      rows = rows.filter((r) => {
        const h = num(r.histogram, num(r.macd) - num(r.signal ?? r.macd_signal));
        if (!Number.isFinite(h)) return false;
        return histogramFilter === "POSITIVE" ? h > 0 : h < 0;
      });
    }

    if (trendFilter !== "ALL") {
      rows = rows.filter((r) => {
        const close = num(r.close);
        const sma = num(r.sma200);
        if (!Number.isFinite(close) || !Number.isFinite(sma)) return false;
        return trendFilter === "ABOVE" ? close > sma : close < sma;
      });
    }

    if (volumeFilter !== "ALL") {
      rows = rows.filter((r) => {
        const volume = num(r.volume);
        const average = num(r.volume_ma20 ?? r.volumeMA20);
        if (!Number.isFinite(volume) || !Number.isFinite(average)) return false;
        return volumeFilter === "HIGH" ? volume > average : volume < average;
      });
    }

    if (emaTrendFilter !== "ALL") {
      rows = rows.filter((r) => {
        const ema20 = num(r.ema20);
        const ema50 = num(r.ema50);
        if (!Number.isFinite(ema20) || !Number.isFinite(ema50)) return false;
        return emaTrendFilter === "BULLISH" ? ema20 > ema50 : ema20 < ema50;
      });
    }

    rows.sort((a, b) => {
      const av = num(a[sortBy]);
      const bv = num(b[sortBy]);
      if (!Number.isFinite(av) && !Number.isFinite(bv)) return 0;
      if (!Number.isFinite(av)) return 1;
      if (!Number.isFinite(bv)) return -1;
      return sortDirection === "asc" ? av - bv : bv - av;
    });

    return rows;
  }, [
    stocks, search, macdFilter, histogramFilter,
    trendFilter, volumeFilter, emaTrendFilter, sortBy, sortDirection
  ]);

  const counts = useMemo(() => {
    const rows = stocks.map((r) => ({ ...r, macd_status: macdStatus(r) }));
    return {
      total: rows.length,
      bullish: rows.filter((r) => r.macd_status === "BULLISH").length,
      bearish: rows.filter((r) => r.macd_status === "BEARISH").length,
      neutral: rows.filter((r) => r.macd_status === "NEUTRAL").length,
    };
  }, [stocks]);

  const current = detail || stocks.find((r) => r.symbol === selectedSymbol) || {};
  const currentStatus = macdStatus(current);

  const applySettings = () => {
    const fast = Number(draft.fast);
    const slow = Number(draft.slow);
    const signal = Number(draft.signal);

    if (
      !Number.isInteger(fast) || !Number.isInteger(slow) ||
      !Number.isInteger(signal) || fast < 1 || slow < 2 ||
      signal < 1 || fast >= slow
    ) {
      setError("Enter positive whole numbers. MACD Fast must be smaller than MACD Slow.");
      return;
    }

    setError("");
    setSettings({
      ...draft,
      fast,
      slow,
      signal,
    });
  };

  const resetSettings = () => {
    setDraft(DEFAULT_SETTINGS);
    setSettings(DEFAULT_SETTINGS);
    setError("");
  };

  return (
    <div className="page">
      <style>{styles}</style>

      <header className="header">
        <div className="brand">
          <div className="logo">M</div>
          <div>
            <h1>MODIFIED MACD SCREENER</h1>
            <div className="muted">
              US equities Â· Editable MACD Â· Moving averages Â· Price, volume & trend charts
            </div>
            <div className="muted">
              {lastUpdated
                ? `Data refreshed ${lastUpdated.toLocaleTimeString()}`
                : "Connecting to market dataâ€¦"}
            </div>
          </div>
        </div>

        <div className="toolbar">
          <button
            className="primary"
            disabled={loadingStocks || loadingHistory}
            onClick={() => {
              loadStocks(settings);
              loadSelectedStock(selectedSymbol, settings);
            }}
          >
            {loadingStocks || loadingHistory ? "Loadingâ€¦" : "â†» Refresh"}
          </button>
          <button onClick={() => setShowSettings((v) => !v)}>
            {showSettings ? "Hide Settings" : "âš™ MACD Settings"}
          </button>
        </div>
      </header>

      {error && <div className="error">{error}</div>}

      <section className="metrics">
        <Metric label="Stocks Loaded" value={counts.total} />
        <Metric label="MACD Bullish" value={counts.bullish} color={C.green} />
        <Metric label="MACD Bearish" value={counts.bearish} color={C.red} />
        <Metric label="MACD Neutral" value={counts.neutral} color={C.yellow} />
      </section>

      {showSettings && (

      <section className="panel">
          <div className="sectionHead">
            <div>
              <h2>MACD Calculation Settings</h2>
              <div className="muted">
                Change the periods and timeframe, then apply to recalculate the screener and selected chart.
              </div>
            </div>
            <div className="toolbar">
              <button className="primary" onClick={applySettings}>Apply Settings</button>
              <button onClick={resetSettings}>Reset</button>
            </div>
          </div>

          <div className="settingsGrid" style={{ marginTop: 14 }}>
            <label className="field">
              Chart timeframe
              <select value={draft.timeframe} onChange={(e) => updateDraft("timeframe", e.target.value)}>
                {TIMEFRAMES.map((tf) => <option key={tf}>{tf}</option>)}
              </select>
            </label>

            <label className="field">
              MACD price source
              <select value={draft.priceSource} onChange={(e) => updateDraft("priceSource", e.target.value)}>
                {["Close", "Open", "High", "Low", "HL2", "HLC3", "OHLC4"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>

            <label className="field">
              MACD moving-average type
              <select value={draft.maType} onChange={(e) => updateDraft("maType", e.target.value)}>
                <option value="EMA">EMA</option>
                <option value="SMA">SMA</option>
              </select>
            </label>

            <label className="field">
              Fast period
              <input type="number" min="1" max="100" value={draft.fast} onChange={(e) => updateDraft("fast", e.target.value)} />
            </label>

            <label className="field">
              Slow period
              <input type="number" min="2" max="200" value={draft.slow} onChange={(e) => updateDraft("slow", e.target.value)} />
            </label>

            <label className="field">
              Signal period
              <input type="number" min="1" max="100" value={draft.signal} onChange={(e) => updateDraft("signal", e.target.value)} />
            </label>
          </div>

          <div className="note">
            These settings change the MACD calculation. EMA20, EMA50, SMA200 and Volume MA20 remain chart overlays for analysis; they do not determine the MACD screening status.
          </div>
        </section>
      )}

      <BacktestPanel symbol={selectedSymbol} settings={settings} />

      <section className="panel">
        <div className="sectionHead">
          <div>
            <h2>Stock Screener</h2>
            <div className="muted">
              Screening status is based on MACD versus its Signal line only.
            </div>
          </div>
          <div className="muted">
            Showing {screenedStocks.length.toLocaleString()} of {stocks.length.toLocaleString()} stocks
          </div>
        </div>

        <div className="filters">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tickerâ€¦"
            aria-label="Search ticker"
          />

          <select value={macdFilter} onChange={(e) => setMacdFilter(e.target.value)}>
            <option value="ALL">All MACD Signals</option>
            <option value="BULLISH">MACD Bullish</option>
            <option value="BEARISH">MACD Bearish</option>
            <option value="NEUTRAL">MACD Neutral</option>
            <option value="WAITING">MACD Data Missing</option>
          </select>

          <select value={histogramFilter} onChange={(e) => setHistogramFilter(e.target.value)}>
            <option value="ALL">Histogram: All</option>
            <option value="POSITIVE">Positive Histogram</option>
            <option value="NEGATIVE">Negative Histogram</option>
          </select>

          <select value={trendFilter} onChange={(e) => setTrendFilter(e.target.value)}>
            <option value="ALL">SMA 200: All</option>
            <option value="ABOVE">Price Above SMA 200</option>
            <option value="BELOW">Price Below SMA 200</option>
          </select>

          <select value={volumeFilter} onChange={(e) => setVolumeFilter(e.target.value)}>
            <option value="ALL">Volume: All</option>
            <option value="HIGH">Volume Above MA20</option>
            <option value="LOW">Volume Below MA20</option>
          </select>

          <select value={emaTrendFilter} onChange={(e) => setEmaTrendFilter(e.target.value)}>
            <option value="ALL">EMA Trend: All</option>
            <option value="BULLISH">EMA 20 Above EMA 50</option>
            <option value="BEARISH">EMA 20 Below EMA 50</option>
          </select>

          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="histogram">Sort: Histogram</option>
            <option value="macd">Sort: MACD</option>
            <option value="signal">Sort: Signal</option>
            <option value="close">Sort: Price</option>
            <option value="volume">Sort: Volume</option>
            <option value="symbol">Sort: Symbol</option>
          </select>

          <button onClick={() => setSortDirection((v) => v === "desc" ? "asc" : "desc")}>
            {sortDirection === "desc" ? "â†“ Descending" : "â†‘ Ascending"}
          </button>

          <button onClick={() => {
            setSearch("");
            setMacdFilter("ALL");
            setHistogramFilter("ALL");
            setTrendFilter("ALL");
            setVolumeFilter("ALL");
            setEmaTrendFilter("ALL");
          }}>
            Clear Filters
          </button>
        </div>

        {loadingStocks ? (
          <div className="empty">Loading stock dataâ€¦</div>
        ) : screenedStocks.length === 0 ? (
          <div className="empty">No stocks match this selection, or the API returned no data.</div>
        ) : (
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th style={{ textAlign: "left" }}>Symbol</th>
                  <th>Close</th>
                  <th>MACD</th>
                  <th>Signal</th>
                  <th>Histogram</th>
                  <th>EMA20</th>
                  <th>EMA50</th>
                  <th>SMA200</th>
                  <th>Volume</th>
                  <th>Volume MA20</th>
                  <th>MACD Status</th>
                </tr>
              </thead>
              <tbody>
                {screenedStocks.map((row, index) => (
                  <tr
                    key={row.symbol || index}
                    className={selectedSymbol === row.symbol ? "selected" : ""}
                    onClick={() => setSelectedSymbol(row.symbol)}
                  >
                    <td>{index + 1}</td>
                    <td style={{ textAlign: "left" }}>
                      <button className="symbol" onClick={(e) => {
                        e.stopPropagation();
                        setSelectedSymbol(row.symbol);
                      }}>
                        {row.symbol}
                      </button>
                    </td>
                    <td>{fmt(row.close)}</td>
                    <td>{fmt(row.macd, 4)}</td>
                    <td>{fmt(row.signal, 4)}</td>
                    <td style={{ color: num(row.histogram) >= 0 ? C.green : C.red }}>
                      {fmt(row.histogram, 4)}
                    </td>
                    <td>{fmt(row.ema20)}</td>
                    <td>{fmt(row.ema50)}</td>
                    <td>{fmt(row.sma200)}</td>
                    <td>{compact(row.volume)}</td>
                    <td>{compact(row.volume_ma20 ?? row.volumeMA20)}</td>
                    <td><Pill status={row.macd_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="note">
          Bullish means MACD is above Signal; bearish means MACD is below Signal. This is a technical classification, not a guarantee of future price movement.
        </div>
      </section>

      <div className="twoCol">
        <ChartPanel
          candles={history}
          loading={loadingHistory}
          symbol={selectedSymbol}
          timeframe={settings.timeframe}
        />



      <section className="panel">
          <div className="sectionHead">
            <div>
              <h2>{selectedSymbol} â€” MACD Details</h2>
              <div className="muted">
                Current selected-stock readings
              </div>
            </div>
            <Pill status={currentStatus} />
          </div>

          <div className="metrics">
            <Metric label="Last Close" value={fmt(current.close)} />
            <Metric label="MACD" value={fmt(current.macd, 4)} />
            <Metric label="Signal" value={fmt(current.signal, 4)} />
            <Metric
              label="Histogram"
              value={fmt(current.histogram, 4)}
              color={num(current.histogram) >= 0 ? C.green : C.red}
            />
          </div>

          <h3>Moving Averages & Volume</h3>
          <div className="infoGrid">
            <div className="info">
              <div className="infoLabel">EMA 20</div>
              <div className="infoValue" style={{ color: C.blue }}>{fmt(current.ema20)}</div>
            </div>
            <div className="info">
              <div className="infoLabel">EMA 50</div>
              <div className="infoValue" style={{ color: C.yellow }}>{fmt(current.ema50)}</div>
            </div>
            <div className="info">
              <div className="infoLabel">SMA 200</div>
              <div className="infoValue" style={{ color: C.purple }}>{fmt(current.sma200)}</div>
            </div>
            <div className="info">
              <div className="infoLabel">Volume</div>
              <div className="infoValue">{compact(current.volume)}</div>
            </div>
            <div className="info">
              <div className="infoLabel">Volume MA20</div>
              <div className="infoValue">{compact(current.volume_ma20 ?? current.volumeMA20)}</div>
            </div>
            <div className="info">
              <div className="infoLabel">MACD Settings</div>
              <div className="infoValue">{settings.fast}/{settings.slow}/{settings.signal}</div>
              <div className="muted">{settings.maType} Â· {settings.priceSource}</div>
            </div>
          </div>

          <div className="note">
            Price and volume averages are displayed for context only. They do not change the MACD status or exclude a stock from the screener.
          </div>
        </section>
      </div>

      <div className="note" style={{ textAlign: "center", padding: "0 8px 14px" }}>
        Data depends on the configured market-data provider and may be delayed. Technical indicators are not investment guarantees.
      </div>
    </div>
  );
}




