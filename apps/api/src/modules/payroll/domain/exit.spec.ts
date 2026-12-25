import { serviceYears } from './exit';

describe('service at exit', () => {
  it('counts whole years, and rounds up past the months set', () => {
    expect(serviceYears('2019-04-01', '2025-03-31', 6)).toEqual({
      completed: 6,
      counted: 6,
    });
    expect(serviceYears('2019-04-01', '2025-09-30', 6).counted).toBe(6);
    expect(serviceYears('2019-04-01', '2025-10-15', 6).counted).toBe(7);
    expect(serviceYears('2019-04-01', '2025-10-31', 6).counted).toBe(7);
    expect(serviceYears('2021-04-02', '2026-03-31', 6)).toEqual({
      completed: 4,
      counted: 5,
    });
  });
});
