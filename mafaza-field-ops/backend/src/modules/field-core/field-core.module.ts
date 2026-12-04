import { Global, Module } from '@nestjs/common';
import { FieldValidationService } from './field-validation.service';

@Global()
@Module({ providers: [FieldValidationService], exports: [FieldValidationService] })
export class FieldCoreModule {}
