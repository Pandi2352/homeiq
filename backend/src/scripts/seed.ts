import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { RouterConfig } from '../models/RouterConfig.js';
import { User } from '../models/User.js';
import { encryptSecret } from '../utils/crypto.js';

export async function ensureInitialSetup(): Promise<void> {
  const userCount = await User.countDocuments();
  if (userCount === 0) {
    const passwordHash = await bcrypt.hash('HomeNet@2026', 10);
    await User.create({
      name: 'HomeNet Admin',
      email: 'admin@homenet.local',
      passwordHash,
      role: 'admin',
      phone: '',
    });
    console.log('[HomeNet IQ] Created initial admin account: admin@homenet.local / HomeNet@2026');
  }

  const routerExists = await RouterConfig.findOne({ key: 'primary' });
  if (!routerExists) {
    await RouterConfig.create({
      key: 'primary',
      routerUrl: env.routerUrl,
      routerModel: env.routerModel,
      username: env.routerUsername,
      passwordEncrypted: env.routerPassword ? encryptSecret(env.routerPassword) : '',
      subnetCidr: env.subnetCidr,
      pollIntervalSeconds: env.pollIntervalSeconds,
      autoScanEnabled: true,
    });
  }
}
