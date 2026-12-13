import { type MoneyDto } from '@boilerplate/contracts';
import { currency } from './currencies';
import { InvalidMoneyError } from './errors';
import { money, type Money } from './money';

/** Money -> wire format. JSON.stringify throws on bigint, so controllers must return this. */
export function toMoneyDto(m: Money): MoneyDto {
  return { minor: m.minor.toString(), currency: m.currency };
}

export function fromMoneyDto(dto: MoneyDto): Money {
  if (!dto || typeof dto.minor !== 'string') {
    throw new InvalidMoneyError('Money minor must be a string');
  }
  return money(dto.minor, currency(dto.currency));
}
