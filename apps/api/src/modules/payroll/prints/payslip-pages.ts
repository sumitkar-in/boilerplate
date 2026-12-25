import { Inject, Injectable } from '@nestjs/common';
import { pdfConfig, type PdfConfig } from '../../../core/config/pdf.config';

// What one payslip adds to a combined document, at most.
const BLOCKS_EACH = 10;
const PAGES_EACH = 2;

/** How many payslips fit one PDF under the engine's limits. */
@Injectable()
export class PayslipPages {
  constructor(@Inject(pdfConfig.KEY) private readonly cfg: PdfConfig) {}

  get payslipsPerFile(): number {
    return Math.max(
      1,
      Math.floor(
        Math.min(
          this.cfg.maxBlocks / BLOCKS_EACH,
          this.cfg.maxPages / PAGES_EACH,
        ),
      ),
    );
  }
}
