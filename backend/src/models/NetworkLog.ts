import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type NetworkEventType =
  | 'device_joined'
  | 'device_online'
  | 'device_offline'
  | 'ip_changed'
  | 'security_alert'
  | 'dns_blocked'
  | 'router_sync';

export type LogSeverity = 'info' | 'warning' | 'critical';

export interface NetworkLogDocument extends Document {
  type: NetworkEventType;
  severity: LogSeverity;
  message: string;
  deviceId: Types.ObjectId | null;
  deviceName: string;
  deviceIp: string;
  deviceMac: string;
  meta: Record<string, unknown>;
  timestamp: Date;
}

const networkLogSchema = new Schema<NetworkLogDocument>(
  {
    type: {
      type: String,
      enum: ['device_joined', 'device_online', 'device_offline', 'ip_changed', 'security_alert', 'dns_blocked', 'router_sync'],
      required: true,
      index: true,
    },
    severity: { type: String, enum: ['info', 'warning', 'critical'], default: 'info', index: true },
    message: { type: String, required: true },
    deviceId: { type: Schema.Types.ObjectId, ref: 'Device', default: null },
    deviceName: { type: String, default: '' },
    deviceIp: { type: String, default: '' },
    deviceMac: { type: String, default: '' },
    meta: { type: Schema.Types.Mixed, default: {} },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { versionKey: false }
);

networkLogSchema.index({ timestamp: -1 });

export const NetworkLog = mongoose.model<NetworkLogDocument>('NetworkLog', networkLogSchema);
