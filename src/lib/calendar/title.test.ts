import { describe, expect, it } from "vitest";
import { appConfig } from "@/config/app.config";
import { patientNameIn } from "./title";

const min = appConfig.patients.nameCheckMinLetters;
const longWord = "d".repeat(min); // a name word just long enough to be checked
const shortWord = "d".repeat(min - 1);

describe("patientNameIn", () => {
  it("finds a patient's first or last name as a whole word, any case", () => {
    expect(patientNameIn("Filling for LEXIE", ["Lexie Grey"], min)).toBe("lexie");
    expect(patientNameIn("grey - crown", ["Lexie Grey"], min)).toBe("grey");
  });
  it("accepts a plain procedure", () => {
    expect(patientNameIn("Composite filling", ["Lexie Grey"], min)).toBeNull();
  });
  it("ignores parts of other words", () => {
    expect(patientNameIn("Lexiemycin rinse", ["Lexie Grey"], min)).toBeNull();
  });
  it("ignores name words shorter than the configured minimum", () => {
    expect(patientNameIn(`Crown ${shortWord}`, [`${shortWord} Grey`], min)).toBeNull();
    expect(patientNameIn(`Crown ${longWord}`, [`${longWord} Grey`], min)).toBe(longWord);
  });
  it("works with Hebrew names", () => {
    expect(patientNameIn("סתימה לדנה", ["דנה כהן"], min)).toBeNull(); // attached prefix: not a whole word
    expect(patientNameIn("סתימה כהן", ["דנה כהן"], min)).toBe("כהן");
  });
});
