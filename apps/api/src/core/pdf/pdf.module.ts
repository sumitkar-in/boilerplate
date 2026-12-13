import { Global, Module } from '@nestjs/common';
import { TenantsModule } from '../tenants/tenants.module';
import { PdfService } from './pdf.service';

/** The PDF engine. Global, so any module injects `PdfService` without importing this. */
@Global()
@Module({
  imports: [TenantsModule],
  providers: [PdfService],
  exports: [PdfService],
})
export class PdfModule {}
