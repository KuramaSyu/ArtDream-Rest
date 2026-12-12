import type { RateHint } from "./types";

export const WIDE_RATE_HINTS: readonly RateHint[] = [
  {
    key: "1",
    label: "left",
    description: "You like the left image a lot more.",
    emphasis: "a lot",
  },
  {
    key: "2",
    label: "left-ish",
    description: "You like the left image a little more.",
    emphasis: "a little",
  },
  { key: "3", label: "even", description: "You can't really decide." },
  {
    key: "4",
    label: "right-ish",
    description: "You like the right image a little more.",
    emphasis: "a little",
  },
  {
    key: "5",
    label: "right",
    description: "You like the right image a lot more.",
    emphasis: "a lot",
  },
];

export const NARROW_RATE_HINTS: readonly RateHint[] = [
  {
    key: "1",
    label: "top",
    description: "You like the upper image a lot more.",
    emphasis: "a lot",
  },
  {
    key: "2",
    label: "top-ish",
    description: "You like the upper image a little more.",
    emphasis: "a little",
  },
  { key: "3", label: "even", description: "You can't really decide." },
  {
    key: "4",
    label: "bottom-ish",
    description: "You like the bottom image a little more.",
    emphasis: "a little",
  },
  {
    key: "5",
    label: "bottom",
    description: "You like the bottom image a lot more.",
    emphasis: "a lot",
  },
];
