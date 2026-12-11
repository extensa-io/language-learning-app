import { APP_NAME } from "@/constants";

export function HomePage() {
  return (
    <section className="space-y-2">
      <h1 className="text-3xl font-semibold">{APP_NAME}</h1>
      <p className="text-muted-foreground">
        Welcome! Your learning space is getting ready.
      </p>
    </section>
  );
}
