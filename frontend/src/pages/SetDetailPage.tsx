import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  List,
  ListItemButton,
  Typography,
} from "@mui/material";
import {
  ArrowBackRounded,
  ContentCopyRounded,
  LeaderboardRounded,
  OpenInNewRounded,
} from "@mui/icons-material";
import { useNavigate, useParams } from "react-router-dom";
import { api, ApiError, imageVariant } from "../api/client";
import type { RankEntry, SetOverviewResponse, Vote } from "../api/types";
import { useToast } from "../components/Feedback";
import { LoadingView } from "../components/Loading";
import { PageHeader, PageShell } from "../components/PageShell";
import { relativeTime } from "../utils/format";

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // fall through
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

function voteResult(vote: Vote, imageId: string): "won" | "lost" | "tie" {
  if (!vote.winnerImageId || vote.winner === "tie") return "tie";
  return vote.winnerImageId === imageId ? "won" : "lost";
}

export function SetDetailPage() {
  const { slug: slugParam } = useParams<{ slug: string }>();
  const slug = slugParam || "global";
  const navigate = useNavigate();
  const { notify } = useToast();

  const [overview, setOverview] = useState<SetOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [votes, setVotes] = useState<Vote[]>([]);
  const [votesTotal, setVotesTotal] = useState(0);
  const [votesLoading, setVotesLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    setOverview(null);
    setSelectedId(null);
    api.admin
      .setOverview(slug)
      .then((result) => {
        if (!cancelled) setOverview(result);
      })
      .catch((loadError) => {
        if (!cancelled) {
          setError(
            loadError instanceof ApiError
              ? loadError.message
              : "Could not load this set.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const selected = useMemo(
    () => overview?.images.find((entry) => entry.id === selectedId) ?? null,
    [overview, selectedId],
  );

  useEffect(() => {
    if (!selectedId) {
      setVotes([]);
      setVotesTotal(0);
      return;
    }
    let cancelled = false;
    setVotesLoading(true);
    api.admin
      .listVotes({ set: slug, imageId: selectedId, amount: 500 })
      .then((result) => {
        if (!cancelled) {
          setVotes(result.items);
          setVotesTotal(result.total);
        }
      })
      .catch((voteError) => {
        if (!cancelled) {
          setVotes([]);
          setVotesTotal(0);
          notify(
            voteError instanceof ApiError
              ? voteError.message
              : "Could not load the votes for this image.",
            "error",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setVotesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [notify, selectedId, slug]);

  const shareLink = `${window.location.origin}/ranking/${overview?.set.slug ?? slug}`;

  const copyShare = async () => {
    const copied = await copyText(shareLink);
    notify(
      copied ? "Share link copied to the clipboard." : "Could not copy the link.",
      copied ? "success" : "error",
    );
  };

  const images = overview?.images ?? [];

  return (
    <PageShell maxWidth="xl">
      <PageHeader
        eyebrow={overview?.set.isGlobal ? "Global set" : "Set"}
        title={overview?.set.name ?? slug}
        description={
          overview
            ? `${overview.set.description || "Every image in this set with its independent set score."} ${
                overview.set.imageCount
              } images · ${overview.totalVotes} vote${overview.totalVotes === 1 ? "" : "s"}.`
            : "Loading set…"
        }
        action={
          <>
            <Button
              startIcon={<ArrowBackRounded />}
              onClick={() => navigate("/sets")}
              sx={{ borderRadius: 99, textTransform: "none" }}
            >
              All sets
            </Button>
            <Button
              startIcon={<ContentCopyRounded />}
              onClick={() => void copyShare()}
              sx={{ borderRadius: 99, textTransform: "none" }}
            >
              Copy share link
            </Button>
            <Button
              variant="contained"
              startIcon={<LeaderboardRounded />}
              endIcon={<OpenInNewRounded />}
              onClick={() => navigate(`/ranking/${overview?.set.slug ?? slug}`)}
              sx={{ borderRadius: 99, textTransform: "none", fontWeight: 700 }}
            >
              Open ranking
            </Button>
          </>
        }
      />

      {loading ? (
        <LoadingView label="Loading the set…" />
      ) : error ? (
        <Alert severity="error" sx={{ borderRadius: 3 }}>
          {error}
        </Alert>
      ) : !overview ? (
        <Alert severity="warning" sx={{ borderRadius: 3 }}>
          This set could not be found.
        </Alert>
      ) : (
        <Box
          sx={{
            display: "grid",
            gap: 2,
            alignItems: "start",
            gridTemplateColumns: {
              xs: "1fr",
              lg: "minmax(320px, 390px) minmax(0, 1fr)",
            },
          }}
        >
          {/* Left panel: selected image + its separate votes */}
          <Box
            className="glass"
            sx={{
              order: { xs: 2, lg: 1 },
              position: { lg: "sticky" },
              top: { lg: 88 },
              borderRadius: 4,
              border: "1px solid rgba(255,255,255,.08)",
              p: 2,
              maxHeight: { lg: "calc(100vh - 120px)" },
              overflowY: { lg: "auto" },
            }}
          >
            {!selected ? (
              <Typography variant="body2" color="text.secondary">
                Click an image on the right to inspect its score and every separate vote on it,
                including who voted.
              </Typography>
            ) : (
              <>
                <Box
                  component="img"
                  src={imageVariant(selected.url, { w: 720, quality: 80 })}
                  alt={selected.title || selected.author}
                  sx={{
                    width: "100%",
                    aspectRatio: "4 / 3",
                    objectFit: "cover",
                    borderRadius: 2.5,
                    display: "block",
                    bgcolor: "rgba(0,0,0,.25)",
                  }}
                />
                <Box sx={{ mt: 1.4 }}>
                  <Typography className="display" sx={{ fontSize: "1.45rem", fontWeight: 640 }}>
                    {selected.title || "Untitled"}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    by {selected.author}
                  </Typography>
                  <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mt: 1 }}>
                    <Chip
                      size="small"
                      label={`Score ${selected.score.toFixed(3)}`}
                      color="primary"
                      variant="outlined"
                    />
                    <Chip size="small" label={`${selected.votes} vote${selected.votes === 1 ? "" : "s"}`} />
                    <Chip
                      size="small"
                      variant="outlined"
                      label={`${selected.wins}W · ${selected.losses}L · ${selected.ties}T`}
                    />
                  </Box>
                </Box>
                <Divider sx={{ my: 1.6 }} />
                <Typography sx={{ fontWeight: 700, mb: 0.8 }}>
                  Separate votes ({votesTotal})
                </Typography>
                {votesLoading ? (
                  <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
                    <CircularProgress size={22} />
                  </Box>
                ) : votes.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    No votes for this image in this set yet.
                  </Typography>
                ) : (
                  <List dense disablePadding>
                    {votes.map((vote) => {
                      const opponent =
                        vote.leftImageId === selected.id ? vote.rightImage : vote.leftImage;
                      const result = voteResult(vote, selected.id);
                      const voter =
                        vote.user?.displayName?.trim() ||
                        vote.user?.username ||
                        vote.username ||
                        "anonymous";
                      return (
                        <ListItemButton
                          key={vote.id}
                          disabled
                          sx={{
                            display: "block",
                            borderRadius: 2,
                            mb: 0.6,
                            px: 1.2,
                            py: 0.9,
                            opacity: "1 !important",
                            alignItems: "stretch",
                            bgcolor: "rgba(255,255,255,.035)",
                          }}
                        >
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                            {opponent && (
                              <Box
                                component="img"
                                src={imageVariant(opponent.url, { w: 160, quality: 70 })}
                                alt=""
                                sx={{
                                  width: 54,
                                  height: 40,
                                  borderRadius: 1,
                                  objectFit: "cover",
                                  flexShrink: 0,
                                }}
                              />
                            )}
                            <Box sx={{ minWidth: 0, flex: 1 }}>
                              <Box sx={{ display: "flex", alignItems: "center", gap: 0.7 }}>
                                <Chip
                                  size="small"
                                  label={result}
                                  color={
                                    result === "won"
                                      ? "success"
                                      : result === "lost"
                                        ? "error"
                                        : "default"
                                  }
                                  sx={{ height: 19, fontSize: "0.64rem", textTransform: "capitalize" }}
                                />
                                <Typography noWrap variant="caption" color="text.secondary">
                                  vs {opponent?.title || opponent?.author || "deleted image"}
                                </Typography>
                              </Box>
                              <Typography noWrap variant="body2" sx={{ fontWeight: 650 }}>
                                {voter}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {vote.modeName}
                                {vote.value !== undefined
                                  ? ` · ${vote.value}/${vote.maxValue}`
                                  : ""}{" "}
                                · {relativeTime(vote.createdAt)}
                              </Typography>
                            </Box>
                          </Box>
                        </ListItemButton>
                      );
                    })}
                  </List>
                )}
                {votesTotal > votes.length && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                    Showing the latest {votes.length} of {votesTotal} votes.
                  </Typography>
                )}
              </>
            )}
          </Box>

          {/* Right/main panel: all set images with scores */}
          <Box
            sx={{
              order: { xs: 1, lg: 2 },
              display: "grid",
              gap: 1.4,
              gridTemplateColumns: {
                xs: "repeat(2, minmax(0, 1fr))",
                sm: "repeat(3, minmax(0, 1fr))",
                xl: "repeat(4, minmax(0, 1fr))",
              },
            }}
          >
            {images.length === 0 ? (
              <Alert severity="info" sx={{ borderRadius: 3, gridColumn: "1 / -1" }}>
                This set has no images yet. Manage the set from the Sets page to add some.
              </Alert>
            ) : (
              images.map((image) => (
                <ImageScoreCard
                  key={image.id}
                  entry={image}
                  selected={selectedId === image.id}
                  onSelect={() => setSelectedId(image.id)}
                />
              ))
            )}
          </Box>
        </Box>
      )}
    </PageShell>
  );
}

function ImageScoreCard({
  entry,
  selected,
  onSelect,
}: {
  entry: RankEntry;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <Box
      component="button"
      type="button"
      onClick={onSelect}
      className="glass"
      sx={{
        all: "unset",
        cursor: "pointer",
        borderRadius: 3.5,
        overflow: "hidden",
        border: selected
          ? "2px solid var(--ad-accent, #7ad)"
          : "1px solid rgba(255,255,255,.08)",
        display: "block",
        transition: "transform 140ms ease, border-color 140ms ease",
        "&:hover": { transform: "translateY(-2px)" },
        "&:focus-visible": { outline: "2px solid var(--ad-accent, #7ad)", outlineOffset: 2 },
      }}
    >
      <Box sx={{ position: "relative", aspectRatio: "4 / 3", bgcolor: "rgba(0,0,0,.25)" }}>
        <Box
          component="img"
          src={imageVariant(entry.url, { w: 480, quality: 74 })}
          alt={entry.title || entry.author}
          loading="lazy"
          sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
        <Box
          sx={{
            position: "absolute",
            top: 8,
            left: 8,
            px: 0.9,
            py: 0.35,
            borderRadius: 99,
            bgcolor: "rgba(0,0,0,.62)",
            fontSize: "0.72rem",
            fontWeight: 750,
            color: "#fff",
          }}
        >
          {entry.score.toFixed(3)}
        </Box>
      </Box>
      <Box sx={{ p: 1.2 }}>
        <Typography noWrap sx={{ fontWeight: 650, fontSize: "0.92rem" }}>
          {entry.title || "Untitled"}
        </Typography>
        <Typography noWrap variant="caption" color="text.secondary" sx={{ display: "block" }}>
          {entry.author}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {entry.votes} vote{entry.votes === 1 ? "" : "s"} · {entry.wins}W {entry.losses}L {entry.ties}T
        </Typography>
      </Box>
    </Box>
  );
}
