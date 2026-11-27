import mongoose, { Schema, type Document } from 'mongoose';

export interface UserPreferences {
  timezone: string;
  emailNews: boolean;
  emailActivity: boolean;
  desktopAlerts: boolean;
}

export interface UserDocument extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: 'admin' | 'editor' | 'viewer';
  phone: string;
  avatarUrl: string | null;
  preferences: UserPreferences;
  resetTokenHash?: string | null;
  resetTokenExpiresAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['admin', 'editor', 'viewer'], default: 'admin' },
    phone: { type: String, default: '' },
    avatarUrl: { type: String, default: null },
    preferences: {
      timezone: { type: String, default: 'Asia/Kolkata' },
      emailNews: { type: Boolean, default: false },
      emailActivity: { type: Boolean, default: true },
      desktopAlerts: { type: Boolean, default: true },
    },
    resetTokenHash: { type: String, default: null },
    resetTokenExpiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const User = mongoose.model<UserDocument>('User', userSchema);
