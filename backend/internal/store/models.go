package store

import "time"

// User is an account that can upload images, vote and (optionally) administer
// the platform.
type User struct {
	ID           int64     `json:"id"`
	Username     string    `json:"username"`
	DisplayName  string    `json:"displayName"`
	PasswordHash string    `json:"-"`
	IsAdmin      bool      `json:"isAdmin"`
	CreatedAt    time.Time `json:"createdAt"`
	CreatedBy    *int64    `json:"createdBy,omitempty"`
}

// Image is an uploaded artwork. StoragePath points at the pristine upload on
// disk; derivative formats are rendered on demand and cached separately.
type Image struct {
	ID                string     `json:"id"`
	Author            string     `json:"author"`
	Title             string     `json:"title"`
	OriginalFilename  string     `json:"originalFilename,omitempty"`
	StoragePath       string     `json:"-"`
	MimeType          string     `json:"mimeType"`
	Width             int        `json:"width"`
	Height            int        `json:"height"`
	SizeBytes         int64      `json:"sizeBytes"`
	ClaimToken        string     `json:"-"`
	UploadedBy        *int64     `json:"uploadedBy,omitempty"`
	FromPublicService bool       `json:"fromPublicService"`
	ServiceName       string     `json:"serviceName,omitempty"`
	CreatedAt         time.Time  `json:"createdAt"`
	DeletedAt         *time.Time `json:"deletedAt,omitempty"`
}

// VoteMode describes a voting scale. Binary modes use Winner/Loser; value
// modes interpret numbers between MinValue and MaxValue (low = left image,
// high = right image).
type VoteMode struct {
	ID          int64     `json:"id"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	MinValue    int       `json:"minValue"`
	MaxValue    int       `json:"maxValue"`
	IsBinary    bool      `json:"isBinary"`
	CreatedAt   time.Time `json:"createdAt"`
}

// Vote is a single comparison between two images.
type Vote struct {
	ID int64 `json:"id"`
	// SetID scopes a vote to a ranking set. 0 is the built-in Global set.
	SetID         int64   `json:"setId,omitempty"`
	ModeID        int64   `json:"modeId"`
	ModeName      string  `json:"modeName"`
	LeftImageID   string  `json:"leftImageId"`
	RightImageID  string  `json:"rightImageId"`
	WinnerImageID *string `json:"winnerImageId,omitempty"`
	LoserImageID  *string `json:"loserImageId,omitempty"`
	Value         *int    `json:"value,omitempty"`
	MinValue      int     `json:"minValue"`
	MaxValue      int     `json:"maxValue"`
	Weight        float64 `json:"weight"`
	UserID        *int64  `json:"userId,omitempty"`
	Username      string  `json:"username"`
	// AnonymousID is the device-local secret attached to votes cast without
	// an account. Claiming it moves the votes under a real user.
	AnonymousID string `json:"-"`
	Metadata    string `json:"metadata"`
	DurationMs  *int64 `json:"durationMs,omitempty"`
	// VoteSpeed is the dynamic 1..10 response-speed score derived from the
	// voter's own timing history (5.5 = neutral). It scales the vote weight in
	// the ranking strategies.
	VoteSpeed float64   `json:"voteSpeed"`
	CreatedAt time.Time `json:"createdAt"`
}

// UserFilter is used by the admin user listing.
type UserFilter struct {
	Limit  int
	Offset int
}

// ImageFilter is shared by the public author listing, random selection and
// the admin image manager. Author is always a case-insensitive substring
// match when used through the admin endpoints.
type ImageFilter struct {
	Author         string
	TitleRegex     string
	Visibility     string
	Service        string
	UploadedBy     []int64
	IncludeDeleted bool
	Limit          int
	Offset         int
}

// AppConfig is the server-side frontend configuration plus the regex lists
// that hide images from public API results. The lists never delete data; they
// only remove matching images from listings, random pairs and rankings.
//
// Include lists are allowlists (an image must match at least one regex in
// every non-empty include list). Exclude lists always win over includes.
type AppConfig struct {
	RankingAnonymized bool `json:"rankingAnonymized"`
	// DefaultImageVisibility is the fallback when an image request omits the
	// visibility parameter. It is one of "all", "public" or "private".
	DefaultImageVisibility string `json:"defaultImageVisibility"`
	// RankRotationEnabled makes /images/rank replace part of a period's result
	// with a different, deterministic selection so repeated quiet periods do
	// not show the exact same images. RankRotationPercent is the minimum share
	// (0-100) of the returned page that should differ from the previous period.
	RankRotationEnabled bool      `json:"rankRotationEnabled"`
	RankRotationPercent int       `json:"rankRotationPercent"`
	ExcludeAuthors      []string  `json:"excludeAuthors"`
	ExcludeTitles       []string  `json:"excludeTitles"`
	IncludeAuthors      []string  `json:"includeAuthors"`
	IncludeTitles       []string  `json:"includeTitles"`
	UpdatedAt           time.Time `json:"updatedAt"`
}

// VoteFilter narrows a vote listing. Author and TitleRegex are matched
// against the two images referenced by a vote; Username is the voting user.
// Times are unix seconds and inclusive.
type VoteFilter struct {
	// SetID restricts votes to one ranking set. A pointer is used because 0
	// is the valid Global set id while nil means "all sets".
	SetID      *int64
	From       *int64
	To         *int64
	Username   string
	Mode       string
	ImageID    string
	Author     string
	TitleRegex string
	Limit      int
	Offset     int
}

// RankingSet is a curated collection of images with its own independent vote
// stream and leaderboard. The built-in Global set has ID 0 and slug "global".
type RankingSet struct {
	ID          int64     `json:"id"`
	Slug        string    `json:"slug"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	ImageCount  int       `json:"imageCount"`
	IsGlobal    bool      `json:"isGlobal,omitempty"`
	CreatedAt   time.Time `json:"createdAt,omitempty"`
	CreatedBy   *int64    `json:"createdBy,omitempty"`
	// ImageIDs is only populated by the admin set detail/list endpoints.
	ImageIDs []string `json:"imageIds,omitempty"`
}
