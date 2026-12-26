import {
  NOTIFICATION_PREFERENCE_CHANNELS,
  NOTIFICATION_TYPES,
  type NotificationPreferenceChannel,
  type NotificationType,
} from '@boilerplate/contracts';
import { IsBoolean, IsIn } from 'class-validator';

export class PreferenceDto {
  @IsIn(NOTIFICATION_TYPES)
  type!: NotificationType;

  @IsIn(NOTIFICATION_PREFERENCE_CHANNELS)
  channel!: NotificationPreferenceChannel;

  @IsBoolean()
  enabled!: boolean;
}
