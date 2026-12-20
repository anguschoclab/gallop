import { useMemo, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { WalletCards } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { useGameWithShallow } from "@/platform/game/store";
import { formatCurrency } from "@/shared/common/formatting";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";
import type { Horse } from "@/domains/horse/simulation/types";
import { getAvailableTrainingTypes } from "@/domains/facilities/simulation";
import { normalizeDailyCap } from "@/domains/training/model/trainingBudget";
import { FREQUENCY_LABELS, INTENSITY_PROFILES } from "@/domains/training/model/trainingPlan";
import { buildTrainingBudgetView } from "@/domains/training/simulation/trainingBudgetView";
import type { AutoTrainingSkip } from "@/domains/campaign/simulation/autoTraining";

const TITLE = "Training Budget — Daily Workout Spending Cap";
const DESC =
  "Set a daily automatic workout spending cap and see which horses fit it without using your stable's cash reserve.";

export const Route = createFileRoute("/trainingBudget")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TrainingBudgetPage,
});

function workoutLabel(type: string): string {
  const text = type.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function skipText(skip: Extract<AutoTrainingSkip, { reason: string }>): string {
  switch (skip.reason) {
    case "plan_off":
      return "No workouts in this horse's plan";
    case "unwell":
      return "Resting: injured or unwell";
    case "in_foal":
      return "Resting: in foal";
    case "already_training":
      return "Workout already booked";
    case "low_energy":
      return `Needs energy ${skip.needed}`;
    case "race_soon":
      return `Resting for race on day ${skip.raceDay}`;
    case "frequency":
      return `Next workout on day ${skip.nextDay}`;
    case "at_ceiling":
      return "At its stat ceiling";
    case "daily_cap":
      return `${formatCurrency(skip.remaining)} of the daily cap left`;
    case "cash_reserve":
      return "Would use the $5,000 cash reserve";
    default:
      return "Not eligible for automatic training";
  }
}

function TrainingBudgetPage() {
  const {
    horses,
    races,
    transactions,
    day,
    cash,
    facilities,
    pregnancies,
    trainingPlan,
    autoEntryOn,
    campaigns,
    dailyCap,
    raceBookingCap,
    update,
  } = useGameWithShallow((s) => ({
    horses: s.horses,
    races: s.races,
    transactions: s.transactions,
    day: s.day,
    cash: s.cash,
    facilities: s.facilities,
    pregnancies: s.pregnancies,
    trainingPlan: s.userSettings?.gameplay?.trainingPlan,
    autoEntryOn: s.userSettings?.gameplay?.autoEnterRaces === true,
    campaigns: s.campaigns,
    dailyCap: s.userSettings?.gameplay?.trainingBudget?.dailyCap ?? null,
    raceBookingCap: s.userSettings?.gameplay?.trainingBudget?.raceBookingCap ?? null,
    update: s.updateGameplaySettings,
  }));

  const autoCampaignHorseIds = useMemo(
    () =>
      new Set(
        (campaigns ?? [])
          .filter((campaign) => campaign.autoManaged)
          .map((campaign) => campaign.horseId as string),
      ),
    [campaigns],
  );
  const eligibleHorses = useMemo(
    () =>
      (Object.values(horses) as Horse[]).filter(
        (horse) =>
          isPlayerOwned(horse) &&
          (trainingPlan?.enabled === true || autoEntryOn || autoCampaignHorseIds.has(horse.id)),
      ),
    [horses, trainingPlan, autoEntryOn, autoCampaignHorseIds],
  );
  const view = useMemo(
    () =>
      buildTrainingBudgetView({
        horses: eligibleHorses,
        races: Object.values(races ?? {}),
        transactions: transactions ?? [],
        settings: trainingPlan,
        day,
        cash,
        dailyCap,
        availableTypes: facilities ? getAvailableTrainingTypes(facilities) : [],
        pregnantDamIds: new Set(
          (pregnancies ?? []).filter((p) => !p.resolved).map((p) => p.damId as string),
        ),
      }),
    [
      eligibleHorses,
      races,
      transactions,
      trainingPlan,
      day,
      cash,
      dailyCap,
      facilities,
      pregnancies,
    ],
  );

  const saveCap = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const raw = new FormData(event.currentTarget).get("daily-cap");
    const parsed = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
    const normalized = normalizeDailyCap(parsed);
    if (normalized !== null) update({ trainingBudget: { dailyCap: normalized, raceBookingCap } });
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 font-display text-2xl">
          <WalletCards className="h-5 w-5 text-primary" /> Training Budget
        </h1>
        <p className="text-sm text-muted-foreground">
          Cap automatic workout spending and see exactly which horses fit the next training day.
          Manual workouts are not capped here. Choose plans on the{" "}
          <Link to="/trainingPlan" className="text-primary hover:underline">
            Training Plan
          </Link>{" "}
          page.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm uppercase tracking-wide">Daily spending cap</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            key={dailyCap ?? "uncapped"}
            onSubmit={saveCap}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="space-y-1.5">
              <Label htmlFor="daily-cap">Automatic workouts per day</Label>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">$</span>
                <Input
                  id="daily-cap"
                  name="daily-cap"
                  type="number"
                  min={0}
                  step={25}
                  required
                  defaultValue={dailyCap ?? 500}
                  className="w-40"
                />
              </div>
            </div>
            <Button type="submit">Save daily cap</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => update({ trainingBudget: { dailyCap: null, raceBookingCap } })}
            >
              No daily cap
            </Button>
          </form>
          <p className="text-sm text-muted-foreground">
            {dailyCap === null
              ? "No cap is set. Automatic workouts can spend freely, but always leave the $5,000 cash reserve."
              : `Automatic workouts stop after ${formatCurrency(dailyCap)} in one day. A $0 cap pauses them.`}{" "}
            The $5,000 reserve still applies in both cases.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm uppercase tracking-wide">
            Automatic race booking cap
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            key={raceBookingCap ?? "no-booking-cap"}
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const raw = new FormData(event.currentTarget).get("race-booking-cap");
              const cap = normalizeDailyCap(Number(raw));
              if (cap !== null) update({ trainingBudget: { dailyCap, raceBookingCap: cap } });
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="race-booking-cap">Automatic race bookings per day ($)</Label>
              <Input
                id="race-booking-cap"
                name="race-booking-cap"
                type="number"
                min={0}
                step={1}
                required
                defaultValue={raceBookingCap ?? 500}
                className="w-40"
              />
            </div>
            <Button type="submit">Save race booking cap</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => update({ trainingBudget: { dailyCap, raceBookingCap: null } })}
            >
              No race booking cap
            </Button>
          </form>
          <p className="text-sm text-muted-foreground">
            {raceBookingCap === null
              ? "No race booking cap is set."
              : `Current cap: ${formatCurrency(raceBookingCap)} per booking day.`}{" "}
            Daily Auto-Entry and auto-managed campaigns share this budget, including entry fees,
            riding fees and transport. A $0 cap pauses new automatic entries; manual entries and
            existing bookings stay unchanged. Bookings always leave the $5,000 reserve, without
            counting future winnings. Percentage jockey fees depend on race results and are not
            included.
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Daily cap", dailyCap === null ? "No cap" : formatCurrency(dailyCap)],
          ["Next-day workouts", `${view.plannedWorkouts}`],
          ["Planned spend", formatCurrency(view.plannedSpend)],
          ["Cash after workouts", formatCurrency(view.cashAfter)],
        ].map(([label, value]) => (
          <Card key={label}>
            <CardContent className="p-3">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
              <div className="mt-1 font-mono text-lg">{value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="space-y-1">
          <CardTitle className="text-sm uppercase tracking-wide">
            Affordable training on day {view.nextDay}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            This next-day estimate allocates cash and cap in name order. Live automatic training
            uses the stable roster order, so the selected horses can differ when the budget is
            tight. Every booked workout leaves at least {formatCurrency(view.reserve)} in cash.
          </p>
        </CardHeader>
        <CardContent>
          {view.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No horses are automatically training. Turn on the Training Plan, Daily Auto-Entry or
              an auto-managed campaign.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {view.rows.map((row) => (
                <li
                  key={row.horseId}
                  className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
                >
                  <div className="min-w-0">
                    <Link
                      to="/stable/$horseId"
                      params={{ horseId: row.horseId }}
                      className="font-medium text-primary hover:underline"
                    >
                      {row.horseName}
                    </Link>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {FREQUENCY_LABELS[row.plan.frequency]} ·{" "}
                      {INTENSITY_PROFILES[row.plan.intensity].label}
                    </div>
                  </div>
                  <div className="md:text-right">
                    {row.assessment.ok ? (
                      <>
                        <Badge>Booked</Badge>
                        <div className="mt-1 text-sm">
                          {workoutLabel(row.assessment.trainingType)} ·{" "}
                          {formatCurrency(row.assessment.cost)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Cash after {formatCurrency(row.cashAfter)}
                          {row.capAfter !== null && ` · Cap left ${formatCurrency(row.capAfter)}`}
                        </div>
                      </>
                    ) : (
                      <>
                        <Badge variant="outline">Not booked</Badge>
                        <div className="mt-1 text-sm text-muted-foreground">
                          {skipText(row.assessment)}
                        </div>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
