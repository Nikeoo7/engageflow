import { z } from 'zod';

/** How many rules one workspace may have. Keeps the checks on every heartbeat cheap. */
export const MAX_RULES_PER_WORKSPACE = 20;

/** `EXACT` matches one page, `PREFIX` matches that page and everything below it. */
export const ruleMatchSchema = z.enum(['EXACT', 'PREFIX']);
export type RuleMatch = z.infer<typeof ruleMatchSchema>;

const rulePathSchema = z.string().min(1).max(2048).startsWith('/');

/**
 * What the widget shows. Every piece of text is shown as plain text (never HTML), and the button
 * address must be http or https, so a rule can never carry a `javascript:` link.
 */
export const showMessageActionSchema = z.object({
  type: z.literal('show_message'),
  title: z.string().trim().min(1).max(80),
  body: z.string().trim().min(1).max(300),
  /** Label and address belong together, so the button is all-or-nothing. */
  button: z
    .object({
      label: z.string().trim().min(1).max(30),
      url: z.url({ protocol: /^https?$/ }).max(2048),
    })
    .optional(),
});

/**
 * What a rule does. A union on `type` so later milestones can add "show a lead form" or
 * "open chat" without changing anything that already exists.
 */
export const ruleActionSchema = z.discriminatedUnion('type', [showMessageActionSchema]);
export type RuleAction = z.infer<typeof ruleActionSchema>;

const ruleFields = z.object({
  name: z.string().trim().min(1).max(80),
  enabled: z.boolean(),
  pathMatch: ruleMatchSchema,
  path: rulePathSchema,
  /** How long the visitor must have been on the page. 0 means as soon as they arrive. */
  minSecondsOnPage: z.number().int().min(0).max(3600),
  action: ruleActionSchema,
});

/** What a person writes when creating a rule. A rule starts enabled unless said otherwise. */
export const ruleInputSchema = ruleFields.extend({ enabled: z.boolean().default(true) });
export type RuleInput = z.output<typeof ruleInputSchema>;

/**
 * What a person sends to change a rule: any of the fields, at least one.
 * It is built from the fields WITHOUT the "enabled by default" rule on purpose. With that default,
 * changing only a name would silently switch a disabled rule back on.
 * A changed `action` replaces the whole action; it is not merged with the old one.
 */
export const ruleUpdateSchema = ruleFields
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, {
    message: 'Provide at least one field to change',
  });
export type RuleUpdate = z.infer<typeof ruleUpdateSchema>;

/** A saved rule, as the API returns it. */
export const ruleSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  enabled: z.boolean(),
  pathMatch: ruleMatchSchema,
  path: z.string(),
  minSecondsOnPage: z.number().int(),
  action: ruleActionSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Rule = z.infer<typeof ruleSchema>;

/** Response of GET /workspaces/:workspaceId/rules. */
export const rulesResponseSchema = z.object({ rules: z.array(ruleSchema) });
export type RulesResponse = z.infer<typeof rulesResponseSchema>;

/**
 * One time a rule fired for one visit. A rule fires at most once per visit.
 * `shownAt`, `clickedAt` and `dismissedAt` are filled in as the widget reports back.
 */
export const interventionSchema = z.object({
  id: z.uuid(),
  ruleId: z.uuid(),
  sessionId: z.uuid(),
  visitorId: z.uuid(),
  createdAt: z.iso.datetime(),
  shownAt: z.iso.datetime().nullable(),
  clickedAt: z.iso.datetime().nullable(),
  dismissedAt: z.iso.datetime().nullable(),
});
export type Intervention = z.infer<typeof interventionSchema>;
