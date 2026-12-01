import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { type RateLimitName, RateLimitService } from './rate-limit.service.js';

const RATE_LIMIT = 'rateLimit';

// Limits a route per client IP and tenant; use with RateLimitGuard.
export const RateLimit = (name: RateLimitName) => SetMetadata(RATE_LIMIT, name);

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly limits: RateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const name = this.reflector.get<RateLimitName | undefined>(
      RATE_LIMIT,
      context.getHandler(),
    );
    if (!name) {
      return true;
    }
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    // request.ip is the client's address when `trust proxy` is set (main.ts).
    const slug = String(request.params.slug ?? '');
    const retryAfter = await this.limits.hit(name, `${slug}:${request.ip}`);
    if (retryAfter === null) {
      return true;
    }
    http.getResponse<Response>().setHeader('Retry-After', String(retryAfter));
    throw new HttpException(
      `Terlalu banyak permintaan. Coba lagi dalam ${Math.ceil(retryAfter / 60)} menit.`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
