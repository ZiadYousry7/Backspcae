import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { QueryFailedError } from 'typeorm';
import { ERRORS } from '../errors';

/** Standard error envelope: { success: false, error: { code, message, messageAr, details } }. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');
  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    const req = host.switchToHttp().getRequest();
    let status = 500;
    let body: Record<string, unknown> = { code: 'INTERNAL', message: ERRORS.INTERNAL[1], messageAr: ERRORS.INTERNAL[2] };

    if (exception instanceof ThrottlerException) {
      status = 429;
      body = { code: 'RATE_LIMITED', message: ERRORS.RATE_LIMITED[1], messageAr: ERRORS.RATE_LIMITED[2] };
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const r = exception.getResponse() as any;
      if (r && typeof r === 'object' && r.code) body = r;
      else if (status === 400) body = { code: 'VALIDATION_FAILED', message: ERRORS.VALIDATION_FAILED[1], messageAr: ERRORS.VALIDATION_FAILED[2], details: r?.message ?? r };
      else if (status === 404) body = { code: 'NOT_FOUND', message: ERRORS.NOT_FOUND[1], messageAr: ERRORS.NOT_FOUND[2] };
      else if (status === 413) body = { code: 'FILE_TOO_LARGE', message: ERRORS.FILE_TOO_LARGE[1], messageAr: ERRORS.FILE_TOO_LARGE[2] };
      else body = { code: `HTTP_${status}`, message: typeof r === 'string' ? r : r?.message ?? 'Error', messageAr: 'حدث خطأ' };
    } else if (exception instanceof QueryFailedError) {
      const pg = exception as any;
      if (pg.code === '23505') { status = 409; body = { code: 'CONFLICT', message: ERRORS.CONFLICT[1], messageAr: ERRORS.CONFLICT[2], details: pg.detail }; }
      else if (pg.code === '42501') { status = 409; body = { code: 'IMMUTABLE_RECORD', message: ERRORS.IMMUTABLE_RECORD[1], messageAr: ERRORS.IMMUTABLE_RECORD[2] }; }
      else if (pg.code === '23503') { status = 422; body = { code: 'VALIDATION_FAILED', message: 'Referenced record does not exist', messageAr: 'السجل المرتبط غير موجود' }; }
      else if (pg.code === '23514') { status = 422; body = { code: 'VALIDATION_FAILED', message: `Constraint violated: ${pg.constraint}`, messageAr: ERRORS.VALIDATION_FAILED[2] }; }
      else this.logger.error(exception.message, (exception as Error).stack);
    } else {
      this.logger.error((exception as Error)?.message, (exception as Error)?.stack);
    }
    if (status >= 500) this.logger.error(`${req.method} ${req.url} -> ${status}`);
    res.status(status).json({ success: false, error: body, path: req.url, timestamp: new Date().toISOString() });
  }
}
