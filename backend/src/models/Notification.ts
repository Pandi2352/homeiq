import mongoose, { Schema, type Document } from 'mongoose';

export interface NotificationDocument extends Document {
  title: string;
  description: string;
  read: boolean;
  link: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt: Date;
}

const notificationSchema = new Schema<NotificationDocument>(
  {
    title: { type: String, required: true },
    description: { type: String, default: '' },
    read: { type: Boolean, default: false, index: true },
    link: { type: String, default: '' },
    severity: { type: String, enum: ['info', 'warning', 'critical'], default: 'info' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

notificationSchema.index({ createdAt: -1 });

export const Notification = mongoose.model<NotificationDocument>('Notification', notificationSchema);
