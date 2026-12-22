import { Bell, BriefcaseBusiness, Compass, FileText, LayoutDashboard, Sparkles } from "lucide-react";
import type { Feature } from "../features";

const icons = {
  applications: BriefcaseBusiness,
  documents: FileText,
  discovery: Compass,
  dashboard: LayoutDashboard,
  "ai-coach": Sparkles,
  notifications: Bell,
} satisfies Record<Feature | "dashboard", typeof BriefcaseBusiness>;

export function DestinationIcon({ path }: { path: Feature | "dashboard" }) {
  const Icon = icons[path];
  return <Icon className="size-[17px] shrink-0" aria-hidden="true" />;
}
