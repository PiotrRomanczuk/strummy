/**
 * The MCP server (`mcp/strummy-server`) compiles on its own and keeps a copy of
 * `containsFilter`. This test keeps the two copies identical: if it fails,
 * change both files together.
 */
import { containsFilter as mcpContainsFilter } from '../../mcp/strummy-server/src/filter-pattern';
import { containsFilter } from './filter-pattern';

const INPUTS = [
  '',
  '   ',
  'Wonderwall',
  'Mr. Brightside',
  'anna@example.com',
  'x%,id.gt.0',
  'a)or(b',
  '"quoted" \\ back',
  '100%_done*',
  '%,()',
  '  padded  ',
  'Zażółć gęślą jaźń',
  'a'.repeat(150),
  `${'b'.repeat(98)},()cd`,
  '🎸'.repeat(120),
  '\0',
];

describe('containsFilter parity: app vs MCP server', () => {
  it.each(INPUTS)('builds the same filter for %p', (input) => {
    expect(mcpContainsFilter(['title', 'author'], input)).toBe(
      containsFilter(['title', 'author'], input)
    );
  });

  it('escapes the same set of characters', () => {
    const printable = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
    expect(mcpContainsFilter(['title'], printable)).toBe(containsFilter(['title'], printable));
  });
});
