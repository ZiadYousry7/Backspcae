import { CallHandler, ExecutionContext, Injectable, NestInterceptor, StreamableFile } from '@nestjs/common';
import { map, Observable } from 'rxjs';

/** Standard success envelope: { success: true, data, meta? }. */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((data) => {
        if (data instanceof StreamableFile || ctx.switchToHttp().getResponse().headersSent) return data;
        if (data && typeof data === 'object' && 'items' in data && 'total' in data) {
          const { items, ...meta } = data as Record<string, unknown>;
          return { success: true, data: items, meta };
        }
        return { success: true, data: data ?? null };
      }),
    );
  }
}
