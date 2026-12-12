import { Box, Divider, Typography } from "@mui/material";
import type { RateHint } from "../types";
import { HintDescription } from "./HintDescription";
import { Keycap } from "./Keycap";

type DuelPanelProps = {
  leftName: string;
  rightName: string;
  zone: number | null;
  hints: readonly RateHint[];
};

/** Compact verdict readout below the artwork. Voting happens directly on the
 *  image zones, so there are intentionally no separate vote buttons here. */
export function DuelPanel({ leftName, rightName, zone, hints }: DuelPanelProps) {
  const activeHint = zone !== null ? hints[zone - 1] : null;

  return (
    <>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
        }}
      >
        <Typography noWrap sx={{ fontSize: "0.85rem", fontWeight: 600, opacity: 0.8 }}>
          {leftName}
        </Typography>
        <Box sx={{ flexShrink: 0, textAlign: "center" }}>
          <Typography
            className="display"
            sx={{ fontSize: { xs: "1rem", sm: "1.2rem" }, fontWeight: 620 }}
          >
            {activeHint ? activeHint.label : "choose a verdict"}
          </Typography>
          <Typography sx={{ fontSize: "0.68rem", letterSpacing: "0.14em", opacity: 0.55 }}>
            {zone !== null ? `${zone}/5` : "1 — 5"}
          </Typography>
        </Box>
        <Typography
          noWrap
          sx={{ fontSize: "0.85rem", fontWeight: 600, opacity: 0.8, textAlign: "right" }}
        >
          {rightName}
        </Typography>
      </Box>

      <Box
        aria-label="Keyboard shortcuts"
        sx={{
          display: { xs: "none", md: "flex" },
          flexWrap: "wrap",
          alignItems: "center",
          columnGap: 1.4,
          rowGap: 1,
          mt: 1.2,
        }}
      >
        <Typography sx={{ fontSize: "0.7rem", color: "text.secondary", opacity: 0.65 }}>
          Click the artwork for 1–5
        </Typography>
        <Divider orientation="vertical" flexItem sx={{ opacity: 0.2, alignSelf: "stretch" }} />
        <Typography sx={{ fontSize: "0.7rem", color: "text.secondary", opacity: 0.65 }}>
          Keys 1–5 rate
        </Typography>
        <Divider orientation="vertical" flexItem sx={{ opacity: 0.2, alignSelf: "stretch" }} />
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.6 }}>
          <Keycap>←</Keycap>
          <Keycap>→</Keycap>
          <Typography sx={{ fontSize: "0.7rem", color: "text.secondary", opacity: 0.8 }}>
            soft pick
          </Typography>
        </Box>
      </Box>
      <Typography
        sx={{
          display: { xs: "block", md: "none" },
          mt: 1.2,
          fontSize: "0.76rem",
          color: "text.secondary",
          opacity: 0.72,
        }}
      >
        Tap a row on an artwork to rate it.
      </Typography>
    </>
  );
}

export function HintList({ hints }: { hints: readonly RateHint[] }) {
  return (
    <Box sx={{ display: "grid", gap: 1 }}>
      {hints.map((hint) => (
        <Box key={hint.key}>
          <Typography
            sx={{
              fontSize: "0.72rem",
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
            }}
          >
            {hint.label}
          </Typography>
          <Typography
            sx={{
              fontSize: { xs: "0.78rem", sm: "0.84rem" },
              color: "text.secondary",
              lineHeight: 1.3,
            }}
          >
            <HintDescription hint={hint} />
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
