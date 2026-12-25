import {
  CanActivate,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { getTenantContext } from '../../core/tenants/tenant-context';

/** Onboarding reads People and Employees tables, which exist only when those modules are on. */
@Injectable()
export class NeedsPeopleGuard implements CanActivate {
  canActivate(): boolean {
    const on = getTenantContext().enabledFeatures;
    if (!on.has('people') || !on.has('employees'))
      throw new ConflictException(
        'Turn on the People and Employees modules to use Onboarding',
      );
    return true;
  }
}
