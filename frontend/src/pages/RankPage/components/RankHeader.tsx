import { Box, Button, Chip, Typography, alpha, useTheme } from "@mui/material";
import {
  HelpOutlineRounded,
  SwapHorizRounded,
  TuneRounded,
  VisibilityOffRounded,
} from "@mui/icons-material";

type Props = {
  setName?: string;
  setSlug?: string;
  anonymized: boolean;
  filtersActive: boolean;
  loading: boolean;
  voting: boolean;
  onOpenFilters: () => void;
  onSkip: () => void;
  onShowGuide: () => void;
};

export function RankHeader({
  setName,
  setSlug,
  anonymized,
  filtersActive,
  loading,
  voting,
  onOpenFilters,
  onSkip,
  onShowGuide,
}: Props) {
  const theme = useTheme();
  const text = theme.palette.text.primary;

  return (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "flex-end",
        justifyContent: "space-between",
        gap: 2,
        mb: { xs: 2.5, md: 3.5 },
      }}
    >
      <Box>
        <Typography
          className="display"
          sx={{
            fontSize: "clamp(2rem, 4.6vw, 3.4rem)",
            lineHeight: 1,
            fontWeight: 640,
          }}
        >
          Which is better?
        </Typography>
        {(setName || setSlug) && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ mt: 0.8, fontWeight: 600, letterSpacing: "0.02em" }}
          >
            Set: {setName || setSlug}
            {setSlug && setName && !setName.toLowerCase().startsWith(setSlug) ? ` (#${setSlug})` : ""}
          </Typography>
        )}
      </Box>
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
        {anonymized && (
          <Chip
            size="small"
            icon={<VisibilityOffRounded sx={{ fontSize: 16 }} />}
            label="authors anonymized"
            sx={{ background: alpha(text, 0.08), opacity: 0.8 }}
          />
        )}
        <Button
          size="small"
          startIcon={<TuneRounded />}
          onClick={onOpenFilters}
          sx={{ textTransform: "none", fontWeight: 600 }}
        >
          Source{filtersActive ? " ✓" : ""}
        </Button>
        <Button
          size="small"
          startIcon={<SwapHorizRounded />}
          onClick={onSkip}
          disabled={loading || voting}
          sx={{ textTransform: "none", fontWeight: 600 }}
        >
          Skip pair
        </Button>
        <Button
          size="small"
          startIcon={<HelpOutlineRounded />}
          aria-label="Show ranking instructions"
          onClick={onShowGuide}
          sx={{ textTransform: "none", fontWeight: 600 }}
        >
          How it works
        </Button>
      </Box>
    </Box>
  );
}
