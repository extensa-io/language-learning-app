import { Outlet, useMatches, useNavigate } from "react-router";
import { z } from "zod";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { settingsTabs } from "./settings-tabs";

const tabHandleSchema = z.object({ tab: z.string() });

export function SettingsPage() {
  const navigate = useNavigate();
  // The router already decided which child matched (case, trailing slash and
  // percent-encoding included); read the tab from it instead of the URL text.
  const matches = useMatches();
  const tabMatch = matches
    .map((match) => tabHandleSchema.safeParse(match.handle))
    .findLast((parsed) => parsed.success);
  const active = tabMatch?.success ? tabMatch.data.tab : settingsTabs[0]?.id;

  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-semibold">Settings</h1>
      <Tabs
        value={active}
        onValueChange={(id) => void navigate(`/settings/${id}`)}
      >
        <div className="max-w-full overflow-x-auto">
          <TabsList aria-label="Settings sections">
            {settingsTabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value={active ?? ""} className="pt-2">
          <Outlet />
        </TabsContent>
      </Tabs>
    </section>
  );
}
