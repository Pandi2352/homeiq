"""HomeNet IQ Cross-Platform Monitoring Agent (Ubuntu/Linux & Windows).

Discovers devices on the Airtel Fiber LAN (192.168.1.0/24) using ARP / ip neigh
and ping, and collects local Windows DNS cache resolutions when running on Windows.
"""

from __future__ import annotations

import concurrent.futures
import os
import platform
import re
import socket
import subprocess
import time
from datetime import datetime, timezone
from typing import Any

import requests
from dotenv import load_dotenv

load_dotenv()

API_BASE_URL = os.getenv("API_BASE_URL", "http://localhost:4000/api").rstrip("/")
AGENT_API_KEY = os.getenv("AGENT_API_KEY", "homenet-iq-local-agent-key")
SUBNET_PREFIX = os.getenv("SUBNET_PREFIX", "192.168.1")
SCAN_INTERVAL = max(10, int(os.getenv("SCAN_INTERVAL_SECONDS", "30")))
DNS_INTERVAL = max(5, int(os.getenv("DNS_INTERVAL_SECONDS", "15")))
ENABLE_PING_SWEEP = os.getenv("ENABLE_PING_SWEEP", "true").lower() == "true"

IS_WINDOWS = platform.system().lower() == "windows"

HEADERS = {
    "Content-Type": "application/json",
    "x-agent-key": AGENT_API_KEY,
}

NEIGHBOR_LINE_RE = re.compile(
    r"(\d{1,3}(?:\.\d{1,3}){3})[^\da-fA-F]+.*?\b((?:[0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2})\b"
)
DNS_RECORD_NAME_RE = re.compile(r"Record Name\s*\.+\s*:\s*(.+)")
DNS_RECORD_TYPE_RE = re.compile(r"Record Type\s*\.+\s*:\s*(\d+)")
DNS_TTL_RE = re.compile(r"Time To Live\s*\.+\s*:\s*(\d+)")

RECORD_TYPE_MAP = {
    "1": "A",
    "5": "CNAME",
    "28": "AAAA",
    "12": "PTR",
    "16": "TXT",
    "33": "SRV",
    "65": "HTTPS",
}

seen_dns_keys: dict[str, float] = {}


def get_local_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.168.1.1", 80))
            return s.getsockname()[0]
    except OSError:
        return ""


def ping_host(ip: str) -> tuple[str, float | None]:
    start = time.perf_counter()
    cmd = ["ping", "-n", "1", "-w", "200", ip] if IS_WINDOWS else ["ping", "-c", "1", "-W", "1", ip]
    res = subprocess.run(cmd, capture_output=True, text=True, check=False)
    elapsed_ms = round((time.perf_counter() - start) * 1000, 1)
    if res.returncode == 0:
        return ip, elapsed_ms
    return ip, None


def sweep_subnet(prefix: str) -> dict[str, float]:
    latencies: dict[str, float] = {}
    ips = [f"{prefix}.{i}" for i in range(1, 255)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=32) as pool:
        for ip, latency in pool.map(ping_host, ips):
            if latency is not None:
                latencies[ip] = latency
    return latencies


def resolve_hostname(ip: str) -> str:
    try:
        host, _, _ = socket.gethostbyaddr(ip)
        return host
    except OSError:
        return ""


def read_neighbor_lines() -> list[str]:
    commands = [["arp", "-a"]] if IS_WINDOWS else [["ip", "neigh", "show"], ["arp", "-a"]]
    lines: list[str] = []
    for cmd in commands:
        try:
            res = subprocess.run(cmd, capture_output=True, text=True, check=False)
            lines.extend(res.stdout.splitlines())
        except OSError:
            continue
    return lines


def scan_arp_devices(prefix: str) -> list[dict[str, Any]]:
    latencies = sweep_subnet(prefix) if ENABLE_PING_SWEEP else {}
    devices: list[dict[str, Any]] = []
    seen_macs: set[str] = set()

    for line in read_neighbor_lines():
        if "FAILED" in line.upper():
            continue
        match = NEIGHBOR_LINE_RE.search(line)
        if not match:
            continue
        ip, raw_mac = match.groups()
        mac = raw_mac.replace("-", ":").upper()
        if not ip.startswith(f"{prefix}."):
            continue
        if ip.endswith(".255") or mac == "FF:FF:FF:FF:FF:FF" or mac.startswith("01:00:5E"):
            continue
        if mac in seen_macs:
            continue
        seen_macs.add(mac)
        devices.append(
            {
                "ip": ip,
                "mac": mac,
                "hostname": resolve_hostname(ip),
                "latencyMs": latencies.get(ip),
            }
        )
    return devices


def collect_windows_dns_cache(local_ip: str, local_mac: str = "") -> list[dict[str, Any]]:
    if not IS_WINDOWS:
        return []
    res = subprocess.run(
        ["ipconfig", "/displaydns"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="ignore",
        check=False,
    )
    events: list[dict[str, Any]] = []
    now = time.time()
    for key in [k for k, ts in seen_dns_keys.items() if now - ts > 180]:
        del seen_dns_keys[key]

    current_name = ""
    current_type = "A"
    for line in res.stdout.splitlines():
        name_match = DNS_RECORD_NAME_RE.search(line)
        if name_match:
            current_name = name_match.group(1).strip().rstrip(".").lower()
            continue
        type_match = DNS_RECORD_TYPE_RE.search(line)
        if type_match:
            current_type = RECORD_TYPE_MAP.get(type_match.group(1), "A")
            continue
        ttl_match = DNS_TTL_RE.search(line)
        if ttl_match and current_name:
            if current_name.endswith(".local") or current_name.endswith(".arpa") or current_name == "localhost":
                current_name = ""
                continue
            dedupe_key = f"{current_name}:{current_type}"
            if dedupe_key not in seen_dns_keys:
                seen_dns_keys[dedupe_key] = now
                events.append(
                    {
                        "domain": current_name,
                        "queryType": current_type,
                        "deviceIp": local_ip,
                        "deviceMac": local_mac,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    }
                )
            current_name = ""
    return events[:100]


def post_json(path: str, payload: dict[str, Any]) -> None:
    try:
        resp = requests.post(f"{API_BASE_URL}{path}", json=payload, headers=HEADERS, timeout=8)
        resp.raise_for_status()
    except requests.RequestException as exc:
        print(f"[Agent] Failed POST {path}: {exc}")


def main() -> None:
    os_name = "Windows" if IS_WINDOWS else platform.system()
    print(f"[HomeNet IQ Agent] Starting on {os_name} -> {API_BASE_URL} (subnet {SUBNET_PREFIX}.0/24)")
    local_ip = get_local_ip()
    local_mac = ""
    last_scan = 0.0
    last_dns = 0.0

    while True:
        now = time.time()
        if now - last_scan >= SCAN_INTERVAL:
            devices = scan_arp_devices(SUBNET_PREFIX)
            for dev in devices:
                if dev.get("ip") == local_ip:
                    local_mac = dev.get("mac", "")
                    break
            print(f"[HomeNet IQ Agent] Discovered {len(devices)} LAN devices")
            post_json(
                "/agent/heartbeat",
                {"agentHost": socket.gethostname(), "devices": devices},
            )
            last_scan = now

        if IS_WINDOWS and now - last_dns >= DNS_INTERVAL:
            dns_events = collect_windows_dns_cache(local_ip, local_mac)
            if dns_events:
                print(f"[HomeNet IQ Agent] Forwarding {len(dns_events)} DNS queries")
                post_json("/agent/dns", {"events": dns_events})
            last_dns = now

        time.sleep(2)


if __name__ == "__main__":
    main()
