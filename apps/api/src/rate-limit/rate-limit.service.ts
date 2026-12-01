import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../redis/redis.service.js';

export type RateLimitName = 'ticket' | 'login';

// Requests allowed per client IP and tenant in each window. The env variable
// overrides the default; 0 turns the limit off.
const LIMITS: Record<
  RateLimitName,
  { env: string; limit: number; windowSeconds: number }
> = {
  // Generous because a kiosk, or customers on the shop's Wi-Fi, share one IP.
  ticket: { env: 'TICKET_RATE_LIMIT', limit: 30, windowSeconds: 10 * 60 },
  // Per-account lockout is separate (AuthService); this stops one client
  // trying many accounts.
  login: { env: 'LOGIN_RATE_LIMIT', limit: 20, windowSeconds: 15 * 60 },
};

@Injectable()
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);

  constructor(
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  // Counts a request in a fixed window. Returns the seconds until the window
  // resets when the client is over the limit, otherwise null.
  async hit(name: RateLimitName, key: string): Promise<number | null> {
    const { env, limit: fallback, windowSeconds } = LIMITS[name];
    const configured = this.config.get<string>(env);
    const limit = configured ? Number(configured) : fallback;
    if (!limit) {
      return null;
    }
    const redisKey = `rate:${name}:${key}`;
    try {
      const results = await this.redis.client
        .multi()
        .incr(redisKey)
        .expire(redisKey, windowSeconds, 'NX')
        .ttl(redisKey)
        .exec();
      const count = Number(results?.[0]?.[1]);
      const ttl = Number(results?.[2]?.[1]);
      return count > limit ? Math.max(ttl, 1) : null;
    } catch (error) {
      // Fail open: a Redis outage shouldn't stop customers taking tickets.
      this.logger.warn(`Rate limit check failed: ${String(error)}`);
      return null;
    }
  }
}
