import { useLayoutEffect, useRef, type ReactNode } from 'react';

const MOTION_QUERY = '(prefers-reduced-motion: reduce)';
/** Only the first few surfaces are animated; more would feel slow and cost layout time. */
const MAX_SURFACES = 12;

export interface PageMotionProps {
  children: ReactNode;
  /** The animation replays whenever this changes, for example the current path. It hides the page for a moment, which drops keyboard focus. */
  routeKey: string;
  /** CSS selector of the panels that fade in one after another inside the page. */
  surfaceSelector: string;
}

/** Fades a page in when its route changes, then its panels one by one. Does nothing for people who ask for reduced motion. */
export function PageMotion({ children, routeKey, surfaceSelector }: PageMotionProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || window.matchMedia(MOTION_QUERY).matches) return undefined;

    let ctx: { revert: () => void } | undefined;
    let cancelled = false;

    void import('gsap').then(({ default: gsap }) => {
      if (cancelled || !root.isConnected) return;
      ctx = gsap.context(() => {
        const surfaces = gsap.utils
          .toArray<HTMLElement>(surfaceSelector, root)
          .slice(0, MAX_SURFACES);
        const timeline = gsap.timeline({ defaults: { ease: 'power2.out' } });
        timeline.fromTo(
          root,
          { autoAlpha: 0, y: 10 },
          { autoAlpha: 1, y: 0, duration: 0.24, clearProps: 'opacity,visibility,transform' },
        );
        if (surfaces.length > 0) {
          timeline.fromTo(
            surfaces,
            { autoAlpha: 0, y: 12 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.28,
              stagger: 0.035,
              clearProps: 'opacity,visibility,transform',
            },
            '-=0.12',
          );
        }
      }, root);
    });

    return () => {
      cancelled = true;
      ctx?.revert();
    };
  }, [routeKey, surfaceSelector]);

  return (
    <div className="page-motion" ref={rootRef}>
      {children}
    </div>
  );
}
