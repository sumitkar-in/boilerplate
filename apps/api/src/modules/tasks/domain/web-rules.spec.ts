import { taskPreviewKind, taskShortcutFor } from '@boilerplate/contracts';

// The web app has no test runner, so the rules its task screens follow are checked here.
describe('task screen rules', () => {
  it('previews only what cannot run anything', () => {
    expect(taskPreviewKind('image/png')).toBe('image');
    expect(taskPreviewKind('application/pdf')).toBe('pdf');
    expect(taskPreviewKind('text/csv')).toBe('text');
    for (const type of ['image/svg+xml', 'text/html', 'application/zip', ''])
      expect(taskPreviewKind(type)).toBeNull();
  });

  it('ignores keys while typing or with a modifier', () => {
    const press = { key: 'n', withModifier: false, busy: false };
    expect(taskShortcutFor(press)).toBe('new');
    expect(taskShortcutFor({ ...press, busy: true })).toBeNull();
    expect(taskShortcutFor({ ...press, withModifier: true })).toBeNull();
    expect(taskShortcutFor({ ...press, key: 'x' })).toBeNull();
  });
});
