import { exec } from 'node:child_process';
import dns from 'node:dns/promises';
import { promisify } from 'node:util';
import { normalizeMac } from '../utils/oui.js';

const execAsync = promisify(exec);

export interface ArpDeviceRecord {
  ip: string;
  mac: string;
  hostname: string;
  interfaceType: 'dynamic' | 'static';
}

function getSubnetPrefix(cidr: string): string {
  const base = cidr.split('/')[0] || '192.168.1.0';
  const parts = base.split('.');
  return parts.length >= 3 ? `${parts[0]}.${parts[1]}.${parts[2]}` : '192.168.1';
}

export async function runPingSweep(subnetCidr = '192.168.1.0/24'): Promise<void> {
  const prefix = getSubnetPrefix(subnetCidr);
  const isWin = process.platform === 'win32';
  const batchSize = 32;

  for (let start = 1; start <= 254; start += batchSize) {
    const tasks: Promise<unknown>[] = [];
    for (let i = start; i < start + batchSize && i <= 254; i++) {
      const ip = `${prefix}.${i}`;
      const cmd = isWin ? `ping -n 1 -w 220 ${ip}` : `ping -c 1 -W 1 ${ip}`;
      tasks.push(execAsync(cmd, { timeout: 1200 }).catch(() => undefined));
    }
    await Promise.all(tasks);
  }
}

export async function readArpTable(subnetCidr = '192.168.1.0/24'): Promise<ArpDeviceRecord[]> {
  const prefix = getSubnetPrefix(subnetCidr);
  const commands = process.platform === 'win32' ? ['arp -a'] : ['ip neigh show', 'arp -a'];
  const lines: string[] = [];

  for (const cmd of commands) {
    try {
      const { stdout } = await execAsync(cmd, { timeout: 4000 });
      lines.push(...stdout.split(/\r?\n/));
    } catch {
      // Command may not be installed (e.g. arp on minimal Ubuntu); continue with others
    }
  }

  const records: ArpDeviceRecord[] = [];
  const seenMacs = new Set<string>();

  for (const line of lines) {
    // Windows arp -a: 192.168.1.1          aa-bb-cc-dd-ee-ff     dynamic
    // Unix arp -a:    ? (192.168.1.1) at aa:bb:cc:dd:ee:ff [ether] on wlp2s0
    // Linux ip neigh: 192.168.1.1 dev wlp2s0 lladdr aa:bb:cc:dd:ee:ff REACHABLE
    if (/\bFAILED\b/i.test(line)) continue;
    const match = line.match(/(\d{1,3}(?:\.\d{1,3}){3})[^\da-fA-F]+.*?\b((?:[0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2})\b\s*(\w*)/);
    if (!match) continue;

    const ip = match[1];
    const mac = normalizeMac(match[2]);
    const rawType = (match[3] || '').toLowerCase();

    if (!ip.startsWith(`${prefix}.`)) continue;
    if (ip.endsWith('.255') || mac === 'FF:FF:FF:FF:FF:FF' || mac.startsWith('01:00:5E')) continue;
    if (seenMacs.has(mac)) continue;
    seenMacs.add(mac);

    let hostname = '';
    try {
      const names = await Promise.race([
        dns.reverse(ip),
        new Promise<string[]>((resolve) => setTimeout(() => resolve([]), 300)),
      ]);
      hostname = names[0] || '';
    } catch {
      hostname = '';
    }

    records.push({
      ip,
      mac,
      hostname,
      interfaceType: rawType === 'static' || rawType === 'permanent' ? 'static' : 'dynamic',
    });
  }

  return records;
}

export async function discoverLanDevices(subnetCidr = '192.168.1.0/24', withSweep = false): Promise<ArpDeviceRecord[]> {
  if (withSweep) {
    await runPingSweep(subnetCidr);
  }
  return readArpTable(subnetCidr);
}
