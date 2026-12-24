import { PageShell } from "../../components/PageShell";
import { LoadingView } from "../../components/Loading";
import { DuelStage } from "./components/DuelStage";
import { FullscreenPreview } from "./components/FullscreenPreview";
import { RankEmptyState } from "./components/RankEmptyState";
import { RankFiltersDialog } from "./components/RankFiltersDialog";
import { RankFooterNote } from "./components/RankFooterNote";
import { RankGuideDrawer } from "./components/RankGuideDrawer";
import { RankHeader } from "./components/RankHeader";
import { useRankPage } from "./RankPage.hooks";

export function RankPage() {
  const rank = useRankPage();

  return (
    <PageShell maxWidth="xl">
      <RankHeader
        setName={rank.setInfo?.name}
        setSlug={rank.setSlug}
        anonymized={rank.rankingAnonymized}
        filtersActive={rank.filters.filtersActive}
        loading={rank.loading}
        voting={rank.voting}
        onOpenFilters={rank.filters.openDialog}
        onSkip={rank.skipPair}
        onShowGuide={rank.openGuide}
      />

      {rank.loading ? (
        <LoadingView label="Summoning two artworks…" />
      ) : rank.error ? (
        <RankEmptyState
          message={rank.error}
          onRetry={rank.retry}
          onSubmitArt={rank.goSubmit}
        />
      ) : (
        <DuelStage
          pair={rank.pair}
          picked={rank.picked}
          activeZone={rank.activeZone}
          activeSide={rank.activeSide}
          hideAuthors={rank.hideAuthors}
          voting={rank.voting}
          guideOpen={rank.guideOpen}
          isWideLayout={rank.isWideLayout}
          rateHints={rank.rateHints}
          leftName={rank.leftName}
          rightName={rank.rightName}
          ratingFromPoint={rank.ratingFromPoint}
          onPreview={rank.previewZone}
          onRate={rank.rateFive}
          onOpenFullscreen={rank.openFullscreen}
        />
      )}

      {!rank.user && <RankFooterNote onSignIn={rank.goLogin} />}

      <RankGuideDrawer
        open={rank.guideOpen}
        hints={rank.rateHints}
        isWideLayout={rank.isWideLayout}
        onClose={rank.closeGuide}
      />

      <FullscreenPreview
        image={rank.fullscreenImage}
        loaded={rank.fullscreenLoaded}
        hideAuthors={rank.hideAuthors}
        onClose={rank.closeFullscreen}
        onLoaded={rank.markFullscreenLoaded}
      />

      <RankFiltersDialog
        open={rank.filters.open}
        applied={rank.filters.applied}
        defaultVisibility={rank.defaultImageVisibility}
        user={rank.user}
        onClose={rank.filters.closeDialog}
        onApply={rank.filters.apply}
        onReset={rank.filters.reset}
      />
    </PageShell>
  );
}
