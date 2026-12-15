import { describe, it, expect } from "vitest";
import { AnalysisSchema, prepareImage } from "../src/lib";

const valid = {
  is_plant: true, image_quality: "good", can_analyze: true, short_summary: "Xulosa",
  observed_symptoms: [], possible_causes: [{ name: "Suv rejimi", confidence: "low", reason: "Sababi" }],
  safe_checks: [], safe_actions: [], more_information_needed: [],
  professional_help_recommended: false, professional_help_reason: "", limitations: [],
};

describe("AnalysisSchema", () => {
  it("to'g'ri javobni qabul qiladi", () => expect(AnalysisSchema.safeParse(valid).success).toBe(true));
  it("noto'g'ri ishonch darajasini rad etadi", () => {
    const bad = { ...valid, possible_causes: [{ name: "x", confidence: "100%", reason: "y" }] };
    expect(AnalysisSchema.safeParse(bad).success).toBe(false);
  });
  it("yetishmayotgan maydonni rad etadi", () => {
    const { short_summary, ...rest } = valid;
    expect(AnalysisSchema.safeParse(rest).success).toBe(false);
  });
});

describe("prepareImage", () => {
  it("noto'g'ri fayl turini rad etadi", async () => {
    await expect(prepareImage(new File(["x"], "a.pdf", { type: "application/pdf" }))).rejects.toMatchObject({ code: "BAD_TYPE" });
  });
  it("8 MB dan katta rasmni rad etadi", async () => {
    const big = new File([new Uint8Array(8 * 1024 * 1024 + 1)], "a.jpg", { type: "image/jpeg" });
    await expect(prepareImage(big)).rejects.toMatchObject({ code: "TOO_LARGE" });
  });
});
