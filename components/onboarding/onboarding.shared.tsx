/**
 * Presentational form primitives for the onboarding wizard.
 * Client-safe: no server-only imports, so client steps can render them freely.
 * Interaction/focus styling lives in the `ui-onb-*` classes in
 * app/design-tokens.css — never inline.
 */
import type { ReactNode } from 'react';

export const OnbHeader = ({
  eyebrow,
  title,
  sub,
}: {
  eyebrow: string;
  title: ReactNode;
  sub?: string;
}) => (
  <div className="mb-7">
    <div className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.14em] text-[var(--ink-4)]">
      {eyebrow}
    </div>
    <h1 className="mb-1.5 mt-1.5 font-[family-name:var(--serif)] text-[25px] font-normal leading-[1.12] tracking-[-0.02em] lg:text-[32px]">
      {title}
    </h1>
    {sub && (
      <p className="m-0 max-w-[520px] text-[14px] leading-normal text-[var(--ink-3)]">{sub}</p>
    )}
  </div>
);

/** A question above a control group (design v2 `onb-q`): label plus a muted hint. */
export const OnbQuestion = ({ label, hint }: { label: string; hint?: string }) => (
  <div className="mb-2.5 mt-[22px] first:mt-0 text-[13px] font-medium text-[var(--ink)]">
    {label}
    {hint && <span className="ml-1.5 font-normal text-[var(--ink-4)]">{hint}</span>}
  </div>
);

export const OnbField = ({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) => (
  <div style={{ marginBottom: 18 }}>
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        marginBottom: 6,
      }}
    >
      <label
        style={{
          fontFamily: 'var(--mono)',
          fontSize: 11,
          color: 'var(--ink-3)',
          textTransform: 'uppercase',
          letterSpacing: '.12em',
          fontWeight: 500,
        }}
      >
        {label}
      </label>
      {hint && (
        <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-4)' }}>
          {hint}
        </span>
      )}
    </div>
    {children}
  </div>
);

const controlBase: React.CSSProperties = {
  width: '100%',
  padding: '12px 14px',
  border: '1px solid var(--rule)',
  borderRadius: 8,
  background: 'var(--card)',
  fontFamily: 'var(--sans)',
  fontSize: 15,
  color: 'var(--ink)',
  boxSizing: 'border-box',
};

export const OnbInput = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input {...props} className="ui-onb-input" style={{ ...controlBase, ...props.style }} />
);

export const OnbTextArea = (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea
    {...props}
    className="ui-onb-input"
    style={{ ...controlBase, resize: 'vertical', minHeight: 88, ...props.style }}
  />
);

export const OnbSelect = (props: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...props} className="ui-onb-input" style={{ ...controlBase, ...props.style }}>
    {props.children}
  </select>
);
