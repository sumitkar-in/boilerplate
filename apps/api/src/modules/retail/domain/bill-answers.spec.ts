import { billAnswers, type BillField } from './bill-answers';

const fields: BillField[] = [
  { id: 'a', label: 'Vehicle', type: 'text', options: [] },
  { id: 'b', label: 'Kilometres', type: 'number', options: [] },
  { id: 'c', label: 'Channel', type: 'select', options: ['Phone', 'Walk in'] },
];

describe('billAnswers', () => {
  it('keeps known, filled answers with their labels', () => {
    expect(
      billAnswers(fields, { a: ' KA01 ', b: '', c: 'Phone', z: 'x' }),
    ).toEqual({
      answers: [
        { label: 'Vehicle', value: 'KA01' },
        { label: 'Channel', value: 'Phone' },
      ],
      invalid: [],
    });
  });

  it('names the answers that do not fit', () => {
    expect(billAnswers(fields, { b: 'far', c: 'Post' }).invalid).toEqual([
      'Kilometres',
      'Channel',
    ]);
  });
});
