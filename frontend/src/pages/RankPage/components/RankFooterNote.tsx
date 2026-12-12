import { Box, Button, Typography } from "@mui/material";

export function RankFooterNote({ onSignIn }: { onSignIn: () => void }) {
  return (
    <Box sx={{ mt: 2.5, textAlign: "center" }}>
      <Typography variant="body2" color="text.secondary">
        Rankings are saved on this device and uploaded right away.{" "}
        <Button onClick={onSignIn}>Sign in</Button> to link them to your account.
      </Typography>
    </Box>
  );
}
