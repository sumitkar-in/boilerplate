import { noticeShortfall } from './notice';

describe('noticeShortfall', () => {
  it('counts the days not worked, never below none', () => {
    expect(noticeShortfall('2026-04-01', '2026-05-01', 30)).toBe(0);
    expect(noticeShortfall('2026-04-01', '2026-04-11', 30)).toBe(20);
    expect(noticeShortfall('2026-04-10', '2026-04-01', 30)).toBe(30);
    expect(noticeShortfall('2026-04-01', '2026-09-01', 30)).toBe(0);
  });
});
