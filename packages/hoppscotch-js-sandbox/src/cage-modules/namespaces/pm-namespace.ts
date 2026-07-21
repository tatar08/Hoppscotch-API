import { HoppRESTRequest } from "@hoppscotch/data"
import { CageModuleCtx, defineSandboxFn } from "faraday-cage/modules"

import type { IterationContext, PmNamespaceMethods } from "~/types"

/**
 * Creates pm (Postman compatibility) namespace methods for the sandbox environment
 * Provides Postman-compatible APIs for request information
 */
export const createPmNamespaceMethods = (
  ctx: CageModuleCtx,
  config: {
    request: HoppRESTRequest
    iterationContext?: IterationContext
  },
): PmNamespaceMethods => {
  return {
    // `pm` namespace methods for Postman compatibility
    pmInfoRequestName: defineSandboxFn(ctx, "pmInfoRequestName", () => {
      return config.request.name
    }),
    pmInfoRequestId: defineSandboxFn(ctx, "pmInfoRequestId", () => {
      // Use request.id if available, fallback to request.name
      // Postman uses a unique ID, but for compatibility we use name if ID not set
      return config.request.id || config.request.name
    }),
    pmHasIterationContext: defineSandboxFn(ctx, "pmHasIterationContext", () =>
      Boolean(config.iterationContext),
    ),
    pmInfoIteration: defineSandboxFn(ctx, "pmInfoIteration", () => {
      return config.iterationContext?.index ?? 0
    }),
    pmInfoIterationCount: defineSandboxFn(ctx, "pmInfoIterationCount", () => {
      return config.iterationContext?.count ?? 1
    }),
    pmIterationDataGet: defineSandboxFn(
      ctx,
      "pmIterationDataGet",
      (key: unknown) =>
        typeof key === "string"
          ? config.iterationContext?.data[key]
          : undefined,
    ),
    pmIterationDataHas: defineSandboxFn(
      ctx,
      "pmIterationDataHas",
      (key: unknown) =>
        typeof key === "string" &&
        Object.prototype.hasOwnProperty.call(
          config.iterationContext?.data ?? {},
          key,
        ),
    ),
    pmIterationDataToObject: defineSandboxFn(
      ctx,
      "pmIterationDataToObject",
      () => ({ ...(config.iterationContext?.data ?? {}) }),
    ),
  }
}
