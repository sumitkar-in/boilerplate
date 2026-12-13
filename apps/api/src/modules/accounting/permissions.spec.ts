import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import {
  ACCOUNTING_ACTIONS,
  ACCOUNTING_RESOURCES,
} from '@boilerplate/contracts';

// Role grants are built from the contracts. A controller that names a resource the contracts do not know
// (as `series` once did) is unreachable for members and viewers, so every permission must be derivable.
describe('accounting controller permissions', () => {
  const used = new Set(
    readdirSync(__dirname)
      .filter((f) => f.endsWith('.controller.ts'))
      .flatMap(
        (f) =>
          readFileSync(join(__dirname, f), 'utf8').match(
            /accounting:[a-z-]+:[a-z]+/g,
          ) ?? [],
      ),
  );

  it('finds permissions to check', () => {
    expect(used.size).toBeGreaterThan(10);
  });

  it.each([...used])('%s is a known resource and action', (permission) => {
    const [, resource, action] = permission.split(':');
    expect(ACCOUNTING_RESOURCES).toContain(resource);
    expect(ACCOUNTING_ACTIONS).toContain(action);
  });
});
