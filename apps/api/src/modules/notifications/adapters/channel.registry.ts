import { ConflictException, Inject, Injectable } from '@nestjs/common';
import {
  NOTIFICATION_CHANNELS,
  type NotificationChannel,
  type NotificationChannelAdapter,
} from './channel';

/** Finds the adapter for a channel. */
@Injectable()
export class ChannelRegistry {
  private readonly adapters: ReadonlyMap<
    NotificationChannel,
    NotificationChannelAdapter
  >;

  constructor(
    @Inject(NOTIFICATION_CHANNELS) adapters: NotificationChannelAdapter[],
  ) {
    this.adapters = new Map(adapters.map((a) => [a.channel, a]));
  }

  get(channel: NotificationChannel): NotificationChannelAdapter {
    const adapter = this.adapters.get(channel);
    if (!adapter)
      throw new ConflictException(`Sending by ${channel} is not available`);
    return adapter;
  }
}
