/**
 * Settings read at startup from /config.json (not compiled into the build), so the same build
 * can be deployed to Dev and Prod with only config.json differing ("build once, deploy many").
 */
export interface RuntimeConfig {
  /** Where the API lives. "" = same address as the site (local dev: the ng serve proxy). */
  apiBaseUrl: string;
}

const DEFAULTS: RuntimeConfig = { apiBaseUrl: '' };

/** Loads /config.json. Falls back to the defaults if it's missing, so local dev never breaks. */
export async function loadRuntimeConfig(): Promise<RuntimeConfig> {
  try {
    const response = await fetch('config.json', { cache: 'no-store' }); // always the deployed version
    if (!response.ok) return DEFAULTS;
    const config = (await response.json()) as Partial<RuntimeConfig>;
    return { ...DEFAULTS, ...config, apiBaseUrl: (config.apiBaseUrl ?? '').replace(/\/+$/, '') };
  } catch {
    return DEFAULTS;
  }
}
