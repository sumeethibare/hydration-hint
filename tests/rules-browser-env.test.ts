import { describe, expect, it } from "vitest";
import { scanSource } from "../src/index.js";

describe("browser-global rule", () => {
  it("flags unguarded browser globals during render", () => {
    const code = `
      export function Info() {
        const width = window.innerWidth;
        const token = localStorage.getItem("token");
        const theme = sessionStorage.getItem("theme");
        const agent = navigator.userAgent;
        const href = location.href;
        const title = document.title;
        const dark = matchMedia("(prefers-color-scheme: dark)").matches;
        return <div>{width}{token}{theme}{agent}{href}{title}{String(dark)}</div>;
      }
    `;
    const hints = scanSource("Info.tsx", code, { rules: ["browser-global"] });
    expect(hints).toHaveLength(7);
    expect(hints.every((h) => h.ruleId === "browser-global")).toBe(true);
  });

  it("skips browser globals inside useEffect, useLayoutEffect, and event handlers", () => {
    const code = `
      import { useEffect, useLayoutEffect, useState } from "react";
      export function SafeInfo() {
        const [w, setW] = useState(0);
        useEffect(() => {
          setW(window.innerWidth);
          void localStorage.getItem("k");
        }, []);
        useLayoutEffect(() => {
          document.title = "Ready";
        }, []);
        return <button onClick={() => console.log(location.href)}>{w}</button>;
      }
    `;
    const hints = scanSource("SafeInfo.tsx", code, { rules: ["browser-global"] });
    expect(hints).toHaveLength(0);
  });

  it("skips browser globals guarded by typeof window !== 'undefined'", () => {
    const code = `
      export function Guarded() {
        const width = typeof window !== "undefined" ? window.innerWidth : 0;
        if (typeof window !== "undefined") {
          const ua = navigator.userAgent;
          return <span>{width}{ua}</span>;
        }
        return <span>{width}</span>;
      }
    `;
    const hints = scanSource("Guarded.tsx", code, { rules: ["browser-global"] });
    expect(hints).toHaveLength(0);
  });

  it("skips browser globals after an early return typeof guard", () => {
    const code = `
      export function EarlyReturn() {
        if (typeof window === "undefined") {
          return null;
        }
        return <div>{window.innerWidth}</div>;
      }
    `;
    const hints = scanSource("EarlyReturn.tsx", code, { rules: ["browser-global"] });
    expect(hints).toHaveLength(0);
  });

  it("flags optional chaining, document.cookie, navigator.userAgent, and globalThis browser globals", () => {
    const code = `
      export function EdgeGlobals() {
        const ls = window?.localStorage?.getItem("k");
        const href = window?.location?.href;
        const cookie = document.cookie;
        const ua = navigator.userAgent;
        const gw = globalThis.window.innerWidth;
        const gls = globalThis.localStorage.getItem("k");
        return <div>{ls}{href}{cookie}{ua}{gw}{gls}</div>;
      }
    `;
    const hints = scanSource("EdgeGlobals.tsx", code, { rules: ["browser-global"] });
    expect(hints).toHaveLength(6);
    expect(hints.some((h) => h.message.includes("globalThis.window"))).toBe(true);
    expect(hints.some((h) => h.message.includes("globalThis.localStorage"))).toBe(true);
  });

  it("does not double-flag guarded ternary access under browser-global while environment reports info", () => {
    const code = `
      export function TernaryGuard() {
        const w = typeof window !== "undefined" ? window.innerWidth : 0;
        const gw = typeof window !== "undefined" ? globalThis.window.innerWidth : 0;
        return <span>{w}{gw}</span>;
      }
    `;
    const allHints = scanSource("TernaryGuard.tsx", code);
    expect(allHints.filter((h) => h.ruleId === "browser-global")).toHaveLength(0);
    const envHints = allHints.filter((h) => h.ruleId === "environment");
    expect(envHints).toHaveLength(2);
    expect(envHints.every((h) => h.severity === "info")).toBe(true);
  });

  it("ignores shadowed local window and object property keys named window", () => {
    const code = `
      export function ShadowedAndKey() {
        const window = { innerWidth: 100 };
        const cfg = { window: true };
        return <div>{window.innerWidth}{String(cfg.window)}</div>;
      }
    `;
    const hints = scanSource("ShadowedAndKey.tsx", code, { rules: ["browser-global"] });
    expect(hints).toHaveLength(0);
  });
});

describe("environment rule", () => {
  it("flags typeof window !== 'undefined' returning different JSX", () => {
    const code = `
      export function Banner() {
        return typeof window !== "undefined" ? <p>Client</p> : <p>Server</p>;
      }
    `;
    const hints = scanSource("Banner.tsx", code, { rules: ["environment"] });
    expect(hints).toHaveLength(1);
    expect(hints[0]?.ruleId).toBe("environment");
    expect(hints[0]?.severity).toBe("info");
  });

  it("flags typeof document !== 'undefined' and process.browser in render", () => {
    const code = `
      export function EnvView() {
        const isClient = typeof document !== "undefined" ? true : false;
        const legacy = process.browser ? "browser" : "server";
        return <div>{String(isClient)}{legacy}</div>;
      }
    `;
    const hints = scanSource("EnvView.tsx", code, { rules: ["environment"] });
    expect(hints).toHaveLength(2);
  });

  it("skips environment checks inside useEffect and event handlers", () => {
    const code = `
      import { useEffect } from "react";
      export function SafeEnv() {
        useEffect(() => {
          if (typeof window !== "undefined") {
            console.log("ok");
          }
        }, []);
        return <button onClick={() => { if (process.browser) console.log("hi"); }}>Hi</button>;
      }
    `;
    const hints = scanSource("SafeEnv.tsx", code, { rules: ["environment"] });
    expect(hints).toHaveLength(0);
  });
});
