# Sinapsis Terminal — Bloomberg-Style Financial Dashboard

## Overview

A real-time financial dashboard built on top of the Sinapsis data pipeline, displaying 24 macroeconomic, commodity, and digital-asset indicators from Peru and international sources with Bloomberg terminal aesthetics.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        FastAPI Backend (Port 8000)               │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │ REST API    │  │ WebSocket   │  │ Background Poller       │  │
│  │ /api/indic. │  │ /ws/stream  │  │ (APScheduler)           │  │
│  └─────────────┘  └─────────────┘  └─────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                                 │
                    WebSocket + REST (polling fallback)
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                     React Frontend (Port 3000)                   │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │ Grid Layout │  │ Charts      │  │ WS Hook                 │  │
│  │ (CSS Grid)  │  │ (ECharts)   │  │ (auto-reconnect)        │  │
│  └─────────────┘  └─────────────┘  └─────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

## Quick Start

### Prerequisites
- Python 3.11+
- Node.js 20+
- Existing Sinapsis data in `data/` (CSV + meta.json from pipeline)

### Run Full Stack

```powershell
# From project root
cd dashboard
./start.ps1
```

Or run separately:

```powershell
# Backend (terminal 1)
cd dashboard/backend
python main.py
# → API: http://localhost:8000
# → WS:  ws://localhost:8000/ws/stream
# → Docs: http://localhost:8000/docs

# Frontend (terminal 2)
cd dashboard/frontend
npm run dev
# → http://localhost:3000
```

## Data source: Rastro first

Since ADR-0027 (in `rastro-appsperu`), indicators are read from **Rastro**: the Neon database of
its `macro-financiero-internacional` app (`macro_indicators`, same ids as `registry/indicators.yaml`).
The local CSVs in `data/` are only used as backfill:

- Rastro wins on every date it covers.
- Older history that Rastro does not have yet comes from the local CSV (origin `rastro+local`).
- Indicators that Rastro does not ingest, or any indicator when Rastro cannot be reached, come
  from the local CSV (origin `local`).

Each indicator in the API carries `origin` (`rastro`, `rastro+local` or `local`). The connection
uses `RASTRO_DATABASE_URL` if set; otherwise it reads `NEON_DATABASE_URL` from Rastro's
`mcp-server/.env` and points it at the `macro_financiero_internacional` database, so no
credential is copied into this repo. Set `RASTRO_ENABLED=false` to use only the CSVs.

## Indicators Displayed

| ID | Name | Source | Frequency | Unit |
|----|------|--------|-----------|------|
| `pe_tc_sbs_venta` | Tipo de cambio venta SBS | BCRP | Diaria | PEN/USD |
| `pe_ipc_var_mensual` | Inflación Lima Mensual | BCRP | Mensual | % |
| `pe_ipc_var_12m` | Inflación Lima 12M | BCRP | Mensual | % |
| `pe_deuda_atendida_mef` | Deuda atendida MEF | MEF | Irregular | PEN/USD |
| `intl_pib_per_usd` | PBI Perú USD | World Bank | Anual | USD |
| `intl_poblacion_per` | Población Perú | World Bank | Anual | Personas |
| `intl_pib_per_crecimiento` | Crecimiento PBI real | IMF | Anual | % |
| `intl_tc_usd_eur` | USD/EUR | ECB | Mensual | USD/EUR |
| `intl_tasa_politica_eeuu` | Tasa Fed | BIS | Mensual | % |
| `intl_tc_usd_brl` | USD/BRL | BCB SGS | Diaria | BRL/USD |
| `intl_inflacion_per` | Inflación al consumidor de Perú | World Bank | Mensual | % |
| `intl_agricultura_per` | Valor agregado de agricultura de Perú | World Bank | Anual | % del PIB |
| `intl_com_cobre` | Cobre | World Bank Pink Sheet | Mensual | USD/t |
| `intl_com_estano` | Estaño | World Bank Pink Sheet | Mensual | USD/t |
| `intl_com_plomo` | Plomo | World Bank Pink Sheet | Mensual | USD/t |
| `intl_com_zinc` | Zinc | World Bank Pink Sheet | Mensual | USD/t |
| `intl_com_niquel` | Níquel | World Bank Pink Sheet | Mensual | USD/t |
| `intl_com_hierro` | Mineral de hierro | World Bank Pink Sheet | Mensual | USD/t seca |
| `intl_com_oro` | Oro | World Bank Pink Sheet | Mensual | USD/onza troy |
| `intl_com_plata` | Plata | World Bank Pink Sheet | Mensual | USD/onza troy |
| `intl_com_petroleo_wti` | Petróleo WTI | BCRP | Mensual | USD/barril |
| `intl_com_petroleo_brent` | Petróleo Brent | World Bank Pink Sheet | Mensual | USD/barril |
| `intl_com_soja` | Soya | World Bank Pink Sheet | Mensual | USD/t |
| `intl_com_maiz` | Maíz | World Bank Pink Sheet | Mensual | USD/t |
| `intl_com_trigo` | Trigo (US HRW) | World Bank Pink Sheet | Mensual | USD/t |
| `intl_com_azucar` | Azúcar (mundial) | World Bank Pink Sheet | Mensual | USD/kg |
| `intl_com_aceite_palma` | Aceite de palma | World Bank Pink Sheet | Mensual | USD/t |
| `intl_com_cafe_arabica` | Café arábica | World Bank Pink Sheet | Mensual | USD/kg |
| `intl_com_cacao` | Cacao | World Bank Pink Sheet | Mensual | USD/kg |
| `intl_com_harina_pescado` | Harina de pescado | World Bank Pink Sheet | Mensual | USD/t |
| `intl_com_urea` | Urea | World Bank Pink Sheet | Mensual | USD/t |
| `intl_com_dap` | Fosfato diamónico (DAP) | World Bank Pink Sheet | Mensual | USD/t |
| `intl_crypto_btc_usd` | Cierre diario de Bitcoin (BTC-USD) | Coinbase Exchange | Diaria | USD |

The status bar shows the latest period in the selected series, separately from the
WebSocket connection state. Daily data is marked stale after 7 days, monthly data after
60 days, and annual data after 550 days, measured from the end of each period; irregular
series show the date without an automatic freshness judgment. Periods dated in the
future are labeled separately.

Changes between observations use percentage points for indicators whose unit is `%`,
relative percentages for price and exchange-rate series, and no delta for record counts.
Inflation increases are colored as unfavorable; the arrows still indicate numeric direction.

World Bank Pink Sheet reports monthly global benchmark prices in nominal USD, not
Peruvian farm-gate or export prices. The downloader resolves the current XLSX link from
the official commodity-markets page.

## Dashboard sections and source scope

The dashboard has four views: **Indicators**, **Statistics**, **Forecasts**, and
**News**. The former aggregated-products view and its `/api/agg` endpoint were removed
with the Open Finance Brazil integration; the app no longer reads `data/agg/` or displays
Brazilian bank-product comparisons.

The `intl_tc_usd_brl` indicator remains available. It comes from Banco Central do Brasil
SGS and is an independent macroeconomic exchange-rate series, not an Open Finance feed.

## Backend API

### REST Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Health check + connection count |
| GET | `/api/indicators` | List all indicators with data |
| GET | `/api/indicators/{id}` | Single indicator full data |
| GET | `/api/indicators/{id}/latest` | Latest value only |
| GET | `/api/indicators/{id}/history?limit=100&offset=0` | Paginated history |
| GET | `/api/forecasts/available` | Monthly series currently eligible for the forecast pilot |
| GET | `/api/forecasts/{id}` | Three-month forecast, model comparisons, and empirical 80% interval |
| GET | `/api/news?topic=peru` | Recent GDELT articles for a dashboard topic; topics: `peru`, `markets`, `industrial-metals`, `precious-metals`, `energy`, `agriculture-fishing` |

Forecasts are experimental and use rolling-origin validation to compare a last-value
baseline, seasonal-naive, ETS, and (when history allows) SARIMA models. The pilot only
includes regular monthly commodities and monthly BCRP inflation; annual and irregular
series are not projected at a monthly horizon.

News are fetched from the GDELT DOC API for a rolling 24-hour window. GDELT allows
roughly one request every 5 seconds, so the backend makes only two grouped queries
(Peru/markets and commodities), spaces them at least 6 seconds apart, caches each for
30 minutes and assigns articles to topics by title. The cache is also written to
`backend/cache/news.json` (git-ignored), so a restart reuses it and keeps honoring an
active `Retry-After` block instead of querying GDELT again. The API returns article metadata and original links,
not full article text. Availability and publication latency depend on the upstream
provider; this feature does not guarantee real-time delivery. If an upstream request
fails after a successful fetch, the endpoint marks the cached response as stale. Peru
and market queries are limited to Peruvian sources; headlines are matched against
topic-specific terms to reduce irrelevant results, which can omit relevant stories
whose titles use broader wording. Commodity searches can include international sources.

### WebSocket

**Endpoint**: `ws://localhost:8000/ws/stream`

**Message Types**:
- `init` → Full dataset on connect (24 indicators)
- `update` → Single indicator update (broadcast from poller)
- `heartbeat` → Server heartbeat every 25s
- `ping`/`pong` → Client keepalive

**Example Flow**:
```javascript
// Connect
ws = new WebSocket('ws://localhost:8000/ws/stream');

// Receive init
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.type === 'init') {
    // msg.payload = [IndicatorData, ...] (20 items)
  }
  if (msg.type === 'update') {
    // msg.payload = IndicatorData (single)
  }
};

// Keepalive
setInterval(() => ws.send(JSON.stringify({type: 'ping'})), 30000);
```

## Frontend Structure

```
dashboard/frontend/
├── src/
│   ├── main.tsx                 # Entry point
│   ├── App.tsx                  # Root component
│   ├── pages/Dashboard.tsx      # Main grid (10 panels)
│   ├── components/
│   │   ├── Panel.tsx            # Base panel with header
│   │   ├── MetricCard.tsx       # KPI + inline sparkline
│   │   ├── TimeSeriesChart.tsx  # Recharts fallback line/area chart
│   │   ├── DataTable.tsx        # Dense monospace table
│   │   └── StatusBar.tsx        # WS status, clock, source
│   ├── hooks/useWebSocket.ts    # Auto-reconnect + heartbeat
│   ├── types/indicators.ts      # TypeScript interfaces
│   ├── utils/format.ts          # Number/date formatting
│   └── styles/bloomberg.css     # Terminal theme
├── vite.config.ts               # Vite + WS proxy
├── tailwind.config.js           # Bloomberg color tokens
└── package.json
```

## Bloomberg Theme

CSS Custom Properties (via Tailwind):
```css
--color-bg: #000000;           /* Pure black background */
--color-panel: #0a0a0a;        /* Panel background */
--color-border: #1a1a1a;       /* Borders */
--color-text: #e0e0e0;         /* Primary text */
--color-text-muted: #888888;   /* Secondary text */
--color-accent: #ffb400;       /* Amber (Bloomberg yellow) */
--color-green: #00d47e;        /* Positive/up */
--color-red: #ff4444;          /* Negative/down */
```

Fonts:
- **Monospace**: JetBrains Mono / Fira Code (metrics, tables)
- **Sans**: Inter (UI labels)

## Poller Configuration

| Frequency | Interval | Indicators |
|-----------|----------|------------|
| Diaria | 5 min (Coinbase: 24 h) | TC SBS, USD/BRL, Bitcoin |
| Mensual | 30 min | IPC, USD/EUR, Fed Rate |
| Anual | 60 min | PBI, Population, Growth |
| Irregular | 15 min | MEF Debt |

Sources: BCRP, MEF, World Bank, IMF, ECB, BIS, BCB SGS, Coinbase Exchange

## Environment Variables

### Backend (`dashboard/backend/.env`)
```env
HOST=0.0.0.0
PORT=8000
DATA_DIR=../../data
REGISTRY_DIR=../../registry
POLL_INTERVAL_DIARIA=300
POLL_INTERVAL_MENSUAL=1800
POLL_INTERVAL_ANUAL=3600
POLL_INTERVAL_IRREGULAR=900
CORS_ORIGINS=["http://localhost:3000","http://localhost:3001"]
# Optional: Rastro connection (see "Data source: Rastro first")
RASTRO_ENABLED=true
RASTRO_DATABASE_URL=
RASTRO_ENV_FILE=~/rastro/rastro-appsperu/mcp-server/.env
```

The frontend uses same-origin API and WebSocket paths, so the Docker deployment does not
need frontend URL environment variables.

## Development

### Frontend Commands
```bash
cd dashboard/frontend
npm run dev      # Dev server with HMR
npm run build    # Production build
npm run preview  # Preview production build
npm run lint     # ESLint
```

### Backend Commands
```bash
cd dashboard/backend
python main.py           # Dev with reload
uvicorn main:app --reload  # Alternative
```

### Testing WebSocket
```bash
# Direct backend
python scripts/ws/test_ws.py

# Via Vite proxy
python scripts/ws/test_ws_proxy.py
```

## Troubleshooting

### "DESCONECTADO" in Status Bar
1. **Hard refresh**: `Ctrl+Shift+R` (clears Vite SW cache)
2. Check Console for `[WS] Connecting...` → `[WS] Connected`
3. Verify Network → WS shows `101 Switching Protocols`
4. Backend logs should show `[WS] Client connected: conn_X`

### WebSocket Proxy Issues
- Vite proxy defined in `vite.config.ts`:
  ```typescript
  server: {
    proxy: {
      '/ws': { target: 'ws://localhost:8000', ws: true }
    }
  }
  ```
- Frontend connects to `${window.location.host}/ws/stream` in dev

### Poller Errors
Check backend logs for `[Poller] Error polling {id}: ...`
- BCRP: Series code changes → update `indicators.yaml`
- MEF: Column names vary → loader auto-detects fecha/valor
- Rate limits: Built-in retry with exponential backoff

### Data Not Updating
- CSV files in `data/` must exist (run `python run.py fetch --all`)
- Poller compares last date+value to detect changes
- Manual refresh: `POST /api/indicators/{id}/refresh` (not implemented yet)

## Deploy with Docker Compose

The Compose setup builds the API and frontend separately. Nginx serves the frontend
and proxies `/api`, `/ws`, and `/health` to the backend. The backend is not published
directly, and the repository's `data/` directory is mounted so refreshed CSV files
persist across container restarts.

From the repository root:

```powershell
cd dashboard
docker compose up --build -d
```

Open `http://localhost:8080`. To use another port, set `DASHBOARD_PORT` before starting
Compose (for example, `$env:DASHBOARD_PORT=80` in PowerShell). Check status and logs with:

```powershell
docker compose ps
docker compose logs -f
```

Stop the services with `docker compose down`. The source data remains in the repository's
`data/` directory. For a public deployment, place the dashboard behind an HTTPS reverse
proxy and allow inbound traffic only to that proxy.

## Keyboard Shortcuts (Planned)

| Key | Action |
|-----|--------|
| F1 | Help overlay |
| F2 | Toggle view mode |
| F5 | Force refresh |
| ←/→ | Navigate panels |
| +/- | Zoom charts |

## File Structure Summary

```
dashboard/
├── backend/
│   ├── main.py                 # FastAPI app + lifespan
│   ├── config.py               # Pydantic settings
│   ├── api/indicators.py       # Indicator REST endpoints
│   ├── api/forecasts.py        # Forecast REST endpoints
│   ├── ws/
│   │   ├── manager.py          # Connection manager
│   │   └── stream.py           # WS endpoint + heartbeat
│   ├── services/
│   │   ├── data_loader.py      # CSV + meta.json loader
│   │   ├── forecasting.py      # Monthly model selection and validation
│   │   └── poller.py           # External API poller
│   ├── models/schemas.py       # Pydantic models
│   ├── requirements.txt
│   └── .env
├── frontend/
│   ├── src/                    # React + TS + Tailwind
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── package.json
│   └── .env
├── start.ps1                   # Full stack launcher
└── start-backend.ps1           # Backend only
```

Los scripts de prueba de WebSocket viven en `scripts/ws/` (raíz del proyecto).

## License

Part of Sinapsis FinTech project. Internal use only.