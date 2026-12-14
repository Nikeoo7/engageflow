# ADR 026: Rule engine design

## Status

Accepted

## Context

Rules ("on /pricing for 30 seconds, show a message") must be checked against every live visitor,
fire at most once per visit, and not bury a visitor in popups.

## Decision

- **Evaluate on the server, from stored data.** Rules stay private and cannot be tampered with, and the
  server already stores each visitor's page and arrival time.
- **Check on page views and heartbeats, with no timers.** The check asks "has this visitor now been on
  the page long enough?", computed from `current_path_since`. Nothing is lost on a server restart and
  there are no timers to cancel. The cost is up to 15 seconds of lateness.
- **Pure functions for the decisions** (`ruleMatches`, `maySendAnother`) and one small class for the
  database work, so the rules of matching and spacing are tested without a database.
- **Idle visitors never match.** An idle visitor is not looking at the page, and the time they were away
  would otherwise count as time on the page.
- **Spacing is per visitor, across tabs.** Once per visit protects one tab; the spacing check stops two
  tabs from showing popups at the same time. An open message blocks for at most 5 minutes so a closed
  tab or an ignored popup cannot block messages forever.
- **The database has the last word** on once per visit (ADR 024). The engine's own pre-checks only
  save work.
- **Checks run one at a time per visit.** A page view and a heartbeat can arrive together; without this
  both could pass the spacing check before either recorded its message, and two different rules would fire.
- **The rules are cached for 5 seconds** instead of read on every heartbeat, with no invalidation signal,
  so it works the same with one server or several.
- **Delivery is behind an interface** (`InterventionNotifier`), as the publisher is for tracking. The
  engine records the intervention and calls the notifier; task 4.4 sends it over the visitor socket.
- **The engine is called without waiting**, and its errors are logged. A problem with a rule can never
  delay or fail a visitor's tracking acknowledgement.

## Alternatives considered

- **Per-visitor timers started on page view:** exact timing, but lost on restart and hard to cancel on
  navigation.
- **Evaluating in the widget:** instant, but ships every rule to every visitor and can be gamed.
- **A priority number on rules:** more control, but one more thing to explain. "Oldest first" is enough
  for now.

## Consequences

- A rule fires up to one heartbeat late.
- A message that was recorded but never delivered (the visitor's socket dropped at that moment) is
  not retried: the rule has already fired for that visit.
- Cross-tab spacing is best effort when both tabs are checked within the same few milliseconds.
