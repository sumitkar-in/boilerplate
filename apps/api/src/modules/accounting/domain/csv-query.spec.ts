import { CsvQueryError, normalizeExportQuery } from './csv-query';

const filter = { field: 'kind', operator: 'equals', value: 'vendor' };

describe('normalizeExportQuery', () => {
  it('turns the JSON text the list endpoints take into the array the worker needs', () => {
    expect(
      normalizeExportQuery({ search: 'a', filters: JSON.stringify([filter]) }),
    ).toEqual({ search: 'a', filters: [filter] });
  });
  it('keeps an array and drops an empty value', () => {
    expect(normalizeExportQuery({ filters: [filter] })).toEqual({
      filters: [filter],
    });
    expect(normalizeExportQuery({ filters: '', search: 'x' })).toEqual({
      search: 'x',
    });
    expect(normalizeExportQuery()).toEqual({});
  });
  it('refuses filters that are not a JSON array', () => {
    expect(() => normalizeExportQuery({ filters: '{bad' })).toThrow(
      CsvQueryError,
    );
    expect(() => normalizeExportQuery({ filters: '{"a":1}' })).toThrow(
      CsvQueryError,
    );
  });
});
