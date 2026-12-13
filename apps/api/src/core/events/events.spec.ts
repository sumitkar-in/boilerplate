import { MAX_EVENT_ATTEMPTS, backoffMs, truncateError } from './backoff';
import { assertEventName, isEventName } from './event-name';
import { EventRegistry } from './event-registry.service';
import { EventsService } from './events.service';

describe('event names', () => {
  it('accepts <module>.<entity>.<verb> only', () => {
    expect(isEventName('crm.lead.converted')).toBe(true);
    expect(isEventName('payroll.run.approved')).toBe(true);
    for (const bad of [
      'crm.lead',
      'CRM.lead.converted',
      'crm..converted',
      'a.b.c.d',
      '',
    ]) {
      expect(isEventName(bad)).toBe(false);
    }
    expect(() => assertEventName('nope')).toThrow(/Invalid event name/);
  });
});

describe('backoff', () => {
  it('doubles from 5s and caps at 30 minutes', () => {
    expect([1, 2, 3, 4].map(backoffMs)).toEqual([
      5_000, 10_000, 20_000, 40_000,
    ]);
    expect(backoffMs(0)).toBe(5_000);
    expect(backoffMs(50)).toBe(30 * 60_000);
    expect(MAX_EVENT_ATTEMPTS).toBeGreaterThan(1);
  });
  it('truncates errors and never throws on odd values', () => {
    expect(truncateError(new Error('x'.repeat(900))).length).toBe(500);
    expect(truncateError('plain')).toBe('plain');
    expect(truncateError(new TypeError('bad'))).toBe('TypeError: bad');
  });
});

describe('EventRegistry', () => {
  const reg = (name = 'accounting.party-on-lead') => ({
    eventType: 'crm.lead.converted',
    name,
    featureKey: 'accounting',
    handle: () => Promise.resolve(),
  });
  it('registers, lists and rejects duplicates and bad names', () => {
    const r = new EventRegistry();
    r.register(reg());
    expect(r.handlersFor('crm.lead.converted')).toHaveLength(1);
    expect(r.handlersFor('crm.deal.won')).toEqual([]);
    expect(() => r.register(reg())).toThrow(/already registered/);
    expect(() => r.register({ ...reg('x'), eventType: 'bad' })).toThrow(
      /Invalid event name/,
    );
  });
});

describe('EventsService.publish', () => {
  it('inserts through the caller handle and returns the id', async () => {
    const returning = jest.fn().mockResolvedValue([{ id: 'e1' }]);
    const values = jest.fn().mockReturnValue({ returning });
    const tx = { insert: jest.fn().mockReturnValue({ values }) };
    const id = await new EventsService().publish(tx as never, {
      type: 'crm.lead.converted',
      payload: { leadId: 'l1' },
      actorId: 'u1',
    });
    expect(id).toBe('e1');
    expect(values).toHaveBeenCalledWith({
      eventType: 'crm.lead.converted',
      eventVersion: 1,
      payload: { leadId: 'l1' },
      actorId: 'u1',
    });
  });
  it('rejects a malformed event name before touching the database', async () => {
    const tx = { insert: jest.fn() };
    await expect(
      new EventsService().publish(tx as never, { type: 'bad', payload: {} }),
    ).rejects.toThrow();
    expect(tx.insert).not.toHaveBeenCalled();
  });
});
