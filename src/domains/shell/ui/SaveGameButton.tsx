import { useEffect, useRef } from "react";
import { Save, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { useGame } from "@/platform/game/store";
import { useSaveGame } from "@/platform/game/hooks/useSaveGame";

/**
 * Manual save for the side menu. Shows when the game was last saved, turns into
 * a retry when a save fails, and raises a notice with the same retry.
 */
export function SaveGameButton() {
  const { status, saveNow } = useSaveGame();
  const execution = useGame((s) => s.execution?.status);
  const advancing = execution === "running" || execution === "cancelling";
  const failed = !!status.error;
  const noticeShown = useRef(false);

  const save = async () => {
    try {
      await saveNow();
      toast.success("Game saved");
    } catch {
      // The failure notice below reports it.
    }
  };

  useEffect(() => {
    if (!failed) {
      noticeShown.current = false;
      return;
    }
    if (noticeShown.current) return;
    noticeShown.current = true;
    toast.error("Your game could not be saved", {
      description: "Your progress since the last save is at risk. Save now to try again.",
      duration: Infinity,
      action: { label: "Save now", onClick: () => void save() },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed]);

  return (
    <div className="space-y-1">
      <Button
        onClick={() => void save()}
        disabled={status.saving || advancing}
        size="sm"
        variant={failed ? "destructive" : "outline"}
        className="w-full"
      >
        {failed ? (
          <TriangleAlert className="mr-1.5 h-3 w-3" />
        ) : (
          <Save className="mr-1.5 h-3 w-3" />
        )}
        {status.saving ? "Saving…" : failed ? "Save failed — save now" : "Save game"}
      </Button>
      <p className="text-center text-[10px] text-muted-foreground" aria-live="polite">
        {advancing
          ? "Save available when advance finishes"
          : failed
            ? "The last save did not go through."
            : status.lastSavedDay !== undefined
              ? `Saved on day ${status.lastSavedDay}`
              : "Saves automatically as you play"}
      </p>
    </div>
  );
}
