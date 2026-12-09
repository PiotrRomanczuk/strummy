'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

type Sections = {
  /** Empty until the reader scrolls or picks an entry: the first one is current. */
  active: string;
  setActive: (id: string) => void;
  register: (id: string, element: HTMLElement) => () => void;
};

const SectionsContext = createContext<Sections>({
  active: '',
  setActive: () => undefined,
  register: () => () => undefined,
});

export const useDocumentSections = () => useContext(SectionsContext);

/** Follows the section being read: the last one whose top passed under the header. */
export const DocumentSections = ({ children }: { children: React.ReactNode }) => {
  const elements = useRef(new Map<string, HTMLElement>());
  const [active, setActive] = useState('');

  const register = useCallback((id: string, element: HTMLElement) => {
    elements.current.set(id, element);
    return () => void elements.current.delete(id);
  }, []);

  useEffect(() => {
    const update = () => {
      const entries = [...elements.current];
      const passed = entries.filter(([, element]) => element.getBoundingClientRect().top <= 120);
      const bottom = window.innerHeight + window.scrollY;
      const atEnd = window.scrollY > 0 && bottom >= document.documentElement.scrollHeight - 2;
      setActive((atEnd ? entries : passed).at(-1)?.[0] ?? '');
    };
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <SectionsContext.Provider value={{ active, setActive, register }}>
      {children}
    </SectionsContext.Provider>
  );
};

/** One section of a document, reachable from the table of contents. */
export const DocumentSection = ({
  id,
  heading,
  children,
}: {
  id: string;
  heading: string;
  children: React.ReactNode;
}) => {
  const { register } = useDocumentSections();
  const ref = useRef<HTMLElement>(null);

  useEffect(() => (ref.current ? register(id, ref.current) : undefined), [id, register]);

  return (
    <section ref={ref} id={id} className="mt-8 border-t border-[var(--rule)] pt-5">
      <h2 className="mb-2.5 font-[family-name:var(--mono)] text-[11px] font-medium tracking-[.14em] text-[var(--ink-4)] uppercase">
        {heading}
      </h2>
      <div className="space-y-3 text-[14px] leading-[1.7] text-[var(--ink-2)]">{children}</div>
    </section>
  );
};
