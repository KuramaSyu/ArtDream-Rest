import { Box, Typography, alpha, useTheme } from "@mui/material";
import { AdsClickRounded, TouchAppRounded } from "@mui/icons-material";
import type { RateHint } from "../types";
import { HintDescription } from "./HintDescription";

type Props = {
  hints: readonly RateHint[];
  isWideLayout: boolean;
};

/** The visible five-zone grid that sits over the artwork while the guide is
 *  open. Desktop columns and mobile rows both map to ratings 1–5. */
export function TapGridOverlay({ hints, isWideLayout }: Props) {
  const theme = useTheme();
  const text = theme.palette.text.primary;

  return (
    <Box
      role="dialog"
      aria-modal="true"
      aria-label="How five-zone ranking works"
      sx={{
        position: "absolute",
        inset: 0,
        zIndex: 6,
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        borderRadius: "22px",
        overflow: "hidden",
        background: alpha(theme.palette.background.default, 0.42),
      }}
    >
      {hints.map((hint, index) => (
        <Box
          key={hint.key}
          sx={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: { xs: 0.5, md: 0.6 },
            border: `1.5px solid ${alpha(text, 0.3)}`,
            background: index % 2 === 0 ? alpha(text, 0.07) : alpha(text, 0.03),
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.5,
              color: alpha(text, 0.72),
            }}
          >
            {isWideLayout ? (
              <AdsClickRounded sx={{ fontSize: { xs: 16, md: 18 } }} />
            ) : (
              <TouchAppRounded sx={{ fontSize: 16 }} />
            )}
            <Typography
              sx={{
                fontSize: { xs: "0.82rem", md: "0.9rem" },
                fontWeight: 750,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: alpha(text, 0.9),
                whiteSpace: "nowrap",
              }}
            >
              {hint.label}
            </Typography>
          </Box>
          <Typography
            sx={{
              maxWidth: { xs: 180, md: 200 },
              px: 0.6,
              fontSize: { xs: "0.62rem", md: "0.68rem" },
              lineHeight: 1.25,
              textAlign: "center",
              color: alpha(text, 0.62),
            }}
          >
            <HintDescription hint={hint} />
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
