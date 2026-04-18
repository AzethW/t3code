import {
  DEFAULT_MODEL,
  DEFAULT_MODEL_BY_PROVIDER,
  type CursorModelOptions,
  type ModelCapabilities,
  type ProviderInstanceId,
  type ServerProvider,
  type ServerProviderModel,
} from "@t3tools/contracts";
import {
  EMPTY_MODEL_CAPABILITIES,
  geminiCapabilitiesForModel,
  hasEffortLevel,
  normalizeModelSlug,
  resolveContextWindow,
  trimOrNull,
} from "@t3tools/shared/model";

function hasDeclaredCapabilities(capabilities: ModelCapabilities): boolean {
  return (
    capabilities.reasoningEffortLevels.length > 0 ||
    capabilities.supportsFastMode ||
    capabilities.supportsThinkingToggle ||
    capabilities.contextWindowOptions.length > 0 ||
    capabilities.promptInjectedEffortLevels.length > 0
  );
}

export function getProviderModels(
  providers: ReadonlyArray<ServerProvider>,
  provider: ProviderDriverKind,
): ReadonlyArray<ServerProviderModel> {
  return getProviderSnapshot(providers, provider)?.models ?? [];
}

export function getProviderSnapshot(
  providers: ReadonlyArray<ServerProvider>,
  provider: ProviderDriverKind,
): ServerProvider | undefined {
  const defaultInstanceId = defaultInstanceIdForDriver(provider);
  return providers.find((candidate) => candidate.instanceId === defaultInstanceId);
}

export function getProviderDisplayName(
  providers: ReadonlyArray<ServerProvider>,
  provider: ProviderDriverKind,
): string {
  const snapshot = getProviderSnapshot(providers, provider);
  return snapshot?.displayName?.trim() || formatProviderDriverKindLabel(provider);
}

export function getProviderInteractionModeToggle(
  providers: ReadonlyArray<ServerProvider>,
  provider: ProviderDriverKind,
): boolean {
  return getProviderSnapshot(providers, provider)?.showInteractionModeToggle ?? true;
}

export function isProviderEnabled(
  providers: ReadonlyArray<ServerProvider>,
  provider: ProviderDriverKind,
): boolean {
  if (providers.length === 0) {
    return true;
  }
  return getProviderSnapshot(providers, provider)?.enabled ?? false;
}

// Resolve an instance selection to the correlated live driver. If the
// instance is absent, fall back to a live enabled provider instead of
// inferring a driver from the missing instance id.
export function resolveSelectableProvider(
  providers: ReadonlyArray<ServerProvider>,
  provider: ProviderDriverKind | ProviderInstanceId | null | undefined,
): ProviderDriverKind {
  const requestedEntry = providers.find((candidate) => candidate.instanceId === provider);
  if (requestedEntry?.enabled) {
    return requestedEntry.driver;
  }
  return providers.find((candidate) => candidate.enabled)?.driver ?? DEFAULT_DRIVER_KIND;
}

export function getProviderModelCapabilities(
  models: ReadonlyArray<ServerProviderModel>,
  model: string | null | undefined,
  provider: ProviderDriverKind,
): ModelCapabilities {
  const slug = normalizeModelSlug(model, provider);
  if (!slug) {
    return EMPTY_MODEL_CAPABILITIES;
  }

  const capabilities = models.find((candidate) => candidate.slug === slug)?.capabilities;
  if (provider === "gemini") {
    return capabilities && hasDeclaredCapabilities(capabilities)
      ? capabilities
      : geminiCapabilitiesForModel(slug, capabilities ?? EMPTY_MODEL_CAPABILITIES);
  }

  return capabilities ?? EMPTY_MODEL_CAPABILITIES;
}

export function getDefaultServerModel(
  providers: ReadonlyArray<ServerProvider>,
  provider: ProviderDriverKind,
): string {
  const models = getProviderModels(providers, provider);
  return (
    models.find((model) => !model.isCustom)?.slug ??
    models[0]?.slug ??
    DEFAULT_MODEL_BY_PROVIDER[provider] ??
    DEFAULT_MODEL
  );
}

export function normalizeCursorModelOptionsWithCapabilities(
  caps: ModelCapabilities,
  modelOptions: CursorModelOptions | null | undefined,
): CursorModelOptions | undefined {
  const reasoning = trimOrNull(modelOptions?.reasoning);
  const reasoningValue =
    reasoning && hasEffortLevel(caps, reasoning)
      ? (reasoning as CursorModelOptions["reasoning"])
      : undefined;
  const fastMode =
    caps.supportsFastMode && typeof modelOptions?.fastMode === "boolean"
      ? modelOptions.fastMode
      : undefined;
  const thinking =
    caps.supportsThinkingToggle && typeof modelOptions?.thinking === "boolean"
      ? modelOptions.thinking
      : undefined;
  const contextWindow = resolveContextWindow(caps, modelOptions?.contextWindow);
  const nextOptions: CursorModelOptions = {
    ...(reasoningValue ? { reasoning: reasoningValue } : {}),
    ...(fastMode !== undefined ? { fastMode } : {}),
    ...(thinking !== undefined ? { thinking } : {}),
    ...(contextWindow ? { contextWindow } : {}),
  };
  return Object.keys(nextOptions).length > 0 ? nextOptions : undefined;
}
