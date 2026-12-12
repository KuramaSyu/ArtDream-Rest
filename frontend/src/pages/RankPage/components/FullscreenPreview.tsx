import {
  Box,
  CircularProgress,
  Dialog,
  IconButton,
  Typography,
  alpha,
  useTheme,
} from "@mui/material";
import { CloseRounded } from "@mui/icons-material";
import { imageVariant } from "../../../api/client";
import type { ImageItem } from "../../../api/types";

type Props = {
  image: ImageItem | null;
  loaded: boolean;
  hideAuthors: boolean;
  onClose: () => void;
  onLoaded: () => void;
};

export function FullscreenPreview({ image, loaded, hideAuthors, onClose, onLoaded }: Props) {
  const theme = useTheme();
  const text = theme.palette.text.primary;
  const black = theme.palette.common.black;

  return (
    <Dialog
      fullScreen
      open={Boolean(image)}
      onClose={onClose}
      PaperProps={{ sx: { background: alpha(theme.palette.background.default, 0.97) } }}
    >
      <Box
        sx={{
          position: "relative",
          height: "100vh",
          width: "100vw",
          display: "grid",
          placeItems: "center",
          p: { xs: 0, sm: 3 },
          overflow: "hidden",
        }}
      >
        <IconButton
          aria-label="Close fullscreen"
          onClick={onClose}
          sx={{
            position: "fixed",
            top: { xs: 12, sm: 20 },
            right: { xs: 12, sm: 20 },
            zIndex: 5,
            color: text,
            background: alpha(theme.palette.background.default, 0.65),
            "&:hover": { background: alpha(theme.palette.background.default, 0.92) },
          }}
        >
          <CloseRounded />
        </IconButton>

        {!loaded && <CircularProgress sx={{ position: "absolute", zIndex: 1 }} />}

        {image && (
          <>
            <Box
              component="img"
              src={imageVariant(image.url, { w: 2560, quality: 90 })}
              alt={image.title || (hideAuthors ? "Artwork" : `Artwork by ${image.author}`)}
              draggable={false}
              onLoad={onLoaded}
              onError={onLoaded}
              sx={{
                maxWidth: "100%",
                maxHeight: "100%",
                objectFit: "contain",
                opacity: loaded ? 1 : 0,
                transition: "opacity 200ms ease",
              }}
            />
            {(image.title || (!hideAuthors && image.author)) && (
              <Box
                sx={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: 0,
                  p: { xs: 2, sm: 3 },
                  background: `linear-gradient(0deg, ${alpha(black, 0.72)}, transparent)`,
                  pointerEvents: "none",
                }}
              >
                {image.title && (
                  <Typography
                    className="display"
                    sx={{
                      color: text,
                      fontSize: { xs: "1.4rem", sm: "2rem" },
                      fontWeight: 620,
                    }}
                  >
                    {image.title}
                  </Typography>
                )}
                {!hideAuthors && image.author && (
                  <Typography sx={{ color: alpha(text, 0.7) }}>{image.author}</Typography>
                )}
              </Box>
            )}
          </>
        )}
      </Box>
    </Dialog>
  );
}
