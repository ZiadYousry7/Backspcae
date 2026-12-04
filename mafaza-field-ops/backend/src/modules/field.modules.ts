import { FieldModule } from './field/field.module';
import { JobsModule } from './jobs/jobs.module';
import { ReportsModule } from './reports/reports.module';

/** Field-operations modules (sessions, visits, inventory, sync, tracking, reporting, background jobs). */
export const FieldModules = [FieldModule, ReportsModule, JobsModule];
