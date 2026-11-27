import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type DnsStatus = 'allowed' | 'blocked';

export interface DnsQueryDocument extends Document {
  domain: string;
  queryType: string;
  deviceId: Types.ObjectId | null;
  deviceIp: string;
  deviceMac: string;
  deviceName: string;
  status: DnsStatus;
  category: string;
  responseTimeMs: number | null;
  source: 'agent' | 'adguard' | 'router' | 'system';
  timestamp: Date;
}

const dnsQuerySchema = new Schema<DnsQueryDocument>(
  {
    domain: { type: String, required: true, lowercase: true, trim: true, index: true },
    queryType: { type: String, default: 'A', uppercase: true, trim: true },
    deviceId: { type: Schema.Types.ObjectId, ref: 'Device', default: null, index: true },
    deviceIp: { type: String, default: '', trim: true, index: true },
    deviceMac: { type: String, default: '', uppercase: true, trim: true },
    deviceName: { type: String, default: 'Unknown Device', trim: true },
    status: { type: String, enum: ['allowed', 'blocked'], default: 'allowed', index: true },
    category: { type: String, default: 'general', trim: true },
    responseTimeMs: { type: Number, default: null },
    source: { type: String, enum: ['agent', 'adguard', 'router', 'system'], default: 'agent' },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { versionKey: false }
);

dnsQuerySchema.index({ timestamp: -1 });

export const DnsQuery = mongoose.model<DnsQueryDocument>('DnsQuery', dnsQuerySchema);
