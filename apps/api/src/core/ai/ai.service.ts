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
    if (!this.ai.enabled)
      throw new ServiceUnavailableException('AI is not switched on');
    const failed = () =>
      new ServiceUnavailableException('The AI service could not answer');
    const response = await signedAiFetch(
      this.ai,
      '/v1/complete',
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
    return ((await response.json()) as { text: string }).text;
  }
}
