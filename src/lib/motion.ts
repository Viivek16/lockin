// Shared Framer Motion (motion/react) presets so animations feel like one system.
import type { Variants, Transition } from "motion/react";

export const spring: Transition = { type: "spring", stiffness: 260, damping: 24 };

export const fadeScale: Variants = {
  initial: { opacity: 0, scale: 0.96 },
  animate: { opacity: 1, scale: 1, transition: spring },
  exit: { opacity: 0, scale: 0.96, transition: { duration: 0.15 } },
};

export const fadeUp: Variants = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0, transition: spring },
  exit: { opacity: 0, y: -8, transition: { duration: 0.15 } },
};

// Staggered container for lists/steps.
export const stagger: Variants = {
  animate: { transition: { staggerChildren: 0.06 } },
};

// Horizontal shake for a wrong answer.
export const shake: Variants = {
  idle: { x: 0 },
  shake: { x: [0, -10, 10, -8, 8, -4, 4, 0], transition: { duration: 0.45 } },
};
