# Accessibility Support Statement

innov8 aims to be usable by everyone in a trade, including people using screen
readers, keyboards, large text, or reduced motion.

**Audience:** users, pilot coordinators, and contributors to `frontend/` and `mobile/`.

## Status

Our target is WCAG 2.2 level AA. **This is a goal, not a conformance claim:** no
independent audit is recorded in this repository.

| Area | In place today | Known limits |
| --- | --- | --- |
| Web | jest-axe tests for [components, routes, and money flows](../frontend/src/__tests__/accessibility/); reduced-motion styles in [`globals.css`](../frontend/src/app/globals.css) | Route tests render simplified shells in jsdom, so they do not check full pages, contrast, or real screen readers |
| Mobile | Accessibility props on many screens; tests for [banner reading order](../mobile/src/components/OfflineBanner.readingOrder.test.tsx) and [large fonts](../mobile/src/hooks/useResponsiveLayout.largeFont.test.tsx) | Coverage varies by screen; no recorded VoiceOver or TalkBack audit |
| Third parties | n/a | Wallets, block explorers, and app stores are outside our control |

## Get help or report a barrier

Prerequisites: none. You do not need to disclose a disability.

1. Pilot participants: contact your pilot coordinator, especially if a trade or
   deadline is affected. Ask for help in the format that suits you.
2. Anyone with a GitHub account: [open an issue](https://github.com/Happybello365/innov8/issues/new)
   titled `[Accessibility] <page or screen>`.
3. Include the page or screen, what you tried, what happened, and optionally your
   device, browser, and assistive technology.

Maintainers triage reports using the [issue triage guide](./contributor-issue-triage.md).
A barrier that stops someone funding, confirming, releasing, or disputing a trade
should be treated as blocking core functionality. If a report gets no answer, comment on
the issue; pilot participants should escalate through their coordinator.

**Never share** a recovery phrase, secret key, or password to get accessibility help,
and do not let a helper sign for you. Issues are public: leave out health details,
wallet addresses, trade IDs, and unredacted screenshots. Send security problems
through [SECURITY.md](../SECURITY.md).

## Contributor workflow

Prerequisites: Node.js 20+ and dependencies installed in the package you change.

1. Use semantic elements, visible labels, and text as well as colour for status.
2. Complete the flow by keyboard; check focus order, focus visibility, and dialogs.
3. Check 200% zoom, reduced motion, and a screen reader (VoiceOver, NVDA, or TalkBack).
4. Run the automated checks:

```bash
cd frontend && npm test -- accessibility
cd ../mobile && npm test -- readingOrder largeFont
```

5. If a check fails, fix the cause rather than disabling the rule. If a barrier must
   ship, open an issue and link it in the PR.
6. State in the PR what you tested manually and what you did not.

Update this statement when coverage, known limits, or contact routes change.
