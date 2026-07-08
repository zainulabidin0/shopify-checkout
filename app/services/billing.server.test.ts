import { describe, expect, it } from "vitest";
import { canCreateForm } from "./billing.server";
import { FREE_TIER_LIMITS } from "../config/billing";

describe("canCreateForm", () => {
  it("allows pro shops unlimited forms", () => {
    expect(canCreateForm(99, true)).toEqual({ allowed: true });
  });

  it("blocks free tier at limit", () => {
    const result = canCreateForm(FREE_TIER_LIMITS.maxForms, false);
    expect(result.allowed).toBe(false);
    if (!result.allowed) {
      expect(result.reason).toMatch(/free plan/i);
    }
  });

  it("allows free tier under limit", () => {
    expect(canCreateForm(0, false)).toEqual({ allowed: true });
  });
});
