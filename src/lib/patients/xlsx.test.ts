import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { buildXlsx, legacyPasswordHash, readXlsx } from "./xlsx";

describe("xlsx", () => {
  it("round-trips text exactly, including leading zeros, Hebrew and XML characters", () => {
    const rows = [["Code", "Name", "Phone"], ["P-1", "דנה כהן <&> \"x\"", "0501234567"], ["P-2", "", ""]];
    const back = readXlsx(buildXlsx([{ name: "Patients", rows }]));
    expect(back.get("Patients")).toEqual(rows);
  });

  it("writes locked and very hidden sheets", () => {
    const files = unzipSync(
      buildXlsx([
        { name: "A", rows: [["x"]], lockPassword: "secret" },
        { name: "B", rows: [["y"]], veryHidden: true },
      ]),
    );
    expect(strFromU8(files["xl/worksheets/sheet1.xml"])).toContain(`<sheetProtection password="${legacyPasswordHash("secret")}" sheet="1"`);
    expect(strFromU8(files["xl/workbook.xml"])).toContain('name="B" sheetId="2" state="veryHidden"');
  });

  it("uses Excel's legacy password hash", () => {
    expect(legacyPasswordHash("password")).toBe("83AF"); // known value from the file format spec examples
  });

  it("reads a file as Excel saves it (shared strings, rich text, missing cells)", () => {
    const xml = (s: string) => strToU8(`<?xml version="1.0" encoding="UTF-8"?>${s}`);
    const file = zipSync({
      "xl/workbook.xml": xml('<workbook xmlns:r="r"><sheets><sheet name="S &amp; T" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      "xl/_rels/workbook.xml.rels": xml('<Relationships><Relationship Id="rId1" Type="t" Target="/xl/worksheets/sheet1.xml"/></Relationships>'),
      "xl/sharedStrings.xml": xml('<sst><si><t>Code</t></si><si><r><t>Lex</t></r><r><t xml:space="preserve">ie</t></r></si></sst>'),
      "xl/worksheets/sheet1.xml": xml(
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="str"><v>x&amp;y</v></c></row>' +
          '<row r="3"><c r="B3" t="s"><v>1</v></c></row></sheetData></worksheet>',
      ),
    });
    expect(readXlsx(file).get("S & T")).toEqual([["Code", "", "x&y"], [], ["", "Lexie"]]);
  });

  it("refuses files that aren't xlsx", () => {
    expect(() => readXlsx(strToU8("hello"))).toThrow();
  });
});
