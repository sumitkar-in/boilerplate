import { validate } from 'class-validator';
import { currency } from './currencies';
import { InvalidMoneyError } from './errors';
import { money } from './money';
import {
  IsCurrencyCode,
  IsMoneyMinor,
  isCurrencyCode,
  isMoneyMinor,
} from './money.validators';
import { fromMoneyDto, toMoneyDto } from './serialize';

describe('money serialisation', () => {
  it('survives JSON.stringify (bigint would throw)', () => {
    const dto = toMoneyDto(money(123456789012345678n, currency('INR')));
    expect(JSON.parse(JSON.stringify(dto))).toEqual({
      minor: '123456789012345678',
      currency: 'INR',
    });
  });
  it('round-trips and rejects non-string minor', () => {
    const m = money(-5n, currency('USD'));
    expect(fromMoneyDto(toMoneyDto(m))).toEqual(m);
    expect(() =>
      fromMoneyDto({ minor: 5 as unknown as string, currency: 'USD' }),
    ).toThrow(InvalidMoneyError);
    expect(() => fromMoneyDto({ minor: '5', currency: 'ZZZ' })).toThrow(
      InvalidMoneyError,
    );
  });
});

describe('money validators', () => {
  it('validates minor strings and currency codes', () => {
    expect(isMoneyMinor('-12')).toBe(true);
    expect(isMoneyMinor('9000000000000000001')).toBe(false);
    expect(isMoneyMinor(12)).toBe(false);
    expect(isMoneyMinor('1.5')).toBe(false);
    expect(isCurrencyCode('INR')).toBe(true);
    expect(isCurrencyCode('inr')).toBe(false);
    expect(isCurrencyCode(1)).toBe(false);
  });
  it('works as class-validator decorators', async () => {
    class Dto {
      @IsMoneyMinor() minor!: unknown;
      @IsCurrencyCode() currency!: unknown;
    }
    const bad = Object.assign(new Dto(), { minor: 1.5, currency: 'XX' });
    const errors = await validate(bad);
    expect(errors.map((e) => e.property).sort()).toEqual(['currency', 'minor']);
    expect(
      await validate(
        Object.assign(new Dto(), { minor: '100', currency: 'INR' }),
      ),
    ).toHaveLength(0);
  });
});
