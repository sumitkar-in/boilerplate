import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

export class CustomerMessagingDto {
  /** Days before the due date to tell the customer; empty is off. */
  @IsOptional() @IsInt() @Min(0) @Max(60) dueAlertDays?: number | null;

  /** How often to remind of overdue bills, in days; empty is off. */
  @IsOptional() @IsInt() @Min(1) @Max(90) overdueEveryDays?: number | null;

  @IsBoolean() receipts!: boolean;
}
