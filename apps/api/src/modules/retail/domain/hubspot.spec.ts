import { upsertBody } from './hubspot';

describe('HubSpot upsert body', () => {
  it('matches on a lower-cased email, once, and leaves out what is empty', () => {
    const { inputs } = upsertBody([
      { name: 'Old', email: 'A@x.test', phone: '1' },
      { name: 'New', email: 'a@x.test ', phone: null },
    ]);
    expect(inputs).toEqual([
      {
        idProperty: 'email',
        id: 'a@x.test',
        properties: { email: 'a@x.test', firstname: 'New' },
      },
    ]);
  });
});
