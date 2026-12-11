import type { ExhaustiveDataCollection } from "@sentry/core";

/**
 * What Sentry may collect, shared by the browser and server SDKs: nothing beyond the error itself.
 *
 * Sentry's defaults would attach cookies, headers, query strings (/unsubscribe carries a token),
 * request bodies (comment text, emails) and local variable values from stack frames. All off. The
 * signed-in user's internal id is attached explicitly (setSentryUser), never collected automatically,
 * so no IP address either. `satisfies ExhaustiveDataCollection` fails the typecheck when a Sentry
 * update adds a new category, so each one gets decided rather than collected by default.
 */
export const sentryDataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  stackFrameVariables: false,
  databaseQueryData: false,
  queues: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  // Lines of our own source around each stack frame: code, not reader data. Sentry's default.
  frameContextLines: 5,
} satisfies ExhaustiveDataCollection;
