import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";
import type { ImageVisibility, User } from "../../../api/types";
import type { RankFiltersDraft } from "../types";
import { useRankFiltersDialog } from "./RankFiltersDialog.hooks";

type Props = {
  open: boolean;
  applied: RankFiltersDraft;
  defaultVisibility: ImageVisibility;
  user: User | null;
  onClose: () => void;
  onApply: (draft: RankFiltersDraft) => void;
  onReset: () => void;
};

export function RankFiltersDialog({
  open,
  applied,
  defaultVisibility,
  user,
  onClose,
  onApply,
  onReset,
}: Props) {
  const { draft, update, resetDraft } = useRankFiltersDialog(open, applied);

  const reset = () => {
    resetDraft();
    onReset();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle
        sx={{ fontFamily: "var(--ad-font-display)", fontWeight: 650, fontSize: "1.6rem" }}
      >
        Choose your pair source
      </DialogTitle>
      <Divider />
      <DialogContent sx={{ pt: 2 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Leave everything on default to follow the admin setting. Pick private and “only mine”
          for a duel of your own work, or add friend usernames/ids for a private circle.
        </Typography>
        <Box
          sx={{
            display: "grid",
            gap: 1.6,
            gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
          }}
        >
          <TextField
            select
            size="small"
            label="Visibility"
            value={draft.visibility}
            onChange={(event) =>
              update("visibility", event.target.value as "" | ImageVisibility)
            }
          >
            <MenuItem value="">
              Admin default{defaultVisibility === "all" ? "" : ` (${defaultVisibility})`}
            </MenuItem>
            <MenuItem value="all">All images</MenuItem>
            <MenuItem value="public">Public service only</MenuItem>
            <MenuItem value="private">Private only</MenuItem>
          </TextField>
          <TextField
            size="small"
            label="Service contains"
            value={draft.service}
            onChange={(event) => update("service", event.target.value)}
            placeholder="Instagram, DeviantArt…"
          />
          <TextField
            size="small"
            label="Friends / uploaders"
            value={draft.friends}
            onChange={(event) => update("friends", event.target.value)}
            placeholder="@names or account ids, comma separated"
            helperText="Account usernames or numeric ids. Combine with “only mine”."
            sx={{ gridColumn: { sm: "1 / -1" } }}
          />
          <TextField
            size="small"
            label="Include authors (regex)"
            value={draft.includeAuthors}
            onChange={(event) => update("includeAuthors", event.target.value)}
            placeholder="ada|bob"
            helperText="Comma separated. Images must match at least one."
          />
          <TextField
            size="small"
            label="Exclude authors (regex)"
            value={draft.excludeAuthors}
            onChange={(event) => update("excludeAuthors", event.target.value)}
            placeholder="spam.*"
            helperText="Comma separated blacklist."
          />
          <TextField
            size="small"
            label="Include titles (regex)"
            value={draft.includeTitles}
            onChange={(event) => update("includeTitles", event.target.value)}
            placeholder="sunset|sea"
          />
          <TextField
            size="small"
            label="Exclude titles (regex)"
            value={draft.excludeTitles}
            onChange={(event) => update("excludeTitles", event.target.value)}
            placeholder="advert"
          />
        </Box>
        <FormControlLabel
          sx={{ mt: 1.4 }}
          control={
            <Checkbox
              checked={draft.onlyMine}
              onChange={(event) => update("onlyMine", event.target.checked)}
              disabled={!user}
            />
          }
          label={user ? `Only my uploads (@${user.username})` : "Only my uploads (sign in first)"}
        />
      </DialogContent>
      <Divider />
      <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, p: 2 }}>
        <Button onClick={reset} sx={{ textTransform: "none" }}>
          Reset
        </Button>
        <Button
          variant="contained"
          onClick={() => onApply(draft)}
          sx={{ borderRadius: 99, textTransform: "none" }}
        >
          Apply source
        </Button>
      </Box>
    </Dialog>
  );
}
