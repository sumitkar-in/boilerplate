import {
  DIGEST_FREQUENCIES,
  type DigestFrequency,
} from '@boilerplate/contracts';
import { IsIn } from 'class-validator';

export class DigestDto {
  @IsIn(DIGEST_FREQUENCIES)
  frequency!: DigestFrequency;
}
