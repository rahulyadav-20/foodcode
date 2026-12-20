"use client";

import { Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Kept on this device, and read again by the script in the root layout. */
function choose(look: "white" | "dark") {
  document.documentElement.dataset.look = look;
  try {
    localStorage.setItem("fc-look", look);
  } catch {
    // A browser that keeps nothing still changes until the page is loaded again.
  }
}

/** Turns the screens white or dark, whatever the computer is set to. */
export function LookSwitch() {
  return (
    <>
      {/* Only the one that would change something is shown. */}
      <Button type="button" variant="outline" size="sm" title="Dark screen" className="max-sm:w-10 max-sm:px-0 dark:hidden" onClick={() => choose("dark")}>
        <Moon aria-hidden="true" className="size-5" />
        <span className="max-sm:sr-only">Dark screen</span>
      </Button>
      <Button type="button" variant="outline" size="sm" title="White screen" className="hidden max-sm:w-10 max-sm:px-0 dark:inline-flex" onClick={() => choose("white")}>
        <Sun aria-hidden="true" className="size-5" />
        <span className="max-sm:sr-only">White screen</span>
      </Button>
    </>
  );
}
