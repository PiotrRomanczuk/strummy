/** Fire a little before the element's top reaches the bottom edge, so the entrance is seen. */
const ROOT_MARGIN = '0px 0px -12% 0px';

type Handlers = {
  /** The element is below the screen: safe to put it in its "before" state unseen. */
  onArm?: () => void;
  /** The armed element scrolled into view. Called once. */
  onEnter: () => void;
};

/**
 * Entrance on scroll, only for what the visitor has not seen yet. An element
 * already on screen when this runs (painted from the server's HTML) is left
 * alone: hiding it to animate it back in would be a flash. Returns the cleanup,
 * or nothing when the element was not armed.
 */
export const armBelowFold = (el: Element, { onArm, onEnter }: Handlers) => {
  if (typeof IntersectionObserver === 'undefined') return;
  if (el.getBoundingClientRect().top < window.innerHeight) return;

  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      onEnter();
    },
    { rootMargin: ROOT_MARGIN }
  );
  onArm?.();
  observer.observe(el);
  return () => observer.disconnect();
};
