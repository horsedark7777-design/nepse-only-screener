import React, { useEffect, useRef } from "react";
import { createChart } from "lightweight-charts";

function CandlestickChart({ data }) {
  const chartContainerRef = useRef();

  useEffect(() => {
    if (!data || data.length === 0) return;

    const chart = createChart(chartContainerRef.current, {
      width: 800,
      height: 400,
      layout: {
        background: {
          color: "#111827",
        },
        textColor: "#ffffff",
      },
      grid: {
        vertLines: {
          color: "#334155",
        },
        horzLines: {
          color: "#334155",
        },
      },
    });

    const candlestickSeries = chart.addCandlestickSeries();

    candlestickSeries.setData(data);

    return () => {
      chart.remove();
    };
  }, [data]);

  return (
    <div
      ref={chartContainerRef}
      style={{
        marginTop: "20px",
      }}
    />
  );
}

export default CandlestickChart;