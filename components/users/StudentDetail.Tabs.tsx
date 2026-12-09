'use client';

import type { StudentTabKey } from './student-detail-tab.helpers';

export type StudentTabItem = { key: StudentTabKey; label: string; count?: number };

type Props = {
  tabs: readonly StudentTabItem[];
  active: StudentTabKey;
  onSelect: (key: StudentTabKey) => void;
  ariaLabel: string;
};

/** Tab strip of the student card; scrolls sideways on a phone (`.ui-tabs`). */
export const StudentDetailTabs = ({ tabs, active, onSelect, ariaLabel }: Props) => (
  <div className="ui-tabs" role="tablist" aria-label={ariaLabel}>
    {tabs.map((tab) => (
      <button
        key={tab.key}
        type="button"
        role="tab"
        aria-selected={active === tab.key}
        className={`ui-tab${active === tab.key ? ' is-active' : ''}`}
        onClick={() => onSelect(tab.key)}
      >
        {tab.label}
        {tab.count !== undefined && <span className="ui-tab-count">{tab.count}</span>}
      </button>
    ))}
  </div>
);
