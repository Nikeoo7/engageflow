# Rule engine

The rule engine decides, for each live visitor, whether a rule should fire. It runs on the server
(ADR 026). Rules are defined with the [rules API](api.md#rules).

## When it runs

- Right after a visitor opens a **new page** (a repeat of the same page view does not count).
- After every **heartbeat** (every 15 seconds). That is how "after 30 seconds on the page" is noticed:
  nothing is counting down, the engine simply asks "has this visitor now been here long enough?".

A rule that says 30 seconds can therefore fire between 30 and 45 seconds after arrival.

## The decision, step by step

For one visitor (one tab):

1. **Load the workspace's enabled rules** (cached for 5 seconds). None: stop.
2. **Which rules match right now?** A rule matches when the visitor is **not idle**, is on a page that
   fits the rule, and has been on it for at least `minSecondsOnPage`.
   - `EXACT` fits one page. `/pricing/` and `/pricing` are the same page.
   - `PREFIX` fits the page and everything below it. `/products` fits `/products/lamps` but not `/products-old`.
3. **Drop rules that already fired for this visit.** Once per visit (per tab).
4. **Spacing.** Look at the latest message sent to this **visitor**, in any tab:
   - not within 60 seconds of it, and
   - not while it is still open (shown, but not clicked or dismissed). An unanswered message stops
     blocking after 5 minutes, and one the widget never reported as shown does not count as open.
5. **Fire the oldest remaining rule.** The database's unique (rule, visit) pair has the last word. If
   another check got there first, nothing is sent.
6. **Hand it to the notifier**, which sends it to the visitor's browser (task 4.4).

Only one message is sent per check, and checks for one visit run one after another.

## An example

Two rules on `/pricing`, both 30 seconds, one tab:

| Time | What happens                                                                           |
| ---- | -------------------------------------------------------------------------------------- |
| 0:30 | First rule matches, nothing blocks it, it fires                                        |
| 0:45 | Second rule matches, but the last message was 15 seconds ago, so it waits              |
| 1:30 | Gap passed; if the first message was dismissed (or never shown), the second rule fires |
| 2:00 | Both rules already fired for this visit, so nothing more happens in this tab           |

## Limits to know about

- Rule changes take up to 5 seconds to apply (the cache).
- "Once per visit" means once per tab visit. A new tab is a new visit, but the 60-second spacing
  still applies to the same visitor.
- Two tabs of one visitor crossing in the same few milliseconds could both pass the spacing check
  (checks are serialized per tab, not per visitor). The effect is two messages at once, which is rare
  and harmless.
- The engine reads the visitor's page from the database on each check. Fine at this scale. If it became
  load, the visitor's state could be kept in memory.
