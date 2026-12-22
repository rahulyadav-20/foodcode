import { settingsLinks } from "@/lib/auth/menu";
import type { Role } from "@/lib/auth/roles";
import { SubNav } from "./sub-nav";

/**
 * The row of tabs on every Settings screen. Someone who may open only one of them has
 * nothing to switch to, so it shows nothing. It is not printed with the QR codes.
 */
export function SettingsTabs({ role, current }: { role: Role; current: string }) {
  const links = settingsLinks(role);
  if (links.length < 2) return null;
  return (
    <div className="print:hidden">
      <SubNav label="Settings" links={links} current={current} />
    </div>
  );
}
