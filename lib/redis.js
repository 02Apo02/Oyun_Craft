import { Redis } from '@upstash/redis';

export const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

// Rate limiting
export async function checkRateLimit(key, limit, windowSeconds) {
  const current = await redis.get(key);

  if (current && parseInt(current) >= limit) {
    return { allowed: false, remaining: 0 };
  }

  const multi = redis.multi();
  multi.incr(key);
  multi.expire(key, windowSeconds);
  await multi.exec();

  const count = await redis.get(key);
  return { 
    allowed: true, 
    remaining: limit - parseInt(count || 0),
    count: parseInt(count || 0)
  };
}

// Game state caching
export async function getGameState(gameId) {
  return await redis.get(`game:${gameId}`);
}

export async function setGameState(gameId, state, ttl = 3600) {
  await redis.setex(`game:${gameId}`, ttl, JSON.stringify(state));
}

export async function deleteGameState(gameId) {
  await redis.del(`game:${gameId}`);
}

// Online users
export async function setUserOnline(userId, gameRoom = null) {
  await redis.hset('online_users', { [userId]: JSON.stringify({ gameRoom, timestamp: Date.now() }) });
}

export async function setUserOffline(userId) {
  await redis.hdel('online_users', userId);
}

export async function getOnlineUsers() {
  return await redis.hgetall('online_users');
}

// Chat moderation cache
export async function getBannedWords() {
  const words = await redis.get('banned_words');
  return words ? JSON.parse(words) : [];
}

export async function cacheBannedWords(words) {
  await redis.setex('banned_words', 3600, JSON.stringify(words));
}

// Withdrawal cooldown
export async function checkWithdrawalCooldown(userId) {
  const lastWithdrawal = await redis.get(`withdrawal:${userId}`);
  if (!lastWithdrawal) return { canWithdraw: true };

  const cooldownHours = 24;
  const elapsed = Date.now() - parseInt(lastWithdrawal);
  const remaining = (cooldownHours * 3600000) - elapsed;

  return {
    canWithdraw: remaining <= 0,
    remainingHours: Math.ceil(remaining / 3600000),
  };
}

export async function setWithdrawalTimestamp(userId) {
  await redis.setex(`withdrawal:${userId}`, 86400, Date.now().toString());
}
