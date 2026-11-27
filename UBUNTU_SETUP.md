# Fresh Ubuntu Laptop Setup Guide (Zero to Running)

Use this guide if your Ubuntu laptop does **not** have Git, Node.js, Python, MongoDB, or an IDE installed yet.

---

## 1. Update Ubuntu & Install Basic Tools (`git`, `curl`, `gnupg`)

Open **Terminal** (`Ctrl + Alt + T`) and run:

```bash
sudo apt-get update
sudo apt-get install -y git curl gnupg ca-certificates lsb-release
```

---

## 2. Install Node.js 20 LTS

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v   # should show v20.x.x
npm -v    # should show 10.x.x
```

---

## 3. Install MongoDB 8.0 Community Edition

Works on Ubuntu 24.04 (`noble`) and 22.04 (`jammy`):

```bash
curl -fsSL https://www.mongodb.org/static/pgp/server-8.0.asc | \
  sudo gpg -o /usr/share/keyrings/mongodb-server-8.0.gpg --dearmor

echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-8.0.gpg ] https://repo.mongodb.org/apt/ubuntu $(lsb_release -cs)/mongodb-org/8.0 multiverse" | \
  sudo tee /etc/apt/sources.list.d/mongodb-org-8.0.list

sudo apt-get update
sudo apt-get install -y mongodb-org

# Start MongoDB and enable auto-start on boot
sudo systemctl enable --now mongod
sudo systemctl status mongod --no-pager
```

*(Quick check: run `mongosh --eval "db.runCommand({ ping: 1 })"` — it should return `{ ok: 1 }`.)*

---

## 4. Install Python 3 + `venv` + `pip`

```bash
sudo apt-get install -y python3 python3-venv python3-pip
python3 --version
```

---

## 5. Install an IDE (VS Code — Optional)

```bash
sudo snap install code --classic
```
*(Or download the `.deb` from `https://code.visualstudio.com/`.)*

---

## 6. Copy the `homeiq` Project to Ubuntu

Choose **one** of these methods:

- **Option A — Git (recommended):** Push your Windows `d:\mern\homeiq` repo to GitHub/GitLab ([.gitignore](.gitignore) already excludes `node_modules/`, `.venv/`, `dist/`, and `.env`), then on Ubuntu run:
  ```bash
  cd ~
  git clone <your-repo-url> homeiq
  cd homeiq
  ```
- **Option B — USB / Pendrive:** Copy `d:\mern\homeiq` to `~/homeiq` on Ubuntu, **excluding** `frontend/node_modules`, `backend/node_modules`, `backend/dist`, `frontend/dist`, and `monitoring-agent/.venv` (they must be reinstalled for Linux).

---

## 7. Create `.env` Files on Ubuntu

```bash
cd ~/homeiq
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
cp monitoring-agent/.env.example monitoring-agent/.env
```

Find your Ubuntu laptop's LAN IP (for example `192.168.1.10`):
```bash
hostname -I
```

Edit `backend/.env` (`nano ~/homeiq/backend/.env` or open in VS Code):
```env
PORT=4000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/homenet_iq
CORS_ORIGIN=http://localhost:5173

ROUTER_URL=http://192.168.1.1
ROUTER_USERNAME=admin
ROUTER_PASSWORD=your-airtel-router-password
ROUTER_MODEL=ZTE F670S
SUBNET_CIDR=192.168.1.0/24
POLL_INTERVAL_SECONDS=30

AGENT_API_KEY=homenet-iq-local-agent-key

# Enable built-in DNS Proxy on Ubuntu's LAN IP (keeps systemd-resolved on 127.0.0.53:53 free)
DNS_PROXY_ENABLED=true
DNS_PROXY_HOST=192.168.1.10
DNS_PROXY_PORT=53
UPSTREAM_DNS=1.1.1.1
```

Allow Node.js to bind UDP port `53` without running as `root`, and allow LAN DNS through UFW (if UFW is enabled):
```bash
sudo setcap 'cap_net_bind_service=+ep' "$(readlink -f "$(which node)")"
sudo ufw allow from 192.168.1.0/24 to any port 53 proto udp
```

---

## 8. Install Dependencies & Run the Project

Open **2 terminals** (or 3 if also running the optional Python agent):

### Terminal 1 — Backend (`http://localhost:4000`)
```bash
cd ~/homeiq/backend
npm install
npm run dev
```
You should see:
- `[HomeNet IQ] Connected to MongoDB at mongodb://127.0.0.1:27017/homenet_iq`
- `[HomeNet IQ] Backend listening on http://localhost:4000`
- `[HomeNet IQ DNS Proxy] Listening on UDP 192.168.1.10:53 -> upstream 1.1.1.1`

### Terminal 2 — Frontend (`http://localhost:5173`)
```bash
cd ~/homeiq/frontend
npm install
npm run dev
```
Open **`http://localhost:5173`** in your browser:
- Sign in with the seeded admin account (`admin@homenet.local` / `HomeNet@2026`), **or** click **Create an account** on `/register` (note: the very first registered user is `admin` only when `users` is empty; if `admin@homenet.local` was already seeded, promote your new email with `mongosh` if needed: `mongosh homenet_iq --eval 'db.users.updateOne({email:"you@example.com"},{$set:{role:"admin"}})'`).
- Open **Settings → Airtel Router** (`/settings?tab=router`) to verify `http://192.168.1.1` login and sync.

### Terminal 3 — Monitoring Agent (Optional on Ubuntu)
```bash
cd ~/homeiq/monitoring-agent
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python agent.py
```

---

## 9. See Mobile & LAN Device Browsing History

1. In `http://192.168.1.1/` → **Local Network → LAN → DHCP Server**, set **Primary DNS** to your Ubuntu laptop's LAN IP (e.g. `192.168.1.10`) and leave Secondary DNS empty (or test on one phone first using Static Wi-Fi DNS = `192.168.1.10`).
2. On your Android/iPhone, turn **Private DNS** to **Off**.
3. Open **Devices → `<device>`** (`/devices/:id`) in HomeNet IQ to view **Visited websites & top domains** and manage **Blocked domains for this device**.
