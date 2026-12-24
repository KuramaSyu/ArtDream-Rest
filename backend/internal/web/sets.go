package web

import (
	"context"
	"fmt"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"artdream/internal/store"

	"github.com/gin-gonic/gin"
)

var setSlugPattern = regexp.MustCompile(`^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$`)

type rankingSetRequest struct {
	Name        *string  `json:"name"`
	Slug        *string  `json:"slug"`
	Description *string  `json:"description"`
	ImageIDs    []string `json:"imageIds"`
}

type setImagesRequest struct {
	ImageIDs []string `json:"imageIds"`
}

func slugifySetName(name string) string {
	name = strings.ToLower(strings.TrimSpace(name))
	var b strings.Builder
	lastDash := false
	for _, r := range name {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			lastDash = false
			continue
		}
		if !lastDash && b.Len() > 0 {
			b.WriteByte('-')
			lastDash = true
		}
	}
	out := strings.Trim(b.String(), "-")
	if len(out) > 64 {
		out = strings.Trim(out[:64], "-")
	}
	if out == "" {
		out = "set"
	}
	return out
}

func normalizeSetSlug(raw string) (string, error) {
	slug := strings.ToLower(strings.TrimSpace(raw))
	if slug == "" {
		return "", nil
	}
	if slug == store.GlobalSetSlug {
		return "", fmt.Errorf("the slug %q is reserved for the Global ranking", slug)
	}
	if !setSlugPattern.MatchString(slug) {
		return "", fmt.Errorf("slug must use lowercase letters, digits and single dashes (max 64 characters)")
	}
	return slug, nil
}

// resolveRankingSetQuery resolves ?set= / ?setSlug= / ?setId= to a set. An
// empty parameter means the built-in Global set.
func resolveRankingSetQuery(c *gin.Context) (*store.RankingSet, error) {
	raw := firstNonEmpty(
		c.Query("set"),
		c.Query("setSlug"),
		c.Query("set_slug"),
		c.Query("setId"),
		c.Query("set_id"),
	)
	return resolveRankingSetValue(c.Request.Context(), c, raw)
}

func resolveRankingSetValue(ctx context.Context, c *gin.Context, raw string) (*store.RankingSet, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" || strings.EqualFold(raw, store.GlobalSetSlug) {
		return sStore(c).GetRankingSetByID(ctx, 0)
	}
	if id, err := strconv.ParseInt(raw, 10, 64); err == nil && id > 0 {
		return sStore(c).GetRankingSetByID(ctx, id)
	}
	return sStore(c).GetRankingSetBySlug(ctx, raw)
}

// listSets godoc
// @Summary List ranking sets
// @Description Returns the built-in Global set first, followed by every admin-created set and its live image count.
// @Tags sets
// @Produce json
// @Success 200 {array} store.RankingSet
// @Failure 500 {object} apiError
// @Router /sets [get]
func (s *Server) listSets(c *gin.Context) {
	sets, err := s.Store.ListRankingSets(c.Request.Context())
	if err != nil {
		serverError(c, err)
		return
	}
	c.JSON(http.StatusOK, sets)
}

// getSet godoc
// @Summary Get a ranking set
// @Description Resolves a set by slug. Use "global" for the default ranking.
// @Tags sets
// @Produce json
// @Param slug path string true "Set slug"
// @Success 200 {object} store.RankingSet
// @Failure 404 {object} apiError
// @Failure 500 {object} apiError
// @Router /sets/{slug} [get]
func (s *Server) getSet(c *gin.Context) {
	set, err := s.Store.GetRankingSetBySlug(c.Request.Context(), c.Param("slug"))
	if err != nil {
		asStoreError(c, err)
		return
	}
	c.JSON(http.StatusOK, set)
}

func (s *Server) populateSetImageIDs(ctx context.Context, set *store.RankingSet) error {
	ids, err := s.Store.GetRankingSetImageIDs(ctx, set.ID)
	if err != nil {
		return err
	}
	set.ImageIDs = ids
	return nil
}

func (s *Server) setDetail(c *gin.Context, id int64) (*store.RankingSet, error) {
	set, err := s.Store.GetRankingSetByID(c.Request.Context(), id)
	if err != nil {
		return nil, err
	}
	if err := s.populateSetImageIDs(c.Request.Context(), set); err != nil {
		return nil, err
	}
	return set, nil
}

// listSetsAdmin godoc
// @Summary List ranking sets (admin)
// @Description Lists all sets including the built-in Global set. Created sets include their image ids.
// @Tags admin
// @Security BearerAuth
// @Produce json
// @Success 200 {array} store.RankingSet
// @Failure 401 {object} apiError
// @Failure 403 {object} apiError
// @Failure 500 {object} apiError
// @Router /admin/sets [get]
func (s *Server) listSetsAdmin(c *gin.Context) {
	ctx := c.Request.Context()
	sets, err := s.Store.ListRankingSets(ctx)
	if err != nil {
		serverError(c, err)
		return
	}
	for i := range sets {
		if sets[i].IsGlobal {
			continue
		}
		if err := s.populateSetImageIDs(ctx, &sets[i]); err != nil {
			serverError(c, err)
			return
		}
	}
	c.JSON(http.StatusOK, sets)
}

// getSetAdmin godoc
// @Summary Get a ranking set (admin)
// @Tags admin
// @Security BearerAuth
// @Produce json
// @Param id path int true "Set ID"
// @Success 200 {object} store.RankingSet
// @Failure 404 {object} apiError
// @Failure 401 {object} apiError
// @Failure 403 {object} apiError
// @Failure 500 {object} apiError
// @Router /admin/sets/{id} [get]
func (s *Server) getSetAdmin(c *gin.Context) {
	id, ok := parseIDParam(c, "id")
	if !ok {
		return
	}
	set, err := s.setDetail(c, id)
	if err != nil {
		asStoreError(c, err)
		return
	}
	c.JSON(http.StatusOK, set)
}

func (s *Server) validateSetImageIDs(ctx context.Context, imageIDs []string) ([]string, error) {
	ids := make([]string, 0, len(imageIDs))
	seen := make(map[string]struct{}, len(imageIDs))
	for _, raw := range imageIDs {
		id := strings.TrimSpace(raw)
		if id == "" {
			continue
		}
		if _, dup := seen[id]; dup {
			continue
		}
		seen[id] = struct{}{}
		ids = append(ids, id)
	}
	if len(ids) == 0 {
		return []string{}, nil
	}
	images, err := s.Store.GetImagesByIDs(ctx, ids)
	if err != nil {
		return nil, err
	}
	for _, id := range ids {
		if images[id] == nil {
			return nil, fmt.Errorf("unknown image id %q", id)
		}
	}
	return ids, nil
}

// createSet godoc
// @Summary Create a ranking set (admin)
// @Description Creates a set with its own vote stream. When slug is omitted it is derived from the name and made unique.
// @Tags admin
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param payload body rankingSetRequest true "Set definition"
// @Success 201 {object} store.RankingSet
// @Failure 400 {object} apiError
// @Failure 401 {object} apiError
// @Failure 403 {object} apiError
// @Failure 409 {object} apiError
// @Failure 500 {object} apiError
// @Router /admin/sets [post]
func (s *Server) createSet(c *gin.Context) {
	var req rankingSetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		badRequest(c, "Could not parse the set payload.")
		return
	}
	name := ""
	if req.Name != nil {
		name = trimTo(*req.Name, 120)
	}
	if name == "" {
		badRequest(c, "name is required.")
		return
	}
	desc := ""
	if req.Description != nil {
		desc = trimTo(*req.Description, 400)
	}
	ctx := c.Request.Context()
	rawSlug := ""
	if req.Slug != nil {
		rawSlug = *req.Slug
	}
	explicitSlug := strings.TrimSpace(rawSlug) != ""
	slug := ""
	if explicitSlug {
		normalized, err := normalizeSetSlug(rawSlug)
		if err != nil {
			badRequest(c, err.Error())
			return
		}
		if normalized == "" {
			badRequest(c, "slug cannot be empty.")
			return
		}
		slug = normalized
	} else {
		base := slugifySetName(name)
		slug = base
		for suffix := 2; suffix < 1000; suffix++ {
			_, err := s.Store.GetRankingSetBySlug(ctx, slug)
			if err == store.ErrNotFound {
				break
			}
			if err != nil {
				serverError(c, err)
				return
			}
			slug = fmt.Sprintf("%s-%d", base, suffix)
		}
	}
	imageIDs, err := s.validateSetImageIDs(ctx, req.ImageIDs)
	if err != nil {
		badRequest(c, err.Error())
		return
	}
	user := currentUser(c)
	set := &store.RankingSet{
		Slug:        slug,
		Name:        name,
		Description: desc,
	}
	if user != nil {
		set.CreatedBy = &user.ID
	}
	if err := s.Store.CreateRankingSet(ctx, set); err != nil {
		if err == store.ErrConflict {
			conflict(c, "A set with that slug already exists.")
			return
		}
		serverError(c, err)
		return
	}
	if len(imageIDs) > 0 {
		if err := s.Store.ReplaceRankingSetImages(ctx, set.ID, imageIDs); err != nil {
			serverError(c, err)
			return
		}
	}
	s.invalidateRankingCache()
	created, err := s.setDetail(c, set.ID)
	if err != nil {
		serverError(c, err)
		return
	}
	c.JSON(http.StatusCreated, created)
}

// updateSet godoc
// @Summary Update a ranking set (admin)
// @Tags admin
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param id path int true "Set ID"
// @Param payload body rankingSetRequest true "Fields to update"
// @Success 200 {object} store.RankingSet
// @Failure 400 {object} apiError
// @Failure 404 {object} apiError
// @Failure 409 {object} apiError
// @Failure 401 {object} apiError
// @Failure 403 {object} apiError
// @Failure 500 {object} apiError
// @Router /admin/sets/{id} [patch]
func (s *Server) updateSet(c *gin.Context) {
	id, ok := parseIDParam(c, "id")
	if !ok {
		return
	}
	var req rankingSetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		badRequest(c, "Could not parse the update payload.")
		return
	}
	ctx := c.Request.Context()
	set, err := s.Store.GetRankingSetByID(ctx, id)
	if err != nil {
		asStoreError(c, err)
		return
	}
	if set.IsGlobal {
		badRequest(c, "The Global set cannot be modified.")
		return
	}
	if req.Name != nil {
		name := trimTo(*req.Name, 120)
		if name == "" {
			badRequest(c, "name cannot be empty.")
			return
		}
		set.Name = name
	}
	if req.Slug != nil {
		normalized, err := normalizeSetSlug(*req.Slug)
		if err != nil {
			badRequest(c, err.Error())
			return
		}
		if normalized == "" {
			badRequest(c, "slug cannot be empty.")
			return
		}
		set.Slug = normalized
	}
	if req.Description != nil {
		set.Description = trimTo(*req.Description, 400)
	}
	if err := s.Store.UpdateRankingSet(ctx, set); err != nil {
		if err == store.ErrConflict {
			conflict(c, "A set with that slug already exists.")
			return
		}
		asStoreError(c, err)
		return
	}
	s.invalidateRankingCache()
	updated, err := s.setDetail(c, id)
	if err != nil {
		serverError(c, err)
		return
	}
	c.JSON(http.StatusOK, updated)
}

// deleteSet godoc
// @Summary Delete a ranking set (admin)
// @Description Deletes the set, its membership and its set-scoped votes. Images and Global votes stay untouched.
// @Tags admin
// @Security BearerAuth
// @Produce json
// @Param id path int true "Set ID"
// @Success 200 {object} DeleteVoteResponse
// @Failure 404 {object} apiError
// @Failure 401 {object} apiError
// @Failure 403 {object} apiError
// @Failure 500 {object} apiError
// @Router /admin/sets/{id} [delete]
func (s *Server) deleteSet(c *gin.Context) {
	id, ok := parseIDParam(c, "id")
	if !ok {
		return
	}
	if err := s.Store.DeleteRankingSet(c.Request.Context(), id); err != nil {
		asStoreError(c, err)
		return
	}
	s.invalidateRankingCache()
	c.JSON(http.StatusOK, gin.H{"deleted": id})
}

// replaceSetImages godoc
// @Summary Set the images of a ranking set (admin)
// @Description Replaces the complete membership of a set with the supplied live image ids.
// @Tags admin
// @Security BearerAuth
// @Accept json
// @Produce json
// @Param id path int true "Set ID"
// @Param payload body setImagesRequest true "Membership"
// @Success 200 {object} store.RankingSet
// @Failure 400 {object} apiError
// @Failure 404 {object} apiError
// @Failure 401 {object} apiError
// @Failure 403 {object} apiError
// @Failure 500 {object} apiError
// @Router /admin/sets/{id}/images [put]
func (s *Server) replaceSetImages(c *gin.Context) {
	id, ok := parseIDParam(c, "id")
	if !ok {
		return
	}
	var req setImagesRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		badRequest(c, "Provide imageIds.")
		return
	}
	ctx := c.Request.Context()
	if _, err := s.Store.GetRankingSetByID(ctx, id); err != nil {
		asStoreError(c, err)
		return
	}
	imageIDs, err := s.validateSetImageIDs(ctx, req.ImageIDs)
	if err != nil {
		badRequest(c, err.Error())
		return
	}
	if err := s.Store.ReplaceRankingSetImages(ctx, id, imageIDs); err != nil {
		asStoreError(c, err)
		return
	}
	s.invalidateRankingCache()
	set, err := s.setDetail(c, id)
	if err != nil {
		serverError(c, err)
		return
	}
	c.JSON(http.StatusOK, set)
}

type setOverviewResponse struct {
	Set        store.RankingSet `json:"set"`
	Strategy   string           `json:"strategy"`
	TotalVotes int              `json:"totalVotes"`
	Images     []rankEntry      `json:"images"`
}

// setOverview godoc
// @Summary Get a set overview with every image and its score (admin)
// @Description Returns all images belonging to a set (Global includes all live images) together with their set-scoped score and vote counts. Use the admin votes endpoint with ?set=<slug>&imageId=<id> for the individual votes of one image.
// @Tags admin
// @Security BearerAuth
// @Produce json
// @Param id path string true "Set slug (or id, or 'global')"
// @Success 200 {object} setOverviewResponse
// @Failure 404 {object} apiError
// @Failure 401 {object} apiError
// @Failure 403 {object} apiError
// @Failure 500 {object} apiError
// @Router /admin/sets/{id}/overview [get]
func (s *Server) setOverview(c *gin.Context) {
	ctx := c.Request.Context()
	set, err := resolveRankingSetValue(ctx, c, c.Param("id"))
	if err != nil {
		asStoreError(c, err)
		return
	}
	if err := s.populateSetImageIDs(ctx, set); err != nil {
		serverError(c, err)
		return
	}
	imagesByID, err := s.Store.GetImagesByIDs(ctx, set.ImageIDs)
	if err != nil {
		serverError(c, err)
		return
	}
	images := make(map[string]*store.Image, len(imagesByID))
	for id, img := range imagesByID {
		images[id] = img
	}
	strategy, err := resolveRankingStrategy(c)
	if err != nil {
		badRequest(c, err.Error())
		return
	}
	setID := set.ID
	votes, _, err := s.Store.ListVotes(ctx, store.VoteFilter{SetID: &setID, Limit: -1})
	if err != nil {
		asStoreError(c, err)
		return
	}
	stats, totalVotes := strategy.Compute(votes, images, nil)
	sortRankStats(stats)
	entries := make([]rankEntry, 0, len(stats))
	for i, st := range stats {
		entry := rankEntryFor(st)
		entry.Rank = i + 1
		entries = append(entries, entry)
	}
	// The admin overview does not need the full membership list repeated in
	// the metadata block, but keeping ImageCount accurate is useful.
	set.ImageIDs = nil
	c.JSON(http.StatusOK, setOverviewResponse{
		Set:        *set,
		Strategy:   strategy.Name(),
		TotalVotes: totalVotes,
		Images:     entries,
	})
}
