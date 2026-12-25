import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { fakeGsp } from './drivers/fake.driver';
import { noneGsp } from './drivers/none.driver';
import { GSP_PROVIDER } from './gsp.port';

@Module({
  providers: [
    {
      provide: GSP_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.get<string>('GSP_DRIVER') === 'fake' ? fakeGsp : noneGsp,
    },
  ],
  exports: [GSP_PROVIDER],
})
export class GspModule {}
