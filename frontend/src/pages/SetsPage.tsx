import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  InputAdornment,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  AddRounded,
  CheckCircleRounded,
  ContentCopyRounded,
  DeleteOutlineRounded,
  EditOutlined,
  GridViewRounded,
  OpenInNewRounded,
  SearchRounded,
} from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { api, ApiError, imageVariant } from "../api/client";
import type { ImageItem, RankingSet } from "../api/types";
import { useToast } from "../components/Feedback";
import { EmptyState, LoadingView } from "../components/Loading";
import { PageHeader, PageShell } from "../components/PageShell";

function shareUrl(slug: string): string {
  return `${window.location.origin}/ranking/${slug}`;
}

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to the legacy path below.
  }
  try {
    const area = document.createElement("textarea");
    area.value = value;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

interface SetForm {
  name: string;
  slug: string;
  description: string;
}

const EMPTY_FORM: SetForm = { name: "", slug: "", description: "" };

export function SetsPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const [sets, setSets] = useState<RankingSet[]>([]);
  const [loading, setLoading] = useState(true);
  const [images, setImages] = useState<ImageItem[]>([]);
  const [imagesLoading, setImagesLoading] = useState(false);
  const [imagesLoaded, setImagesLoaded] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<RankingSet | null>(null);
  const [form, setForm] = useState<SetForm>(EMPTY_FORM);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [imageSearch, setImageSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RankingSet | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadSets = useCallback(async () => {
    setLoading(true);
    try {
      setSets(await api.admin.listSets());
    } catch (error) {
      notify(error instanceof ApiError ? error.message : "Could not load sets.", "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const loadImages = useCallback(async () => {
    if (imagesLoaded) return;
    setImagesLoading(true);
    try {
      const collected: ImageItem[] = [];
      let offset = 0;
      for (let page = 0; page < 20; page += 1) {
        const result = await api.admin.listImages({ amount: 500, offset });
        collected.push(...result.items);
        offset += result.items.length;
        if (result.items.length === 0 || offset >= result.total) break;
      }
      setImages(collected);
      setImagesLoaded(true);
    } catch (error) {
      notify(error instanceof ApiError ? error.message : "Could not load images.", "error");
    } finally {
      setImagesLoading(false);
    }
  }, [imagesLoaded, notify]);

  useEffect(() => {
    void loadSets();
  }, [loadSets]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setSelectedIds(new Set());
    setImageSearch("");
    setDialogOpen(true);
    void loadImages();
  };

  const openEdit = async (set: RankingSet) => {
    if (set.isGlobal) return;
    setEditing(set);
    setForm({ name: set.name, slug: set.slug, description: set.description ?? "" });
    setSelectedIds(new Set(set.imageIds ?? []));
    setImageSearch("");
    setDialogOpen(true);
    void loadImages();
    try {
      const detail = await api.admin.getSet(set.id);
      setForm({ name: detail.name, slug: detail.slug, description: detail.description ?? "" });
      setSelectedIds(new Set(detail.imageIds ?? []));
    } catch (error) {
      notify(error instanceof ApiError ? error.message : "Could not load the set.", "error");
    }
  };

  const closeDialog = () => {
    if (saving) return;
    setDialogOpen(false);
  };

  const toggleImage = (id: string) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const save = async () => {
    const name = form.name.trim();
    if (!name) {
      notify("Give the set a name.", "warning");
      return;
    }
    const slug = form.slug.trim().toLowerCase();
    const imageIds = [...selectedIds];
    setSaving(true);
    try {
      if (editing) {
        const updated = await api.admin.updateSet(editing.id, {
          name,
          ...(slug ? { slug } : {}),
          description: form.description.trim(),
        });
        await api.admin.setSetImages(editing.id, imageIds);
        notify(`Set “${updated.name}” saved.`, "success");
      } else {
        const created = await api.admin.createSet({
          name,
          ...(slug ? { slug } : {}),
          description: form.description.trim(),
          imageIds,
        });
        const link = shareUrl(created.slug);
        const copied = await copyText(link);
        notify(
          copied
            ? `Set “${created.name}” created. Share link copied to clipboard.`
            : `Set “${created.name}” created.`,
          copied ? "success" : "warning",
        );
      }
      setDialogOpen(false);
      await loadSets();
    } catch (error) {
      notify(error instanceof ApiError ? error.message : "Could not save the set.", "error");
    } finally {
      setSaving(false);
    }
  };

  const copyLink = async (set: RankingSet) => {
    const copied = await copyText(shareUrl(set.slug));
    notify(
      copied ? `Copied ${shareUrl(set.slug)}` : "Could not copy the link to the clipboard.",
      copied ? "success" : "error",
    );
  };

  const removeSet = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.admin.deleteSet(deleteTarget.id);
      notify(`Set “${deleteTarget.name}” deleted.`, "success");
      setDeleteTarget(null);
      await loadSets();
    } catch (error) {
      notify(error instanceof ApiError ? error.message : "Could not delete the set.", "error");
    } finally {
      setDeleting(false);
    }
  };

  const filteredImages = useMemo(() => {
    const query = imageSearch.trim().toLowerCase();
    if (!query) return images;
    return images.filter(
      (image) =>
        image.title.toLowerCase().includes(query) ||
        image.author.toLowerCase().includes(query) ||
        image.id.toLowerCase().includes(query),
    );
  }, [images, imageSearch]);

  return (
    <PageShell maxWidth="lg">
      <PageHeader
        eyebrow="Admin"
        title="Ranking sets"
        description="Create curated groups with their own independent scores. Global is the default ranking and includes every artwork; set votes never change Global scores."
        action={
          <Button
            variant="contained"
            startIcon={<AddRounded />}
            onClick={openCreate}
            sx={{ borderRadius: 99, textTransform: "none", fontWeight: 700 }}
          >
            New set
          </Button>
        }
      />

      {loading ? (
        <LoadingView label="Gathering sets…" />
      ) : sets.length === 0 ? (
        <EmptyState emoji="🗂️" title="No sets yet" description="Create the first curated ranking set." />
      ) : (
        <Box
          sx={{
            display: "grid",
            gap: 2,
            gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" },
          }}
        >
          {sets.map((set) => (
            <Box
              key={set.slug}
              className="glass"
              sx={{
                borderRadius: 4,
                p: 2.2,
                border: "1px solid rgba(255,255,255,.08)",
                display: "flex",
                flexDirection: "column",
                gap: 1.2,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                    <Typography className="display" sx={{ fontSize: "1.55rem", fontWeight: 640 }}>
                      {set.name}
                    </Typography>
                    {set.isGlobal && (
                      <Chip size="small" label="default" color="primary" variant="outlined" />
                    )}
                  </Box>
                  <Typography variant="caption" color="text.secondary">
                    /ranking/{set.slug} · {set.imageCount} image{set.imageCount === 1 ? "" : "s"}
                  </Typography>
                </Box>
                <Tooltip title="Copy share link">
                  <IconButton size="small" onClick={() => void copyLink(set)}>
                    <ContentCopyRounded fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Open ranking">
                  <IconButton size="small" onClick={() => navigate(`/ranking/${set.slug}`)}>
                    <OpenInNewRounded fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
              {set.description && (
                <Typography variant="body2" color="text.secondary">
                  {set.description}
                </Typography>
              )}
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  flexWrap: "wrap",
                  pt: 0.4,
                }}
              >
                <Box
                  component="code"
                  sx={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: "0.74rem",
                    opacity: 0.72,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {shareUrl(set.slug)}
                </Box>
                <Button
                  size="small"
                  startIcon={<GridViewRounded />}
                  onClick={() => navigate(`/set/${set.slug}`)}
                  sx={{ textTransform: "none" }}
                >
                  Open set
                </Button>
                {!set.isGlobal && (
                  <>
                    <Button
                      size="small"
                      startIcon={<EditOutlined />}
                      onClick={() => void openEdit(set)}
                      sx={{ textTransform: "none" }}
                    >
                      Manage
                    </Button>
                    <Button
                      size="small"
                      color="error"
                      startIcon={<DeleteOutlineRounded />}
                      onClick={() => setDeleteTarget(set)}
                      sx={{ textTransform: "none" }}
                    >
                      Delete
                    </Button>
                  </>
                )}
              </Box>
            </Box>
          ))}
        </Box>
      )}

      <Dialog open={dialogOpen} onClose={closeDialog} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editing ? `Manage ${editing.name}` : "Create a ranking set"}
        </DialogTitle>
        <Divider />
        <DialogContent sx={{ pt: 2 }}>
          <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
            <TextField
              size="small"
              label="Name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
            />
            <TextField
              size="small"
              label="Slug"
              value={form.slug}
              onChange={(event) => setForm({ ...form, slug: event.target.value })}
              placeholder="auto from name"
              helperText={`Share link: /ranking/${form.slug.trim().toLowerCase() || "auto-generated"}`}
            />
            <TextField
              size="small"
              label="Description"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              multiline
              minRows={2}
              sx={{ gridColumn: { sm: "1 / -1" } }}
            />
          </Box>

          <Box
            sx={{
              mt: 2.4,
              mb: 1,
              display: "flex",
              alignItems: "center",
              gap: 1,
              flexWrap: "wrap",
            }}
          >
            <Typography sx={{ fontWeight: 700, flex: 1 }}>
              Images ({selectedIds.size} selected)
            </Typography>
            <TextField
              size="small"
              placeholder="Search title, author, id…"
              value={imageSearch}
              onChange={(event) => setImageSearch(event.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRounded fontSize="small" />
                  </InputAdornment>
                ),
              }}
              sx={{ minWidth: 220 }}
            />
          </Box>

          {imagesLoading ? (
            <LoadingView label="Loading the library…" />
          ) : filteredImages.length === 0 ? (
            <Alert severity="info" sx={{ borderRadius: 3 }}>
              {images.length === 0
                ? "No images are uploaded yet. You can add images to this set later."
                : "No images match this search."}
            </Alert>
          ) : (
            <Box
              sx={{
                display: "grid",
                gap: 1,
                gridTemplateColumns: {
                  xs: "repeat(2, minmax(0, 1fr))",
                  sm: "repeat(3, minmax(0, 1fr))",
                  md: "repeat(4, minmax(0, 1fr))",
                },
                maxHeight: 380,
                overflowY: "auto",
                pr: 0.5,
              }}
            >
              {filteredImages.map((image) => {
                const selected = selectedIds.has(image.id);
                return (
                  <Box
                    key={image.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleImage(image.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        toggleImage(image.id);
                      }
                    }}
                    sx={{
                      position: "relative",
                      borderRadius: 2,
                      overflow: "hidden",
                      cursor: "pointer",
                      border: selected
                        ? "2px solid var(--ad-accent, #7ad)"
                        : "1px solid rgba(255,255,255,.1)",
                      outline: "none",
                      transition: "transform 120ms ease",
                      "&:hover": { transform: "translateY(-1px)" },
                    }}
                  >
                    <Box
                      component="img"
                      src={imageVariant(image.url, { w: 360, quality: 72 })}
                      alt=""
                      loading="lazy"
                      sx={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", display: "block" }}
                    />
                    <Box sx={{ p: 0.8 }}>
                      <Typography noWrap variant="caption" sx={{ fontWeight: 650, display: "block" }}>
                        {image.title || "Untitled"}
                      </Typography>
                      <Typography noWrap variant="caption" color="text.secondary" sx={{ display: "block" }}>
                        {image.author}
                      </Typography>
                    </Box>
                    <Checkbox
                      checked={selected}
                      onClick={(event) => event.stopPropagation()}
                      onChange={() => toggleImage(image.id)}
                      icon={<Box sx={{ width: 18, height: 18, borderRadius: 0.5, border: "1px solid rgba(255,255,255,.5)" }} />}
                      checkedIcon={<CheckCircleRounded color="primary" />}
                      sx={{ position: "absolute", top: 2, left: 2, p: 0.4 }}
                    />
                  </Box>
                );
              })}
            </Box>
          )}
        </DialogContent>
        <Divider />
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={closeDialog} disabled={saving} sx={{ textTransform: "none" }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => void save()}
            disabled={saving}
            sx={{ borderRadius: 99, textTransform: "none", fontWeight: 700 }}
          >
            {saving ? "Saving…" : editing ? "Save changes" : "Create set"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onClose={() => !deleting && setDeleteTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Delete set?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            “{deleteTarget?.name}” and its set-scoped votes will be deleted. Images and Global
            rankings are not affected.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setDeleteTarget(null)} disabled={deleting} sx={{ textTransform: "none" }}>
            Cancel
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => void removeSet()}
            disabled={deleting}
            sx={{ borderRadius: 99, textTransform: "none" }}
          >
            {deleting ? "Deleting…" : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
    </PageShell>
  );
}
