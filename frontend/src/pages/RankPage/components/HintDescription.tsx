import { Box } from "@mui/material";
import type { RateHint } from "../types";

export function HintDescription({ hint }: { hint: RateHint }) {
  const marker = hint.emphasis;
  if (!marker) return <>{hint.description}</>;
  const index = hint.description.indexOf(marker);
  if (index < 0) return <>{hint.description}</>;
  return (
    <>
      {hint.description.slice(0, index)}
      <Box component="strong" sx={{ fontWeight: 750, color: "text.primary" }}>
        {marker}
      </Box>
      {hint.description.slice(index + marker.length)}
    </>
  );
}
