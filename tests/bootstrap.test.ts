import { describe, expect, it } from "vitest";

describe("bootstrap", () => {
  it("runs Vitest on Node 24+", () => {
    const [majorVersion] = process.versions.node.split(".");
    expect(Number(majorVersion)).toBeGreaterThanOrEqual(24);
  });
});
