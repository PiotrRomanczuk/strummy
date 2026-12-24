import { logger } from '@/lib/logger';
export const getSupabaseConfig = (options: { forceRemote?: boolean } = {}) => {
  const localUrl = process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL;
  const localAnonKey = process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY;

  const remoteUrl =
    process.env.NEXT_PUBLIC_SUPABASE_REMOTE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const remoteAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_REMOTE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // logger.info('[SupabaseConfig] Checking config:', { options, hasLocalUrl: !!localUrl, hasLocalKey: !!localAnonKey, hasRemoteUrl: !!remoteUrl });

  // Prioritize local if both URL and Key are present, unless forced remote
  if (!options.forceRemote && localUrl && localAnonKey) {
    // logger.info('[SupabaseConfig] Using Local Config');
    return {
      url: localUrl,
      anonKey: localAnonKey,
      isLocal: true,
    };
  }

  // Fallback to remote
  if (remoteUrl && remoteAnonKey) {
    // logger.info('[SupabaseConfig] Using Remote Config');
    return {
      url: remoteUrl,
      anonKey: remoteAnonKey,
      isLocal: false,
    };
  }

  logger.error('[SupabaseConfig] Missing configuration', { localUrl, remoteUrl });
  throw new Error('Supabase configuration missing. Please check your .env file.');
};

export const getSupabaseAdminConfig = (options: { forceRemote?: boolean } = {}) => {
  const config = getSupabaseConfig(options);

  // The key has to belong to the database the URL points at, so it comes from the same group of
  // variables. When it is not set we stop and name it: the other group's key would only be refused
  // there, far away from the cause.
  // SECURITY: Never use NEXT_PUBLIC_ prefix for service role keys - they would be exposed to the client
  const candidates = config.isLocal
    ? [process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY]
    : [process.env.SUPABASE_REMOTE_SERVICE_ROLE_KEY, process.env.SUPABASE_SERVICE_ROLE_KEY];
  const serviceRoleKey = candidates.find((key) => key?.trim());

  if (!serviceRoleKey) {
    const missing = config.isLocal
      ? 'SUPABASE_LOCAL_SERVICE_ROLE_KEY is not set, and the app is using the local database.'
      : 'SUPABASE_SERVICE_ROLE_KEY is not set, and the app is using the remote database.';
    throw new Error(`Supabase Admin configuration missing: ${missing}`);
  }

  return { ...config, serviceRoleKey };
};
