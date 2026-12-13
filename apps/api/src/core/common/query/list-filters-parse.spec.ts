import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListFilterDto, ListQueryDto } from './list-query.dto';

describe('ListQueryDto filters query param', () => {
  const raw = JSON.stringify([
    { field: 'name', operator: 'contains', value: 'ada' },
  ]);

  it('parses the JSON string into validated ListFilterDto instances', async () => {
    const dto = plainToInstance(ListQueryDto, { filters: raw });
    expect(dto.filters?.[0]).toBeInstanceOf(ListFilterDto);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors).toEqual([]);
  });

  it('still rejects malformed JSON and bad operators with a validation error', async () => {
    const bad = plainToInstance(ListQueryDto, { filters: '{nope' });
    expect(await validate(bad, { whitelist: true })).not.toHaveLength(0);
    const op = plainToInstance(ListQueryDto, {
      filters: JSON.stringify([{ field: 'a', operator: 'drop', value: 'x' }]),
    });
    expect(await validate(op, { whitelist: true })).not.toHaveLength(0);
  });
});
