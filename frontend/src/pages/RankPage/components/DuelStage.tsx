import { Box, alpha, useTheme } from "@mui/material";
import { AnimatePresence, motion } from "framer-motion";
import type { ImageItem } from "../../../api/types";
import type { RateHint, RatingSource, Side } from "../types";
import { DuelPanel } from "./DuelPanel";
import { RankImageCard } from "./RankImageCard";
import { TapGridOverlay } from "./TapGridOverlay";
import { useDuelPointer } from "./DuelStage.hooks";

type Props = {
  pair: ImageItem[];
  picked: Side | null;
  activeZone: number | null;
  activeSide: Side | null;
  hideAuthors: boolean;
  voting: boolean;
  guideOpen: boolean;
  isWideLayout: boolean;
  rateHints: readonly RateHint[];
  leftName: string;
  rightName: string;
  ratingFromPoint: (clientX: number, clientY: number, element: HTMLElement) => number;
  onPreview: (zone: number | null) => void;
  onRate: (rating: number, source: RatingSource) => void;
  onOpenFullscreen: (item: ImageItem) => void;
};

export function DuelStage({
  pair,
  picked,
  activeZone,
  activeSide,
  hideAuthors,
  voting,
  guideOpen,
  isWideLayout,
  rateHints,
  leftName,
  rightName,
  ratingFromPoint,
  onPreview,
  onRate,
  onOpenFullscreen,
}: Props) {
  const theme = useTheme();
  const text = theme.palette.text.primary;
  const black = theme.palette.common.black;
  const pointer = useDuelPointer({
    disabled: voting || guideOpen,
    ratingFromPoint,
    onPreview,
    onRate: (rating) => onRate(rating, "five-area"),
  });

  return (
    <>
      <AnimatePresence mode="wait">
        <motion.div
          key={pair.map((item) => item.id).join("-")}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16, scale: 0.985 }}
          transition={{ duration: 0.42, ease: [0.2, 0.9, 0.2, 1] }}
        >
          <Box
            onClick={pointer.handleClick}
            onMouseMove={pointer.handleMouseMove}
            onMouseLeave={pointer.handleMouseLeave}
            onPointerDown={pointer.handlePointerDown}
            sx={{
              position: "relative",
              cursor: voting ? "default" : "pointer",
              touchAction: "pan-y",
            }}
          >
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                gap: { xs: 2, md: 3 },
              }}
            >
              {pair.map((item, index) => {
                const side: Side = index === 0 ? "left" : "right";
                return (
                  <RankImageCard
                    key={item.id}
                    item={item}
                    side={side}
                    isPicked={picked === side}
                    isActive={activeSide === side}
                    activeZone={activeZone}
                    hideAuthor={hideAuthors}
                    onOpenFullscreen={onOpenFullscreen}
                  />
                );
              })}
            </Box>

            {guideOpen && <TapGridOverlay hints={rateHints} isWideLayout={isWideLayout} />}
          </Box>
        </motion.div>
      </AnimatePresence>

      <Box
        sx={{
          display: { xs: "none", md: "block" },
          mt: { xs: 2.5, md: 3 },
          borderRadius: 5,
          p: { xs: 2.2, sm: 3 },
          opacity: voting ? 0.75 : 1,
          transition: "opacity 200ms ease",
          background: alpha(theme.palette.background.paper, 0.72),
          border: `1px solid ${alpha(text, 0.12)}`,
          boxShadow: `0 16px 44px ${alpha(black, 0.3)}, inset 0 1px 0 ${alpha(text, 0.05)}`,
        }}
      >
        <DuelPanel
          leftName={leftName}
          rightName={rightName}
          zone={activeZone}
          hints={rateHints}
        />
      </Box>
    </>
  );
}
