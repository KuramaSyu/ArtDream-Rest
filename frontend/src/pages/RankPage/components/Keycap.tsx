import { Box, alpha, useTheme } from "@mui/material";

export function Keycap({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <Box
      component="kbd"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: 22,
        height: 22,
        px: 0.6,
        borderRadius: 0.8,
        border: `1px solid ${alpha(theme.palette.text.primary, 0.2)}`,
        background: alpha(theme.palette.text.primary, 0.06),
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: "0.68rem",
        lineHeight: 1,
        color: "text.primary",
        opacity: 0.82,
      }}
    >
      {children}
    </Box>
  );
}
