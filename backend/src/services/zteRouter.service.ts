import type { ConnectionType, WifiBand } from '../models/Device.js';
import { normalizeMac } from '../utils/oui.js';

export interface RouterDeviceRecord {
  mac: string;
  ip: string;
  hostname: string;
  ssid: string;
  band: WifiBand;
  connectionType: ConnectionType;
  signalDbm: number | null;
  rxBytes: number;
  txBytes: number;
}

export interface RouterSyncResult {
  reachable: boolean;
  authenticated: boolean;
  model: string;
  wanIp: string;
  uptime: string;
  firmwareVersion: string;
  devices: RouterDeviceRecord[];
  error?: string;
}

interface CookieJar {
  cookies: Map<string, string>;
}

function updateCookies(jar: CookieJar, headers: Headers): void {
  const getSetCookie = (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
  const rawList = typeof getSetCookie === 'function' ? getSetCookie.call(headers) : [];
  if (rawList.length === 0) {
    const single = headers.get('set-cookie');
    if (single) rawList.push(single);
  }
  for (const raw of rawList) {
    const firstPart = raw.split(';')[0];
    const idx = firstPart.indexOf('=');
    if (idx > 0) {
      jar.cookies.set(firstPart.slice(0, idx).trim(), firstPart.slice(idx + 1).trim());
    }
  }
}

function cookieHeader(jar: CookieJar): string {
  return [...jar.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 6000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function extractTransferMeaningMap(html: string): Map<string, string> {
  const map = new Map<string, string>();
  const regex = /Transfer_meaning\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]*)['"]\s*\)/g;
  for (const match of html.matchAll(regex)) {
    map.set(match[1], match[2]);
  }
  return map;
}

function parseZteDevicesFromHtml(html: string, bandHint: WifiBand, connectionHint: ConnectionType, ssidHint: string): RouterDeviceRecord[] {
  const devices: RouterDeviceRecord[] = [];
  const kv = extractTransferMeaningMap(html);

  // ZTE .gch tables commonly populate indexed fields like HostName0 / IPAddress0 / MACAddress0 or HostName_0
  for (let i = 0; i < 64; i++) {
    const mac =
      kv.get(`MACAddress${i}`) ||
      kv.get(`MacAddress${i}`) ||
      kv.get(`MACAddr${i}`) ||
      kv.get(`StaMac${i}`) ||
      kv.get(`MACAddress_${i}`);
    const ip =
      kv.get(`IPAddress${i}`) ||
      kv.get(`IpAddress${i}`) ||
      kv.get(`IPAddr${i}`) ||
      kv.get(`IPAddress_${i}`) ||
      '';
    if (!mac || !/([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}/.test(mac)) continue;

    const hostname =
      kv.get(`HostName${i}`) ||
      kv.get(`HostName_${i}`) ||
      kv.get(`DeviceName${i}`) ||
      kv.get(`StaName${i}`) ||
      '';
    const rssiRaw = kv.get(`RSSI${i}`) || kv.get(`Rssi${i}`) || '';
    const rssi = rssiRaw && !Number.isNaN(Number(rssiRaw)) ? Number(rssiRaw) : null;
    const ssid = kv.get(`SSIDName${i}`) || kv.get(`Essid${i}`) || ssidHint;

    devices.push({
      mac: normalizeMac(mac),
      ip: ip.trim(),
      hostname: hostname.trim(),
      ssid,
      band: bandHint,
      connectionType: connectionHint,
      signalDbm: rssi,
      rxBytes: Number(kv.get(`RxBytes${i}`) || 0) || 0,
      txBytes: Number(kv.get(`TxBytes${i}`) || 0) || 0,
    });
  }

  // Fallback: scan HTML table rows containing IP + MAC pairs
  if (devices.length === 0) {
    const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    for (const row of html.matchAll(rowRegex)) {
      const cells = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) =>
        c[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim()
      );
      if (cells.length < 2) continue;
      const macCell = cells.find((c) => /^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/.test(c));
      if (!macCell) continue;
      const ipCell = cells.find((c) => /^\d{1,3}(\.\d{1,3}){3}$/.test(c)) || '';
      const nameCell = cells.find((c) => c !== macCell && c !== ipCell && c.length > 0 && !/^\d+$/.test(c)) || '';
      devices.push({
        mac: normalizeMac(macCell),
        ip: ipCell,
        hostname: nameCell,
        ssid: ssidHint,
        band: bandHint,
        connectionType: connectionHint,
        signalDbm: null,
        rxBytes: 0,
        txBytes: 0,
      });
    }
  }

  return devices;
}

export async function syncZteF670S(options: {
  routerUrl: string;
  username: string;
  password: string;
}): Promise<RouterSyncResult> {
  const baseUrl = options.routerUrl.replace(/\/+$/, '');
  const jar: CookieJar = { cookies: new Map() };

  try {
    const loginPageRes = await fetchWithTimeout(`${baseUrl}/`, { method: 'GET' });
    updateCookies(jar, loginPageRes.headers);
    const loginHtml = await loginPageRes.text();

    const modelMatch = loginHtml.match(/<title>\s*([^<]+?)\s*<\/title>/i);
    const model = modelMatch?.[1]?.trim() || 'ZTE F670S';

    if (!options.password) {
      return {
        reachable: true,
        authenticated: false,
        model,
        wanIp: '',
        uptime: '',
        firmwareVersion: '',
        devices: [],
        error: 'Router password not configured yet. Add it in Settings or backend .env.',
      };
    }

    // Check if router is in 60-second wrong-password cooldown
    if (/SetDisabled\(\)/i.test(loginHtml) && /var\s+SetTFlag\s*=\s*1/i.test(loginHtml)) {
      return {
        reachable: true,
        authenticated: false,
        model,
        wanIp: '',
        uptime: '',
        firmwareVersion: '',
        devices: [],
        error: 'Router login is temporarily locked for 60 seconds due to previous failed attempts.',
      };
    }

    const tokenMatch =
      loginHtml.match(/getObj\(["']Frm_Logintoken["']\)\.value\s*=\s*["']([^"']+)["']/i) ||
      loginHtml.match(/name=["']Frm_Logintoken["'][^>]*value=["']([^"']+)["']/i);
    const loginToken = tokenMatch?.[1] || '1';

    const formBody = new URLSearchParams({
      frashnum: '',
      action: 'login',
      Frm_Logintoken: loginToken,
      username: options.username,
      Password: options.password,
    });

    const loginPostRes = await fetchWithTimeout(`${baseUrl}/`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookieHeader(jar),
        Referer: `${baseUrl}/`,
      },
      body: formBody.toString(),
    });
    updateCookies(jar, loginPostRes.headers);
    const postText = await loginPostRes.text();

    const stillOnLogin =
      /name=["']fLogin["']/i.test(postText) ||
      /SetDisabled\(\)/i.test(postText) && /wrong username or password/i.test(postText);

    if (loginPostRes.status >= 400 || stillOnLogin) {
      return {
        reachable: true,
        authenticated: false,
        model,
        wanIp: '',
        uptime: '',
        firmwareVersion: '',
        devices: [],
        error: 'Router rejected the username or password. Check credentials in Settings.',
      };
    }

    // Query common ZTE F670S .gch pages for DHCP leases, WLAN clients, and device status
    const pages: Array<{ path: string; band: WifiBand; conn: ConnectionType; ssid: string }> = [
      { path: '/getpage.gch?pid=1002&nextpage=net_dhcp_dynamic_t.gch', band: 'Unknown', conn: 'unknown', ssid: 'Airtel Fiber LAN' },
      { path: '/getpage.gch?pid=1002&nextpage=wlan_client_stat_t.gch', band: '2.4GHz', conn: 'wifi', ssid: 'Airtel_WiFi_2.4G' },
      { path: '/getpage.gch?pid=1002&nextpage=wlan_5g_client_stat_t.gch', band: '5GHz', conn: 'wifi', ssid: 'Airtel_WiFi_5G' },
      { path: '/getpage.gch?pid=1002&nextpage=status_lan_info_t.gch', band: 'Ethernet', conn: 'ethernet', ssid: 'Ethernet LAN' },
      { path: '/getpage.gch?pid=1002&nextpage=status_dev_info_t.gch', band: 'Unknown', conn: 'unknown', ssid: 'Airtel Fiber' },
    ];

    const mergedByMac = new Map<string, RouterDeviceRecord>();
    let wanIp = '';
    let uptime = '';
    let firmwareVersion = '';

    for (const page of pages) {
      try {
        const res = await fetchWithTimeout(`${baseUrl}${page.path}`, {
          method: 'GET',
          headers: { Cookie: cookieHeader(jar) },
        });
        updateCookies(jar, res.headers);
        if (!res.ok) continue;
        const html = await res.text();
        const kv = extractTransferMeaningMap(html);

        if (!wanIp) wanIp = kv.get('ExternalIPAddress') || kv.get('IPAddress') || '';
        if (!uptime) uptime = kv.get('UpTime') || kv.get('SysUpTime') || '';
        if (!firmwareVersion) firmwareVersion = kv.get('SoftwareVer') || kv.get('SoftwareVersion') || '';

        for (const dev of parseZteDevicesFromHtml(html, page.band, page.conn, page.ssid)) {
          const existing = mergedByMac.get(dev.mac);
          if (!existing) {
            mergedByMac.set(dev.mac, dev);
          } else {
            mergedByMac.set(dev.mac, {
              ...existing,
              ip: dev.ip || existing.ip,
              hostname: dev.hostname || existing.hostname,
              band: dev.band !== 'Unknown' ? dev.band : existing.band,
              connectionType: dev.connectionType !== 'unknown' ? dev.connectionType : existing.connectionType,
              ssid: dev.band !== 'Unknown' ? dev.ssid : existing.ssid,
              signalDbm: dev.signalDbm ?? existing.signalDbm,
              rxBytes: dev.rxBytes || existing.rxBytes,
              txBytes: dev.txBytes || existing.txBytes,
            });
          }
        }
      } catch {
        // Skip optional .gch pages that do not exist on this firmware revision
      }
    }

    // Attempt clean logout so the router web slot is freed
    try {
      await fetchWithTimeout(`${baseUrl}/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: cookieHeader(jar),
        },
        body: new URLSearchParams({ logout: '1' }).toString(),
      }, 2500);
    } catch {
      // Ignore logout failure
    }

    return {
      reachable: true,
      authenticated: true,
      model,
      wanIp,
      uptime,
      firmwareVersion,
      devices: [...mergedByMac.values()],
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to reach router';
    return {
      reachable: false,
      authenticated: false,
      model: 'ZTE F670S',
      wanIp: '',
      uptime: '',
      firmwareVersion: '',
      devices: [],
      error: message,
    };
  }
}
