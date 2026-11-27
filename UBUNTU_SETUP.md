# Moving & Running HomeNet IQ on an Ubuntu Laptop

Follow these steps to move HomeNet IQ from Windows to your Ubuntu laptop and run everything cleanly on your Airtel Fiber (`192.168.1.0/24`) network.

---

## 1. Copy the Project (Skip Generated Folders)

Because [.gitignore](.gitignore) excludes `node_modules/`, `dist/`, `.venv/`, and `.env`, either:
- **Via Git (recommended):** Commit and push from Windows, then `git clone` on Ubuntu.
- **Via USB / SCP:** Copy the `homeiq/` folder **excluding** `frontend/node_modules`, `backend/node_modules`, `backend/dist`, `frontend/dist`, and `monitoring-agent/.venv`.

*(If you want to keep your existing MongoDB users and device names from Windows, run `mongodump --db homenet_iq` on Windows and `mongorestore --db homenet_iq dump/homenet_iq` on Ubuntu.)*

---

## 2. Install Prerequisites on Ubuntu

```bash
# Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs python3 python3-venv python3-pip

# MongoDB 8 (or check if already installed)
# Follow official MongoDB Ubuntu apt repo instructions, then:
sudo systemctl enable --now mongod
```

---

## 3. Configure Environment Files on Ubuntu

```bash
cd ~/homeiq

cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
cp monitoring-agent/.env.example monitoring-agent/.env
```

Find your Ubuntu laptop's LAN IP on the Airtel Wi-Fi/Ethernet (for example `192.168.1.10`):
```bash
hostname -I
```

Edit `backend/.env`:
```env
PORT=4000
MONGODB_URI=mongodb://127.0.0.1:27017/homenet_iq
CORS_ORIGIN=http://localhost:5173

ROUTER_URL=http://192.168.1.1
ROUTER_USERNAME=admin
ROUTER_PASSWORD=your-router-password
ROUTER_MODEL=ZTE F670S
SUBNET_CIDR=192.168.1.0/24

# Built-in DNS Proxy (bind to Ubuntu's LAN IP so it does not clash with systemd-resolved on 127.0.0.53:53)
DNS_PROXY_ENABLED=true
DNS_PROXY_HOST=192.168.1.10
DNS_PROXY_PORT=53
UPSTREAM_DNS=1.1.1.1
```

Allow Node.js to bind port `53` without running as `root`:
```bash
sudo setcap 'cap_net_bind_service=+ep' "$(readlink -f "$(which node)")"
```

If Ubuntu UFW firewall is active, allow LAN DNS queries on port `53`:
```bash
sudo ufw allow from 192.168.1.0/24 to any port 53 proto udp
```

---

## 4. Install & Run

### Backend
```bash
cd ~/homeiq/backend
npm install
npm run dev
```
Check the startup output for:
- `[HomeNet IQ] Connected to MongoDB`
- `[HomeNet IQ DNS Proxy] Listening on UDP 192.168.1.10:53 -> upstream 1.1.1.1`

### Frontend
```bash
cd ~/homeiq/frontend
npm install
npm run dev
```
Open `http://localhost:5173` (sign in with `admin@homenet.local` / `HomeNet@2026`, or register your account).

### Monitoring Agent (Optional on Ubuntu)
`backend/` already discovers devices via `ip neigh show`, `ping`, and the Airtel ZTE F670S (`192.168.1.1`). If you also want the Python agent running:
```bash
cd ~/homeiq/monitoring-agent
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python agent.py
```

---

## 5. Capture Mobile Browsing & Enforce Per-Device Blocked Domains

1. In `http://192.168.1.1/` (**Local Network → LAN → DHCP Server**), set **Primary DNS** to your Ubuntu laptop's LAN IP (`192.168.1.10`) and leave Secondary DNS blank (or test on one phone by setting static Wi-Fi DNS = `192.168.1.10`).
2. On your Android/iPhone, turn **Private DNS** to **Off**.
3. Open **Devices → `<device>`** (`/devices/:id`) in HomeNet IQ to view **Visited websites & top domains** and add **Blocked domains for this device**.
