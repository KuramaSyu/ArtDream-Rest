import { Box, Button } from "@mui/material";
import { CloudUploadOutlined } from "@mui/icons-material";
import { EmptyState } from "../../../components/Loading";

type Props = {
  message: string;
  onRetry: () => void;
  onSubmitArt: () => void;
};

export function RankEmptyState({ message, onRetry, onSubmitArt }: Props) {
  return (
    <EmptyState
      emoji="🌱"
      title="No duel yet"
      description={message}
      action={
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", justifyContent: "center" }}>
          <Button variant="contained" onClick={onRetry}>
            Try again
          </Button>
          <Button variant="outlined" startIcon={<CloudUploadOutlined />} onClick={onSubmitArt}>
            Submit art
          </Button>
        </Box>
      }
    />
  );
}
