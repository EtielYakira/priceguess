import { useSpring, useTrail, config as springConfig } from "@react-spring/web";
import { useCallback, useState } from "react";
import { useAnimationsEnabled } from "../lib/animation-settings";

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
  const enabled = useAnimationsEnabled();
  return useSpring({
    from: { opacity: 0, transform: "translateY(20px) scale(0.97)" },
    to: { opacity: 1, transform: "translateY(0px) scale(1)" },
    config: SPRING_CONFIGS.bouncy,
    delay,
    immediate: !enabled,
  });
}

// ── Animate a number counting up ──
export function useCountUp(
  target: number,
  opts?: { decimals?: number; config?: typeof SPRING_CONFIGS.snappy },
) {
  const enabled = useAnimationsEnabled();
  const { val } = useSpring({
    val: target,
    from: { val: 0 },
    config: opts?.config || SPRING_CONFIGS.snappy,
    immediate: !enabled,
  });
  const decimals = opts?.decimals ?? 2;
  return val.to((v) => v.toFixed(decimals));
}

// ── Scale bounce on trigger ──
export function useScaleBounce() {
  const enabled = useAnimationsEnabled();
  const [active, setActive] = useState(false);
  const style = useSpring({
    transform: active ? "scale(0.92)" : "scale(1)",
    config: SPRING_CONFIGS.bouncy,
    immediate: !enabled,
  });
  const trigger = useCallback(() => {
    setActive(true);
    setTimeout(() => setActive(false), 120);
  }, []);
  return [style, trigger] as const;
}

// ── Staggered list entrance ──
export function useStaggeredList(count: number) {
  const enabled = useAnimationsEnabled();
  return useTrail(count, {
    from: { opacity: 0, transform: "translateY(12px)" },
    to: { opacity: 1, transform: "translateY(0px)" },
    config: SPRING_CONFIGS.snappy,
    immediate: !enabled,
  });
}

// ── Pop-in scale animation (for overlays, badges) ──
export function usePopIn(delay = 0) {
  const enabled = useAnimationsEnabled();
  return useSpring({
    from: { opacity: 0, transform: "scale(0.6)" },
    to: { opacity: 1, transform: "scale(1)" },
    config: SPRING_CONFIGS.bouncy,
    delay,
    immediate: !enabled,
  });
}

// ── Pulse loop (for emojis, icons) ──
export function usePulseLoop() {
  const enabled = useAnimationsEnabled();
  return useSpring({
    from: { transform: "scale(1)" },
    to: { transform: "scale(1.15)" },
    config: { tension: 200, friction: 15 },
    loop: enabled ? { reverse: true } : false,
    immediate: !enabled,
  });
}

// ── Number spring (for countdown, scores) ──
export function useNumberSpring(value: number) {
  const enabled = useAnimationsEnabled();
  const style = useSpring({
    from: { opacity: 0, transform: "scale(1.4)" },
    to: { opacity: 1, transform: "scale(1)" },
    config: SPRING_CONFIGS.bouncy,
    reset: true,
    key: value,
    immediate: !enabled,
  });
  return style;
}

// ── Slide in from side ──
export function useSlideIn(direction: "left" | "right" = "right", delay = 0) {
  const enabled = useAnimationsEnabled();
  const x = direction === "right" ? 30 : -30;
  return useSpring({
    from: { opacity: 0, transform: `translateX(${x}px)` },
    to: { opacity: 1, transform: "translateX(0px)" },
    config: SPRING_CONFIGS.snappy,
    delay,
    immediate: !enabled,
  });
}
