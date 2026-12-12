import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Drawer,
  Typography,
  alpha,
  useTheme,
} from "@mui/material";
import { ExpandMoreRounded } from "@mui/icons-material";
import type { RateHint } from "../types";
import { HintList } from "./DuelPanel";

type Props = {
  open: boolean;
  hints: readonly RateHint[];
  isWideLayout: boolean;
  onClose: () => void;
};

export function RankGuideDrawer({ open, hints, isWideLayout, onClose }: Props) {
  const theme = useTheme();
  const text = theme.palette.text.primary;
  const black = theme.palette.common.black;

  return (
    <Drawer
      anchor="bottom"
      open={open}
      // The guide must be acknowledged explicitly: no click-away or Esc.
      disableEscapeKeyDown
      slotProps={{
        backdrop: {
          sx: { backgroundColor: "transparent", backdropFilter: "none" },
        },
      }}
      PaperProps={{
        sx: {
          width: "100%",
          maxWidth: { sm: 560, md: 680 },
          mx: "auto",
          overflow: "hidden",
          border: `1px solid ${alpha(text, 0.16)}`,
          borderBottom: "none",
          borderTopLeftRadius: { xs: 28, sm: 34 },
          borderTopRightRadius: { xs: 28, sm: 34 },
          background: alpha(theme.palette.background.default, 0.7),
          backgroundImage: "none",
          boxShadow: `0 -24px 70px ${alpha(black, 0.6)}`,
          p: { xs: 2.4, sm: 3.4 },
          pb: { xs: "calc(24px + env(safe-area-inset-bottom))", sm: 3.4 },
        },
      }}
    >
      <Box
        sx={{
          width: 46,
          height: 4,
          borderRadius: 99,
          mx: "auto",
          mb: 2.2,
          background: alpha(text, 0.24),
        }}
      />
      <Typography
        className="display"
        sx={{
          fontSize: { xs: "1.9rem", sm: "2.4rem" },
          lineHeight: 1.02,
          fontWeight: 650,
          textAlign: "center",
          mb: 2.2,
        }}
      >
        {isWideLayout ? "Click a column to rate" : "Tap a row to rate"}
      </Typography>
      <Accordion
        disableGutters
        elevation={0}
        sx={{
          mb: 2.4,
          borderRadius: "14px !important",
          background: alpha(text, 0.035),
          border: `1px solid ${alpha(text, 0.08)}`,
          "&::before": { display: "none" },
          "&.Mui-expanded": { margin: 0 },
        }}
      >
        <AccordionSummary
          expandIcon={<ExpandMoreRounded sx={{ fontSize: 20 }} />}
          sx={{
            minHeight: 0,
            px: 1.3,
            "& .MuiAccordionSummary-content": { my: 1 },
            "&.Mui-expanded": { minHeight: 0 },
          }}
        >
          <Typography
            sx={{
              fontSize: "0.78rem",
              fontWeight: 700,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
            }}
          >
            Help
          </Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 0, px: 1.3, pb: 1.2 }}>
          <HintList hints={hints} />
        </AccordionDetails>
      </Accordion>
      <Button
        fullWidth
        size="large"
        variant="contained"
        disableElevation
        onClick={onClose}
        sx={{
          borderRadius: 99,
          py: 1.3,
          fontSize: "1rem",
          fontWeight: 700,
          textTransform: "none",
        }}
      >
        Got it
      </Button>
    </Drawer>
  );
}
