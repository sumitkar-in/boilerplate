import { IsUUID } from 'class-validator';

export class LinkDocumentDto {
  @IsUUID()
  documentId!: string;
}
