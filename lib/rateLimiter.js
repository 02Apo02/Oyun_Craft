import { checkRateLimit } from './redis';

export function createRateLimiter(limit, windowSeconds, keyPrefix = 'rate_limit') {
  return async (req, res, next) => {
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    const userId = req.user?.id || 'anonymous';
    const key = `${keyPrefix}:${ip}:${userId}`;

    const result = await checkRateLimit(key, limit, windowSeconds);

    if (!result.allowed) {
      return res.status(429).json({
        error: 'Too many requests',
        retryAfter: windowSeconds,
      });
    }

    res.setHeader('X-RateLimit-Limit', limit);
    res.setHeader('X-RateLimit-Remaining', result.remaining);

    if (next) return next();
    return true;
  };
}

// Game specific rate limits
export const gameRateLimit = createRateLimiter(60, 60, 'game'); // 60 requests per minute
export const chatRateLimit = createRateLimiter(30, 60, 'chat'); // 30 messages per minute
export const withdrawalRateLimit = createRateLimiter(5, 3600, 'withdrawal'); // 5 per hour
