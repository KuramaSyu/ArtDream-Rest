import { useCallback, useEffect, useMemo, useState } from "react";
import { useMediaQuery, useTheme } from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "../../api/client";
import type { RankingSet, VoteMode, VotePayload } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { useToast } from "../../components/Feedback";
import { useStageImage } from "../../theme/ThemeHost";
import { useFrontendConfig } from "../../config/FrontendConfig";
import {
  getAnonymousVoterId,
  markLocalRankingSynced,
  recordLocalRanking,
} from "../../utils/localRankings";
import { NARROW_RATE_HINTS, WIDE_RATE_HINTS } from "./rateHints";
import { imageLabel, type RatingSource, type Side } from "./types";
import { useFullscreenPreview } from "./useFullscreenPreview.hooks";
import { useRankFilters } from "./useRankFilters.hooks";
import { useRankGuide } from "./useRankGuide.hooks";
import { useRankInteraction } from "./useRankInteraction.hooks";
import { useRankKeyboard } from "./useRankKeyboard.hooks";
import { useRankPairFeed } from "./useRankPairFeed.hooks";

const FALLBACK_FIVE_MODE: VoteMode = {
  id: 0,
  name: "ahp5",
  description: "",
  minValue: 1,
  maxValue: 5,
  isBinary: false,
  createdAt: "",
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** State and actions for the ranking page, kept out of the JSX tree. */
export function useRankPage() {
  const navigate = useNavigate();
  const { slug: slugParam } = useParams<{ slug: string }>();
  const setSlug = slugParam || "global";
  const { user } = useAuth();
  const { notify } = useToast();
  const theme = useTheme();
  const isWideLayout = useMediaQuery(theme.breakpoints.up("md"));
  const { config: frontendConfig, loading: frontendConfigLoading } = useFrontendConfig();
  const rankingAnonymized = frontendConfig.rankingAnonymized;
  const hideAuthors = frontendConfigLoading || rankingAnonymized;
  const rateHints = isWideLayout ? WIDE_RATE_HINTS : NARROW_RATE_HINTS;

  const filters = useRankFilters(user);
  const pairFilters = useMemo(
    () => ({ ...filters.requestFilters, set: setSlug }),
    [filters.requestFilters, setSlug],
  );
  const interaction = useRankInteraction(isWideLayout);
  const feed = useRankPairFeed(pairFilters, interaction.resetForPair);
  const fullscreen = useFullscreenPreview();
  const guide = useRankGuide(!feed.loading && feed.pair.length >= 2);
  const [voting, setVoting] = useState(false);
  const [modes, setModes] = useState<VoteMode[]>([]);
  const [setInfo, setSetInfo] = useState<RankingSet | null>(null);

  const { pair, loading, error, recent, loadPair, retry, skip, rememberPair } = feed;

  useEffect(() => {
    let cancelled = false;
    setSetInfo(null);
    api
      .set(setSlug)
      .then((result) => {
        if (!cancelled) setSetInfo(result);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [setSlug]);

  useEffect(() => {
    let cancelled = false;
    api
      .modes()
      .then((result) => {
        if (!cancelled) setModes(result);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const fiveMode = useMemo(
    () =>
      modes.find((mode) => !mode.isBinary && mode.maxValue - mode.minValue === 4) ??
      modes.find((mode) => !mode.isBinary) ??
      FALLBACK_FIVE_MODE,
    [modes],
  );

  const { picked, activeZone, themeSide, activeSide } = interaction;
  const themeUrl = themeSide === "left" ? pair[0]?.url : pair[1]?.url;
  useStageImage(themeUrl ?? null);

  useEffect(() => {
    if (guide.open) interaction.previewZone(null);
  }, [guide.open, interaction.previewZone]);

  const openGuide = useCallback(() => {
    interaction.previewZone(null);
    guide.show();
  }, [guide.show, interaction.previewZone]);

  const closeGuide = useCallback(() => {
    guide.close();
    interaction.previewZone(null);
  }, [guide.close, interaction.previewZone]);

  const { markSoftPick, markRating, clearPick, elapsedMs } = interaction;
  const {
    ratingFromPoint,
    previewZone,
  } = interaction;

  const submitVote = useCallback(
    async (payload: Omit<VotePayload, "leftImageId" | "rightImageId">) => {
      if (pair.length < 2 || voting) return;
      const [left, right] = pair;
      if (!left || !right) return;
      // Every ranking is uploaded right away, even without an account. The
      // local copy carries the anonymous identity so it can be claimed later.
      const votePayload: VotePayload = {
        ...payload,
        set: setSlug,
        leftImageId: left.id,
        rightImageId: right.id,
        durationMs: elapsedMs(),
        anonymousId: getAnonymousVoterId(),
      };
      const localEntry = recordLocalRanking(votePayload, { claimed: Boolean(user) });
      setVoting(true);
      try {
        await api.vote(votePayload);
        markLocalRankingSynced(localEntry.localId, Boolean(user));
        rememberPair([left, right]);
        const mid = ((payload.minValue ?? 0) + (payload.maxValue ?? 0)) / 2;
        const isTie = payload.value === undefined || Math.abs(payload.value - mid) < 1;
        const fiveSpan = fiveMode.maxValue - fiveMode.minValue;
        const fiveRelative =
          payload.mode === fiveMode.name && payload.value !== undefined && fiveSpan > 0
            ? (payload.value - fiveMode.minValue) / fiveSpan
            : null;
        const firstLabel = isWideLayout ? "Left" : "Top";
        const secondLabel = isWideLayout ? "Right" : "Bottom";
        notify(
          isTie
            ? "Draw."
            : fiveRelative !== null
              ? fiveRelative < 0.01
                ? `${firstLabel} wins.`
                : fiveRelative < 0.5
                  ? `${firstLabel}, barely.`
                  : fiveRelative > 0.99
                    ? `${secondLabel} wins.`
                    : `${secondLabel}, barely.`
              : "Saved.",
          "success",
        );
        await sleep(430);
        await loadPair(recent.current);
      } catch (voteError) {
        clearPick();
        notify(
          voteError instanceof ApiError
            ? voteError.message
            : "Your vote did not reach the server.",
          "error",
        );
      } finally {
        setVoting(false);
      }
    },
    [
      pair,
      voting,
      setSlug,
      elapsedMs,
      user,
      rememberPair,
      fiveMode,
      isWideLayout,
      notify,
      loadPair,
      recent,
      clearPick,
    ],
  );

  const pick = useCallback(
    (side: Side) => {
      if (voting || pair.length < 2) return;
      markSoftPick(side);
      const range = fiveMode.maxValue - fiveMode.minValue;
      const value =
        side === "left"
          ? Math.round(fiveMode.minValue + range * 0.25)
          : Math.round(fiveMode.minValue + range * 0.75);
      void submitVote({
        mode: fiveMode.name,
        value,
        minValue: fiveMode.minValue,
        maxValue: fiveMode.maxValue,
        metadata: { ui: "soft-pick", side },
      });
    },
    [voting, pair.length, markSoftPick, fiveMode, submitVote],
  );

  const rateFive = useCallback(
    (rating: number, ui: RatingSource = "five-button") => {
      if (voting || pair.length < 2) return;
      markRating(rating);
      const span = fiveMode.maxValue - fiveMode.minValue;
      const value = Math.round(fiveMode.minValue + ((rating - 1) / 4) * span);
      void submitVote({
        mode: fiveMode.name,
        value,
        minValue: fiveMode.minValue,
        maxValue: fiveMode.maxValue,
        metadata: { ui, rating },
      });
    },
    [voting, pair.length, markRating, fiveMode, submitVote],
  );

  useRankKeyboard({
    disabled: filters.open || guide.open,
    onPick: pick,
    onRate: (rating) => rateFive(rating, "keyboard-five"),
  });

  const skipPair = useCallback(() => skip(pair), [skip, pair]);

  const left = pair[0];
  const right = pair[1];
  const leftName = imageLabel(left, hideAuthors, "left image");
  const rightName = imageLabel(right, hideAuthors, "right image");

  return {
    user,
    setSlug,
    setInfo,
    isWideLayout,
    rankingAnonymized,
    hideAuthors,
    rateHints,
    defaultImageVisibility: frontendConfig.defaultImageVisibility,
    pair,
    loading,
    error,
    voting,
    leftName,
    rightName,
    picked,
    activeZone,
    activeSide,
    ratingFromPoint,
    previewZone,
    pick,
    rateFive,
    skipPair,
    retry,
    guideOpen: guide.open,
    openGuide,
    closeGuide,
    fullscreenImage: fullscreen.image,
    fullscreenLoaded: fullscreen.loaded,
    openFullscreen: fullscreen.open,
    closeFullscreen: fullscreen.close,
    markFullscreenLoaded: fullscreen.markLoaded,
    filters,
    goSubmit: () => navigate("/submit"),
    goLogin: () => navigate(`/login?next=${encodeURIComponent(`/ranking/${setSlug}`)}`),
  };
}
