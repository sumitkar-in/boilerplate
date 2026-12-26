import { TASK_FORM_LIMITS, TASK_REQUEST_LIMITS } from '@boilerplate/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Trim } from './trim';

const limits = TASK_FORM_LIMITS;

export class FormQuestionDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(limits.label)
  label!: string;

  @IsBoolean()
  required!: boolean;
}

export class SaveFormDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(limits.name)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(limits.intro)
  intro?: string;

  @IsArray()
  @ArrayMaxSize(limits.questions)
  @ValidateNested({ each: true })
  @Type(() => FormQuestionDto)
  questions!: FormQuestionDto[];

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class SubmitFormDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TASK_REQUEST_LIMITS.title)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(TASK_REQUEST_LIMITS.details)
  details?: string;

  /** In the order of the form's questions. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(limits.questions)
  @IsString({ each: true })
  @MaxLength(limits.answer, { each: true })
  answers?: string[];
}

/** The secret from a public link. It travels in the body so that no access log records it. */
export class PublicFormTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  token!: string;
}

/** Without an account there is no name to take, so it is asked. */
export class SubmitPublicFormDto extends SubmitFormDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  token!: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(limits.requesterName)
  name!: string;

  @IsEmail()
  @MaxLength(limits.email)
  email!: string;
}
