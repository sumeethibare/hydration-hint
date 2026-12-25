import { describe, expect, it } from "vitest";
import { scanSource } from "../src/index.js";

describe("invalid-nesting rule", () => {
  it("flags block elements inside <p>", () => {
    const code = `
      export function BadParagraph() {
        return <p>Hello <div>world</div></p>;
      }
    `;
    const hints = scanSource("BadParagraph.tsx", code, { rules: ["invalid-nesting"] });
    expect(hints).toHaveLength(1);
    expect(hints[0]?.message).toContain("<p>");
    expect(hints[0]?.message).toContain("<div>");
  });

  it("flags nested <a> inside <a>", () => {
    const code = `
      export function NestedLinks() {
        return <a href="/a"><a href="/b">nested</a></a>;
      }
    `;
    const hints = scanSource("NestedLinks.tsx", code, { rules: ["invalid-nesting"] });
    expect(hints).toHaveLength(1);
    expect(hints[0]?.message).toContain("<a>");
  });

  it("flags nested <button> inside <button> and interactive cross-nesting", () => {
    const code = `
      export function NestedButtons() {
        return (
          <>
            <button><button>inner</button></button>
            <button><a href="/x">link</a></button>
            <a href="/y"><button>btn</button></a>
          </>
        );
      }
    `;
    const hints = scanSource("NestedButtons.tsx", code, { rules: ["invalid-nesting"] });
    expect(hints).toHaveLength(3);
  });

  it("flags <tr> directly inside <table> and allows <tbody>", () => {
    const bad = `
      export function BadTable() {
        return <table><tr><td>A</td></tr></table>;
      }
    `;
    const good = `
      export function GoodTable() {
        return (
          <table>
            <tbody>
              <tr><td>A</td></tr>
            </tbody>
          </table>
        );
      }
    `;
    expect(scanSource("BadTable.tsx", bad, { rules: ["invalid-nesting"] })).toHaveLength(1);
    expect(scanSource("GoodTable.tsx", good, { rules: ["invalid-nesting"] })).toHaveLength(0);
  });

  it("flags nested <form> inside <form>", () => {
    const code = `
      export function NestedForms() {
        return <form><form><input /></form></form>;
      }
    `;
    const hints = scanSource("NestedForms.tsx", code, { rules: ["invalid-nesting"] });
    expect(hints).toHaveLength(1);
    expect(hints[0]?.message).toContain("<form>");
  });

  it("does not flag custom uppercase React components including <P><div>", () => {
    const code = `
      export function Custom({ Button, Link, P }: any) {
        return (
          <>
            <Button><Link>Go</Link></Button>
            <P><div>allowed custom component</div></P>
          </>
        );
      }
    `;
    const hints = scanSource("Custom.tsx", code, { rules: ["invalid-nesting"] });
    expect(hints).toHaveLength(0);
  });

  it("flags block elements inside <p> through fragments and conditionals", () => {
    const code = `
      export function NestedThroughWrappers({ cond }: { cond: boolean }) {
        return (
          <>
            <p><><div>in fragment</div></></p>
            <p>{cond && <div>in conditional</div>}</p>
          </>
        );
      }
    `;
    const hints = scanSource("NestedThroughWrappers.tsx", code, {
      rules: ["invalid-nesting"],
    });
    expect(hints).toHaveLength(2);
    expect(hints.every((h) => h.message.includes("<p>"))).toBe(true);
  });

  it("does not attach unrelated <p>/<div> suggestion to non-paragraph nesting hints", () => {
    const code = `
      export function TableRowDirect() {
        return <table><tr><td>A</td></tr></table>;
      }
    `;
    const hints = scanSource("TableRowDirect.tsx", code, { rules: ["invalid-nesting"] });
    expect(hints).toHaveLength(1);
    expect(hints[0]?.suggestions.every((s) => !s.includes("Replace <p>"))).toBe(true);
  });
});
