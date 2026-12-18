import { SAFETY_NET_BUYBACK_EXPLANATION, STRATEGY_TRANSITION_EXPLANATION } from "../charts/strategyTransition.js";
import { treasuryAccumulationChart } from "../charts/treasuryAccumulationChart.js";
import { maintenance } from "../utils/maintenance.js";
import "./styles.css";
import { attachChartInteractions, type ChartZoomAction } from "../charts/interactions.js";
import {
  lineChart,
  rangeButtons,
  type MarketDepthSnapshot,
  type HolderConcentrationSnapshot,
  type VaultDrawdownSnapshot,
  type ChartZoomWindow,
  type RangeKey
} from "../charts/lineChart.js";
import { dexLiquidityChart } from "../charts/dexLiquidityChart.js";
import { holderConcentrationChart } from "../charts/holderConcentrationChart.js";
import {
  projectionChart,
  type ProjectionScenario,
  type ProjectionYears
} from "../charts/projectionChart.js";
import { kpi } from "../components/kpi.js";
import { chartFreshness, latestRecord, loadHistory, type DailySnapshot, type SupplySnapshot } from "../utils/history.js";
import { numberCompact, percent, ratio, usd, usdCompact } from "../utils/format.js";

const app = document.querySelector<HTMLDivElement>("#app");
const NUMMUS_MINT_URL = "https://solscan.io/token/9JK2U7aEkp3tWaFNuaJowWRgNys5DVaKGxWk73VT5ray";
const NUMMUS_SITE_URL = "https://nummus.meme";
const REALMS_DAO_URL = "https://app.realms.today/dao/2Czvw7p29thfqNJznuicygBKxh33xoCMuGMH7zbPQ2gp";
const VAULT_SOLSCAN_URL = "https://solscan.io/account/HtT3yMsAavLQYmd6VSbXSdbAefyZUrrFeEPoTPivde3s";
const NUMMUS_COINGECKO_URL = "https://www.coingecko.com/en/coins/nummus-aeternitas";
const GITHUB_REPOSITORY_URL = "https://github.com/Happydao/nummus-nav-dashboard";
const INITIAL_NUMMUS_SUPPLY = 100_000_000;
const SUPPLY_HISTORY_START = "2025-06-27";
const DAY_BEFORE_FIRST_RECORDED_BURN = "2025-10-16";
const FINANCIAL_HISTORY_START = "2025-09-01";
const STALE_AFTER_MS = 48 * 60 * 60 * 1000;
type Theme = "dark" | "light";

if (!app) {
  throw new Error("Missing #app root");
}

const root = app;
let selectedTheme: Theme = "light";
document.documentElement.dataset.theme = selectedTheme;
let selectedRange: RangeKey = "ALL";
let selectedProjectionScenario: ProjectionScenario = "accelerated";
let selectedProjectionYears: ProjectionYears = 3;
const chartZoomWindows = new Map<string, ChartZoomWindow>();
let dismissalHandlerAttached = false;

render().catch((error: unknown) => {
  root.innerHTML = `<div class="notice">${error instanceof Error ? error.message : "Unable to load dashboard"}</div>`;
});

async function render(): Promise<void> {
  const history = await loadHistory();
  const records = history.records;
  const financialRecords = records.filter((record) => record.date >= FINANCIAL_HISTORY_START);
  const zecHistory = history.zecHistory ?? [];
  const supplyChartRecords = buildSupplyChartRecords(history.supplyHistory ?? [], records);
  const marketDepthRecords = buildMarketDepthRecords(records);
  const vaultDrawdownRecords = buildVaultDrawdownRecords(financialRecords);
  const holderConcentrationRecords = buildHolderConcentrationRecords(records);
  const latest = latestRecord(records);
  const unpricedCount = latest?.valuationReport?.unpricedAssets.length ?? 0;
  const zecChange = latest
    ? rangeChange(
        latest.zecAmount,
        rangeStartValue(zecHistory, selectedRange, (point) => point.amount, true)
      )
    : "";
  const vaultComposition = latest ? vaultCompositionDetails(latest, zecChange) : "";
  const isStale =
    !maintenance.enabled && history.generatedAt !== null && Date.now() - new Date(history.generatedAt).getTime() > STALE_AFTER_MS;

  root.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <img src="${import.meta.env.BASE_URL}visuals/logo3.png" alt="NUMMUS Aeternitas" />
          <div>
            <div class="brand-title">
              <strong>Nummus Aeternitas Floor Price Dashboard</strong>
              <a class="github-link" href="${GITHUB_REPOSITORY_URL}" target="_blank" rel="noreferrer" aria-label="View Nummus Aeternitas Floor Price Dashboard on GitHub" title="GitHub repository">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 .7a11.5 11.5 0 0 0-3.64 22.41c.58.11.79-.25.79-.56v-2.24c-3.22.7-3.9-1.37-3.9-1.37-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.78 1.2 1.78 1.2 1.04 1.77 2.72 1.26 3.38.96.1-.75.4-1.26.74-1.55-2.57-.29-5.27-1.28-5.27-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.16 1.18a10.98 10.98 0 0 1 5.75 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.23 2.75.11 3.04.74.8 1.19 1.83 1.19 3.08 0 4.41-2.71 5.38-5.29 5.67.42.36.79 1.06.79 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .7Z"/></svg>
              </a>
            </div>
            <span>Measure the intrinsic value behind every NUMMUS token.</span>
            <span class="updated${isStale ? " updated-stale" : ""}">${maintenance.enabled ? "Data frozen as of November 17, 2026" : history.generatedAt ? `Updated ${formatUtcTimestamp(history.generatedAt)} UTC` : "No snapshot collected yet"}</span>
          </div>
        </div>
        <div class="topbar-tools">
          <div class="topbar-controls">
            <a class="back-to-site" href="${NUMMUS_SITE_URL}" aria-label="Back to nummus.meme" title="Back to nummus.meme">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M19 12H5m0 0 6-6m-6 6 6 6"/></svg>
              <span>nummus.meme</span>
            </a>
            ${themeToggle(selectedTheme)}
            ${rangeButtons(selectedRange)}
          </div>
          <div class="topbar-meta">
            <div class="change-meaning" aria-label="Chart guide: change direction, colors and the treasury strategy transition marker.">
              <span class="change-direction">${directionInfoTip()} ↑↓ Direction</span>
              <span class="change-favorable">Green favorable</span>
              <span class="change-adverse">Red unfavorable</span>
            </div>
            <div class="strategy-transition-key">
              <svg viewBox="0 0 12 20" width="12" height="20" aria-hidden="true" focusable="false"><line class="strategy-transition" x1="6" x2="6" y1="1" y2="19" /></svg>
              <span>tBTC → ZEC strategy transition · Nov 22, 2026</span>
            </div>
            <div class="strategy-transition-key">
              <svg viewBox="0 0 12 20" width="12" height="20" aria-hidden="true" focusable="false"><line class="strategy-transition safety-net-buyback" x1="6" x2="6" y1="1" y2="19" /></svg>
              <span>Safety Net Buyback · Dec 18, 2026</span>
            </div>
          </div>
        </div>
      </header>
      <div class="content">
        ${
          isStale
            ? `<div class="notice stale-notice" role="alert">Data update delayed: the last published update is more than 48 hours old. The dashboard is showing the most recent verified data.</div>`
            : ""
        }
        ${!maintenance.enabled && latest?.collectionIssues?.length ? `<div class="notice stale-notice" role="status">Some metrics could not be refreshed. Available metrics have been updated; affected charts show their last observation date. Missing current values are shown as n/a.</div>` : ""}
        <header class="section-intro snapshot-intro">
          <span>Latest verified metrics</span>
          <h2>Current Snapshot</h2>
        </header>
        <section class="kpis">
          ${kpi(
            "Nummus Aeternitas Vault DAO",
            usd(latest?.vaultUsd ?? null),
            `${externalLinks([
              ["Realms DAO", REALMS_DAO_URL],
              ["Vault Solscan", VAULT_SOLSCAN_URL]
            ])}${vaultComposition}`,
            rangeChange(latest?.vaultUsd, rangeStartValue(financialRecords, selectedRange, (record) => record.vaultUsd))
          )}
          ${kpi("NAV", usd(latest?.nav ?? null), formula("Vault Value / Supply"), rangeChange(latest?.nav, rangeStartValue(financialRecords, selectedRange, (record) => record.nav)))}
          ${kpi("Treasury Backing", percent(latest?.backing ?? null), formula("NAV / NUMMUS Price x 100"), rangeChange(latest?.backing, rangeStartValue(financialRecords, selectedRange, (record) => record.backing), "pp"))}
          ${kpi("Premium vs NAV", ratio(latest?.premium ?? null), formula("NUMMUS Price / NAV"), rangeChange(latest?.premium, rangeStartValue(financialRecords, selectedRange, (record) => record.premium), "percent", false, "down"))}
          ${kpi("NUMMUS Supply", numberCompact(latest?.supply ?? null), externalLinks([["Mint Solscan", NUMMUS_MINT_URL]]), rangeChange(latest?.supply, rangeStartValue(records, selectedRange, (record) => record.supply), "percent", false, "down"))}
          ${kpi(
            "Unique Holder Wallets",
            `<span class="holder-count-value">${latest?.holderGrowth ? integer(latest.holderGrowth.holderCount) : "n/a"}</span>`,
            marketStructureDetails(latest, records, selectedRange),
            rangeChange(latest?.holderGrowth?.holderCount, rangeStartValue(records, selectedRange, (record) => record.holderGrowth?.holderCount))
          )}
          ${kpi("NUMMUS Price", usd(latest?.marketPrice ?? null), externalLinks([["CoinGecko", NUMMUS_COINGECKO_URL]]), rangeChange(latest?.marketPrice, rangeStartValue(financialRecords, selectedRange, (record) => record.marketPrice)))}
        </section>
        ${
          unpricedCount > 0
            ? `<div class="notice">${unpricedCount} fungible vault asset(s) could not be priced. Vault Value and derived metrics are left blank for the latest snapshot.</div>`
            : ""
        }
        <section class="historical-block" aria-labelledby="historical-analytics-title">
          <header class="section-intro historical-intro">
            <span>Trends over the selected period</span>
            <h2 id="historical-analytics-title">Historical Analytics</h2>
          </header>
        <section class="charts">
          ${lineChart({
            id: "nav",
            title: "NAV vs NUMMUS Price",
            records: financialRecords,
            key: "nav",
            range: selectedRange,
            zoomWindow: chartZoom("nav"),
            formatter: usd,
            primaryLegendLabel: "NAV (USD)",
            axisFormatter: usd,
            yLabel: "NAV (USD / NUMMUS)",
            yMin: 0,
            secondary: {
              key: "marketPrice",
              label: "NUMMUS Price",
              legendLabel: "NUMMUS Price (USD)",
              formatter: usd,
              axisFormatter: usd,
              axisLabel: "NUMMUS Price (USD)",
              independentAxis: true,
              yMin: 0
            },
            fullWidth: true,
            info: "NAV is the treasury value behind each NUMMUS, while market price is what traders pay. The green NAV line uses the left axis and the orange NUMMUS Price line uses the right axis. Because the scales are independent, compare their trends rather than their visual distance or crossing points. Use Treasury Backing and Premium vs NAV to measure the actual difference between price and NAV."
          })}
          ${lineChart({
            id: "backing",
            title: "Treasury Backing History",
            records: financialRecords,
            key: "backing",
            range: selectedRange,
            zoomWindow: chartZoom("backing"),
            formatter: percent,
            axisFormatter: percent,
            yLabel: "Backing %",
            yMin: 0,
            changeMode: "percentage-points",
            info: "Treasury backing compares NAV with market price. 100% means the market price is fully backed by NAV; below 100% means the token trades above its backing; above 100% means NAV is higher than market price."
          })}
          ${lineChart({
            id: "premium",
            title: "Premium vs NAV History",
            records: financialRecords,
            key: "premium",
            range: selectedRange,
            zoomWindow: chartZoom("premium"),
            formatter: ratio,
            axisFormatter: ratio,
            yLabel: "Market / NAV",
            yMin: 0,
            changeMode: "inverse",
            info: "Premium shows how many times market price is above NAV. Lower is generally healthier; 1x means price equals NAV, while high values mean the token is trading at a large premium."
          })}
          ${lineChart({
            id: "vault",
            title: "Vault Value History",
            records: financialRecords,
            key: "vaultUsd",
            range: selectedRange,
            zoomWindow: chartZoom("vault"),
            formatter: usd,
            axisFormatter: usdCompact,
            yLabel: "USD",
            yMin: 0,
            info: "Vault Value is the total USD value of the treasury assets counted in the snapshot. Higher value means a larger treasury backing NUMMUS."
          })}
          ${lineChart({
            id: "vault-drawdown",
            title: "Vault Drawdown",
            records: vaultDrawdownRecords,
            key: "drawdown",
            range: selectedRange,
            zoomWindow: chartZoom("vault-drawdown"),
            formatter: percent,
            axisFormatter: percent,
            yLabel: "Below Historical Peak",
            yMax: 0,
            areaBaseline: 0,
            changeMode: "percentage-points",
            info: "Vault Drawdown shows how far the current Vault Value is below its highest value previously recorded. 0% means the vault is at a new high; -20% means it is 20% below its historical peak. The line is green above -40% and turns red below -40% to identify a critical contraction. More negative values indicate a deeper drawdown."
          })}
          ${lineChart({
            id: "supply",
            title: "Supply Reduction",
            records: supplyChartRecords,
            key: "supply",
            range: selectedRange,
            zoomWindow: chartZoom("supply"),
            formatter: numberCompact,
            axisFormatter: numberCompact,
            yLabel: "NUMMUS",
            yMin: 90_000_000,
            yMax: 100_000_000,
            changeMode: "reduction",
            action: {
              label: "Burn Dashboard",
              href: "https://happydao.github.io/Nummus.burn/"
            },
            info: "Supply Reduction starts from the initial 100 million NUMMUS supply on 27 June 2025. It remains flat until the first recorded burn on 17 October, then follows the real burn-derived supply and current daily snapshots. Lower supply can increase NAV per token if treasury value is stable or growing."
          })}
          ${treasuryAccumulationChart({ history, range: selectedRange, zoomWindow: chartZoom("treasury-accumulation") })}
          ${lineChart({
            id: "market-depth",
            title: "NUMMUS Market Depth",
            records: marketDepthRecords,
            key: "buyDepthUsd",
            primaryLabel: "Buy Depth",
            primaryLegendLabel: "Buy Depth at 1% Impact",
            tooltipOrder: "primary-first",
            range: selectedRange,
            zoomWindow: chartZoom("market-depth"),
            formatter: usd,
            axisFormatter: usdCompact,
            yLabel: "Executable Value (USD)",
            yMin: 0,
            yHeadroom: 1.25,
            showArea: false,
            secondary: {
              key: "sellDepthUsd",
              label: "Sell Depth",
              legendLabel: "Sell Depth at 1% Impact",
              formatter: usd,
              axisFormatter: usdCompact
            },
            info: "NUMMUS Market Depth estimates how much can be bought or sold through current Jupiter routes before quoted price impact exceeds 1%. The green line is Buy Depth in USDC and the orange line is Sell Depth expressed in USD. Higher and more balanced values indicate a market better able to absorb larger trades. Quotes are observations at snapshot time, not guaranteed execution prices."
          })}
          ${dexLiquidityChart({
            records,
            range: selectedRange,
            zoomWindow: chartZoom("dex-liquidity")
          })}
          ${holderConcentrationChart({ records: holderConcentrationRecords, range: selectedRange, zoomWindow: chartZoom("holder-concentration") })}
        </section>
        </section>
      </div>
      <section class="projection-zone" aria-labelledby="projection-zone-title">
        <div class="projection-zone-inner">
          <header class="projection-intro">
            <span>Hypothetical scenarios</span>
            <h2 id="projection-zone-title">Forward-Looking Simulation</h2>
            <p>Modelled outcomes based on the latest real snapshot and documented assumptions. This section is not historical data or a price forecast.</p>
          </header>
          ${projectionChart({
            latest: maintenance.enabled ? records.find(record => record.date === maintenance.frozenDate) ?? null : latest,
            records: maintenance.enabled ? financialRecords.filter(record => record.date <= maintenance.frozenDate) : financialRecords,
            supplyHistory: (history.supplyHistory ?? []).filter(point => !maintenance.enabled || point.date <= maintenance.frozenDate),
            scenario: selectedProjectionScenario,
            years: selectedProjectionYears,
            zoomWindow: chartZoom("projection")
          })}
        </div>
      </section>
      <div class="content footer-content">
        <footer class="site-footer">
          <nav class="footer-links" aria-label="Nummus links">
            <a class="footer-button" href="https://coinmarketcap.com/currencies/nummus-aeternitas/" target="_blank" rel="noreferrer">CMC</a>
            <a class="footer-button" href="https://phantom.com/tokens/solana/9JK2U7aEkp3tWaFNuaJowWRgNys5DVaKGxWk73VT5ray" target="_blank" rel="noreferrer">Buy on Phantom</a>
            <a class="footer-button" href="https://x.com/NummusMemeCoin" target="_blank" rel="noreferrer">Official X Profile</a>
            <a class="footer-button" href="https://birdeye.so/solana/token/9JK2U7aEkp3tWaFNuaJowWRgNys5DVaKGxWk73VT5ray" target="_blank" rel="noreferrer">BirdEye</a>
            <a class="footer-button" href="https://jup.ag/tokens/9JK2U7aEkp3tWaFNuaJowWRgNys5DVaKGxWk73VT5ray" target="_blank" rel="noreferrer">Buy on Jupiter</a>
            <a class="footer-button" href="https://nummus.meme" target="_blank" rel="noreferrer">nummus.meme</a>
          </nav>
          <p>
            © 2023 <a href="https://torrino.space" target="_blank" rel="noreferrer">Torrino DAO</a> —
            Crafted with passion by <a href="https://happydev.fi" target="_blank" rel="noreferrer">HAPPY</a>
          </p>
        </footer>
      </div>
    </div>
  `;
  for (const status of chartFreshness(records)) {
    const chart = root.querySelector(`[data-chart-id="${status.id}"]`);
    if (!chart) continue;
    const note = document.createElement("p");
    note.className = `chart-freshness${status.delayed || isStale ? " updated-stale" : ""}`;
    note.textContent = maintenance.enabled ? "Data frozen as of November 17, 2026 · Later points repeat frozen values" : `${status.delayed ? "Update incomplete · " : ""}${status.date ? `Last valid observation: ${status.date} UTC` : "No valid observation available"}`;
    chart.prepend(note);
  }
  attachRangeHandlers();
  attachThemeHandler();
  attachProjectionHandlers();
  attachChartInteractions(root, { onZoom: updateChartZoom, onPan: updateChartPan });
  attachDismissHandler();
}

function attachDismissHandler(): void {
  if (dismissalHandlerAttached) return;
  dismissalHandlerAttached = true;
  document.addEventListener("pointerdown", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const activeDisclosure = target?.closest<HTMLElement>(".info-tip, .liquidity-pools-trigger") ?? null;
    for (const disclosure of document.querySelectorAll<HTMLElement>(".info-tip, .liquidity-pools-trigger")) {
      if (disclosure !== activeDisclosure) disclosure.blur();
    }

    const activeChart = target?.closest(".hover-capture")?.closest(".interactive-chart") ?? null;
    for (const chart of document.querySelectorAll<HTMLElement>(".interactive-chart.hovering")) {
      if (chart !== activeChart) chart.classList.remove("hovering");
    }
  });
}

function themeToggle(theme: Theme): string {
  const isLight = theme === "light";
  return `<button class="theme-toggle" type="button" data-theme-toggle aria-pressed="${isLight}" aria-label="${isLight ? "Use dark theme" : "Use light theme"}" title="${isLight ? "Dark theme" : "Light theme"}">
    <span class="theme-toggle-track" aria-hidden="true">
      <span class="theme-icon theme-icon-moon">☾</span>
      <span class="theme-icon theme-icon-sun">☀</span>
      <span class="theme-toggle-thumb"></span>
    </span>
  </button>`;
}

function directionInfoTip(): string {
  const text = "The arrow shows the numerical direction of change: up means the value increased and down means it decreased. Color shows the effect: green is favorable, red is unfavorable and grey is unchanged. A red upward arrow therefore means the value increased but the movement is considered unfavorable for that metric.";
  return `<span class="info-tip direction-info-tip" tabindex="0" aria-label="${escapeHtml(`${text} ${STRATEGY_TRANSITION_EXPLANATION} ${SAFETY_NET_BUYBACK_EXPLANATION}`)}">i<span class="info-popover" role="tooltip"><span class="chart-guide-section">${escapeHtml(text)}</span><span class="chart-guide-section"><b>Treasury strategy transition</b><br>${escapeHtml(STRATEGY_TRANSITION_EXPLANATION)}</span><span class="chart-guide-section"><b>Safety Net Buyback</b><br>${escapeHtml(SAFETY_NET_BUYBACK_EXPLANATION)}</span></span></span>`;
}

function attachThemeHandler(): void {
  root.querySelector<HTMLButtonElement>("[data-theme-toggle]")?.addEventListener("click", () => {
    selectedTheme = selectedTheme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = selectedTheme;
    const button = root.querySelector<HTMLButtonElement>("[data-theme-toggle]");
    if (!button) return;
    const isLight = selectedTheme === "light";
    button.setAttribute("aria-pressed", String(isLight));
    button.setAttribute("aria-label", isLight ? "Use dark theme" : "Use light theme");
    button.title = isLight ? "Dark theme" : "Light theme";
  });
}

function formatUtcTimestamp(timestamp: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "UTC"
  }).format(new Date(timestamp));
}

function chartZoom(id: string): ChartZoomWindow | undefined {
  return chartZoomWindows.get(id);
}

function updateChartZoom(id: string, action: ChartZoomAction, anchor: number): void {
  if (action === "reset") {
    chartZoomWindows.delete(id);
    void render();
    return;
  }

  const current = chartZoomWindows.get(id) ?? { start: 0, end: 1 };
  const width = current.end - current.start;
  const factor = action === "in" ? 0.72 : 1 / 0.72;
  const nextWidth = Math.max(0.03, Math.min(1, width * factor));
  if (nextWidth >= 0.995) {
    chartZoomWindows.delete(id);
    void render();
    return;
  }

  const focus = current.start + width * Math.max(0, Math.min(1, anchor));
  let start = focus - nextWidth * anchor;
  let end = start + nextWidth;
  if (start < 0) {
    end -= start;
    start = 0;
  }
  if (end > 1) {
    start -= end - 1;
    end = 1;
  }
  chartZoomWindows.set(id, { start: Math.max(0, start), end: Math.min(1, end) });
  void render();
}

function updateChartPan(id: string, delta: number): void {
  const current = chartZoomWindows.get(id);
  if (!current) return;
  const width = current.end - current.start;
  const shift = delta * width;
  let start = current.start + shift;
  start = Math.max(0, Math.min(1 - width, start));
  const end = start + width;
  if (Math.abs(start - current.start) < 0.0001) return;
  chartZoomWindows.set(id, { start, end });
  void render();
}

function attachProjectionHandlers(): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-projection-scenario]")) {
    button.addEventListener("click", () => {
      selectedProjectionScenario = button.dataset.projectionScenario as ProjectionScenario;
      void render();
    });
  }

  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-projection-years]")) {
    button.addEventListener("click", () => {
      selectedProjectionYears = Number(button.dataset.projectionYears) as ProjectionYears;
      chartZoomWindows.delete("projection");
      void render();
    });
  }
}

function vaultCompositionDetails(record: DailySnapshot, zecChange: string): string {
  const minDisplayValueUsd = 20;
  const assets = (record.valuationReport?.pricedAssets ?? []) as Array<{
    symbol?: string | null;
    mint?: string;
    amount?: number;
    valueUsd?: number;
  }>;
  const rows = assets
    .filter((asset) => typeof asset.valueUsd === "number" && asset.valueUsd >= minDisplayValueUsd)
    .sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0))
    .map(
      (asset) => `
        <li>
          <span>
            ${escapeHtml(asset.symbol ?? shortMint(asset.mint ?? ""))}
            <small>${formatAssetAmount(asset.amount)}</small>
          </span>
            ${asset.mint === maintenance.nextAsset.mint ? zecChange : `<strong>${usd(asset.valueUsd ?? null)}</strong>`}
        </li>
      `
    )
    .join("");

  if (!rows) return "";

  return `
    <div class="kpi-breakdown vault-composition" aria-label="Vault asset composition">
      <small>Latest composition</small>
      <ul>${rows}</ul>
    </div>
  `;
}

function externalLinks(links: Array<[string, string]>): string {
  return `
    <div class="kpi-links">
      ${links
        .map(
          ([label, href]) =>
            `<a href="${href}" target="_blank" rel="noreferrer">${escapeHtml(label)}</a>`
        )
        .join("")}
    </div>
  `;
}

function marketStructureDetails(record: DailySnapshot | null, records: DailySnapshot[], range: RangeKey): string {
  const concentration = record?.holderGrowth?.concentration;
  return `<div class="market-structure-details">
    <dl>
      <div><dt>Largest Holder</dt><dd>${percent(concentration?.topHolderPct ?? null)} ${rangeChange(concentration?.topHolderPct, rangeStartValue(records, range, (item) => item.holderGrowth?.concentration.topHolderPct), "pp", true, "down")}</dd></div>
      <div><dt>Top 10</dt><dd>${percent(concentration?.top10Pct ?? null)} ${rangeChange(concentration?.top10Pct, rangeStartValue(records, range, (item) => item.holderGrowth?.concentration.top10Pct), "pp", true, "down")}</dd></div>
      <div><dt>Top 50</dt><dd>${percent(concentration?.top50Pct ?? null)} ${rangeChange(concentration?.top50Pct, rangeStartValue(records, range, (item) => item.holderGrowth?.concentration.top50Pct), "pp", true, "down")}</dd></div>
      <div><dt>Outside Top 50</dt><dd>${percent(concentration?.othersPct ?? null)} ${rangeChange(concentration?.othersPct, rangeStartValue(records, range, (item) => item.holderGrowth?.concentration.othersPct), "pp", true)}</dd></div>
    </dl>
  </div>`;
}

function rangeStartValue<T extends { date: string }>(
  records: T[],
  range: RangeKey,
  getValue: (record: T) => number | null | undefined,
  includePreviousPoint = false
): number | null {
  const valid = records.flatMap((record) => {
    const value = getValue(record);
    return typeof value === "number" && Number.isFinite(value) ? [{ date: record.date, value }] : [];
  }).sort((a, b) => a.date.localeCompare(b.date));
  const latest = valid.at(-1);
  if (!latest) return null;
  if (range === "ALL") return valid[0]?.value ?? null;
  const days = range === "1D" ? 1 : range === "7D" ? 7 : range === "30D" ? 30 : 365;
  const cutoff = new Date(`${latest.date}T00:00:00Z`).getTime() - days * 86_400_000;
  const filtered = valid.filter((point) => new Date(`${point.date}T00:00:00Z`).getTime() >= cutoff);
  if (!includePreviousPoint) return filtered[0]?.value ?? latest.value;
  const firstFilteredDate = filtered[0]?.date ?? latest.date;
  return [...valid].reverse().find((point) => point.date < firstFilteredDate)?.value ?? filtered[0]?.value ?? latest.value;
}

function rangeChange(
  current: number | null | undefined,
  start: number | null | undefined,
  mode: "percent" | "pp" = "percent",
  compact = false,
  favorableDirection: "up" | "down" = "up"
): string {
  if (typeof current !== "number" || typeof start !== "number" || !Number.isFinite(current) || !Number.isFinite(start)) {
    return `<small class="kpi-change kpi-change-neutral">N/A</small>`;
  }
  const change = mode === "pp" ? current - start : start === 0 ? 0 : ((current / start) - 1) * 100;
  const direction = change > 0.0005 ? "up" : change < -0.0005 ? "down" : "neutral";
  const state = direction === "neutral" ? "neutral" : direction === favorableDirection ? "favorable" : "adverse";
  const arrow = direction === "up" ? "↑" : direction === "down" ? "↓" : "→";
  const value = `${Math.abs(change).toFixed(2)}${mode === "pp" ? " pp" : "%"}`;
  return `<small class="kpi-change kpi-change-${state}${compact ? " kpi-change-compact" : ""}">${arrow} ${value}</small>`;
}

function formula(value: string): string {
  return `<small class="kpi-formula">${escapeHtml(value)}</small>`;
}

function formatAssetAmount(amount: number | undefined): string {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return "";
  const formatted = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: amount >= 1 ? 2 : 8
  }).format(amount);
  return formatted;
}

function shortMint(mint: string): string {
  return mint ? `${mint.slice(0, 4)}...${mint.slice(-4)}` : "Asset";
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function buildSupplyChartRecords(supplyHistory: SupplySnapshot[], records: DailySnapshot[]): SupplySnapshot[] {
  const byDate = new Map<string, SupplySnapshot>([
    [SUPPLY_HISTORY_START, { date: SUPPLY_HISTORY_START, supply: INITIAL_NUMMUS_SUPPLY }],
    [
      DAY_BEFORE_FIRST_RECORDED_BURN,
      { date: DAY_BEFORE_FIRST_RECORDED_BURN, supply: INITIAL_NUMMUS_SUPPLY }
    ]
  ]);

  for (const snapshot of supplyHistory) {
    byDate.set(snapshot.date, snapshot);
  }

  for (const record of records) {
    if (typeof record.supply !== "number") continue;
    if (record.valuationReport?.source?.startsWith("Imported from Nummus.VaultDAO")) continue;
    byDate.set(record.date, {
      date: record.date,
      supply: record.supply
    });
  }

  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function buildMarketDepthRecords(records: DailySnapshot[]): MarketDepthSnapshot[] {
  return records
    .filter(
      (record) =>
        typeof record.marketDepth?.buyDepthUsd === "number" &&
        typeof record.marketDepth?.sellDepthUsd === "number"
    )
    .map((record) => ({
      date: record.date,
      buyDepthUsd: record.marketDepth?.buyDepthUsd as number,
      sellDepthUsd: record.marketDepth?.sellDepthUsd as number
    }));
}

function buildVaultDrawdownRecords(records: DailySnapshot[]): VaultDrawdownSnapshot[] {
  let historicalPeak = 0;

  return records.flatMap((record) => {
    if (typeof record.vaultUsd !== "number" || record.vaultUsd <= 0) return [];
    historicalPeak = Math.max(historicalPeak, record.vaultUsd);
    return [{
      date: record.date,
      drawdown: ((record.vaultUsd / historicalPeak) - 1) * 100
    }];
  });
}

function buildHolderConcentrationRecords(records: DailySnapshot[]): HolderConcentrationSnapshot[] {
  return records.flatMap((record) => record.holderGrowth?.concentration
    ? [{
        date: record.date,
        holderCount: record.holderGrowth.holderCount,
        newHolders: record.holderGrowth.newHolders,
        exitedHolders: record.holderGrowth.exitedHolders,
        ...record.holderGrowth.concentration
      }]
    : []);
}

function integer(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}

function attachRangeHandlers(): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-range]")) {
    button.addEventListener("click", () => {
      selectedRange = button.dataset.range as RangeKey;
      chartZoomWindows.clear();
      render().catch((error: unknown) => {
        root.innerHTML = `<div class="notice">${error instanceof Error ? error.message : "Unable to load dashboard"}</div>`;
      });
    });
  }
}
