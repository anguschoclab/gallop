/**
 * BookmarkMarks — passive bookmark indicators for a race runner. Marks the
 * runner when its horse is bookmarked and/or its stable is bookmarked, the
 * same way bookmarked horses are marked elsewhere.
 */
import { Bookmark as BookmarkIcon } from "lucide-react";
import { useBookmarks } from "@/platform/game/hooks/useBookmarks";
import { cn } from "@/shared/lib/cn";

interface BookmarkMarksProps {
  runner: {
    horseId: string;
    horse?: { ownership?: { type: string; stableId?: string } };
  };
  className?: string;
}

export function BookmarkMarks({ runner, className }: BookmarkMarksProps) {
  const { isBookmarked } = useBookmarks();
  const stableId =
    runner.horse?.ownership?.type === "npc" ? runner.horse.ownership.stableId : undefined;

  return (
    <>
      {isBookmarked("horse", runner.horseId) && (
        <BookmarkIcon
          data-testid={`horse-bookmark-${runner.horseId}`}
          className={cn("h-3 w-3 fill-primary text-primary shrink-0", className)}
          aria-label="Bookmarked horse"
        />
      )}
      {stableId && isBookmarked("stable", stableId) && (
        <BookmarkIcon
          data-testid={`stable-bookmark-${runner.horseId}`}
          className={cn("h-3 w-3 fill-amber-400 text-amber-400 shrink-0", className)}
          aria-label="Bookmarked stable"
        />
      )}
    </>
  );
}
