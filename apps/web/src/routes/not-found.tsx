import { Link } from "react-router";
import { Button } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-muted-foreground">
        We couldn&apos;t find that page. Let&apos;s get you back on track.
      </p>
      <Button asChild>
        <Link to="/">Go to Home</Link>
      </Button>
    </section>
  );
}
