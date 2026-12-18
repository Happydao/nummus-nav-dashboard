import { maintenance } from "../utils/maintenance.js";

export const STRATEGY_TRANSITION_EXPLANATION = "The vertical dashed line marks November 22, 2026, when Nummus began transitioning its entire treasury and ongoing accumulation strategy from tBTC to Zcash (ZEC), following the community's decision.";

export const SAFETY_NET_BUYBACK_DATE = "2026-12-18";
export const SAFETY_NET_BUYBACK_EXPLANATION = "The green vertical dashed line marks December 18, 2026, when part of the ZEC treasury was used to buy back NUMMUS under the Safety Net mechanism to support the market price. The Safety Net allows up to one fifth of the accumulated ZEC reserve to be deployed for NUMMUS buybacks; at least four fifths remain in reserve.";

// Use visible chart coordinates so the reference follows each chart's range and zoom,
// including charts whose dates are spaced by observation index rather than calendar time.
export function strategyTransitionMarker(
  points: Array<{ date: string; x: number }>,
  top: number,
  bottom: number,
  showLabel = false
): string {
  return referenceMarker(points, top, bottom, maintenance.restartDate, "strategy-transition", "tBTC to ZEC treasury strategy transition · November 22, 2026", showLabel ? "tBTC → ZEC · Nov 22" : "")
    + referenceMarker(points, top, bottom, SAFETY_NET_BUYBACK_DATE, "strategy-transition safety-net-buyback", "Safety Net Buyback · December 18, 2026", showLabel ? "Safety Net Buyback · Dec 18" : "");
}

function referenceMarker(
  points: Array<{ date: string; x: number }>, top: number, bottom: number,
  date: string, className: string, title: string, label: string
): string {
  if (!points.length || date < points[0].date || date > points.at(-1)!.date) return "";
  const nextIndex = points.findIndex(point => point.date >= date);
  const next = points[nextIndex];
  const previous = points[Math.max(0, nextIndex - 1)];
  const timestamp = (value: string) => Date.parse(`${value}T00:00:00Z`);
  const fraction = next.date === previous.date ? 0 : (timestamp(date) - timestamp(previous.date)) / (timestamp(next.date) - timestamp(previous.date));
  const x = previous.x + fraction * (next.x - previous.x);
  const labelToRight = x < (points[0].x + points.at(-1)!.x) / 2;
  return `<line class="${className}${label ? " treasury-transition" : ""}" data-transition-date="${date}" x1="${x}" x2="${x}" y1="${top}" y2="${bottom}"><title>${title}</title></line>${label ? `<text class="tick-label" x="${x + (labelToRight ? 7 : -7)}" y="${top + 15}" text-anchor="${labelToRight ? "start" : "end"}">${label}</text>` : ""}`;
}
