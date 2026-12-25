import { afterEmployeeReply, canMove } from './status';

describe('helpdesk status rules', () => {
  it('never leaves closed', () => {
    expect(canMove('closed', 'open')).toBe(false);
    expect(afterEmployeeReply('closed')).toBeNull();
  });
  it('reopens a resolved ticket when the employee writes again', () => {
    expect(afterEmployeeReply('resolved')).toBe('open');
    expect(afterEmployeeReply('in_progress')).toBe('in_progress');
  });
  it('allows only listed moves', () => {
    expect(canMove('open', 'resolved')).toBe(true);
    expect(canMove('resolved', 'open')).toBe(false);
  });
});
