package store

import (
	"context"
	"strings"
	"time"

	"gorm.io/gorm"
)

const (
	GlobalSetSlug = "global"
	GlobalSetName = "Global"
)

func globalRankingSet(ctx context.Context, s *Store) (*RankingSet, error) {
	var n int64
	if err := s.dbWithContext(ctx).Model(&imageRow{}).
		Where("deleted_at IS NULL").Count(&n).Error; err != nil {
		return nil, err
	}
	return &RankingSet{
		ID:         0,
		Slug:       GlobalSetSlug,
		Name:       GlobalSetName,
		ImageCount: int(n),
		IsGlobal:   true,
		ImageIDs:   []string{},
	}, nil
}

func (r *rankingSetRow) toModel(count int) *RankingSet {
	return &RankingSet{
		ID:          r.ID,
		Slug:        r.Slug,
		Name:        r.Name,
		Description: r.Description,
		ImageCount:  count,
		CreatedAt:   unixTime(r.CreatedAt),
		CreatedBy:   r.CreatedBy,
	}
}

// ListRankingSets returns the built-in Global set first followed by every
// admin-created set with its current live image count.
func (s *Store) ListRankingSets(ctx context.Context) ([]RankingSet, error) {
	global, err := globalRankingSet(ctx, s)
	if err != nil {
		return nil, err
	}
	var rows []rankingSetRow
	if err := s.dbWithContext(ctx).Order("name COLLATE NOCASE ASC, id ASC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]RankingSet, 0, len(rows)+1)
	out = append(out, *global)
	for i := range rows {
		var n int64
		if err := s.dbWithContext(ctx).Table("set_images").
			Joins("JOIN images ON images.id = set_images.image_id AND images.deleted_at IS NULL").
			Where("set_images.set_id = ?", rows[i].ID).Count(&n).Error; err != nil {
			return nil, err
		}
		out = append(out, *rows[i].toModel(int(n)))
	}
	return out, nil
}

// GetRankingSetBySlug resolves a set slug case-insensitively. "global" always
// resolves to the built-in Global set (id 0).
func (s *Store) GetRankingSetBySlug(ctx context.Context, slug string) (*RankingSet, error) {
	slug = strings.TrimSpace(slug)
	if strings.EqualFold(slug, GlobalSetSlug) {
		return globalRankingSet(ctx, s)
	}
	var row rankingSetRow
	if err := s.dbWithContext(ctx).Where("slug = ? COLLATE NOCASE", slug).Take(&row).Error; err != nil {
		return nil, translateError(err)
	}
	var n int64
	if err := s.dbWithContext(ctx).Table("set_images").
		Joins("JOIN images ON images.id = set_images.image_id AND images.deleted_at IS NULL").
		Where("set_images.set_id = ?", row.ID).Count(&n).Error; err != nil {
		return nil, err
	}
	return row.toModel(int(n)), nil
}

// GetRankingSetByID resolves a set id. id <= 0 returns the Global set.
func (s *Store) GetRankingSetByID(ctx context.Context, id int64) (*RankingSet, error) {
	if id <= 0 {
		return globalRankingSet(ctx, s)
	}
	var row rankingSetRow
	if err := s.dbWithContext(ctx).First(&row, "id = ?", id).Error; err != nil {
		return nil, translateError(err)
	}
	var n int64
	if err := s.dbWithContext(ctx).Table("set_images").
		Joins("JOIN images ON images.id = set_images.image_id AND images.deleted_at IS NULL").
		Where("set_images.set_id = ?", row.ID).Count(&n).Error; err != nil {
		return nil, err
	}
	return row.toModel(int(n)), nil
}

func (s *Store) CreateRankingSet(ctx context.Context, set *RankingSet) error {
	if set.CreatedAt.IsZero() {
		set.CreatedAt = time.Now().UTC()
	}
	row := &rankingSetRow{
		Slug:        set.Slug,
		Name:        set.Name,
		Description: set.Description,
		CreatedAt:   unixValue(set.CreatedAt),
		CreatedBy:   set.CreatedBy,
	}
	if err := s.dbWithContext(ctx).Create(row).Error; err != nil {
		return translateError(err)
	}
	set.ID = row.ID
	set.ImageCount = 0
	return nil
}

func (s *Store) UpdateRankingSet(ctx context.Context, set *RankingSet) error {
	if set.ID <= 0 {
		return ErrNotFound
	}
	err := s.dbWithContext(ctx).Model(&rankingSetRow{}).
		Where("id = ?", set.ID).
		Updates(map[string]any{
			"slug":        set.Slug,
			"name":        set.Name,
			"description": set.Description,
		}).Error
	return translateError(err)
}

func (s *Store) DeleteRankingSet(ctx context.Context, id int64) error {
	if id <= 0 {
		return ErrNotFound
	}
	return s.dbWithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var count int64
		if err := tx.Model(&rankingSetRow{}).Where("id = ?", id).Count(&count).Error; err != nil {
			return err
		}
		if count == 0 {
			return ErrNotFound
		}
		if err := tx.Where("set_id = ?", id).Delete(&setImageRow{}).Error; err != nil {
			return err
		}
		if err := tx.Where("set_id = ?", id).Delete(&voteRow{}).Error; err != nil {
			return err
		}
		return tx.Where("id = ?", id).Delete(&rankingSetRow{}).Error
	})
}

// GetRankingSetImageIDs returns the live image ids of a set. For the Global
// set it returns every live image id.
func (s *Store) GetRankingSetImageIDs(ctx context.Context, setID int64) ([]string, error) {
	ids := []string{}
	if setID <= 0 {
		err := s.dbWithContext(ctx).Model(&imageRow{}).
			Where("deleted_at IS NULL").Order("created_at DESC, id ASC").
			Pluck("id", &ids).Error
		return ids, err
	}
	err := s.dbWithContext(ctx).Table("set_images").
		Joins("JOIN images ON images.id = set_images.image_id AND images.deleted_at IS NULL").
		Where("set_images.set_id = ?", setID).Order("set_images.added_at ASC, set_images.image_id ASC").
		Pluck("set_images.image_id", &ids).Error
	return ids, err
}

// AddImagesToRankingSet adds image ids to a set without touching existing
// membership. Unknown or already-present ids are ignored/skipped.
func (s *Store) AddImagesToRankingSet(ctx context.Context, setID int64, imageIDs []string) error {
	if setID <= 0 {
		return ErrNotFound
	}
	ids := compactUnique(imageIDs)
	if len(ids) == 0 {
		return nil
	}
	return s.dbWithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var count int64
		if err := tx.Model(&rankingSetRow{}).Where("id = ?", setID).Count(&count).Error; err != nil {
			return err
		}
		if count == 0 {
			return ErrNotFound
		}
		now := nowUnix()
		for _, id := range ids {
			var existing int64
			if err := tx.Model(&setImageRow{}).
				Where("set_id = ? AND image_id = ?", setID, id).Count(&existing).Error; err != nil {
				return err
			}
			if existing > 0 {
				continue
			}
			if err := tx.Create(&setImageRow{SetID: setID, ImageID: id, AddedAt: now}).Error; err != nil {
				return translateError(err)
			}
		}
		return nil
	})
}

// ReplaceRankingSetImages replaces the membership of a set with imageIDs.
func (s *Store) ReplaceRankingSetImages(ctx context.Context, setID int64, imageIDs []string) error {
	if setID <= 0 {
		return ErrNotFound
	}
	ids := compactUnique(imageIDs)
	return s.dbWithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var count int64
		if err := tx.Model(&rankingSetRow{}).Where("id = ?", setID).Count(&count).Error; err != nil {
			return err
		}
		if count == 0 {
			return ErrNotFound
		}
		if err := tx.Where("set_id = ?", setID).Delete(&setImageRow{}).Error; err != nil {
			return err
		}
		now := nowUnix()
		for _, id := range ids {
			if err := tx.Create(&setImageRow{SetID: setID, ImageID: id, AddedAt: now}).Error; err != nil {
				return translateError(err)
			}
		}
		return nil
	})
}

// RankingSetContainsImages reports whether every requested image currently
// belongs to the set. The Global set contains every live image.
func (s *Store) RankingSetContainsImages(ctx context.Context, setID int64, imageIDs []string) (bool, error) {
	ids := compactUnique(imageIDs)
	if len(ids) == 0 {
		return true, nil
	}
	if setID <= 0 {
		var count int64
		if err := s.dbWithContext(ctx).Model(&imageRow{}).
			Where("deleted_at IS NULL AND id IN ?", ids).Count(&count).Error; err != nil {
			return false, err
		}
		return int(count) == len(ids), nil
	}
	var count int64
	if err := s.dbWithContext(ctx).Table("set_images").
		Joins("JOIN images ON images.id = set_images.image_id AND images.deleted_at IS NULL").
		Where("set_images.set_id = ? AND set_images.image_id IN ?", setID, ids).
		Count(&count).Error; err != nil {
		return false, err
	}
	return int(count) == len(ids), nil
}
