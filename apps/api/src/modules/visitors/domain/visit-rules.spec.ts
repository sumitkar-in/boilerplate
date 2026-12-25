import { VISITOR_STATUSES } from '@boilerplate/contracts';
import { isEditable, VISIT_TRANSITIONS } from './visit-rules';

describe('visit rules', () => {
  it('only checks out someone who is inside', () => {
    expect(VISIT_TRANSITIONS.checkOut.from).toBe('checked_in');
    expect(VISIT_TRANSITIONS.checkIn.from).toBe('expected');
    expect(VISIT_TRANSITIONS.cancel.from).toBe('expected');
  });

  it('never leaves a closed visit', () => {
    const from = Object.values(VISIT_TRANSITIONS).map((t) => t.from);
    expect(from).not.toContain('checked_out');
    expect(from).not.toContain('cancelled');
    expect(VISITOR_STATUSES.filter(isEditable)).toEqual([
      'expected',
      'checked_in',
    ]);
  });
});
