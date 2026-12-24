export interface User {
  id: number;
  username: string;
  displayName: string;
  isAdmin: boolean;
  createdAt: string;
  createdBy?: number;
}

export type ImageVisibility = "all" | "public" | "private";

/** Filters accepted by the public image listing, pair and ranking requests. */
export interface ImageRequestFilters {
  /** Ranking set slug. Omit or use "global" for the default ranking. */
  set?: string;
  /** Public-service provenance filter. Omit to use the admin default. */
  visibility?: ImageVisibility;
  /** Case-insensitive substring match against the optional service name. */
  service?: string;
  /** Comma-separated account ids/usernames, or "me". */
  uploadedBy?: string;
  /** Shorthand for uploadedBy=me; requires a signed-in session. */
  mine?: boolean;
  includeAuthors?: string;
  excludeAuthors?: string;
  includeTitles?: string;
  excludeTitles?: string;
}

export interface ImageItem {
  id: string;
  url: string;
  author: string;
  title: string;
  originalFilename?: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  uploadedBy?: number;
  /** True when the uploader marked the image as coming from a public service. */
  fromPublicService: boolean;
  /** Optional free-text name of that public service (e.g. Instagram). */
  serviceName?: string;
  /** Derived convenience field: "public" or "private". */
  visibility: Exclude<ImageVisibility, "all">;
  createdAt: string;
  deletedAt?: string;
  /** Present on /images/{id}/meta; bounded ranking score (Bradley-Terry: [-1, 1]). */
  score?: number;
}

export interface VoteMode {
  id: number;
  name: string;
  description: string;
  minValue: number;
  maxValue: number;
  isBinary: boolean;
  createdAt: string;
}

export type VoteWinner = "left" | "right" | "tie";

export interface Vote {
  id: number;
  /** 0/omitted = Global; otherwise the ranking set the vote belongs to. */
  setId?: number;
  modeId: number;
  modeName: string;
  leftImageId: string;
  rightImageId: string;
  leftImage?: ImageItem;
  rightImage?: ImageItem;
  winnerImageId?: string;
  loserImageId?: string;
  winnerImage?: ImageItem;
  loserImage?: ImageItem;
  winner: VoteWinner;
  value?: number;
  minValue: number;
  maxValue: number;
  weight: number;
  userId?: number;
  username: string;
  user?: { id: number; username: string; displayName: string };
  metadata: Record<string, unknown>;
  durationMs?: number;
  /** Dynamic 1..10 response-speed score (5.5 = neutral) used to weight the vote. */
  voteSpeed: number;
  createdAt: string;
}

export type RankStrategy = "bradley-terry" | "bt" | "ahp" | "legacy";

export interface RankEntry {
  rank: number;
  id: string;
  url: string;
  author: string;
  title: string;
  width: number;
  height: number;
  wins: number;
  losses: number;
  ties: number;
  votes: number;
  score: number;
  /** Win rate in 0..1; see `score` for the strategy-specific ranking score. */
  winRate: number;
  /** Win rate expressed as a 0–100 percentage, rounded to one decimal. */
  winPercentage?: number;
  image: ImageItem;
  /** True when rank rotation added this deterministic fallback image. */
  rotated?: boolean;
  /** True when the smart endpoint used its random fallback. */
  random?: boolean;
  /** True when exploration mixed in this new, unvoted image. */
  explore?: boolean;
  /** Exploration weight applied to the entry's ordering key (>1 only). */
  boost?: number;
}

export interface AdminRankEntry extends RankEntry {
  /** Rank by raw score, ignoring hide/derank moderation. */
  scoreRank: number;
  hidden: boolean;
  deranked: boolean;
  excluded: boolean;
  /** True when an explicit override exists for this image/window pair. */
  override: boolean;
  note?: string;
  moderationWindow: ModerationWindow;
}

export interface AdminRankResponse {
  time: string;
  strategy: RankStrategy;
  window: ModerationWindow;
  from?: string;
  to?: string;
  amount: number;
  offset: number;
  total: number;
  totalVotes: number;
  hiddenCount: number;
  derankedCount: number;
  excludedCount: number;
  winners: AdminRankEntry[];
}

export type ModerationWindow = "all" | "day" | "week" | "month" | "year";

/** Admin-managed regex lists that hide images from public API results. */
export interface RankFilters {
  excludeAuthors: string[];
  excludeTitles: string[];
  includeAuthors: string[];
  includeTitles: string[];
}

export interface ImageModeration {
  imageId: string;
  timeWindow: ModerationWindow;
  hidden: boolean;
  deranked: boolean;
  note: string;
  updatedAt: string;
  updatedBy?: number;
}

export interface RankRotationInfo {
  enabled: boolean;
  percent: number;
  previousFrom?: string;
  previousTo?: string;
  required: number;
  changed: number;
  satisfied: boolean;
}

export type RankSource = "day" | "week" | "month" | "year" | "random";

export interface RankResponse {
  time: string;
  strategy: RankStrategy;
  /** Set by the smart endpoint to the ladder step that produced the page. */
  source?: RankSource;
  from?: string;
  to?: string;
  amount: number;
  offset: number;
  total: number;
  totalVotes: number;
  /** True when new, under-voted images were weighted in this ranking. */
  explore?: boolean;
  winners: RankEntry[];
  rotation?: RankRotationInfo;
}

export interface SessionResponse {
  token: string;
  user: User;
}

export interface ListResponse<T> {
  items: T[];
  total: number;
}

/** Server-backed display decisions enforced by the frontend. */
export interface FrontendConfig {
  rankingAnonymized: boolean;
  /** Fallback public/private mode for image requests that omit visibility. */
  defaultImageVisibility: ImageVisibility;
  /** When enabled, quiet ranking periods are diversified against the previous period. */
  rankRotationEnabled: boolean;
  /** Minimum share (0-100) of a rank page that should differ from the previous period. */
  rankRotationPercent: number;
  updatedAt?: string;
}

export type TimeRange = "day" | "week" | "month" | "year" | "all" | "custom";

export interface RankQuery extends ImageRequestFilters {
  time?: TimeRange;
  amount?: number;
  offset?: number;
  seconds?: number;
  author?: string;
  titleRegex?: string;
  mode?: string;
  /** Ranking aggregation strategy. Defaults to Bradley-Terry. */
  strategy?: RankStrategy;
  /** Per-request override of the admin rank-rotation switch. */
  rotation?: boolean;
  /** Per-request override of the minimum changed share (0-100). */
  rotationPercent?: number;
  /** Comma-separated image ids to omit from both periods and fallbacks. */
  exclude?: string;
  /**
   * Weight new and under-voted images. The backend enables this by default;
   * pass false to get the pure vote leaderboard.
   */
  explore?: boolean;
  /** Only rank images uploaded today (UTC). Disabled by default. */
  todayOnly?: boolean;
}

export interface VotePayload {
  /** Ranking set slug; omitted means Global. */
  set?: string;
  mode: string;
  leftImageId: string;
  rightImageId: string;
  winner?: VoteWinner;
  value?: number;
  minValue?: number;
  maxValue?: number;
  metadata?: Record<string, unknown>;
  durationMs?: number;
  /** Device-local anonymous identity, required when no account is signed in. */
  anonymousId?: string;
}

export interface VoteClaimResponse {
  claimed: number;
  count: number;
  /** Present when the backend distinguishes newly claimed votes from matches. */
  claim?: number;
}

export interface VoteUpdatePayload {
  mode?: string;
  leftImageId?: string;
  rightImageId?: string;
  winner?: VoteWinner;
  value?: number;
  minValue?: number;
  maxValue?: number;
  metadata?: Record<string, unknown>;
  durationMs?: number;
}

export interface RankingSet {
  id: number;
  slug: string;
  name: string;
  description: string;
  imageCount: number;
  isGlobal?: boolean;
  createdAt?: string;
  createdBy?: number;
  imageIds?: string[];
}

export interface SetOverviewResponse {
  set: RankingSet;
  strategy: RankStrategy;
  totalVotes: number;
  images: RankEntry[];
}

export interface AdminFilter extends ImageRequestFilters {
  time?: TimeRange;
  seconds?: number;
  user?: string;
  author?: string;
  titleRegex?: string;
  mode?: string;
  strategy?: RankStrategy;
  imageId?: string;
  amount?: number;
  offset?: number;
}