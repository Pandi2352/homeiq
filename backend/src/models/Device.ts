import mongoose, { Schema, type Document } from 'mongoose';

export type DeviceType = 'phone' | 'laptop' | 'desktop' | 'tablet' | 'tv' | 'iot' | 'router' | 'other';
export type ConnectionType = 'wifi' | 'ethernet' | 'unknown';
export type WifiBand = '2.4GHz' | '5GHz' | 'Ethernet' | 'Unknown';
export type DeviceStatus = 'online' | 'offline';

export interface DeviceDocument extends Document {
  mac: string;
  ip: string;
  hostname: string;
  customName: string;
  vendor: string;
  deviceType: DeviceType;
  ssid: string;
  band: WifiBand;
  connectionType: ConnectionType;
  status: DeviceStatus;
  trusted: boolean;
  blocked: boolean;
  blockedDomains: string[];
  firstSeen: Date;
  lastSeen: Date;
  latencyMs: number | null;
  rxBytes: number;
  txBytes: number;
  signalDbm: number | null;
  source: 'router' | 'arp' | 'agent' | 'manual';
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const deviceSchema = new Schema<DeviceDocument>(
  {
    mac: { type: String, required: true, unique: true, uppercase: true, trim: true },
    ip: { type: String, required: true, trim: true, index: true },
    hostname: { type: String, default: '', trim: true },
    customName: { type: String, default: '', trim: true },
    vendor: { type: String, default: 'Unknown Vendor', trim: true },
    deviceType: {
      type: String,
      enum: ['phone', 'laptop', 'desktop', 'tablet', 'tv', 'iot', 'router', 'other'],
      default: 'other',
    },
    ssid: { type: String, default: 'LAN / Default', trim: true },
    band: { type: String, enum: ['2.4GHz', '5GHz', 'Ethernet', 'Unknown'], default: 'Unknown' },
    connectionType: { type: String, enum: ['wifi', 'ethernet', 'unknown'], default: 'unknown' },
    status: { type: String, enum: ['online', 'offline'], default: 'online', index: true },
    trusted: { type: Boolean, default: false },
    blocked: { type: Boolean, default: false },
    blockedDomains: { type: [String], default: [] },
    firstSeen: { type: Date, default: Date.now },
    lastSeen: { type: Date, default: Date.now, index: true },
    latencyMs: { type: Number, default: null },
    rxBytes: { type: Number, default: 0 },
    txBytes: { type: Number, default: 0 },
    signalDbm: { type: Number, default: null },
    source: { type: String, enum: ['router', 'arp', 'agent', 'manual'], default: 'arp' },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

export const Device = mongoose.model<DeviceDocument>('Device', deviceSchema);
