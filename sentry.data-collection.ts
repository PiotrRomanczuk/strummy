/**
 * What Sentry may collect, shared by the client, server and edge configs.
 *
 * SDK v11 replaced `sendDefaultPii` with `dataCollection`, and an unset
 * `dataCollection` now collects everything (user info, cookies, request and
 * response bodies, AI inputs/outputs, database query data). Strummy kept
 * `sendDefaultPii: false` in v10 because bodies, prompts and queries carry
 * students' names and lesson notes, so this pins the v10 defaults explicitly.
 * https://docs.sentry.io/platforms/javascript/guides/nextjs/migration/v10-to-v11/
 */
const SENSITIVE_HEADERS = { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] };

export const SENTRY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: SENSITIVE_HEADERS, response: SENSITIVE_HEADERS },
  httpBodies: [],
  urlQueryParams: SENSITIVE_HEADERS,
  genAI: { inputs: false, outputs: false },
  databaseQueryData: false,
  graphQL: { document: false, variables: false },
};
