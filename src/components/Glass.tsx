import { motion } from "motion/react";
import type { ReactNode } from "react";
import { fadeScale } from "../lib/motion";

interface GlassProps {
  children: ReactNode;
  className?: string;
  /** Disable the entrance animation (e.g. when parent controls it). */
  static?: boolean;
}

/**
 * Frosted glass panel — the core surface of the app's glassmorphism look.
 */
export function Glass({ children, className = "", static: noAnim }: GlassProps) {
  return (
    <motion.div
      variants={noAnim ? undefined : fadeScale}
      initial={noAnim ? undefined : "initial"}
      animate={noAnim ? undefined : "animate"}
      exit={noAnim ? undefined : "exit"}
      className={
        "rounded-3xl border border-white/15 bg-white/10 shadow-2xl " +
        "backdrop-blur-2xl ring-1 ring-white/5 " +
        className
      }
    >
      {children}
    </motion.div>
  );
}
