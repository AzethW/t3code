import { describe, expect, it } from "vitest";
import {
  DEFAULT_MODEL_BY_PROVIDER,
  type GeminiModelOptions,
  type ModelCapabilities,
} from "@t3tools/contracts";

import {
  applyClaudePromptEffortPrefix,
  DEFAULT_GEMINI_MODEL_CAPABILITIES,
  geminiCapabilitiesForModel,
  geminiModelOptionsFromEffortValue,
  getDefaultContextWindow,
  getDefaultEffort,
  getGeminiThinkingConfigKind,
  getGeminiThinkingModelAlias,
  GEMINI_2_5_MODEL_CAPABILITIES,
  GEMINI_3_MODEL_CAPABILITIES,
  hasContextWindowOption,
  hasEffortLevel,
  isClaudeUltrathinkPrompt,
  mergeGeminiModelOptions,
  normalizeClaudeModelOptionsWithCapabilities,
  normalizeCodexModelOptionsWithCapabilities,
  normalizeGeminiModelOptionsWithCapabilities,
  normalizeModelSlug,
  resolveContextWindow,
  resolveEffort,
  resolveApiModelId,
  resolveModelSlugForProvider,
  resolveSelectableModel,
  trimOrNull,
} from "./model.ts";

const codexCaps: ModelCapabilities = createModelCapabilities({
  optionDescriptors: [
    {
      id: "reasoningEffort",
      label: "Reasoning",
      type: "select",
      options: [
        { id: "xhigh", label: "Extra High" },
        { id: "high", label: "High", isDefault: true },
      ],
      currentValue: "high",
    },
    {
      id: "fastMode",
      label: "Fast Mode",
      type: "boolean",
    },
  ],
});

const claudeCaps: ModelCapabilities = createModelCapabilities({
  optionDescriptors: [
    {
      id: "effort",
      label: "Reasoning",
      type: "select",
      options: [
        { id: "medium", label: "Medium" },
        { id: "high", label: "High", isDefault: true },
        { id: "ultrathink", label: "Ultrathink" },
      ],
      currentValue: "high",
      promptInjectedValues: ["ultrathink"],
    },
    {
      id: "contextWindow",
      label: "Context Window",
      type: "select",
      options: [
        { id: "200k", label: "200k" },
        { id: "1m", label: "1M", isDefault: true },
      ],
      currentValue: "1m",
    },
  ],
});

const gemini3Caps: ModelCapabilities = {
  reasoningEffortLevels: [
    { value: "HIGH", label: "High", isDefault: true },
    { value: "LOW", label: "Low" },
  ],
  supportsFastMode: false,
  supportsThinkingToggle: false,
  contextWindowOptions: [],
  promptInjectedEffortLevels: [],
};

const gemini25Caps: ModelCapabilities = {
  reasoningEffortLevels: [
    { value: "-1", label: "Dynamic", isDefault: true },
    { value: "512", label: "512 Tokens" },
  ],
  supportsFastMode: false,
  supportsThinkingToggle: false,
  contextWindowOptions: [],
  promptInjectedEffortLevels: [],
};

describe("normalizeModelSlug", () => {
  it("maps known aliases to canonical slugs", () => {
    const claude = ProviderDriverKind.make("claudeAgent");
    expect(normalizeModelSlug("gpt-5-codex")).toBe("gpt-5.4");
    expect(normalizeModelSlug("5.3")).toBe("gpt-5.3-codex");
    expect(normalizeModelSlug("sonnet", claude)).toBe("claude-sonnet-4-6");
  });

  it("returns null for empty or missing values", () => {
    expect(normalizeModelSlug("")).toBeNull();
    expect(normalizeModelSlug("   ")).toBeNull();
    expect(normalizeModelSlug(null)).toBeNull();
    expect(normalizeModelSlug(undefined)).toBeNull();
  });
});

describe("resolveModelSlugForProvider", () => {
  it("returns defaults when the model is missing", () => {
    expect(resolveModelSlugForProvider("codex", undefined)).toBe(DEFAULT_MODEL_BY_PROVIDER.codex);
    expect(resolveModelSlugForProvider("claudeAgent", undefined)).toBe(
      DEFAULT_MODEL_BY_PROVIDER.claudeAgent,
    );
  });

  it("preserves normalized unknown models", () => {
    expect(resolveModelSlugForProvider("codex", "custom/internal-model")).toBe(
      "custom/internal-model",
    );
  });
});

describe("resolveSelectableModel", () => {
  it("resolves exact slugs, labels, and aliases", () => {
    const options = [
      { slug: "gpt-5.3-codex", name: "GPT-5.3 Codex" },
      { slug: "claude-sonnet-4-6", name: "Claude Sonnet 4.6" },
    ];
    expect(resolveSelectableModel(ProviderDriverKind.make("codex"), "gpt-5.3-codex", options)).toBe(
      "gpt-5.3-codex",
    );
    expect(resolveSelectableModel(ProviderDriverKind.make("codex"), "gpt-5.3 codex", options)).toBe(
      "gpt-5.3-codex",
    );
    expect(resolveSelectableModel(ProviderDriverKind.make("claudeAgent"), "sonnet", options)).toBe(
      "claude-sonnet-4-6",
    );
  });
});

describe("misc helpers", () => {
  it("detects ultrathink prompts", () => {
    expect(isClaudeUltrathinkPrompt("Please ultrathink about this")).toBe(true);
    expect(isClaudeUltrathinkPrompt("Ultrathink:\nInvestigate")).toBe(true);
    expect(isClaudeUltrathinkPrompt("Investigate")).toBe(false);
  });

  it("prefixes ultrathink prompts once", () => {
    expect(applyClaudePromptEffortPrefix("Investigate", "ultrathink")).toBe(
      "Ultrathink:\nInvestigate",
    );
    expect(applyClaudePromptEffortPrefix("Ultrathink:\nInvestigate", "ultrathink")).toBe(
      "Ultrathink:\nInvestigate",
    );
  });

  it("trims strings to null", () => {
    expect(trimOrNull("  hi  ")).toBe("hi");
    expect(trimOrNull("   ")).toBeNull();
  });
});

describe("descriptor helpers", () => {
  it("applies selection values to capability descriptors", () => {
    expect(
      getProviderOptionDescriptors({
        caps: claudeCaps,
        selections: [
          { id: "effort", value: "medium" },
          { id: "contextWindow", value: "200k" },
        ],
      }),
    ).toEqual([
      {
        id: "effort",
        label: "Reasoning",
        type: "select",
        options: [
          { id: "medium", label: "Medium" },
          { id: "high", label: "High", isDefault: true },
          { id: "ultrathink", label: "Ultrathink" },
        ],
        currentValue: "medium",
        promptInjectedValues: ["ultrathink"],
      },
      {
        id: "contextWindow",
        label: "Context Window",
        type: "select",
        options: [
          { id: "200k", label: "200k" },
          { id: "1m", label: "1M", isDefault: true },
        ],
        currentValue: "200k",
      },
    ]);
  });

  it("builds wire-format option selections from descriptors", () => {
    const descriptors = getProviderOptionDescriptors({
      caps: codexCaps,
      selections: [
        { id: "reasoningEffort", value: "high" },
        { id: "fastMode", value: true },
      ],
    });

    expect(buildProviderOptionSelectionsFromDescriptors(descriptors)).toEqual([
      { id: "reasoningEffort", value: "high" },
      { id: "fastMode", value: true },
    ]);
  });

  it("stores option selection arrays in model selections", () => {
    expect(
      createModelSelection(ProviderInstanceId.make("codex"), "gpt-5.4", [
        { id: "reasoningEffort", value: "high" },
        { id: "fastMode", value: true },
      ]),
    ).toEqual({
      instanceId: "codex",
      model: "gpt-5.4",
      options: [
        { id: "reasoningEffort", value: "high" },
        { id: "fastMode", value: true },
      ],
    });
  });

  it("reads typed option selection values", () => {
    const selection = createModelSelection(ProviderInstanceId.make("codex"), "gpt-5.4", [
      { id: "reasoningEffort", value: "high" },
      { id: "fastMode", value: true },
    ]);

    expect(getProviderOptionStringSelectionValue(selection.options, "reasoningEffort")).toBe(
      "high",
    );
    expect(getProviderOptionStringSelectionValue(selection.options, "fastMode")).toBeUndefined();
    expect(getProviderOptionBooleanSelectionValue(selection.options, "fastMode")).toBe(true);
    expect(
      resolveApiModelId({ provider: "claudeAgent", model: "claude-opus-4-6", options: {} }),
    ).toBe("claude-opus-4-6");
  });

  it("returns the model as-is for Codex selections", () => {
    expect(resolveApiModelId({ provider: "codex", model: "gpt-5.4" })).toBe("gpt-5.4");
  });

  it("maps Gemini 3 thinking selections to a generated alias", () => {
    expect(
      resolveApiModelId({
        provider: "gemini",
        model: "auto-gemini-3",
        options: { thinkingLevel: "LOW" },
      }),
    ).toBe("t3code-gemini-auto-gemini-3-thinking-level-low");
  });

  it("maps Gemini 2.5 thinking budgets to a generated alias", () => {
    expect(
      resolveApiModelId({
        provider: "gemini",
        model: "gemini-2.5-flash",
        options: { thinkingBudget: 0 },
      }),
    ).toBe("gemini-2.5-flash");
  });
});

describe("normalize*ModelOptionsWithCapabilities", () => {
  it("preserves explicit false codex fast mode", () => {
    expect(
      normalizeCodexModelOptionsWithCapabilities(codexCaps, {
        reasoningEffort: "high",
        fastMode: false,
      }),
    ).toEqual({
      reasoningEffort: "high",
      fastMode: false,
    });
  });

  it("preserves the default Claude context window explicitly", () => {
    expect(
      normalizeClaudeModelOptionsWithCapabilities(
        {
          ...claudeCaps,
          contextWindowOptions: [
            { value: "200k", label: "200k", isDefault: true },
            { value: "1m", label: "1M" },
          ],
        },
        {
          effort: "high",
          contextWindow: "200k",
        },
      ),
    ).toEqual({
      effort: "high",
      contextWindow: "200k",
    });
  });

  it("omits unsupported Claude context window options", () => {
    expect(
      normalizeClaudeModelOptionsWithCapabilities(
        {
          ...claudeCaps,
          reasoningEffortLevels: [],
          supportsThinkingToggle: true,
          contextWindowOptions: [],
        },
        {
          thinking: true,
          contextWindow: "1m",
        },
      ),
    ).toEqual({
      thinking: true,
    });
  });

  it("normalizes Gemini 3 selections to thinkingLevel values", () => {
    expect(
      normalizeGeminiModelOptionsWithCapabilities(gemini3Caps, {
        thinkingBudget: 512,
      }),
    ).toEqual({
      thinkingLevel: "HIGH",
    });

    expect(
      normalizeGeminiModelOptionsWithCapabilities(gemini3Caps, {
        thinkingLevel: "LOW",
      }),
    ).toEqual({
      thinkingLevel: "LOW",
    });
  });

  it("normalizes Gemini 2.5 selections to thinkingBudget values", () => {
    expect(normalizeGeminiModelOptionsWithCapabilities(gemini25Caps, undefined)).toEqual({
      thinkingBudget: -1,
    });

    expect(
      normalizeGeminiModelOptionsWithCapabilities(gemini25Caps, {
        thinkingLevel: "LOW",
        thinkingBudget: 0,
      }),
    ).toEqual({
      thinkingBudget: -1,
    });
  });
});

describe("Gemini helpers", () => {
  it("classifies Gemini model families for thinking config", () => {
    expect(getGeminiThinkingConfigKind("auto-gemini-3")).toBe("level");
    expect(getGeminiThinkingConfigKind("gemini-3.1-pro-preview")).toBe("level");
    expect(getGeminiThinkingConfigKind("auto-gemini-2.5")).toBe("budget");
    expect(getGeminiThinkingConfigKind("gemini-2.5-flash")).toBe("budget");
    expect(getGeminiThinkingConfigKind("custom-model")).toBeNull();
  });

  it("builds Gemini model options from effort values", () => {
    expect(geminiModelOptionsFromEffortValue("HIGH")).toEqual({ thinkingLevel: "HIGH" });
    expect(geminiModelOptionsFromEffortValue("512")).toEqual({ thinkingBudget: 512 });
    expect(geminiModelOptionsFromEffortValue("bogus")).toBeUndefined();
  });

  it("merges Gemini model options while clearing incompatible thinking fields", () => {
    expect(
      mergeGeminiModelOptions(
        {
          thinkingBudget: 0,
        },
        { thinkingLevel: "LOW" },
      ),
    ).toEqual({
      thinkingLevel: "LOW",
    });

    expect(
      mergeGeminiModelOptions(
        {
          thinkingLevel: "HIGH",
          keepFutureOption: true,
        } as GeminiModelOptions,
        { thinkingBudget: 512 },
      ),
    ).toMatchObject({
      thinkingBudget: 512,
      keepFutureOption: true,
    });
  });

  it("builds Gemini thinking aliases only for matching model families", () => {
    expect(
      getGeminiThinkingModelAlias("auto-gemini-3", {
        thinkingLevel: "HIGH",
      }),
    ).toBe("t3code-gemini-auto-gemini-3-thinking-level-high");
    expect(
      getGeminiThinkingModelAlias("gemini-2.5-pro", {
        thinkingBudget: -1,
      }),
    ).toBe("t3code-gemini-gemini-2-5-pro-thinking-budget-dynamic");
    expect(
      getGeminiThinkingModelAlias("custom-model", {
        thinkingLevel: "HIGH",
      }),
    ).toBeNull();
    expect(
      getGeminiThinkingModelAlias("gemini-2.5-flash", {
        thinkingBudget: 0,
      }),
    ).toBeNull();
  });

  it("maps Gemini model families to capability presets", () => {
    expect(geminiCapabilitiesForModel("gemini-3.1-pro-preview")).toEqual(
      GEMINI_3_MODEL_CAPABILITIES,
    );
    expect(geminiCapabilitiesForModel("gemini-2.5-flash")).toEqual(GEMINI_2_5_MODEL_CAPABILITIES);
    expect(geminiCapabilitiesForModel("custom-model")).toEqual(DEFAULT_GEMINI_MODEL_CAPABILITIES);
  });
});
