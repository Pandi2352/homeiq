# HomeNet IQ

Full-stack home network monitoring and Airtel Fiber (`http://192.168.1.1/`) management platform built with **Vite + React + TypeScript + Tailwind CSS v4**, **Node.js + Express + MongoDB**, and a **Windows Python Monitoring Agent**.

## Architecture

```text
homeiq/
├── frontend/                  # Vite + React + TypeScript + Tailwind CSS v4 dashboard
├── backend/                   # Node + Express + TypeScript + MongoDB + WebSocket + DNS Proxy API
├── monitoring-agent/          # Windows Python agent (ARP/ping LAN scan + Windows DNS cache)
├── BROWSING_HISTORY_GUIDE.md  # Step-by-step guide for per-device browsing & DNS setup
├── UBUNTU_SETUP.md            # Guide for moving & running HomeNet IQ on an Ubuntu laptop
├── .gitignore
└── README.md
```

### Key Features
- **Airtel Fiber ZTE F670S Integration (`http://192.168.1.1`)**: Authenticates with your router admin credentials (stored AES-256-GCM encrypted in MongoDB), reads DHCP/WLAN/LAN client tables, and merges them with Windows ARP LAN discovery.
- **Device Management (`/devices`, `/devices/:id`)**: Track connected devices (IP, MAC, vendor OUI, hostname, SSID/band, online/offline status, first seen / last seen), rename devices, mark trusted or flagged, and inspect per-device visited domains and connection events.
- **Per-Device Domain Blocking**: Add custom or quick-preset blocked domains (e.g. `youtube.com`, `instagram.com`) per device on `/devices/:id`, enforced (`NXDOMAIN`) when queries pass through the built-in DNS proxy or flagged in agent logs.
- **DNS History (`/dns-history`)**: Aggregates domain requests across devices with device-wise filtering, allowed/blocked status, top queried domains, and top blocked domains. Supports three collectors:
  1. **Windows Monitoring Agent** (`ipconfig /displaydns` for the local Windows PC)
  2. **Built-in DNS Proxy** (optional UDP DNS forwarder in `backend/`, configured via `DNS_PROXY_ENABLED`)
  3. **AdGuard Home Poller** (optional `adguardUrl` configured in **Settings → Airtel Router**)
- **Network Logs & Real-Time Alerts (`/network-logs`, `/notifications`)**: Tracks new device joins, IP changes, online/offline transitions, and blocked DNS events with live WebSocket updates.
- **Network Analytics (`/analytics`)**: Device type distribution, Wi-Fi band split, hardware vendor ranking, DNS category breakdown, and active DNS talkers.

## Prerequisites
- **Node.js** 20+
- **MongoDB** running locally (`mongodb://127.0.0.1:27017/homenet_iq`)
- **Python** 3.10+ (for `monitoring-agent/`)

## Quick Start

### 1. Backend (`backend/`)
```bash
cd backend
cp .env.example .env   # On Windows PowerShell: Copy-Item .env.example .env
npm install
npm run dev
```
- Runs Express REST API on `http://localhost:4000` and WebSocket on `ws://localhost:4000/ws`.
- On first startup with an empty `users` collection, seeds an initial admin account:
  - **Email:** `admin@homenet.local`
  - **Password:** `HomeNet@2026`
- To configure your Airtel router via env instead of the UI, set `ROUTER_URL`, `ROUTER_USERNAME`, and `ROUTER_PASSWORD` in `backend/.env`.

### 2. Frontend (`frontend/`)
```bash
cd frontend
cp .env.example .env   # On Windows PowerShell: Copy-Item .env.example .env
npm install
npm run dev
```
- Open `http://localhost:5173`, sign in (or register an account at `/register`), and open **Settings → Airtel Router** (`/settings?tab=router`) to configure `http://192.168.1.1/`, test login, and trigger a sync.

### 3. Windows Monitoring Agent (`monitoring-agent/`)
```bash
cd monitoring-agent
cp .env.example .env   # On Windows PowerShell: Copy-Item .env.example .env
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python agent.py
```
- Sweeps `192.168.1.0/24` via Windows ARP/ping and forwards newly observed Windows DNS resolutions (`ipconfig /displaydns`) to `http://localhost:4000/api/agent/*`.

## Optional: Tracking Mobile / LAN Device Domains

For a complete step-by-step guide covering **Ubuntu, Windows, Airtel ZTE F670S (`192.168.1.1`), AdGuard Home, Built-in DNS Proxy, and Android Private DNS**, see [BROWSING_HISTORY_GUIDE.md](BROWSING_HISTORY_GUIDE.md).

In short, the Airtel ZTE F670S (`192.168.1.1`) provides connected device lists, not per-device DNS browsing logs. To capture DNS domain requests (and enforce per-device domain blocks) for phones, TVs, and other Wi-Fi devices:
- Either connect **AdGuard Home** in **Settings → Airtel Router**, **or**
- Enable the built-in DNS proxy in `backend/.env` (`DNS_PROXY_ENABLED=true`, `DNS_PROXY_PORT=53`, `UPSTREAM_DNS=1.1.1.1`), ensure UDP port `53` is free (not held by Windows ICS `SharedAccess`) and permitted on your private LAN firewall, and point your router DHCP DNS or device Wi-Fi DNS to your PC's LAN IP (with Android Private DNS turned off).

> [!NOTE]
> HTTPS traffic keeps full URL paths and page contents encrypted; network-level DNS monitoring observes domain names only.

## Verification Commands

- **Backend:** `cd backend && npm run typecheck && npm run build`
- **Frontend:** `cd frontend && node scripts/verify.mjs`
- **Monitoring Agent:** `cd monitoring-agent && python -m py_compile agent.py`
