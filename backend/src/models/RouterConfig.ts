import mongoose, { Schema, type Document } from 'mongoose';

export interface RouterConfigDocument extends Document {
  key: string;
  routerUrl: string;
  routerModel: string;
  username: string;
  passwordEncrypted: string;
  subnetCidr: string;
  pollIntervalSeconds: number;
  adguardUrl: string;
  autoScanEnabled: boolean;
  lastSyncAt: Date | null;
  lastSyncStatus: 'idle' | 'ok' | 'error';
  lastSyncError: string;
  wanIp: string;
  routerUptime: string;
  firmwareVersion: string;
  updatedAt: Date;
}

const routerConfigSchema = new Schema<RouterConfigDocument>(
  {
    key: { type: String, default: 'primary', unique: true },
    routerUrl: { type: String, default: 'http://192.168.1.1' },
    routerModel: { type: String, default: 'ZTE F670S' },
    username: { type: String, default: 'admin' },
    passwordEncrypted: { type: String, default: '' },
    subnetCidr: { type: String, default: '192.168.1.0/24' },
    pollIntervalSeconds: { type: Number, default: 30 },
    adguardUrl: { type: String, default: '' },
    autoScanEnabled: { type: Boolean, default: true },
    lastSyncAt: { type: Date, default: null },
    lastSyncStatus: { type: String, enum: ['idle', 'ok', 'error'], default: 'idle' },
    lastSyncError: { type: String, default: '' },
    wanIp: { type: String, default: '' },
    routerUptime: { type: String, default: '' },
    firmwareVersion: { type: String, default: '' },
  },
  { timestamps: true }
);

export const RouterConfig = mongoose.model<RouterConfigDocument>('RouterConfig', routerConfigSchema);
