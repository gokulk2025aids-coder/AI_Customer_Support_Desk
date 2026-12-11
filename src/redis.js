const { createClient } = require('redis');

let client = null;
let isConnected = false;
let lastError = null;

function isRedisReady() {
  return Boolean(client && isConnected && client.isOpen);
}

async function connectRedis(url = process.env.REDIS_URL) {
  if (!url) {
    console.warn('[Redis] REDIS_URL is not set. Running in cache-bypass mode (MongoDB source of truth).');
    return false;
  }

  if (isRedisReady()) {
    return true;
  }

  try {
    client = createClient({
      url,
      socket: {
        reconnectStrategy: (retries) => {
          if (retries > 5) {
            return new Error('Redis max reconnection attempts reached');
          }
          return Math.min(retries * 250, 2000);
        },
        connectTimeout: 5000,
      },
    });

    client.on('error', (err) => {
      isConnected = false;
      lastError = err.message;
    });

    client.on('ready', () => {
      isConnected = true;
      lastError = null;
      console.log('[Redis] Connected to Redis Cloud');
    });

    client.on('end', () => {
      isConnected = false;
    });

    await client.connect();
    isConnected = true;
    return true;
  } catch (err) {
    isConnected = false;
    lastError = err.message;
    console.warn('[Redis] Unavailable, continuing without cache:', err.message);
    return false;
  }
}

async function disconnectRedis() {
  if (client && client.isOpen) {
    try {
      await client.quit();
    } catch (_) {
      // Ignore quit error on shutdown
    }
  }
  isConnected = false;
  client = null;
}

function getRedisStatus() {
  if (!process.env.REDIS_URL && !client) {
    return 'not_configured';
  }
  if (isRedisReady()) {
    return 'connected';
  }
  return lastError ? 'degraded' : 'disconnected';
}

async function getCache(key) {
  if (!isRedisReady()) {
    return null;
  }

  try {
    const raw = await client.get(key);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`[Redis] Cache get failed for "${key}":`, err.message);
    return null;
  }
}

async function setCache(key, value, ttlSeconds = 120) {
  if (!isRedisReady()) {
    return false;
  }

  try {
    const serialized = JSON.stringify(value);
    await client.set(key, serialized, { EX: ttlSeconds });
    return true;
  } catch (err) {
    console.warn(`[Redis] Cache set failed for "${key}":`, err.message);
    return false;
  }
}

async function delCache(key) {
  if (!isRedisReady()) {
    return false;
  }

  try {
    await client.del(key);
    return true;
  } catch (err) {
    console.warn(`[Redis] Cache delete failed for "${key}":`, err.message);
    return false;
  }
}

async function delCacheByPattern(pattern) {
  if (!isRedisReady()) {
    return 0;
  }

  try {
    const keys = await client.keys(pattern);
    if (!keys || keys.length === 0) {
      return 0;
    }
    await client.del(keys);
    return keys.length;
  } catch (err) {
    console.warn(`[Redis] Cache pattern delete failed for "${pattern}":`, err.message);
    return 0;
  }
}

// Allow tests to inject a mock Redis client cleanly
function __setRedisClientForTest(mockClient) {
  client = mockClient;
  isConnected = Boolean(mockClient && mockClient.isOpen !== false);
  lastError = null;
}

module.exports = {
  connectRedis,
  disconnectRedis,
  isRedisReady,
  getRedisStatus,
  getCache,
  setCache,
  delCache,
  delCacheByPattern,
  __setRedisClientForTest,
};
