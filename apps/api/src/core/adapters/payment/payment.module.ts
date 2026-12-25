import { Module } from '@nestjs/common';
import { ConfigService, type ConfigType } from '@nestjs/config';
import { paymentConfig } from '../../config/payment.config';
import { fakeGateway } from './drivers/fake.driver';
import { payuGateway } from './drivers/payu.driver';
import { razorpayGateway } from './drivers/razorpay.driver';
import { PAYMENT_GATEWAYS, type PaymentGateways } from './payment.port';

@Module({
  providers: [
    {
      provide: PAYMENT_GATEWAYS,
      inject: [ConfigService],
      useFactory: (config: ConfigService): PaymentGateways => {
        const c =
          config.getOrThrow<ConfigType<typeof paymentConfig>>('payment');
        return {
          razorpay: razorpayGateway(c.razorpayUrl, c.timeoutMs),
          payu: payuGateway(c.payu, c.timeoutMs),
          ...(c.fake ? { fake: fakeGateway() } : {}),
        };
      },
    },
  ],
  exports: [PAYMENT_GATEWAYS],
})
export class PaymentGatewayModule {}
