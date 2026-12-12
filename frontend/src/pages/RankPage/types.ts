import type { ImageItem, ImageVisibility } from "../../api/types";

export type Side = "left" | "right";

export interface RankFiltersDraft {
  visibility: "" | ImageVisibility;
  onlyMine: boolean;
  friends: string;
  service: string;
  includeAuthors: string;
  excludeAuthors: string;
  includeTitles: string;
  excludeTitles: string;
}

export function emptyRankFilters(): RankFiltersDraft {
  return {
    visibility: "",
    onlyMine: false,
    friends: "",
    service: "",
    includeAuthors: "",
    excludeAuthors: "",
    includeTitles: "",
    excludeTitles: "",
  };
}

export type RateHint = {
  key: string;
  label: string;
  description: string;
  emphasis?: string;
};

export function imageLabel(
  item: ImageItem | undefined,
  hideAuthor: boolean,
  fallback: string,
): string {
  return item?.title || (!hideAuthor ? item?.author : "") || fallback;
}

export type RatingSource = "keyboard-five" | "five-area" | "five-button";
