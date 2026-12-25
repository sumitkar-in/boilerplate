import { Inject, Injectable } from '@nestjs/common';
import { InvitesService } from '../../core/auth/invites.service';
import { appConfig, type AppConfig } from '../../core/config';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { MembershipsService } from '../../core/tenants/memberships.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UsersService } from '../../core/users/users.service';
import { EmployeesService } from '../employees';
import { NotificationsService } from '../notifications/notifications.service';
import { UserLinksService } from '../people';

/** Whether a new hire can sign in yet, and the invitation that lets them. */
@Injectable()
export class AccessService {
  constructor(
    private readonly employees: EmployeesService,
    private readonly users: UsersService,
    private readonly memberships: MembershipsService,
    private readonly invites: InvitesService,
    private readonly links: UserLinksService,
    private readonly features: FeatureFlagsService,
    private readonly notifications: NotificationsService,
    @Inject(appConfig.KEY) private readonly app: AppConfig,
  ) {}

  private async membershipOf(tenant: TenantContext, email: string) {
    const user = await this.users.findByEmail(email);
    const membership =
      user && (await this.memberships.getMembership(tenant.tenantId, user.id));
    return { user, membership };
  }

  async status(tenant: TenantContext, employeeId: string) {
    const employee = await this.employees.findOne(tenant, employeeId);
    const { membership } = await this.membershipOf(tenant, employee.email);
    return {
      status: membership?.status ?? ('none' as const),
      linked: !!(await this.links.userIdFor(tenant, employeeId)),
    };
  }

  /** Invites them as a member and links the login to the employee; an existing member is only linked. */
  async invite(tenant: TenantContext, employeeId: string) {
    const employee = await this.employees.findOne(tenant, employeeId);
    const { user, membership } = await this.membershipOf(
      tenant,
      employee.email,
    );
    if (user && membership?.status === 'active') {
      await this.links.set(tenant, employeeId, user.id);
      return { status: 'active' as const, link: null };
    }
    const { inviteToken, userId } = await this.invites.createInvite(
      tenant.tenantId,
      tenant.userId,
      employee.email,
      'member',
    );
    await this.links.set(tenant, employeeId, userId);
    const query = new URLSearchParams({
      tenant: tenant.tenantSlug,
      token: inviteToken,
    });
    const link = `${this.app.corsOrigin}/accept-invite?${query}`;
    // Sent from the request, never through the outbox: the link must not be stored.
    if (await this.features.isEnabled(tenant.tenantId, 'notifications'))
      await this.notifications.sendEmail(
        tenant,
        employee.email,
        'Welcome: set up your account',
        `Hello ${employee.name},\n\nOpen this link to join and start your onboarding:\n${link}`,
      );
    return { status: 'invited' as const, link };
  }
}
