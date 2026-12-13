import IntentLink from "@/components/site/IntentLink";
import ModeToggle from "@/components/site/ModeToggle";

export default function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-6 text-center text-xs sm:flex-row sm:justify-between sm:text-left">
        <div className="flex items-center gap-2 font-heading font-semibold tracking-wide text-accent">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo/gold-talent-tree-transparent.svg" alt="" className="h-5 w-5" />
          Forevercraft
        </div>
        <p className="text-foreground-muted">
          Forevercraft is a free, fan-made project and is not affiliated with Blizzard Entertainment.
        </p>
        <nav
          aria-label="Footer"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:justify-end"
        >
          {/* Deliberately low-key: discoverable if you look, not advertised in the nav. */}
          <IntentLink
            href="/contact"
            className="text-foreground-muted/70 transition-colors hover:text-foreground hover:underline"
          >
            Contact
          </IntentLink>
          <IntentLink
            href="/whats-new"
            className="text-foreground-muted/70 transition-colors hover:text-foreground hover:underline"
          >
            What&apos;s new
          </IntentLink>
          <IntentLink
            href="/beta-wrapped"
            className="text-foreground-muted/70 transition-colors hover:text-foreground hover:underline"
          >
            Beta Wrapped
          </IntentLink>
          <IntentLink
            href="/privacy"
            className="text-foreground-muted/70 transition-colors hover:text-foreground hover:underline"
          >
            Privacy
          </IntentLink>
          <ModeToggle />
        </nav>
      </div>
    </footer>
  );
}
