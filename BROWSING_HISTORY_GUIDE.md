# How to Capture Browsing History for Each Connected Device

This guide explains how **HomeNet IQ** collects per-device website/domain history across your **Airtel Fiber (`192.168.1.1` — ZTE F670S)** network, including phones, smart TVs, and laptops on **Ubuntu** or **Windows**.

---

## 1. Important Technical Boundaries

1. **Domains only, not full HTTPS URLs:** Modern websites use HTTPS encryption. Network monitoring sees the **domain name** a device looks up (for example `youtube.com`, `instagram.com`, `github.com`), **not** full URL paths (`/watch?v=...`), search queries, or page contents.
2. **Airtel ZTE F670S (`http://192.168.1.1/`) limitation:** The stock Airtel ZTE F670S router exposes connected devices (IP, MAC, Wi-Fi/LAN), not a per-device website log.
3. **Why a DNS server or gateway is required:** To know *which* device visited *which* domain, devices on your Wi-Fi must send their DNS queries through a DNS resolver that logs the **client IP + queried domain** (such as **HomeNet IQ's Built-in DNS Proxy** or **AdGuard Home**).

---

## 2. Choose Your Setup Method

| Method | Devices Covered | Best For | Extra Software |
| --- | --- | --- | --- |
| **A. Built-in HomeNet IQ DNS Proxy** | All Wi-Fi & LAN devices | Simple all-in-one setup + per-device domain blocking | None (built into `backend/`) |
| **B. AdGuard Home + HomeNet IQ** | All Wi-Fi & LAN devices | Network-wide adblocking + full DNS logs | AdGuard Home |
| **C. Windows Monitoring Agent** | Local Windows PC only | Quick testing with zero router/DNS changes | Python (`monitoring-agent/`) |

---

## 3. Method A: HomeNet IQ Built-in DNS Proxy (Ubuntu or Windows)

HomeNet IQ includes a UDP DNS forwarder in `backend/src/services/dnsProxy.service.ts` that logs every `(clientIp, domain, status)` straight to MongoDB and enforces per-device **Blocked Domains** (`NXDOMAIN`).

### Step 1: Reserve / Note Your Host PC's LAN IP
Give the Ubuntu laptop (or Windows PC) running `backend/` a static or DHCP-reserved LAN IP on your Airtel router (for example `192.168.1.10` on Ubuntu, or `192.168.1.6` on Windows) so its IP does not change after rebooting.

### Step 2: Free UDP Port `53` on the Host Machine

#### On Ubuntu Laptop
Ubuntu runs `systemd-resolved` on `127.0.0.53:53` by default. Check what is using port `53`:
```bash
sudo ss -tulpn | grep :53
```
If `systemd-resolved` holds `0.0.0.0:53` or conflicts, either disable the stub listener (`/etc/systemd/resolved.conf` → `DNSStubListener=no` and set `DNS=1.1.1.1`, then `sudo systemctl restart systemd-resolved`) or allow Node to bind privileged port `53`:
```bash
sudo setcap 'cap_net_bind_service=+ep' "$(which node)"
```

#### On Windows PC
Check if anything already holds UDP port `53`:
```powershell
Get-NetUDPEndpoint -LocalPort 53 | Format-Table LocalAddress,LocalPort,OwningProcess
```
- If **Internet Connection Sharing (`SharedAccess`)** owns port `53`, stop/disable it if you do not use Windows Mobile Hotspot.
- Allow incoming **UDP port `53`** on your **Private** network in Windows Defender Firewall so phones on `192.168.1.x` can reach your PC.

### Step 3: Enable the DNS Proxy in `backend/.env`
Edit `backend/.env`:
```env
DNS_PROXY_ENABLED=true
DNS_PROXY_PORT=53
UPSTREAM_DNS=1.1.1.1
```
Restart the backend:
```bash
cd backend
npm run dev
```
You should see:
`[HomeNet IQ DNS Proxy] Listening on UDP 0.0.0.0:53 -> upstream 1.1.1.1`

### Step 4: Point Devices (or Router DHCP) to Your DNS Server

#### Option 1 — Whole Home via Airtel ZTE F670S (`http://192.168.1.1/`)
1. Open `http://192.168.1.1/` and sign in.
2. Go to **Local Network → LAN → DHCP Server**.
3. Set **Primary DNS Server** (DNS Server 1) to your host's LAN IP (e.g. `192.168.1.10`).
4. Leave Secondary DNS blank (or set to the same IP; if Secondary DNS is `8.8.8.8` / `192.168.1.1`, phones may bypass your PC).
5. Save, then reconnect Wi-Fi on your phone/laptop so it receives the new DHCP DNS.

#### Option 2 — Single Test Phone Only (No Router Change)
On your Android/iPhone Wi-Fi settings for your Airtel SSID:
1. Change **IP settings** from **DHCP** to **Static**.
2. Keep the phone's IP (e.g. `192.168.1.8`), Gateway (`192.168.1.1`), and Subnet (`255.255.255.0`).
3. Set **DNS 1** to your HomeNet IQ host IP (e.g. `192.168.1.10` or `192.168.1.6`) and clear **DNS 2**.

---

## 4. Method B: Using AdGuard Home (Recommended for Ubuntu)

If you prefer a dedicated DNS server with built-in ad/tracker filtering:
1. Install and run **AdGuard Home** on your Ubuntu laptop (set its DNS server to port `53` and web UI to e.g. port `3000` or `3080`).
2. Point your Airtel router DHCP DNS (or test phone static DNS) to your Ubuntu laptop's LAN IP.
3. In **HomeNet IQ**, open **Settings → Airtel Router** (`/settings?tab=router`).
4. Fill in **AdGuard Home URL (optional)** (for example `http://192.168.1.10:3000`) and click **Save router settings**.
5. HomeNet IQ will automatically import AdGuard Home's per-client query logs into `/dns-history` and `/devices/:id`.

---

## 5. Method C: Ubuntu Wi-Fi Hotspot / Gateway Mode (Alternative)

If you share your Ubuntu laptop's Ethernet/Internet as a **Wi-Fi Hotspot** and connect your mobile phones to the Ubuntu hotspot:
- All DNS and network traffic from those phones passes directly through the Ubuntu laptop.
- Combined with HomeNet IQ's DNS Proxy or AdGuard Home on the hotspot interface, every connected device's domains are captured automatically without touching `192.168.1.1`.

---

## 6. Critical Phone & Browser Setting: Disable Private DNS / DoH

Even when DHCP or Static DNS points to your PC/Ubuntu laptop, a device will **not** appear in DNS History if encrypted DNS bypasses port `53`:

- **Android (Motorola, Pixel, Samsung, OnePlus, Xiaomi):**
  Go to **Settings → Network & internet → Private DNS** and set it to **Off** (if set to *Automatic* or *dns.google*, queries go over port `853` DoT directly to Google/Cloudflare and bypass HomeNet IQ).
- **iPhone / iPad:**
  Turn off **iCloud Private Relay** (if testing) and any custom DNS profile.
- **Chrome / Edge / Firefox:**
  In browser Privacy & Security settings, disable **Use secure DNS (DNS-over-HTTPS)** while testing so the browser uses your LAN DNS instead of HTTPS `443`.

---

## 7. Viewing & Blocking Websites per Device in HomeNet IQ

Once DNS queries are flowing:
1. Open **Devices** (`/devices`), locate a device (e.g. `motorola-edge-40` at `192.168.1.8`), and click either:
   - **Device name** → opens `/devices/:id` showing:
     - **Blocked domains for this device**: add custom domains (e.g. `youtube.com`, `instagram.com`) or click quick presets to block them (`NXDOMAIN`) when using HomeNet IQ's DNS Proxy.
     - **Visited websites & top domains**: aggregated domain hit counts, categories, and last-seen times for that device.
     - **Recent DNS requests**: live chronological DNS log for that device.
   - **Row menu (`⋯`) → Browsing / DNS** → opens `/dns-history?deviceIp=192.168.1.8` pre-filtered to that specific device.

---

## 8. Quick Troubleshooting Checklist

1. **Zero records in `DNS History`?**
   - Check backend logs for `[HomeNet IQ DNS Proxy] Listening on UDP 0.0.0.0:53`. If you see `EADDRINUSE`, another service (`systemd-resolved` on Ubuntu or `SharedAccess` on Windows) owns port `53`.
   - Confirm firewall allows incoming UDP `53` on LAN.
   - Verify the phone's Wi-Fi details show **DNS = `<your-host-ip>`** and Android **Private DNS = Off**.
2. **Test from a terminal on another device:**
   ```bash
   nslookup example.com <your-host-ip>
   ```
   If it resolves, `example.com` will appear immediately in **DNS History** (`/dns-history`).
