// Gate: a screen that builds its own table from components/ui/table instead of
// rendering the one list primitive, DataList (components/shared/DataList). Owner
// decision 2026-12-09: every list in the app looks the same — same card shell,
// header strip, rows, mobile collapse, empty state and pager. Only the shared
// list primitives may import the shadcn Table parts. One item per importing file.
import { screenFiles } from './ui-scan.mjs';

const TABLE_IMPORT = /from\s+['"]@\/components\/ui\/(table|sortable-table-head)['"]/;
// The list primitives themselves (they compose the shadcn table parts).
const PRIMITIVES = /^components\/shared\/(DataList|data-list)[.\w-]*\.tsx$/;

const gate = {
  id: 'ui-list-table',
  title: 'Screen builds its own table instead of using DataList',
  why: 'Render lists with DataList (components/shared/DataList): give it a column template and cells; header strip, rows, hover, selection, mobile collapse and the empty state come from it. Page chrome: ListPageHeader, ListFilters, ListPagination, EmptyState, ListSkeleton. Need sorting or another row type? Extend DataList itself, so every list gets it.',
  collect(repoRoot) {
    return screenFiles(repoRoot)
      .filter(({ file, text }) => !PRIMITIVES.test(file) && TABLE_IMPORT.test(text))
      .map(({ file }) => file)
      .sort();
  },
};

export default gate;
