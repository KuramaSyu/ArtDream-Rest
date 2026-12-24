package web

import (
	"fmt"
	"math"
	"strings"

	"artdream/internal/store"

	"github.com/gin-gonic/gin"
)

const (
	// strategyBradleyTerry is the default ranking strategy. Every vote is a
	// soft pairwise comparison; Bradley-Terry estimates one latent strength per
	// image so beating a strong image matters more than beating a weak one.
	// The public score is a bounded transform of that strength in [-1, 1].
	strategyBradleyTerry = "bradley-terry"
	// strategyAHP derives normalized priority weights from the pairwise vote
	// stream.
	strategyAHP = "ahp"
	// strategyLegacy keeps the original additive score/win-rate aggregation.
	strategyLegacy = "legacy"

	// btDefaultScore is the score of a new / unvoted image. It is deliberately
	// below neutral (0) so new uploads do not surface in rankings.
	btDefaultScore = -1.0
	// minRankVotes is the minimum number of counted votes an image needs before
	// it may appear on a public ranking endpoint.
	minRankVotes = 2

	// Bradley-Terry fitting constants. Regularization pulls sparse images toward
	// the neutral latent baseline (0) and fixes the arbitrary rating gauge; the
	// damping keeps the iterative Newton steps stable on sparse vote graphs.
	btRegularization = 0.1
	btMaxIterations  = 200
	btDamping        = 0.8
	btMaxStep        = 2.0
	btMaxStrength    = 10.0
	// btReferenceStrength is the latent strength mapped to the neutral score 0.
	btReferenceStrength = 0.0

	// ahpMaxRatio is the top of the Saaty 1-9 pairwise comparison scale. Vote
	// weights (0..VoteSpeedMaxFactor) are mapped linearly onto 1..9 (and
	// beyond for exceptionally fast voters), so a tie is 1 and a
	// maximum-confidence win is at least 9.
	ahpMaxRatio = 9.0
)

// rankingStrategy turns a vote stream into per-image ranking statistics.
// Implementations are stateless and safe for concurrent requests. Scores are
// always derived from the individual stored votes at request time; no
// strategy writes aggregated scores back to the database.
type rankingStrategy interface {
	Name() string
	Compute(votes []store.Vote, images map[string]*store.Image, skip func(*store.Image) bool) ([]*rankStats, int)
}

// resolveRankingStrategy reads ?strategy= (or ?rankingStrategy=) and defaults
// to Bradley-Terry. Unknown strategies are rejected so clients cannot silently
// get a different ranking than they asked for.
func resolveRankingStrategy(c *gin.Context) (rankingStrategy, error) {
	return resolveRankingStrategyName(firstNonEmpty(
		c.Query("strategy"),
		c.Query("rankingStrategy"),
	))
}

func resolveRankingStrategyName(name string) (rankingStrategy, error) {
	switch strings.ToLower(strings.TrimSpace(name)) {
	case "", strategyBradleyTerry, "bt", "bradleyterry", "bradley_terry", "default":
		return bradleyTerryRankingStrategy{}, nil
	case strategyAHP, "ahp-v1", "saaty":
		return ahpRankingStrategy{}, nil
	case strategyLegacy, "additive", "score":
		return legacyRankingStrategy{}, nil
	default:
		return nil, fmt.Errorf("strategy must be one of bradley-terry, bt, ahp, legacy")
	}
}

// --- Bradley-Terry strategy ----------------------------------------------

type bradleyTerryRankingStrategy struct{}

func (bradleyTerryRankingStrategy) Name() string { return strategyBradleyTerry }

// btObservation is one stored vote translated into a soft pairwise comparison.
// targetLeft is the observed probability that the left image is better; it is
// 0.5 for a draw, 0.75 for a slight left preference, 1 for a clear left win,
// and the mirror values for right preferences.
type btObservation struct {
	left       string
	right      string
	targetLeft float64
	weight     float64
}

// Compute fits a Bradley-Terry model to the stored vote stream.
//
// Each vote contributes a soft target (from the original 1..5 / 1..100 value,
// or from a binary winner) and is compared against the model's predicted
// probability that the left image beats the right image. An upset (weak image
// beats strong image) has a large prediction error and therefore changes the
// strengths more than an expected result. The displayed score is a bounded
// transform of the fitted strength, in [-1, 1]. Images without votes start at
// the worst score (-1), never at a neutral value.
func (bradleyTerryRankingStrategy) Compute(votes []store.Vote, images map[string]*store.Image, skip func(*store.Image) bool) ([]*rankStats, int) {
	byID := make(map[string]*rankStats, len(images))
	ensure := func(img *store.Image) *rankStats {
		st := byID[img.ID]
		if st == nil {
			st = &rankStats{image: img, score: btDefaultScore}
			byID[img.ID] = st
		}
		return st
	}
	for _, img := range images {
		if img == nil {
			continue
		}
		if skip != nil && skip(img) {
			continue
		}
		ensure(img)
	}

	observations := make([]btObservation, 0, len(votes))
	totalVotes := 0
	for i := range votes {
		v := &votes[i]
		left, right := images[v.LeftImageID], images[v.RightImageID]
		if left == nil || right == nil {
			continue // image deleted: its history no longer counts
		}
		if skip != nil && (skip(left) || skip(right)) {
			continue // hidden by policy/exclude filters
		}
		totalVotes++

		ls, rs := ensure(left), ensure(right)
		ls.votes++
		rs.votes++

		switch {
		case v.WinnerImageID == nil:
			ls.ties++
			rs.ties++
		case *v.WinnerImageID == left.ID:
			ls.wins++
			rs.losses++
		default:
			rs.wins++
			ls.losses++
		}

		observations = append(observations, btObservation{
			left:       left.ID,
			right:      right.ID,
			targetLeft: btSoftTargetLeft(v),
			weight:     btVoteWeight(v),
		})
	}

	ids := make([]string, 0, len(byID))
	for id, st := range byID {
		if st.votes > 0 {
			ids = append(ids, id)
		}
	}
	strengths := fitBradleyTerry(ids, observations)

	out := make([]*rankStats, 0, len(byID))
	for id, st := range byID {
		st.score = btDefaultScore
		if st.votes > 0 {
			// Map the unbounded latent strength onto a bounded score in [-1, 1].
			// sigmoid(0) = 0.5 gives neutral score 0; stronger images approach +1
			// and weaker images approach -1 without ever exceeding the bounds.
			st.score = 2*btSigmoid(strengths[id]-btReferenceStrength) - 1
		}
		out = append(out, st)
	}
	return out, totalVotes
}

// btSoftTargetLeft converts a stored vote into the observed probability that
// the left image is better.
//
// For value-scaled modes the raw value runs from minValue (left much better)
// to maxValue (right much better). Subtracting it from maxValue and dividing
// by the full range turns it into a left-win probability: minValue -> 1 (left
// clearly wins), midpoint -> 0.5 (draw), maxValue -> 0 (right clearly wins).
// For example on the 1..5 frontend scale, 1 -> 1.0, 2 -> 0.75, 3 -> 0.5,
// 4 -> 0.25 and 5 -> 0.0. Binary votes without a numeric value fall back to
// 1 / 0, and every draw becomes 0.5.
func btSoftTargetLeft(v *store.Vote) float64 {
	if v.WinnerImageID == nil {
		return 0.5
	}
	if v.Value != nil && v.MaxValue > v.MinValue {
		y := float64(v.MaxValue-*v.Value) / float64(v.MaxValue-v.MinValue)
		if y < 0 {
			return 0
		}
		if y > 1 {
			return 1
		}
		return y
	}
	if *v.WinnerImageID == v.LeftImageID {
		return 1
	}
	return 0
}

// btVoteWeight returns the sample weight of a vote. The judgment magnitude is
// already encoded in btSoftTargetLeft, so only the voter's response-speed
// confidence scales the observation; neutral / missing speed data means 1.
func btVoteWeight(v *store.Vote) float64 {
	speed := v.VoteSpeed
	if speed <= 0 {
		speed = store.VoteSpeedNeutral
	}
	factor := speed / store.VoteSpeedNeutral
	if factor > store.VoteSpeedMaxFactor {
		factor = store.VoteSpeedMaxFactor
	}
	if factor < 0 {
		factor = 0
	}
	return factor
}

// btSigmoid is the logistic function 1 / (1 + exp(-x)) with overflow-safe
// branches. It converts a latent strength difference into a win probability
// between 0 and 1.
func btSigmoid(x float64) float64 {
	if x >= 0 {
		return 1 / (1 + math.Exp(-x))
	}
	z := math.Exp(x)
	return z / (1 + z)
}

// fitBradleyTerry finds one latent strength per image maximizing the weighted
// soft-label Bradley-Terry log-likelihood with a small L2 prior toward 0.
//
// For each observation the model predicts p = sigmoid(theta_left - theta_right),
// the probability that the left image beats the right image. The gradient for
// the left image is weight * (targetLeft - p); a large surprise (an upset)
// therefore produces a larger update than an expected result. The diagonal
// Newton step divides the gradient by the local curvature weight*p*(1-p) plus
// the regularization term, which converges quickly and stays stable.
func fitBradleyTerry(ids []string, observations []btObservation) map[string]float64 {
	strengths := make(map[string]float64, len(ids))
	for _, id := range ids {
		strengths[id] = 0
	}

	for iter := 0; iter < btMaxIterations; iter++ {
		gradient := make(map[string]float64, len(ids))
		curvature := make(map[string]float64, len(ids))
		for _, id := range ids {
			// The L2 prior contributes both a gradient and curvature term; it
			// keeps sparsely voted images near the neutral baseline and fixes
			// the otherwise arbitrary absolute rating gauge.
			curvature[id] = btRegularization
		}

		for _, obs := range observations {
			diff := strengths[obs.left] - strengths[obs.right]
			// p is the predicted probability that the left image wins.
			p := btSigmoid(diff)
			// Gradient of the weighted log-likelihood with respect to the
			// strength difference: positive when left exceeded expectations,
			// negative when it underperformed.
			g := obs.weight * (obs.targetLeft - p)
			gradient[obs.left] += g
			gradient[obs.right] -= g
			// Negative second derivative of the log-likelihood: how strongly
			// the prediction already pins down this comparison.
			c := obs.weight * p * (1 - p)
			curvature[obs.left] += c
			curvature[obs.right] += c
		}

		maxDelta := 0.0
		for _, id := range ids {
			// Pull the latent strength back toward 0 (the prior baseline).
			gradient[id] -= btRegularization * strengths[id]
			step := btDamping * gradient[id] / curvature[id]
			if step > btMaxStep {
				step = btMaxStep
			} else if step < -btMaxStep {
				step = -btMaxStep
			}
			strengths[id] += step
			if strengths[id] > btMaxStrength {
				strengths[id] = btMaxStrength
			} else if strengths[id] < -btMaxStrength {
				strengths[id] = -btMaxStrength
			}
			if step < 0 {
				step = -step
			}
			if step > maxDelta {
				maxDelta = step
			}
		}
		if maxDelta < 1e-8 {
			break
		}
	}
	return strengths
}

// --- legacy additive strategy --------------------------------------------

type legacyRankingStrategy struct{}

func (legacyRankingStrategy) Name() string { return strategyLegacy }

func (legacyRankingStrategy) Compute(votes []store.Vote, images map[string]*store.Image, skip func(*store.Image) bool) ([]*rankStats, int) {
	return computeRankStats(votes, images, skip)
}

// --- AHP strategy --------------------------------------------------------

type ahpRankingStrategy struct{}

func (ahpRankingStrategy) Name() string { return strategyAHP }

// Compute builds an (implicit) pairwise comparison matrix from all votes and
// derives the AHP priority vector with the geometric-mean method.
//
// For every counted vote the winner/loser relationship contributes a Saaty
// ratio of 1+8*weight, where weight is the speed-scaled judgment weight.
// Multiple judgments about the same pair are aggregated
// with their geometric mean. Pairs without a direct vote are treated as
// neutral (ratio 1), which makes the matrix complete without allocating an
// N×N grid: only observed pairs are stored.
//
// The priority vector is the normalized geometric mean of each row:
//
//	log(w_i) = (1/N) * sum_j log(a_ij)
//
// Exponents are normalized with a max-shift to avoid overflow/underflow.
func (ahpRankingStrategy) Compute(votes []store.Vote, images map[string]*store.Image, skip func(*store.Image) bool) ([]*rankStats, int) {
	byID := make(map[string]*rankStats, len(images))
	ensure := func(img *store.Image) *rankStats {
		st := byID[img.ID]
		if st == nil {
			st = &rankStats{image: img}
			byID[img.ID] = st
		}
		return st
	}

	type pairKey struct{ low, high string }
	type pairAgg struct {
		sumLog float64
		count  int
	}
	pairs := make(map[pairKey]*pairAgg)
	totalVotes := 0

	for i := range votes {
		v := &votes[i]
		left, right := images[v.LeftImageID], images[v.RightImageID]
		if left == nil || right == nil {
			continue // image deleted: its history no longer counts
		}
		if skip != nil && (skip(left) || skip(right)) {
			continue // hidden by policy/exclude filters
		}
		totalVotes++

		ls, rs := ensure(left), ensure(right)
		ls.votes++
		rs.votes++

		low, high := left.ID, right.ID
		if low > high {
			low, high = high, low
		}
		key := pairKey{low: low, high: high}
		agg := pairs[key]
		if agg == nil {
			agg = &pairAgg{}
			pairs[key] = agg
		}
		agg.count++

		switch {
		case v.WinnerImageID == nil:
			ls.ties++
			rs.ties++
			// A tie is a neutral 1:1 judgment; log(1) is zero.
		case *v.WinnerImageID == left.ID:
			ls.wins++
			rs.losses++
			if left.ID == low {
				agg.sumLog += ahpLogRatio(v.EffectiveWeight())
			} else {
				agg.sumLog -= ahpLogRatio(v.EffectiveWeight())
			}
		default:
			rs.wins++
			ls.losses++
			if right.ID == low {
				agg.sumLog += ahpLogRatio(v.EffectiveWeight())
			} else {
				agg.sumLog -= ahpLogRatio(v.EffectiveWeight())
			}
		}
	}

	out := make([]*rankStats, 0, len(byID))
	if len(byID) == 0 {
		return out, totalVotes
	}

	rowLogSums := make(map[string]float64, len(byID))
	for key, agg := range pairs {
		if agg.count == 0 {
			continue
		}
		meanLog := agg.sumLog / float64(agg.count)
		rowLogSums[key.low] += meanLog
		rowLogSums[key.high] -= meanLog
	}

	n := float64(len(byID))
	logWeights := make(map[string]float64, len(byID))
	maxLog := math.Inf(-1)
	for id := range byID {
		lw := rowLogSums[id] / n
		logWeights[id] = lw
		if lw > maxLog {
			maxLog = lw
		}
	}

	total := 0.0
	weights := make(map[string]float64, len(byID))
	for id, lw := range logWeights {
		w := math.Exp(lw - maxLog)
		weights[id] = w
		total += w
	}

	for id, st := range byID {
		if total > 0 {
			st.score = weights[id] / total
		}
		out = append(out, st)
	}
	return out, totalVotes
}

// ahpLogRatio maps an effective vote weight onto the Saaty scale and returns
// its natural logarithm. Speed-scaled weights can exceed 1 for fast voters,
// up to VoteSpeedMaxFactor.
func ahpLogRatio(weight float64) float64 {
	if weight < 0 {
		weight = 0
	}
	if weight > store.VoteSpeedMaxFactor {
		weight = store.VoteSpeedMaxFactor
	}
	return math.Log(1 + (ahpMaxRatio-1)*weight)
}
