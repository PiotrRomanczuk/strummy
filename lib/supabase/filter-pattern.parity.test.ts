/**
 * The MCP server (`mcp/strummy-server`) compiles on its own and keeps a copy of
 * `cleanSearchTerm`. This test keeps the two copies identical: if it fails,
 * change both files together.
 */
import { cleanSearchTerm as mcpCleanSearchTerm } from '../../mcp/strummy-server/src/filter-pattern';
import { cleanSearchTerm } from './filter-pattern';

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
];

describe('cleanSearchTerm parity: app vs MCP server', () => {
  it.each(INPUTS)('cleans %p the same way', (input) => {
    expect(mcpCleanSearchTerm(input)).toBe(cleanSearchTerm(input));
  });

  it('strips the same set of characters', () => {
    const printable = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
    expect(mcpCleanSearchTerm(printable)).toBe(cleanSearchTerm(printable));
  });
});
