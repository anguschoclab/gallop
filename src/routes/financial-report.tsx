import { createFileRoute } from "@tanstack/react-router";
import { FinancialReport } from "@/domains/financial/ui/FinancialReport";

const TITLE = "Finances — Stable Cash & Training Spend";
const DESC =
  "Stable profitability, daily training costs, expense breakdown and every cash movement.";

export const Route = createFileRoute("/financial-report")({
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
  component: FinancialReportPage,
});

function FinancialReportPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Financial Report</h1>
        <p className="text-muted-foreground mt-1">Stable profitability and expense breakdown</p>
      </div>
      <FinancialReport />
    </div>
  );
}
