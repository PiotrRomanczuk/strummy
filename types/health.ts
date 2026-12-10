/**
 * Health check and debug dashboard type definitions
 */

export type ServiceStatus = 'healthy' | 'degraded' | 'error' | 'unconfigured';

export interface ServiceCheck {
  name: string;
  status: ServiceStatus;
  latencyMs?: number;
  message?: string;
  details?: Record<string, unknown>;
  checkedAt: string;
}

/** Stable identifier of a checked service — translate it, don't show `name`. */
export type ServiceId =
  | 'supabase_local'
  | 'supabase_remote'
  | 'spotify'
  | 'google_calendar'
  | 'google_drive'
  | 'email_smtp'
  | 'openrouter'
  | 'ollama';

/**
 * What `message` says, as a key. `ok` = healthy with nothing to add;
 * `unreachable` = any other failure (the raw text stays in `message`).
 */
export type HealthMessageCode =
  | 'ok'
  | 'not_configured'
  | 'not_running_optional'
  | 'models_available'
  | 'circuit_open'
  | 'timeout'
  | 'http_error'
  | 'unreachable'
  | 'check_failed';

/** Values for the message: `count` (models), `failures`, `ms` (timeout), `status` (HTTP). */
export type HealthMessageParams = Partial<Record<'count' | 'failures' | 'ms' | 'status', number>>;

/** A check as `/api/health` returns it: the checker's fields plus stable keys for the UI. */
export interface IdentifiedServiceCheck extends ServiceCheck {
  id: ServiceId;
  messageCode: HealthMessageCode;
  messageParams?: HealthMessageParams;
}

/**
 * How a cron route actually gets invoked.
 *
 * `vercel-cron`     — has its own entry in vercel.json.
 * `via-dispatcher`  — fanned out in-process by /api/cron/dispatcher, so it
 *                     inherits the dispatcher's schedule, not its own.
 * `manual`          — reachable only by an explicit authenticated call.
 */
export type CronTrigger = 'vercel-cron' | 'via-dispatcher' | 'manual';

export interface CronJobStatus {
  path: string;
  /** Effective cadence — for dispatcher-run jobs this is the dispatcher's. */
  schedule: string;
  name: string;
  trigger: CronTrigger;
}

export interface HealthResponse {
  overall: ServiceStatus;
  services: {
    supabaseLocal: IdentifiedServiceCheck;
    supabaseRemote: IdentifiedServiceCheck;
    spotify: IdentifiedServiceCheck;
    googleCalendar: IdentifiedServiceCheck;
    googleDrive: IdentifiedServiceCheck;
    gmailSmtp: IdentifiedServiceCheck;
    openrouter: IdentifiedServiceCheck;
    ollama: IdentifiedServiceCheck;
  };
  crons: CronJobStatus[];
  checkedAt: string;
}

export interface AgentSummary {
  id: string;
  name: string;
  category: string;
  targetUsers: string[];
  model?: string;
}

export interface RecentGeneration {
  id: string;
  agentId: string;
  userId: string;
  provider: string;
  model: string;
  success: boolean;
  executionTime: number;
  tokensUsed?: number;
  createdAt: string;
}

export interface AIDebugResponse {
  providerFactory: {
    configuredProvider: string;
    /** Providers tried in this order for every request */
    fallbackOrder: string[];
    providers: Array<{ name: string; available: boolean }>;
  };
  queue: {
    totalActiveRequests: number;
    totalQueuedRequests: number;
    config: {
      maxConcurrentPerUser: number;
      maxQueueSize: number;
      requestTimeout: number;
    };
  };
  rateLimits: {
    limits: Record<string, { maxRequests: number; windowMs: number }>;
    activeBuckets: number;
  };
  streamingAnalytics: {
    activeSessions: number;
    aggregate: {
      totalSessions: number;
      completedSessions: number;
      errorSessions: number;
      averageTTFT: number;
    };
  };
  agents: AgentSummary[];
  recentGenerations: RecentGeneration[];
  note: string;
  checkedAt: string;
}
