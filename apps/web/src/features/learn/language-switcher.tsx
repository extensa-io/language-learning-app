import type { Enrollment, LanguageSummary } from "@parlot/contracts";
import { ChevronDown } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { languageLabel } from "./language-label";

const sections = ["review", "progress"] as const;

/** The section of the current learn page, so switching language keeps the learner where they are. */
function currentSection(pathname: string): string {
  const section = pathname.split("/")[3];
  return sections.find((candidate) => candidate === section) ?? "review";
}

/** Plain text for one language; a dropdown when the learner is enrolled in several. */
export function LanguageSwitcher({
  active,
  enrollments,
  languages,
}: {
  active: string;
  enrollments: readonly Enrollment[];
  languages: readonly LanguageSummary[] | undefined;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const activeName = languageLabel(active, languages);

  if (enrollments.length < 2)
    return <p className="text-lg font-semibold">{activeName}</p>;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" aria-label={`Language: ${activeName}`}>
          {activeName}
          <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={active}
          onValueChange={(code) => {
            void navigate(`/learn/${code}/${currentSection(pathname)}`);
          }}
        >
          {enrollments.map(({ language }) => (
            <DropdownMenuRadioItem key={language} value={language}>
              {languageLabel(language, languages)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
