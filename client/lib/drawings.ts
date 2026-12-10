export type DrawingToolType =
  | 'cursor'
  | 'trendline'
  | 'hline'
  | 'vline'
  | 'ray'
  | 'channel'
  | 'fib'
  | 'rect'
  | 'brush'
  | 'text'
  | 'measure'
  | 'longshort';

export interface DrawingPoint {
  timeIndex: number; // Fractional candle index
  price: number;
}

export interface ChartDrawing {
  id: string;
  symbol: string;
  tool: Exclude<DrawingToolType, 'cursor'>;
  points: DrawingPoint[];
  color: string;
  label?: string;
  locked?: boolean;
}

export interface ToolDefinition {
  id: DrawingToolType;
  label: string;
  shortLabel: string;
  shortcut: string;
  clicksNeeded: number; // 0 for cursor/brush, 1 for hline/vline/text, 2 for trendline/ray/fib/rect/measure/longshort/channel
  description: string;
}

// 12 interactive TradingView-style charting tools
export const DRAWING_TOOLS: ToolDefinition[] = [
  { id: 'cursor', label: 'Crosshair', shortLabel: 'Cross', shortcut: 'Esc', clicksNeeded: 0, description: 'Inspect candles & pan chart' },
  { id: 'trendline', label: 'Trend Line', shortLabel: 'Trend', shortcut: 'T', clicksNeeded: 2, description: 'Click two points to draw a trendline' },
  { id: 'hline', label: 'Horizontal Line', shortLabel: 'H-Line', shortcut: 'H', clicksNeeded: 1, description: 'Mark key support or resistance level' },
  { id: 'vline', label: 'Vertical Line', shortLabel: 'V-Line', shortcut: 'V', clicksNeeded: 1, description: 'Mark a vertical time event' },
  { id: 'ray', label: 'Trend Ray', shortLabel: 'Ray', shortcut: 'R', clicksNeeded: 2, description: 'Infinite directional ray from anchor' },
  { id: 'channel', label: 'Parallel Channel', shortLabel: 'Channel', shortcut: 'C', clicksNeeded: 2, description: 'Trend corridor with parallel boundary' },
  { id: 'fib', label: 'Fib Retracement', shortLabel: 'Fib', shortcut: 'F', clicksNeeded: 2, description: 'Plot 0%–100% Fibonacci retracement levels' },
  { id: 'rect', label: 'Supply / Demand Box', shortLabel: 'Box', shortcut: 'B', clicksNeeded: 2, description: 'Highlight a price/time zone' },
  { id: 'brush', label: 'Freehand Brush', shortLabel: 'Brush', shortcut: 'P', clicksNeeded: 0, description: 'Hold and drag to sketch on chart' },
  { id: 'text', label: 'Text Note', shortLabel: 'Text', shortcut: 'N', clicksNeeded: 1, description: 'Pin a text annotation on the chart' },
  { id: 'measure', label: 'Price Range Measure', shortLabel: 'Measure', shortcut: 'M', clicksNeeded: 2, description: 'Measure Δ price, % move, and bar count' },
  { id: 'longshort', label: 'Long / Short Position', shortLabel: 'R:R', shortcut: 'L', clicksNeeded: 2, description: 'Plot Entry, Target Profit, and Stop Loss R:R' },
];

export const FIB_LEVELS = [
  { ratio: 0, label: '0.0%', color: '#8b8988' },
  { ratio: 0.236, label: '23.6%', color: '#a855f7' },
  { ratio: 0.382, label: '38.2%', color: '#38bdf8' },
  { ratio: 0.5, label: '50.0%', color: '#f7f7f8' },
  { ratio: 0.618, label: '61.8%', color: '#45b558' },
  { ratio: 0.786, label: '78.6%', color: '#f59e0b' },
  { ratio: 1, label: '100.0%', color: '#f03b2a' },
];
