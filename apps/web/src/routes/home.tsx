import { APP_NAME } from "@/constants";
import { HealthStatusCard } from "@/features/health/health-status-card";

export function HomePage() {
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold">{APP_NAME}</h1>
        <p className="text-muted-foreground">
          Welcome! Your learning space is getting ready.
        </p>
      </div>
      <HealthStatusCard />
    </section>
  );
}
