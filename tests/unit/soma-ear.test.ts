import { describe, expect, it } from "vitest";
import { intentOf } from "../../src/utils/soma-intent";

// What the local speech engine really wrote when it was played these sentences (see the scratch run of 2026-12-11)
describe("emergencies the speech engine mishears", () => {
  it.each([
    "I can't bleed", "I am reading heavily", "I am having a C-shirt", "I am having a sea shore", "Stop breathing.", "I have chess pain", "he is having chest pain",
    "मुझे सीने में दल्द हो रहा है", "मुझे सास नहीं आरहीं", "मैं मरना जातां", "आम्बुल्लिन्स बुलाओ", "मेरे पिताजी भे रोश है", "मेरे सीने में दरद है",
  ])("%s", (q) => expect(intentOf(q)).toBe("emergency"));

  it.each(["why was my hearing loss panel cancelled", "show my reports", "I am reading my report", "just pain in my knee", "what is a hearing loss panel", "मेरी रिपोर्ट दिखाओ", "मेरा टेस्ट रद्द क्यों हुआ"])(
    "not an emergency: %s", (q) => expect(intentOf(q)).not.toBe("emergency"));
});
