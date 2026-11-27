import type { DeviceType } from '../models/Device.js';

const OUI_VENDORS: Record<string, string> = {
  '00:1A:2B': 'Ayecom Technology',
  '00:50:56': 'VMware',
  '08:00:27': 'Oracle VirtualBox',
  '10:27:F5': 'TP-Link',
  '14:CC:20': 'TP-Link',
  '18:D6:C7': 'TP-Link',
  '1C:3B:F3': 'TP-Link',
  '24:0A:C4': 'Espressif (IoT)',
  '2C:F0:5D': 'Micro-Star (MSI)',
  '30:AE:A4': 'Espressif (IoT)',
  '34:CE:00': 'Xiaomi',
  '38:F9:D3': 'Apple',
  '3C:22:FB': 'Apple',
  '40:B0:34': 'Hewlett Packard',
  '48:E7:DA': 'Espressif (IoT)',
  '50:EC:50': 'Xiaomi',
  '54:27:1E': 'AzureWave / Asus',
  '58:CB:52': 'Google',
  '5C:F9:38': 'Apple',
  '60:A4:4C': 'ASUSTek',
  '64:BC:0C': 'LG Electronics',
  '68:54:5A': 'Amazon',
  '70:85:C2': 'ASRock',
  '74:DA:38': 'Edimax',
  '78:11:DC': 'Xiaomi',
  '7C:2E:BD': 'Google',
  '80:7D:3A': 'Espressif (IoT)',
  '84:D8:1B': 'TP-Link',
  '88:66:5A': 'Apple',
  '8C:85:90': 'Apple',
  '90:9F:33': 'EFM Networks',
  '94:65:2D': 'OnePlus',
  '98:FA:9B': 'LCFC (Lenovo)',
  'A0:20:A6': 'Espressif (IoT)',
  'A4:50:46': 'Xiaomi',
  'A4:83:E7': 'Apple',
  'AC:BC:32': 'Apple',
  'B0:BE:76': 'TP-Link',
  'B4:2E:99': 'Giga-Byte',
  'B8:27:EB': 'Raspberry Pi',
  'BC:DD:C2': 'Espressif (IoT)',
  'C0:25:E9': 'TP-Link',
  'C8:3A:35': 'Tenda',
  'CC:50:E3': 'Espressif (IoT)',
  'D4:6A:6A': 'Hon Hai (Foxconn)',
  'D8:3A:DD': 'Raspberry Pi',
  'DC:A6:32': 'Raspberry Pi',
  'E0:D5:5E': 'Giga-Byte',
  'E4:5F:01': 'Raspberry Pi',
  'E8:48:B8': 'TP-Link',
  'EC:FA:BC': 'Espressif (IoT)',
  'F0:18:98': 'Apple',
  'F4:F5:D8': 'Google',
  'F8:E4:3B': 'ASIX Electronics',
  'FC:EC:DA': 'Ubiquiti',
};

export function normalizeMac(raw: string): string {
  const cleaned = raw.trim().replace(/-/g, ':').toUpperCase();
  const parts = cleaned.split(':').map((p) => p.padStart(2, '0'));
  return parts.length === 6 ? parts.join(':') : cleaned;
}

export function lookupVendor(mac: string): string {
  const normalized = normalizeMac(mac);
  const prefix = normalized.slice(0, 8);
  if (OUI_VENDORS[prefix]) return OUI_VENDORS[prefix];

  // Check locally administered bit (2nd hex char is 2, 6, A, E -> randomized private MAC)
  const secondChar = normalized[1];
  if (secondChar && ['2', '6', 'A', 'E'].includes(secondChar)) {
    return 'Private / Randomized MAC';
  }
  return 'Unknown Vendor';
}

export function inferDeviceType(hostname: string, vendor: string, ip: string): DeviceType {
  const text = `${hostname} ${vendor}`.toLowerCase();
  if (ip.endsWith('.1') || text.includes('zte') || text.includes('router') || text.includes('gateway')) return 'router';
  if (text.includes('iphone') || text.includes('oneplus') || text.includes('pixel') || text.includes('galaxy') || text.includes('redmi') || text.includes('poco') || text.includes('realme') || text.includes('vivo') || text.includes('oppo') || text.includes('phone') || text.includes('android')) return 'phone';
  if (text.includes('ipad') || text.includes('tablet') || text.includes('tab-')) return 'tablet';
  if (text.includes('macbook') || text.includes('thinkpad') || text.includes('laptop') || text.includes('latitude') || text.includes('pavilion') || text.includes('inspiron') || text.includes('vivobook')) return 'laptop';
  if (text.includes('desktop') || text.includes('workstation') || text.includes('pc') || text.includes('imac')) return 'desktop';
  if (text.includes('bravia') || text.includes('webos') || text.includes('lgwebos') || text.includes('firetv') || text.includes('chromecast') || text.includes('appletv') || text.includes('tv')) return 'tv';
  if (text.includes('espressif') || text.includes('raspberry') || text.includes('tuya') || text.includes('smart') || text.includes('echo') || text.includes('alexa') || text.includes('cam') || text.includes('plug') || text.includes('bulb') || text.includes('iot')) return 'iot';
  return 'other';
}
