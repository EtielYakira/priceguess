import { useSpring, useTrail, config as springConfig } from "@react-spring/web";
import { useCallback, useState } from "react";

// ── Spring config presets ──
export const SPRING_CONFIGS = {
  bouncy: { tension: 300, friction: 10 },
  snappy: { tension: 400, friction: 22 },
  gentle: { tension: 170, friction: 26 },
  wobbly: { tension: 180, friction: 12 },
  stiff: springConfig.stiff,
  default: springConfig.default,
} as const;

// ── Fade + slide-up entrance (replaces CSS float-in) ──
export function useSpringIn(delay = 0) {
  return useSpring({
    from: { opacity: 0, transform: "translateY(20px) scale(0.97)" },
    to: { opacity: 1, transform: "translateY(0px) scale(1)" },
    config: SPRING_CONFIGS.bouncy,
    delay,
  });
}

// ── Animate a number counting up ──
export function useCountUp(
  target: number,
  opts?: { decimals?: number; config?: typeof SPRING_CONFIGS.snappy },
) {
  const { val } = useSpring({
    val: target,
    from: { val: 0 },
    config: opts?.config || SPRING_CONFIGS.snappy,
  });
  const decimals = opts?.decimals ?? 2;
  return val.to((v) => v.toFixed(decimals));
}

// ── Scale bounce on trigger ──
export function useScaleBounce() {
  const [active, setActive] = useState(false);
  const style = useSpring({
    transform: active ? "scale(0.92)" : "scale(1)",
    config: SPRING_CONFIGS.bouncy,
  });
  const trigger = useCallback(() => {
    setActive(true);
    setTimeout(() => setActive(false), 120);
  }, []);
  return [style, trigger] as const;
}

// ── Staggered list entrance ──
export function useStaggeredList(count: number) {
  return useTrail(count, {
    from: { opacity: 0, transform: "translateY(12px)" },
    to: { opacity: 1, transform: "translateY(0px)" },
    config: SPRING_CONFIGS.snappy,
  });
}

// ── Pop-in scale animation (for overlays, badges) ──
export function usePopIn(delay = 0) {
  return useSpring({
    from: { opacity: 0, transform: "scale(0.6)" },
    to: { opacity: 1, transform: "scale(1)" },
    config: SPRING_CONFIGS.bouncy,
    delay,
  });
}

// ── Pulse loop (for emojis, icons) ──
export function usePulseLoop() {
  return useSpring({
    from: { transform: "scale(1)" },
    to: { transform: "scale(1.15)" },
    config: { tension: 200, friction: 15 },
    loop: { reverse: true },
  });
}

// ── Number spring (for countdown, scores) ──
export function useNumberSpring(value: number) {
  const style = useSpring({
    from: { opacity: 0, transform: "scale(1.4)" },
    to: { opacity: 1, transform: "scale(1)" },
    config: SPRING_CONFIGS.bouncy,
    reset: true,
    key: value,
  });
  return style;
}

// ── Slide in from side ──
export function useSlideIn(direction: "left" | "right" = "right", delay = 0) {
  const x = direction === "right" ? 30 : -30;
  return useSpring({
    from: { opacity: 0, transform: `translateX(${x}px)` },
    to: { opacity: 1, transform: "translateX(0px)" },
    config: SPRING_CONFIGS.snappy,
    delay,
  });
}
