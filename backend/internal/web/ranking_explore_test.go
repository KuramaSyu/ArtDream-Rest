package web

import (
	"fmt"
	"net/http/httptest"
	"testing"
	"time"

	"artdream/internal/store"

	"github.com/gin-gonic/gin"
)

func exploreEntry(id string, score float64) rankEntry {
	return rankEntry{ID: id, Title: id, Score: score}
}

func exploreImage(id string, created time.Time) store.Image {
	return store.Image{ID: id, Title: id, CreatedAt: created}
}

func TestExploreBoostRewardsUnderVotedImagesOverFreshness(t *testing.T) {
	now := time.Date(2026, 1, 10, 12, 0, 0, 0, time.UTC)
	fresh := exploreImage("fresh", now.Add(-time.Hour))
	stale := exploreImage("stale", now.Add(-30*24*time.Hour))

	brandNew := exploreBoost(&fresh, 0, now)
	if want := 1 + exploreFreshWeight + exploreUnratedWeight; mathAbs(brandNew-want) > 0.01 {
		t.Fatalf("brand-new, unvoted image should reach the maximum boost %v, got %v", want, brandNew)
	}
	if ratedOld := exploreBoost(&stale, 50, now); mathAbs(ratedOld-1) > 0.001 {
		t.Fatalf("old, well-voted image should not be boosted, got %v", ratedOld)
	}
	// A fresh image that already collected votes keeps only the small
	// freshness signal.
	freshRated := exploreBoost(&fresh, exploreVoteSaturation, now)
	if want := 1 + exploreFreshWeight; mathAbs(freshRated-want) > 0.001 {
		t.Fatalf("fresh fully-rated image should keep the freshness share %v, got %v", want, freshRated)
	}
	// Under-voting dominates: an old image without votes outranks a fresh but
	// fully-rated one, and its boost is close to the brand-new maximum.
	unratedOld := exploreBoost(&stale, 0, now)
	if unratedOld <= freshRated {
		t.Fatalf("unvoted image should out-boost a rated one regardless of age, got %v <= %v", unratedOld, freshRated)
	}
	if want := 1 + exploreUnratedWeight; mathAbs(unratedOld-want) > 0.001 {
		t.Fatalf("old unvoted image should keep the under-voted share %v, got %v", want, unratedOld)
	}
	if gap := brandNew - unratedOld; gap > 0.2 {
		t.Fatalf("freshness must stay a minor signal, brand-new leads by %v", gap)
	}
	// Future timestamps must not produce boosts above the cap.
	future := exploreImage("future", now.Add(24*time.Hour))
	if got := exploreBoost(&future, 0, now); mathAbs(got-brandNew) > 0.001 {
		t.Fatalf("future created_at should clamp to full freshness, got %v", got)
	}
}

func TestInjectExploreEntriesAddsUnratedImagesPreferringFresh(t *testing.T) {
	now := time.Date(2026, 1, 10, 12, 0, 0, 0, time.UTC)
	entries := []rankEntry{
		exploreEntry("winner", 0.5),
		exploreEntry("runner", 0.2),
		exploreEntry("third", 0.1),
	}
	plan := &explorePlan{
		Now:     now,
		Enabled: true,
		Candidates: []store.Image{
			exploreImage("winner", now.Add(-time.Hour)), // already ranked
			exploreImage("stale", now.Add(-30*24*time.Hour)),
			exploreImage("fresh", now.Add(-time.Hour)),
		},
	}

	out := injectExploreEntries(append([]rankEntry(nil), entries...), plan)
	injected := map[string]rankEntry{}
	injectedOrder := make([]string, 0, len(out))
	for _, entry := range out {
		if entry.Explore {
			injected[entry.ID] = entry
			injectedOrder = append(injectedOrder, entry.ID)
		}
	}
	if _, ok := injected["winner"]; ok {
		t.Fatal("already ranked image must not be injected twice")
	}
	// Unrated images qualify whatever their age; freshness only decides who is
	// picked first when the limit is tight.
	for _, want := range []string{"fresh", "stale"} {
		if _, ok := injected[want]; !ok {
			t.Fatalf("unrated image %s should have been injected, got %v", want, injectedOrder)
		}
	}
	if len(injectedOrder) > 0 && injectedOrder[0] != "fresh" {
		t.Fatalf("fresh candidates must be injected first, got %v", injectedOrder)
	}
	for id, entry := range injected {
		if entry.orderKey <= 0 {
			t.Fatalf("injected entry %s needs an ordering key, got %v", id, entry.orderKey)
		}
		if entry.Score != 0 {
			t.Fatalf("injected entry %s must keep its real score 0, got %v", id, entry.Score)
		}
		if entry.Boost <= 1 {
			t.Fatalf("injected entry %s needs a boost > 1, got %v", id, entry.Boost)
		}
	}
}

func TestInjectExploreEntriesTargetsASecondOrThirdOfTheRanking(t *testing.T) {
	now := time.Date(2026, 1, 10, 12, 0, 0, 0, time.UTC)
	entries := make([]rankEntry, 30)
	candidates := make([]store.Image, 0, 30)
	for i := range entries {
		entries[i] = exploreEntry(fmt.Sprintf("ranked-%02d", i), 1)
		candidates = append(candidates, exploreImage(fmt.Sprintf("new-%02d", i), now.Add(-time.Duration(i)*time.Minute)))
	}
	plan := &explorePlan{Now: now, Enabled: true, Candidates: candidates}

	out := injectExploreEntries(entries, plan)
	injected := 0
	for _, entry := range out {
		if entry.Explore {
			injected++
		}
	}
	if want := exploreInjectLimit(len(entries)); injected != want {
		t.Fatalf("injected %d unrated images, want %d", injected, want)
	}
	if share := float64(injected) / float64(len(out)); share < 0.33 || share > 0.5 {
		t.Fatalf("unrated share %.2f outside the every-second-or-third target", share)
	}
}

func TestInterleaveExploreEntriesSpacesUnratedImages(t *testing.T) {
	entries := make([]rankEntry, 0, 12)
	for i := 0; i < 8; i++ {
		entries = append(entries, exploreEntry(fmt.Sprintf("ranked-%02d", i), 1))
	}
	for i := 0; i < 4; i++ {
		explored := exploreEntry(fmt.Sprintf("explore-%02d", i), 0)
		explored.Explore = true
		entries = append(entries, explored)
	}

	out := interleaveExploreEntries(entries)
	if len(out) != len(entries) {
		t.Fatalf("expected %d entries, got %d", len(entries), len(out))
	}
	seen := map[string]bool{}
	for i, entry := range out {
		if seen[entry.ID] {
			t.Fatalf("entry %s duplicated", entry.ID)
		}
		seen[entry.ID] = true
		if entry.Explore && i > 0 && out[i-1].Explore {
			t.Fatalf("exploration entries must not cluster: %v", rankIDs(out))
		}
	}
	if first := out[0]; first.Explore {
		t.Fatalf("the top slot should stay with the best voted image, got %s", first.ID)
	}
	top := 0
	for i := 0; i < 10 && i < len(out); i++ {
		if out[i].Explore {
			top++
		}
	}
	if top < 3 || top > 5 {
		t.Fatalf("first ten slots hold %d unrated images, want about 3-4: %v", top, rankIDs(out))
	}

	// Deranked entries keep trailing and are never interleaved.
	deranked := append([]rankEntry(nil), out...)
	deranked[len(deranked)-1].deranked = true
	got := interleaveExploreEntries(deranked)
	if !got[len(got)-1].deranked {
		t.Fatal("deranked entry must stay at the end")
	}
}

func rankIDs(entries []rankEntry) []string {
	ids := make([]string, 0, len(entries))
	for _, entry := range entries {
		ids = append(ids, entry.ID)
	}
	return ids
}

func TestInjectExploreEntriesRespectsTodayFilterAndLimit(t *testing.T) {
	now := time.Date(2026, 1, 10, 12, 0, 0, 0, time.UTC)
	entries := make([]rankEntry, 40)
	for i := range entries {
		entries[i] = exploreEntry("ranked", 1)
	}
	entries[0].ID = "ranked-0"
	candidates := make([]store.Image, 0, 40)
	for i := 0; i < 40; i++ {
		candidates = append(candidates, exploreImage("new-"+string(rune('a'+i%26)), now.Add(-time.Duration(i)*time.Minute)))
	}
	plan := &explorePlan{
		Now:         now,
		Enabled:     true,
		CreatedFrom: todayStart(now),
		Candidates:  candidates,
	}
	out := injectExploreEntries(entries, plan)
	if len(out)-len(entries) > exploreMaxInject {
		t.Fatalf("injection limit exceeded: %d added", len(out)-len(entries))
	}
	// Every injected image is uploaded today, so the today filter lets them in.
	for _, entry := range out {
		if entry.Explore && entry.Image.CreatedAt.Before(plan.CreatedFrom) {
			t.Fatal("injected image is older than the day boundary")
		}
	}

	// With an empty ranking nothing is injected: the smart ladder keeps its
	// existing fallback semantics.
	if out := injectExploreEntries(nil, plan); len(out) != 0 {
		t.Fatalf("empty ranking must stay empty, got %d entries", len(out))
	}
}

func TestSortRankEntriesUsesExplorationOrderKey(t *testing.T) {
	now := time.Date(2026, 1, 10, 12, 0, 0, 0, time.UTC)
	rated := rankEntry{ID: "rated", Score: 0.3}
	fresh := rankEntryFor(&rankStats{image: &store.Image{ID: "fresh", CreatedAt: now.Add(-time.Hour)}})
	fresh.Explore = true
	applyExploreBoost(&fresh, &store.Image{ID: "fresh", CreatedAt: now.Add(-time.Hour)}, 0, &explorePlan{Now: now, Enabled: true})
	fresh.orderKey = 0.2 * exploreBoost(&store.Image{ID: "fresh", CreatedAt: now.Add(-time.Hour)}, 0, now)

	entries := []rankEntry{rated, fresh}
	sortRankEntries(entries)
	if entries[0].ID != "fresh" {
		t.Fatalf("boosted fresh image should sort first, got %s", entries[0].ID)
	}
	if got := rankOrderKey(rated); got != 0.3 {
		t.Fatalf("entries without an order key must fall back to the score, got %v", got)
	}
}

func TestResolveExploreDefaultsToEnabled(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cases := []struct {
		query string
		on    bool
	}{
		{"", true},
		{"?explore=false", false},
		{"?preferNew=0", false},
		{"?exploreNew=no", false},
		{"?preferFresh=on", true},
	}
	for _, tc := range cases {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Request = httptest.NewRequest("GET", "/images/rank"+tc.query, nil)
		got, err := resolveExplore(c)
		if err != nil {
			t.Fatalf("%s: unexpected error %v", tc.query, err)
		}
		if got != tc.on {
			t.Fatalf("%s: expected explore=%v, got %v", tc.query, tc.on, got)
		}
	}

	bad, _ := gin.CreateTestContext(httptest.NewRecorder())
	bad.Request = httptest.NewRequest("GET", "/images/rank?explore=maybe", nil)
	if _, err := resolveExplore(bad); err == nil {
		t.Fatal("invalid boolean must be rejected")
	}
}

func TestResolveTodayOnlyDefaultsToDisabled(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for _, query := range []string{"", "?todayOnly=false", "?onlyToday=0", "?today=off"} {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Request = httptest.NewRequest("GET", "/images/rank"+query, nil)
		got, err := resolveTodayOnly(c)
		if err != nil {
			t.Fatalf("%s: unexpected error %v", query, err)
		}
		if got {
			t.Fatalf("%s: todayOnly must default to false", query)
		}
	}
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	c.Request = httptest.NewRequest("GET", "/images/rank?todayOnly=true", nil)
	if got, err := resolveTodayOnly(c); err != nil || !got {
		t.Fatalf("todayOnly=true should enable the filter, got %v err %v", got, err)
	}
}

func TestTodayStartIsUTCMidnight(t *testing.T) {
	now := time.Date(2026, 1, 10, 23, 59, 0, 0, time.FixedZone("CET", 3600))
	start := todayStart(now)
	want := time.Date(2026, 1, 10, 0, 0, 0, 0, time.UTC)
	if !start.Equal(want) {
		t.Fatalf("expected %v, got %v", want, start)
	}
}

func TestExplorePlanCacheKeyTracksScopeAndTodayFilter(t *testing.T) {
	if got := (*explorePlan)(nil).cacheKey(); got != "off" {
		t.Fatalf("nil plan should disable exploration, got %q", got)
	}
	now := time.Date(2026, 1, 10, 12, 0, 0, 0, time.UTC)
	base := &explorePlan{Now: now, Scope: "all", Enabled: true}
	// Freshness decays with the clock, but not fast enough to warrant a new
	// cache key; the cache TTL bounds the staleness instead.
	if same := (&explorePlan{Now: now.Add(time.Second), Scope: "all", Enabled: true}); base.cacheKey() != same.cacheKey() {
		t.Fatal("plans with the same scope should share a cache key")
	}
	if base.cacheKey() == (*explorePlan)(nil).cacheKey() {
		t.Fatal("exploration must not share a key with the disabled plan")
	}
	// /images/rank and /images/smart filter candidates by different moderation
	// windows, so their pools must not share cached entries.
	if day := (&explorePlan{Now: now, Scope: "day", Enabled: true}); base.cacheKey() == day.cacheKey() {
		t.Fatal("different scopes must not share a cache key")
	}
	withToday := &explorePlan{Now: now, Scope: "all", Enabled: true, CreatedFrom: todayStart(now)}
	if base.cacheKey() == withToday.cacheKey() {
		t.Fatal("today filter must change the cache key")
	}
	// Today-only without exploration must not reuse boosted entries.
	offToday := &explorePlan{Now: now, Scope: "all", CreatedFrom: todayStart(now)}
	if offToday.cacheKey() == withToday.cacheKey() {
		t.Fatal("exploration switch must change the cache key")
	}
	if entries := injectExploreEntries([]rankEntry{exploreEntry("ranked", 1)}, offToday); len(entries) != 1 {
		t.Fatal("a today-only plan without exploration must not inject entries")
	}
}

func TestExploreInjectLimit(t *testing.T) {
	if got := exploreInjectLimit(0); got != 1 {
		t.Fatalf("expected a floor of 1, got %d", got)
	}
	if got := exploreInjectLimit(9); got != 6 {
		t.Fatalf("expected two unrated images per ranked one, got %d", got)
	}
	if got := exploreInjectLimit(10); got != 7 {
		t.Fatalf("expected a 2/5 final share, got %d", got)
	}
	if got := exploreInjectLimit(10_000); got != exploreMaxInject {
		t.Fatalf("expected the cap %d, got %d", exploreMaxInject, got)
	}
}

func mathAbs(v float64) float64 {
	if v < 0 {
		return -v
	}
	return v
}
