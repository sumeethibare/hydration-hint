import { describe, expect, it } from "vitest";
import { scanSource } from "../src/index.js";

describe("false-positive protections", () => {
  it("ignores comments and string literals containing suspicious patterns", () => {
    const code = `
      // Date.now() Math.random() window.innerWidth
      /* new Date() crypto.randomUUID() localStorage.getItem("a") */
      export function Docs() {
        const example = "// Date.now()";
        const other = "Math.random()";
        const template = \`typeof window !== "undefined"\`;
        const markup = "<p><div>not jsx</div></p>";
        return <code>{example}{other}{template}{markup}</code>;
      }
    `;
    const hints = scanSource("Docs.tsx", code);
    expect(hints).toHaveLength(0);
  });

  it("skips lowercase non-component helper functions", () => {
    const code = `
      export function formatTimestamp() {
        return Date.now() + Math.random();
      }
      export function readBrowserWidth() {
        return window.innerWidth;
      }
      export function getUniqueToken() {
        return crypto.randomUUID();
      }
    `;
    const hints = scanSource("utils.ts", code);
    expect(hints).toHaveLength(0);
  });

  it("skips member property names and shadowed variables matching browser globals", () => {
    const code = `
      export function PropsDemo({ location, obj }: { location: string; obj: { window: number; document: string } }) {
        const navigator = { name: "custom" };
        return (
          <div>
            {location}
            {navigator.name}
            {obj.window}
            {obj.document}
          </div>
        );
      }
    `;
    const hints = scanSource("PropsDemo.tsx", code);
    expect(hints).toHaveLength(0);
  });

  it("skips module-level constants outside components", () => {
    const code = `
      export const STARTED_AT = Date.now();
      export const SEED = Math.random();
    `;
    const hints = scanSource("constants.ts", code);
    expect(hints).toHaveLength(0);
  });

  it("skips useCallback and ref callbacks", () => {
    const code = `
      import { useCallback } from "react";
      export function CallbackDemo() {
        const cb = useCallback(() => {
          return Date.now() + Math.random() + window.innerWidth;
        }, []);
        return <div ref={(el) => { if (el) void document.title; }} onClick={cb} />;
      }
    `;
    const hints = scanSource("CallbackDemo.tsx", code);
    expect(hints).toHaveLength(0);
  });
});
