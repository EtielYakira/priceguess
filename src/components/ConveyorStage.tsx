import type { ReactNode } from "react";

/**
 * Wraps the product card with a supermarket conveyor belt. The animation is
 * driven purely by CSS — the `.conveyor-slide` keyframes are gated on
 * `html[data-animations="on"]` (set pre-paint by BaseLayout's anti-FOUC
 * script), so there is no hydration flicker. When animations are off the
 * rule doesn't match and the product renders in place; the belt decoration
 * below is hidden via CSS.
 *
 * SEO note: the belt is decorative and `aria-hidden`. The product markup
 * inside is the same whether animations are on or off, so crawlers see the
 * full content regardless.
 */
export default function ConveyorStage({ children }: { children: ReactNode }) {
  return (
    <div className="relative pb-3">
      <div className="conveyor-slide">{children}</div>

      {/* Belt underneath the card (hidden when animations are off) */}
      <div
        aria-hidden="true"
        className="conveyor-belt-container relative mt-1 flex h-3 items-center overflow-hidden rounded-full"
      >
        <div className="conveyor-roller absolute start-0 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full" />
        <div className="conveyor-belt h-2 flex-1 rounded-sm" />
        <div className="conveyor-roller absolute end-0 top-1/2 h-4 w-4 -translate-y-1/2 rounded-full" />
      </div>
    </div>
  );
}
