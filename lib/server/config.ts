import "server-only";

export class ConfigurationError extends Error {}
type Environment = Readonly<Record<string, string | undefined>>;

function required(env: Environment, name: string) {
  const value = env[name]?.trim();
  if (!value)
    throw new ConfigurationError(`Missing server configuration: ${name}.`);
  return value;
}

export function requireLiveServices(env: Environment = process.env) {
  if (env.AI_SERVICES_ENABLED !== "true") {
    throw new ConfigurationError(
      "Live services are not enabled for this environment.",
    );
  }
}

export function getModelConfig(env: Environment = process.env) {
  const apiKey = required(env, "ANTHROPIC_API_KEY");
  const rawBaseURL = required(env, "ANTHROPIC_BASE_URL");
  const model = required(env, "ANTHROPIC_MODEL");
  let url: URL;
  try {
    url = new URL(rawBaseURL);
  } catch {
    throw new ConfigurationError(
      "ANTHROPIC_BASE_URL must be an HTTPS provider base URL.",
    );
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    /\/messages\/?$/.test(url.pathname)
  ) {
    throw new ConfigurationError(
      "ANTHROPIC_BASE_URL must be an HTTPS base URL without credentials, query, or /messages.",
    );
  }
  if (model !== "claude-sonnet-4-6") {
    throw new ConfigurationError(
      "This integration currently targets ANTHROPIC_MODEL=claude-sonnet-4-6. Other model/tool combinations require validation.",
    );
  }
  return { apiKey, baseURL: url.toString().replace(/\/$/, ""), model };
}

export function getE2BKey(env: Environment = process.env) {
  return required(env, "E2B_API_KEY");
}
