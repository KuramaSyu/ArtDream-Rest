package web

import (
	"math"
	"testing"

	"artdream/internal/store"
)

func strategyImages(ids ...string) map[string]*store.Image {
	images := make(map[string]*store.Image, len(ids))
	for _, id := range ids {
		images[id] = &store.Image{ID: id}
	}
	return images
}

func winnerVote(left, right, winner string, weight float64) store.Vote {
	id := winner
	return store.Vote{
		ID:            1,
		LeftImageID:   left,
		RightImageID:  right,
		WinnerImageID: &id,
		Weight:        weight,
		MinValue:      1,
		MaxValue:      5,
	}
}

func tieVote(left, right string) store.Vote {
	return store.Vote{
		ID:           1,
		LeftImageID:  left,
		RightImageID: right,
		Weight:       0,
		MinValue:     1,
		MaxValue:     5,
	}
}

func statsByID(stats []*rankStats) map[string]*rankStats {
	out := make(map[string]*rankStats, len(stats))
	for _, st := range stats {
		out[st.image.ID] = st
	}
	return out
}

func TestResolveRankingStrategy(t *testing.T) {
	for _, name := range []string{"", "bradley-terry", "Bradley-Terry", "bt", "bradleyterry", "default"} {
		strategy, err := resolveRankingStrategyName(name)
		if err != nil {
			t.Fatalf("resolve(%q): %v", name, err)
		}
		if strategy.Name() != strategyBradleyTerry {
			t.Fatalf("resolve(%q).Name() = %q, want %q", name, strategy.Name(), strategyBradleyTerry)
		}
	}
	for _, name := range []string{"ahp", "AHP", "ahp-v1", "saaty"} {
		strategy, err := resolveRankingStrategyName(name)
		if err != nil {
			t.Fatalf("resolve(%q): %v", name, err)
		}
		if strategy.Name() != strategyAHP {
			t.Fatalf("resolve(%q).Name() = %q, want %q", name, strategy.Name(), strategyAHP)
		}
	}
	for _, name := range []string{"legacy", "additive", "score"} {
		strategy, err := resolveRankingStrategyName(name)
		if err != nil {
			t.Fatalf("resolve(%q): %v", name, err)
		}
		if strategy.Name() != strategyLegacy {
			t.Fatalf("resolve(%q).Name() = %q, want %q", name, strategy.Name(), strategyLegacy)
		}
	}
	if _, err := resolveRankingStrategyName("elo"); err == nil {
		t.Fatal("expected an error for an unknown strategy")
	}
}

func TestAHPPriorityVectorIsNormalizedAndWinnerRanksFirst(t *testing.T) {
	strategy := ahpRankingStrategy{}
	votes := []store.Vote{
		winnerVote("a", "b", "a", 1),
		winnerVote("a", "c", "a", 1),
		winnerVote("b", "c", "b", 1),
	}
	stats, totalVotes := strategy.Compute(votes, strategyImages("a", "b", "c"), nil)
	if totalVotes != 3 {
		t.Fatalf("totalVotes = %d, want 3", totalVotes)
	}
	byID := statsByID(stats)
	sum := 0.0
	for _, st := range stats {
		sum += st.score
	}
	if math.Abs(sum-1) > 1e-9 {
		t.Fatalf("sum of AHP scores = %.12f, want 1", sum)
	}
	if !(byID["a"].score > byID["b"].score && byID["b"].score > byID["c"].score) {
		t.Fatalf("AHP order not a > b > c: %.6f %.6f %.6f",
			byID["a"].score, byID["b"].score, byID["c"].score)
	}
}

func TestAHPTiesProduceEqualPriorities(t *testing.T) {
	strategy := ahpRankingStrategy{}
	stats, totalVotes := strategy.Compute(
		[]store.Vote{tieVote("a", "b")},
		strategyImages("a", "b"),
		nil,
	)
	if totalVotes != 1 {
		t.Fatalf("totalVotes = %d, want 1", totalVotes)
	}
	byID := statsByID(stats)
	if math.Abs(byID["a"].score-byID["b"].score) > 1e-9 {
		t.Fatalf("tie priorities differ: %.12f vs %.12f", byID["a"].score, byID["b"].score)
	}
	if math.Abs(byID["a"].score-0.5) > 1e-9 {
		t.Fatalf("tie priority = %.12f, want 0.5", byID["a"].score)
	}
}

func TestAHPMaximumConfidenceWinMatchesSaatyNineToOne(t *testing.T) {
	strategy := ahpRankingStrategy{}
	stats, _ := strategy.Compute(
		[]store.Vote{winnerVote("a", "b", "a", 1)},
		strategyImages("a", "b"),
		nil,
	)
	byID := statsByID(stats)
	if got, want := byID["a"].score, 0.9; math.Abs(got-want) > 1e-9 {
		t.Fatalf("winner priority = %.12f, want %.12f", got, want)
	}
	if got, want := byID["b"].score, 0.1; math.Abs(got-want) > 1e-9 {
		t.Fatalf("loser priority = %.12f, want %.12f", got, want)
	}
}

func TestAHPSkippedImageDoesNotEnterTheMatrix(t *testing.T) {
	strategy := ahpRankingStrategy{}
	skipB := func(img *store.Image) bool { return img.ID == "b" }
	stats, totalVotes := strategy.Compute(
		[]store.Vote{winnerVote("a", "b", "a", 1)},
		strategyImages("a", "b"),
		skipB,
	)
	if totalVotes != 0 {
		t.Fatalf("totalVotes = %d, want 0", totalVotes)
	}
	if len(stats) != 0 {
		t.Fatalf("len(stats) = %d, want 0", len(stats))
	}
}

func TestLegacyStrategyKeepsAdditiveScores(t *testing.T) {
	strategy := legacyRankingStrategy{}
	stats, _ := strategy.Compute(
		[]store.Vote{winnerVote("a", "b", "a", 1)},
		strategyImages("a", "b"),
		nil,
	)
	byID := statsByID(stats)
	if byID["a"].score != 1 || byID["b"].score != 0 {
		t.Fatalf("legacy scores = %.3f / %.3f, want 1 / 0", byID["a"].score, byID["b"].score)
	}
}

func valueVote(left, right string, value int, minValue, maxValue int) store.Vote {
	v := store.Vote{
		ID:           1,
		LeftImageID:  left,
		RightImageID: right,
		MinValue:     minValue,
		MaxValue:     maxValue,
		Weight:       1,
	}
	v.Value = &value
	mid := (minValue + maxValue) / 2
	if value < mid {
		id := left
		v.WinnerImageID = &id
	} else if value > mid {
		id := right
		v.WinnerImageID = &id
	}
	return v
}

func TestBradleyTerryUnvotedImageStartsBad(t *testing.T) {
	strategy := bradleyTerryRankingStrategy{}
	images := strategyImages("voted", "new")
	stats, _ := strategy.Compute(
		[]store.Vote{
			winnerVote("voted", "other", "voted", 1),
			winnerVote("voted", "other", "voted", 1),
		},
		images,
		nil,
	)
	byID := statsByID(stats)
	if got := byID["new"].score; got != btDefaultScore {
		t.Fatalf("unvoted image score = %v, want %v", got, btDefaultScore)
	}
	if byID["new"].votes != 0 {
		t.Fatalf("unvoted image votes = %d, want 0", byID["new"].votes)
	}
}

func TestBradleyTerryScoresAreBoundedAndWinnerRanksFirst(t *testing.T) {
	strategy := bradleyTerryRankingStrategy{}
	votes := []store.Vote{
		winnerVote("a", "b", "a", 1),
		winnerVote("a", "c", "a", 1),
		winnerVote("b", "c", "b", 1),
	}
	stats, totalVotes := strategy.Compute(votes, strategyImages("a", "b", "c"), nil)
	if totalVotes != 3 {
		t.Fatalf("totalVotes = %d, want 3", totalVotes)
	}
	byID := statsByID(stats)
	for id, st := range byID {
		if st.score < -1 || st.score > 1 {
			t.Fatalf("score of %s = %v outside [-1, 1]", id, st.score)
		}
	}
	if !(byID["a"].score > byID["b"].score && byID["b"].score > byID["c"].score) {
		t.Fatalf("Bradley-Terry order not a > b > c: %.6f %.6f %.6f",
			byID["a"].score, byID["b"].score, byID["c"].score)
	}
}

func TestBradleyTerrySoftTargetsFollowTheFiveStepScale(t *testing.T) {
	cases := []struct {
		value int
		want  float64
	}{
		{1, 1.0},
		{2, 0.75},
		{3, 0.5},
		{4, 0.25},
		{5, 0.0},
	}
	for _, tc := range cases {
		v := valueVote("left", "right", tc.value, 1, 5)
		if got := btSoftTargetLeft(&v); math.Abs(got-tc.want) > 1e-9 {
			t.Fatalf("value %d target = %v, want %v", tc.value, got, tc.want)
		}
	}
}

func TestBradleyTerryDrawsAreEqualAndNeutral(t *testing.T) {
	strategy := bradleyTerryRankingStrategy{}
	votes := []store.Vote{
		valueVote("a", "b", 3, 1, 5),
		valueVote("b", "a", 3, 1, 5),
	}
	stats, _ := strategy.Compute(votes, strategyImages("a", "b"), nil)
	byID := statsByID(stats)
	if math.Abs(byID["a"].score-byID["b"].score) > 1e-9 {
		t.Fatalf("draw scores differ: %v vs %v", byID["a"].score, byID["b"].score)
	}
	if math.Abs(byID["a"].score) > 1e-9 {
		t.Fatalf("draw-only score = %v, want neutral 0", byID["a"].score)
	}
}

func TestBradleyTerryUpsetBeatsWinAgainstWeakOpponent(t *testing.T) {
	strategy := bradleyTerryRankingStrategy{}
	images := strategyImages("strong", "weak", "average", "challenger")

	// strong dominates average, weak loses to average.
	base := []store.Vote{
		winnerVote("strong", "average", "strong", 1),
		winnerVote("strong", "average", "strong", 1),
		winnerVote("strong", "average", "strong", 1),
		winnerVote("average", "weak", "average", 1),
		winnerVote("average", "weak", "average", 1),
		winnerVote("average", "weak", "average", 1),
	}

	beatStrong := append(append([]store.Vote(nil), base...), winnerVote("challenger", "strong", "challenger", 1))
	beatWeak := append(append([]store.Vote(nil), base...), winnerVote("challenger", "weak", "challenger", 1))

	statsStrong, _ := strategy.Compute(beatStrong, images, nil)
	statsWeak, _ := strategy.Compute(beatWeak, images, nil)
	strongUpset := statsByID(statsStrong)["challenger"].score
	weakWin := statsByID(statsWeak)["challenger"].score
	if strongUpset <= weakWin {
		t.Fatalf("beating strong (%v) should improve challenger more than beating weak (%v)", strongUpset, weakWin)
	}
}

func TestBradleyTerryRepeatedWinsStayBounded(t *testing.T) {
	strategy := bradleyTerryRankingStrategy{}
	var votes []store.Vote
	for i := 0; i < 20; i++ {
		votes = append(votes, winnerVote("a", "b", "a", 1))
	}
	stats, _ := strategy.Compute(votes, strategyImages("a", "b"), nil)
	byID := statsByID(stats)
	if byID["a"].score > 1 || byID["a"].score < -1 {
		t.Fatalf("repeated wins escaped bounds: %v", byID["a"].score)
	}
	if byID["a"].score <= byID["b"].score {
		t.Fatalf("winner should outrank loser: %v <= %v", byID["a"].score, byID["b"].score)
	}
}
