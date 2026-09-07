import "server-only";
import { createAnthropic } from "@ai-sdk/anthropic";
import { getModelConfig } from "./config";

export function getModel() {
  const { apiKey, baseURL, model } = getModelConfig();
  return createAnthropic({ apiKey, baseURL })(model);
}
