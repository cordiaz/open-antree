import { Global, Module } from '@nestjs/common';
import { RetentionService } from './retention.service.js';

// Global so the queue service can tell customers how long data is kept.
@Global()
@Module({
  providers: [RetentionService],
  exports: [RetentionService],
})
export class RetentionModule {}
