import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/homenet_iq',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'homenet-iq-dev-access-secret',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'homenet-iq-dev-refresh-secret',
  routerCredentialsKey: process.env.ROUTER_CREDENTIALS_KEY || 'homenet-iq-aes-256-key-32-bytes!',
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  routerUrl: process.env.ROUTER_URL || 'http://192.168.1.1',
  routerUsername: process.env.ROUTER_USERNAME || 'admin',
  routerPassword: process.env.ROUTER_PASSWORD || '',
  routerModel: process.env.ROUTER_MODEL || 'ZTE F670S',
  subnetCidr: process.env.SUBNET_CIDR || '192.168.1.0/24',
  pollIntervalSeconds: Math.max(10, Number(process.env.POLL_INTERVAL_SECONDS || 30)),
  agentApiKey: process.env.AGENT_API_KEY || 'homenet-iq-local-agent-key',
  dnsProxyEnabled: process.env.DNS_PROXY_ENABLED === 'true',
  dnsProxyHost: process.env.DNS_PROXY_HOST || '0.0.0.0',
  dnsProxyPort: Number(process.env.DNS_PROXY_PORT || 5353),
  upstreamDns: process.env.UPSTREAM_DNS || '1.1.1.1',
};
