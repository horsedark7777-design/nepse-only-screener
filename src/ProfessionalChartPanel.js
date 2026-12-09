import React, { useEffect, useRef, useState } from "react";
import { createChart, CandlestickSeries, HistogramSeries, LineSeries, ColorType, CrosshairMode } from "lightweight-charts";

function calculateEma(values, period) {
  const p = Math.max(1, Number(period) || 1);
  const k = 2 / (p + 1);
  let previous = values[0];
  return values.map((value, index) => {
    previous = index === 0 ? value : value * k + previous * (1 - k);
    return previous;
  });
}
function selectedPrice(row, source) {
  if (source === "Open") return row.open;
  if (source === "High") return row.high;
  if (source === "Low") return row.low;
  if (source === "HL2") return (row.high + row.low) / 2;
  if (source === "HLC3") return (row.high + row.low + row.close) / 3;
  if (source === "OHLC4") return (row.open + row.high + row.low + row.close) / 4;
  return row.close;
}

export default function ProfessionalChartPanel({ stock, apiUrl, fast, slow, signal, priceSource, timeframe }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [emaA, setEmaA] = useState(20);
  const [emaB, setEmaB] = useState(50);
  const [emaAColor, setEmaAColor] = useState("#facc15");
  const [emaBColor, setEmaBColor] = useState("#38bdf8");
  const [emaAShow, setEmaAShow] = useState(true);
  const [emaBShow, setEmaBShow] = useState(true);
  const [emaWidth, setEmaWidth] = useState("2");
  const [volumeShow, setVolumeShow] = useState(true);
  const [macdColor, setMacdColor] = useState("#38bdf8");
  const [signalColor, setSignalColor] = useState("#facc15");
  const [histUp, setHistUp] = useState("#16c784");
  const [histDown, setHistDown] = useState("#ea3943");
  const priceEl = useRef(null);
  const macdEl = useRef(null);
  const rootEl = useRef(null);

  useEffect(() => {
    let stopped = false;
    setRows([]);
    setError("");
    setLoading(true);
    fetch(apiUrl + "/history/" + encodeURIComponent(stock.symbol) + "?timeframe=" + encodeURIComponent(timeframe))
      .then((r) => { if (!r.ok) throw new Error("API returned HTTP " + r.status); return r.json(); })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error("Unexpected history response.");
        const clean = data.filter((x) => x.date && ["open", "high", "low", "close"].every((k) => Number.isFinite(Number(x[k]))))
          .map((x) => ({ time: x.date, open: Number(x.open), high: Number(x.high), low: Number(x.low), close: Number(x.close), volume: Math.max(0, Number(x.volume) || 0) }))
          .sort((a, b) => a.time.localeCompare(b.time));
        if (!stopped) {
          setRows(clean);
          if (!clean.length) setError("No valid historical price records were returned.");
        }
      })
      .catch((e) => { if (!stopped) setError("Could not load chart: " + e.message); })
      .finally(() => { if (!stopped) setLoading(false); });
    return () => { stopped = true; };
  }, [stock.symbol, apiUrl, timeframe]);

  useEffect(() => {
    if (!rows.length || !priceEl.current || !macdEl.current) return;
    const size = (el) => ({ width: Math.max(el.clientWidth, 300), height: Math.max(el.clientHeight, 120) });
    const options = {
      layout: { background: { type: ColorType.Solid, color: "#0b1120" }, textColor: "#cbd5e1", fontFamily: "Arial, sans-serif" },
      grid: { vertLines: { color: "#1e293b" }, horzLines: { color: "#1e293b" } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: "#334155" },
      timeScale: { borderColor: "#334155", rightOffset: 5, timeVisible: false, barSpacing: 8, minBarSpacing: 2 },
      handleScroll: true, handleScale: true
    };
    const priceChart = createChart(priceEl.current, Object.assign({}, options, size(priceEl.current)));
    const macdChart = createChart(macdEl.current, Object.assign({}, options, size(macdEl.current)));
    const candle = priceChart.addSeries(CandlestickSeries, {
      upColor: "#16c784", downColor: "#ea3943", borderUpColor: "#16c784", borderDownColor: "#ea3943",
      wickUpColor: "#16c784", wickDownColor: "#ea3943"
    });
    candle.setData(rows.map((x) => ({ time: x.time, open: x.open, high: x.high, low: x.low, close: x.close })));
    const close = rows.map((x) => x.close);
    const dates = rows.map((x) => x.time);
    const addEma = (period, color, title, visible) => {
      const s = priceChart.addSeries(LineSeries, { color, lineWidth: Number(emaWidth), title, visible, priceLineVisible: false });
      s.setData(calculateEma(close, period).map((value, i) => ({ time: dates[i], value })));
    };
    addEma(emaA, emaAColor, "EMA " + emaA, emaAShow);
    addEma(emaB, emaBColor, "EMA " + emaB, emaBShow);
    if (volumeShow) {
      const volume = priceChart.addSeries(HistogramSeries, { priceScaleId: "volume", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
      volume.setData(rows.map((x) => ({ time: x.time, value: x.volume, color: x.close >= x.open ? "rgba(22,199,132,.45)" : "rgba(234,57,67,.45)" })));
      priceChart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      priceChart.priceScale("right").applyOptions({ scaleMargins: { top: 0.08, bottom: 0.25 } });
    }
    const f = Math.max(1, Number(fast) || 12);
    const sl = Math.max(f + 1, Number(slow) || 26);
    const sig = Math.max(1, Number(signal) || 9);
    const input = rows.map((x) => selectedPrice(x, priceSource));
    const fastLine = calculateEma(input, f);
    const slowLine = calculateEma(input, sl);
    const macd = input.map((_, i) => fastLine[i] - slowLine[i]);
    const signalLineValues = calculateEma(macd, sig);
    const hist = macd.map((v, i) => v - signalLineValues[i]);
    const m = macdChart.addSeries(LineSeries, { color: macdColor, lineWidth: 2, title: "MACD", priceLineVisible: false });
    const s = macdChart.addSeries(LineSeries, { color: signalColor, lineWidth: 2, title: "Signal", priceLineVisible: false });
    const h = macdChart.addSeries(HistogramSeries, { title: "Histogram", priceLineVisible: false });
    m.setData(macd.map((v, i) => ({ time: dates[i], value: v })));
    s.setData(signalLineValues.map((v, i) => ({ time: dates[i], value: v })));
    h.setData(hist.map((v, i) => ({ time: dates[i], value: v, color: v >= 0 ? histUp : histDown })));
    priceChart.timeScale().fitContent();
    macdChart.timeScale().fitContent();
    let syncing = false;
    const sync = (a, b) => {
      if (syncing) return;
      const range = a.timeScale().getVisibleLogicalRange();
      if (!range) return;
      syncing = true;
      try { b.timeScale().setVisibleLogicalRange(range); } finally { syncing = false; }
    };
    const pChange = () => sync(priceChart, macdChart);
    const mChange = () => sync(macdChart, priceChart);
    priceChart.timeScale().subscribeVisibleLogicalRangeChange(pChange);
    macdChart.timeScale().subscribeVisibleLogicalRangeChange(mChange);
    const resize = () => {
      if (priceEl.current) priceChart.applyOptions(size(priceEl.current));
      if (macdEl.current) macdChart.applyOptions(size(macdEl.current));
    };
    let observer;
    if (typeof ResizeObserver !== "undefined") { observer = new ResizeObserver(resize); observer.observe(priceEl.current); observer.observe(macdEl.current); }
    window.addEventListener("resize", resize);
    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener("resize", resize);
      priceChart.timeScale().unsubscribeVisibleLogicalRangeChange(pChange);
      macdChart.timeScale().unsubscribeVisibleLogicalRangeChange(mChange);
      priceChart.remove(); macdChart.remove();
    };
  }, [rows, fast, slow, signal, priceSource, emaA, emaB, emaAColor, emaBColor, emaAShow, emaBShow, emaWidth, volumeShow, macdColor, signalColor, histUp, histDown]);

  const fullscreen = async () => {
    try {
      if (!document.fullscreenElement) await rootEl.current.requestFullscreen();
      else await document.exitFullscreen();
    } catch (e) { setError("Fullscreen unavailable: " + e.message); }
  };

  return <section className="chart-panel professional-chart" ref={rootEl}>
    <div className="chart-heading">
      <div><span className="eyebrow">ADVANCED PRICE & MOMENTUM ANALYSIS</span><h2>{stock.symbol} <span>Professional Chart</span></h2>
        <p>{timeframe} candles · {rows.length.toLocaleString()} historical records · {stock.date || "Latest available session"}</p></div>
      <div className="chart-actions">
        <button className="refresh-button" onClick={() => setSettingsOpen((v) => !v)}>{settingsOpen ? "Hide settings" : "Chart settings"}</button>
        <button className="refresh-button" onClick={fullscreen}>Fullscreen</button>
      </div>
    </div>
    {settingsOpen && <div className="chart-settings">
      <div className="chart-settings-title"><strong>Chart settings</strong><span>Configure EMA, volume and MACD appearance.</span></div>
      <div className="chart-settings-grid">
        <div className="chart-setting-group"><strong>EMA 1</strong><label className="chart-toggle"><input type="checkbox" checked={emaAShow} onChange={(e) => setEmaAShow(e.target.checked)} /> Show EMA</label>
          <label>Period<input type="number" min="1" max="500" value={emaA} onChange={(e) => setEmaA(e.target.value)} /></label>
          <label>Color<input type="color" value={emaAColor} onChange={(e) => setEmaAColor(e.target.value)} /></label></div>
        <div className="chart-setting-group"><strong>EMA 2</strong><label className="chart-toggle"><input type="checkbox" checked={emaBShow} onChange={(e) => setEmaBShow(e.target.checked)} /> Show EMA</label>
          <label>Period<input type="number" min="1" max="500" value={emaB} onChange={(e) => setEmaB(e.target.value)} /></label>
          <label>Color<input type="color" value={emaBColor} onChange={(e) => setEmaBColor(e.target.value)} /></label></div>
        <div className="chart-setting-group"><strong>Price chart</strong><label>EMA thickness<select value={emaWidth} onChange={(e) => setEmaWidth(e.target.value)}><option value="1">Thin</option><option value="2">Normal</option><option value="3">Thick</option><option value="4">Extra thick</option></select></label>
          <label className="chart-toggle"><input type="checkbox" checked={volumeShow} onChange={(e) => setVolumeShow(e.target.checked)} /> Show volume</label></div>
        <div className="chart-setting-group"><strong>MACD colors</strong><label>MACD line<input type="color" value={macdColor} onChange={(e) => setMacdColor(e.target.value)} /></label>
          <label>Signal line<input type="color" value={signalColor} onChange={(e) => setSignalColor(e.target.value)} /></label>
          <label>Positive histogram<input type="color" value={histUp} onChange={(e) => setHistUp(e.target.value)} /></label>
          <label>Negative histogram<input type="color" value={histDown} onChange={(e) => setHistDown(e.target.value)} /></label></div>
      </div>
      <p className="chart-settings-note">MACD periods and input source follow the main screener settings. Changes redraw the chart automatically.</p>
    </div>}
    {loading && <p className="chart-message">Loading historical chart...</p>}
    {error && <p className="chart-error">{error}</p>}
    <div className="chart-legend">{emaAShow && <span style={{ color: emaAColor }}>EMA {emaA}</span>}{emaBShow && <span style={{ color: emaBColor }}>EMA {emaB}</span>}
      {volumeShow && <span className="legend-volume">Volume</span>}<span style={{ color: macdColor }}>MACD</span><span style={{ color: signalColor }}>Signal</span></div>
    <div className="chart-stack"><div className="price-chart-pane"><div className="chart-subheading">Candlesticks · EMA · Volume</div><div className="price-chart" ref={priceEl} /></div>
      <div className="macd-chart-pane"><div className="chart-subheading">MACD ({fast}, {slow}, {signal}) · Source: {priceSource}</div><div className="macd-chart" ref={macdEl} /></div></div>
    <p className="chart-footnote">Historical OHLCV data. Scroll or pinch to zoom, drag to pan, and use the crosshair to inspect candles. EMA uses closing prices; MACD uses the selected source.</p>
  </section>;
}
