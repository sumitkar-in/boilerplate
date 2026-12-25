import { fakeGsp } from './drivers/fake.driver';
import { noneGsp } from './drivers/none.driver';
import { GspError } from './gsp.port';

describe('GSP drivers', () => {
  it('refuses when no provider is set up', async () => {
    expect(noneGsp.enabled).toBe(false);
    await expect(noneGsp.generateIrn({})).rejects.toBeInstanceOf(GspError);
  });
  it('gives the same test number for the same document', async () => {
    const a = await fakeGsp.generateIrn({ no: 1 });
    expect(a.reference).toBe((await fakeGsp.generateIrn({ no: 1 })).reference);
    expect(a.reference).toHaveLength(64);
  });
});
