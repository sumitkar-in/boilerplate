import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { aiConfig, type AiConfig } from '../config';
import type { TenantContext } from '../tenants/tenant-context';
import { signedAiFetch } from './ai-request';

/** Single completions from the local model. Off unless AI_ENABLED is set. */
@Injectable()
export class AiService {
  constructor(@Inject(aiConfig.KEY) private readonly ai: AiConfig) {}

  get enabled() {
    return this.ai.enabled;
  }

  async complete(
    tenant: TenantContext,
    request: { system: string; prompt: string; format?: object },
  ): Promise<string> {
    return (await this.post(tenant, '/v1/complete', request)).text;
  }

  /** The text on a photo of a page (PNG or JPEG). The image is not stored. */
  async readImage(tenant: TenantContext, image: Buffer): Promise<string> {
    const body = { image: image.toString('base64') };
    return (await this.post(tenant, '/v1/ocr', body)).text;
  }

  private async post(tenant: TenantContext, path: string, request: object) {
    if (!this.ai.enabled)
      throw new ServiceUnavailableException('AI is not switched on');
    const failed = () =>
      new ServiceUnavailableException('The AI service could not answer');
    const response = await signedAiFetch(
      this.ai,
      path,
      {
        tenant: {
          id: tenant.tenantId,
          slug: tenant.tenantSlug,
          schemaName: tenant.schemaName,
        },
        ...request,
      },
      this.ai.timeoutMs,
    ).catch(() => {
      throw failed();
    });
    if (!response.ok) throw failed();
    return (await response.json()) as { text: string };
  }
}
