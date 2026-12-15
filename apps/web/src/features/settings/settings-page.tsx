import { matchPath, Outlet, useLocation, useNavigate } from "react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { settingsTabs } from "./settings-tabs";

export function SettingsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const active =
    settingsTabs.find((tab) =>
      matchPath(`/settings/${tab.id}`, location.pathname),
    )?.id ?? settingsTabs[0]?.id;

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
