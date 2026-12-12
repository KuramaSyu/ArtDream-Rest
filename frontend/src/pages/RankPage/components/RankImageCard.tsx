import { Box, IconButton, Tooltip, Typography, alpha, useTheme } from "@mui/material";
import { AutoAwesomeRounded, FullscreenRounded } from "@mui/icons-material";
import { motion } from "framer-motion";
import { imageVariant } from "../../../api/client";
import type { ImageItem } from "../../../api/types";
import type { Side } from "../types";

type Props = {
  item: ImageItem;
  side: Side;
  isPicked: boolean;
  isActive: boolean;
  activeZone: number | null;
  hideAuthor: boolean;
  onOpenFullscreen: (item: ImageItem) => void;
};

export function RankImageCard({
  item,
  side,
  isPicked,
  isActive,
  activeZone,
  hideAuthor,
  onOpenFullscreen,
}: Props) {
  const theme = useTheme();
  const text = theme.palette.text.primary;
  const black = theme.palette.common.black;
  const cardLabel = item.title || (hideAuthor ? "this artwork" : item.author);
  // Tilt the artwork the palette follows: 1/2 leans left, 4/5 leans right,
  // 3 stays upright. Deliberately gentle.
  const tilt =
    isActive && activeZone !== null
      ? (activeZone - 3) * 0.8
      : isPicked
        ? side === "left"
          ? -1.2
          : 1.2
        : 0;

  return (
    <motion.div
      animate={{ rotate: tilt }}
      transition={{ type: "spring", stiffness: 240, damping: 20 }}
      style={{ position: "relative" }}
    >
      <Box
        className="image-frame rank-image-card"
        sx={{
          height: {
            xs: "clamp(240px, 38vh, 380px)",
            md: "clamp(340px, 50vh, 560px)",
          },
          border: `2px solid ${alpha(text, isActive ? 0.3 : 0.12)}`,
          // The artwork being judged keeps a clean edge: no drop shadow and no
          // darkening overlay.
          boxShadow: isActive ? "none" : `0 24px 70px ${alpha(black, 0.45)}`,
          "&::after": {
            background: `linear-gradient(180deg, transparent 30%, ${alpha(black, 0.72)})`,
            opacity: isActive ? 0 : 0.5,
          },
          "&:hover::after": { opacity: isActive ? 0 : 1 },
          "&:focus-visible": {
            boxShadow: `0 0 0 3px ${alpha(text, 0.75)}, 0 24px 70px ${alpha(black, 0.5)}`,
          },
        }}
      >
        <img
          src={imageVariant(item.url, { h: 720, quality: 82 })}
          alt={item.title || (hideAuthor ? "Artwork" : `Artwork by ${item.author}`)}
          draggable={false}
          decoding="async"
          fetchPriority="high"
        />

        <Tooltip title="View fullscreen">
          <IconButton
            size="small"
            aria-label={`View ${cardLabel} fullscreen`}
            onClick={(event) => {
              event.stopPropagation();
              onOpenFullscreen(item);
            }}
            onKeyDown={(event) => event.stopPropagation()}
            sx={{
              position: "absolute",
              top: 12,
              right: 12,
              zIndex: 4,
              color: text,
              background: alpha(theme.palette.background.default, 0.62),
              "&:hover": { background: alpha(theme.palette.background.default, 0.9) },
            }}
          >
            <FullscreenRounded fontSize="small" />
          </IconButton>
        </Tooltip>

        {isPicked && (
          <Box className="pick-hint" sx={{ opacity: 1, transform: "none" }}>
            <Box
              sx={{
                px: 2.4,
                py: 1.2,
                borderRadius: 99,
                background: alpha(theme.palette.background.default, 0.78),
                border: `1px solid ${alpha(text, 0.24)}`,
                display: "flex",
                alignItems: "center",
                gap: 1,
                fontWeight: 700,
                letterSpacing: "0.01em",
              }}
            >
              <AutoAwesomeRounded fontSize="small" />
              {side === "left" ? "left" : "right"} it is
            </Box>
          </Box>
        )}

        <Box
          sx={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 3,
            pointerEvents: "none",
            p: { xs: 1.8, md: 2.4 },
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: 1.5,
          }}
        >
          {(item.title || (!hideAuthor && item.author)) && (
            <Box sx={{ minWidth: 0 }}>
              {item.title && (
                <Typography
                  className="display"
                  sx={{
                    fontSize: { xs: "1.25rem", md: "1.7rem" },
                    fontWeight: 600,
                    lineHeight: 1.1,
                    color: text,
                    textShadow: `0 2px 18px ${alpha(black, 0.6)}`,
                  }}
                  noWrap
                >
                  {item.title}
                </Typography>
              )}
              {!hideAuthor && item.author && (
                <Typography
                  sx={{
                    color: alpha(text, 0.72),
                    fontSize: "0.82rem",
                    letterSpacing: "0.05em",
                    textTransform: "uppercase",
                  }}
                  noWrap
                >
                  {item.author}
                </Typography>
              )}
            </Box>
          )}
          <Box
            sx={{
              fontSize: "0.7rem",
              color: alpha(text, 0.55),
              border: `1px solid ${alpha(text, 0.2)}`,
              borderRadius: 99,
              px: 1,
              py: 0.35,
              flexShrink: 0,
            }}
          >
            {side}
          </Box>
        </Box>
      </Box>
    </motion.div>
  );
}
