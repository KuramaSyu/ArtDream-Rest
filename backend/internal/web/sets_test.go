package web

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"artdream/internal/store"

	"github.com/gin-gonic/gin"
)

func TestRankingSetVotesAreIsolated(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()
	ctx := context.Background()

	for _, id := range []string{"a", "b", "c"} {
		if err := st.CreateImage(ctx, &store.Image{
			ID: id, Author: "Ada", Title: id, StoragePath: id + ".jpg",
			MimeType: "image/jpeg", Width: 400, Height: 300,
		}); err != nil {
			t.Fatalf("create image %s: %v", id, err)
		}
	}
	set := &store.RankingSet{Slug: "best-of", Name: "Best of"}
	if err := st.CreateRankingSet(ctx, set); err != nil {
		t.Fatalf("create set: %v", err)
	}
	if err := st.ReplaceRankingSetImages(ctx, set.ID, []string{"a", "b"}); err != nil {
		t.Fatalf("set images: %v", err)
	}
	if ok, err := st.RankingSetContainsImages(ctx, set.ID, []string{"a", "b"}); err != nil || !ok {
		t.Fatalf("membership = %v, %v", ok, err)
	}
	if ok, err := st.RankingSetContainsImages(ctx, set.ID, []string{"a", "c"}); err != nil || ok {
		t.Fatalf("non-member should not be contained: %v, %v", ok, err)
	}
	mode, err := st.GetVoteModeByName(ctx, "ahp5")
	if err != nil {
		t.Fatalf("mode: %v", err)
	}
	valueWinA, valueWinB := 1, 5
	winnerA, winnerB := "a", "b"
	global := &store.Vote{SetID: 0, ModeID: mode.ID, ModeName: mode.Name, LeftImageID: "a", RightImageID: "b", WinnerImageID: &winnerA, Value: &valueWinA, MinValue: 1, MaxValue: 5, Weight: 1}
	setVote := &store.Vote{SetID: set.ID, ModeID: mode.ID, ModeName: mode.Name, LeftImageID: "a", RightImageID: "b", WinnerImageID: &winnerB, Value: &valueWinB, MinValue: 1, MaxValue: 5, Weight: 1}
	for _, v := range []*store.Vote{global, setVote} {
		if err := st.CreateVote(ctx, v); err != nil {
			t.Fatalf("create vote: %v", err)
		}
		dup := *v
		dup.ID = 0
		if err := st.CreateVote(ctx, &dup); err != nil {
			t.Fatalf("create duplicate vote: %v", err)
		}
	}

	globalID, setID := int64(0), set.ID
	globalVotes, _, err := st.ListVotes(ctx, store.VoteFilter{SetID: &globalID, Limit: -1})
	if err != nil {
		t.Fatalf("list global: %v", err)
	}
	if len(globalVotes) != 2 {
		t.Fatalf("global votes = %+v", globalVotes)
	}
	setVotes, _, err := st.ListVotes(ctx, store.VoteFilter{SetID: &setID, Limit: -1})
	if err != nil {
		t.Fatalf("list set: %v", err)
	}
	if len(setVotes) != 2 {
		t.Fatalf("set votes = %+v", setVotes)
	}

	// Public global ranking uses only Global votes; the set has its own mirror result.
	srv := &Server{Store: st, rankCache: newRankingCache()}
	globalEntries, _, err := srv.rankEntriesForWindow(ctx, rangeWindow{Label: "all"}, store.VoteFilter{SetID: &globalID, Limit: -1}, &store.VisibilityPolicy{}, nil, "all", nil, ahpRankingStrategy{}, nil)
	if err != nil {
		t.Fatalf("global rank: %v", err)
	}
	setEntries, _, err := srv.rankEntriesForWindow(ctx, rangeWindow{Label: "all"}, store.VoteFilter{SetID: &setID, Limit: -1}, &store.VisibilityPolicy{}, nil, "all", nil, ahpRankingStrategy{}, nil)
	if err != nil {
		t.Fatalf("set rank: %v", err)
	}
	if len(globalEntries) != 2 || len(setEntries) != 2 {
		t.Fatalf("entries global=%d set=%d", len(globalEntries), len(setEntries))
	}
	if globalEntries[0].ID != "a" || setEntries[0].ID != "b" {
		t.Fatalf("isolation failed: global top=%s set top=%s", globalEntries[0].ID, setEntries[0].ID)
	}
}

func TestAddImagesToRankingSetKeepsExistingMembership(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()
	ctx := context.Background()
	set := &store.RankingSet{Slug: "picks", Name: "Picks"}
	if err := st.CreateRankingSet(ctx, set); err != nil {
		t.Fatalf("create set: %v", err)
	}
	for _, id := range []string{"a", "b", "c"} {
		if err := st.CreateImage(ctx, &store.Image{
			ID: id, Author: "Ada", StoragePath: id + ".jpg",
			MimeType: "image/jpeg", Width: 400, Height: 300,
		}); err != nil {
			t.Fatalf("create image %s: %v", id, err)
		}
	}
	if err := st.ReplaceRankingSetImages(ctx, set.ID, []string{"a"}); err != nil {
		t.Fatalf("set images: %v", err)
	}
	if err := st.AddImagesToRankingSet(ctx, set.ID, []string{"a", "b", "c"}); err != nil {
		t.Fatalf("add images: %v", err)
	}
	if ok, err := st.RankingSetContainsImages(ctx, set.ID, []string{"a", "b", "c"}); err != nil || !ok {
		t.Fatalf("membership = %v, %v", ok, err)
	}
}

func TestCreateSetSlugAndAutoShareFields(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer st.Close()
	srv := &Server{Store: st, rankCache: newRankingCache()}

	body := bytes.NewBufferString(`{"name":"Summer Picks"}`)
	req := httptest.NewRequest(http.MethodPost, "/api/v1/admin/sets", body)
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	// Bypass auth middleware for this focused handler test.
	ctx, _ := newTestContext(rec, req)
	srv.createSet(ctx)
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	var created store.RankingSet
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if created.Slug != "summer-picks" || created.ID <= 0 {
		t.Fatalf("created = %+v", created)
	}

	// A second set with the same name gets a unique slug.
	rec2 := httptest.NewRecorder()
	req2 := httptest.NewRequest(http.MethodPost, "/api/v1/admin/sets", bytes.NewBufferString(`{"name":"Summer Picks"}`))
	req2.Header.Set("Content-Type", "application/json")
	ctx2, _ := newTestContext(rec2, req2)
	srv.createSet(ctx2)
	if rec2.Code != http.StatusCreated {
		t.Fatalf("second status = %d body=%s", rec2.Code, rec2.Body.String())
	}
	var second store.RankingSet
	_ = json.Unmarshal(rec2.Body.Bytes(), &second)
	if second.Slug == created.Slug {
		t.Fatalf("duplicate slug %q", second.Slug)
	}
}

func newTestContext(rec *httptest.ResponseRecorder, req *http.Request) (*gin.Context, *gin.Engine) {
	gin.SetMode(gin.TestMode)
	c, _ := gin.CreateTestContext(rec)
	c.Request = req
	return c, nil
}
