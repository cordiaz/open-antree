import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, CurrentUser, Roles } from '../auth/auth.guard.js';
import type { AuthUser } from '../auth/auth.service.js';
import { CallNextDto } from './dto.js';
import { QueueService } from './queue.service.js';

// Staff endpoints: require a session for this tenant (operator or admin).
@Controller('tenants/:slug')
@UseGuards(AuthGuard)
export class OperatorController {
  constructor(private readonly queue: QueueService) {}

  @Get('stats')
  @Roles('admin')
  getStats(
    @Param('slug') slug: string,
    @Query('branchId', new ParseUUIDPipe({ optional: true })) branchId?: string,
  ) {
    return this.queue.getStats(slug, branchId);
  }

  @Get('board')
  getBoard(
    @Param('slug') slug: string,
    @CurrentUser() user: AuthUser,
    @Query('branchId', new ParseUUIDPipe({ optional: true })) branchId?: string,
  ) {
    return this.queue.getBoard(slug, user, branchId);
  }

  @Get('counters/:counterId')
  getCounter(
    @Param('slug') slug: string,
    @Param('counterId', ParseUUIDPipe) counterId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.queue.getCounter(slug, counterId, user);
  }

  @Post('counters/:counterId/call-next')
  @HttpCode(200)
  callNext(
    @Param('slug') slug: string,
    @Param('counterId', ParseUUIDPipe) counterId: string,
    @CurrentUser() user: AuthUser,
    // The body is optional; Express 5 leaves it undefined when none is sent.
    @Body() dto?: CallNextDto,
  ) {
    return this.queue.callNext(slug, counterId, user, dto);
  }

  @Post('tickets/:ticketId/start')
  @HttpCode(200)
  start(
    @Param('slug') slug: string,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.queue.transitionTicket(slug, ticketId, 'start', user);
  }

  @Post('tickets/:ticketId/complete')
  @HttpCode(200)
  complete(
    @Param('slug') slug: string,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.queue.transitionTicket(slug, ticketId, 'complete', user);
  }

  @Post('tickets/:ticketId/skip')
  @HttpCode(200)
  skip(
    @Param('slug') slug: string,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.queue.transitionTicket(slug, ticketId, 'skip', user);
  }
}
