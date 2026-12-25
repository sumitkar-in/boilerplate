import { SetMetadata } from '@nestjs/common';

export const GUEST_ACCESS_KEY = 'guest-access';

/** Opens a route to guests. Without it they are refused, whatever permissions their role has been given. */
export const GuestAccess = () => SetMetadata(GUEST_ACCESS_KEY, true);
