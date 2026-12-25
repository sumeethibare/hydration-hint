import { describe, expect, it } from "vitest";
import { scanSource } from "../src/index.js";

describe("date-now rule", () => {
  it("flags Date.now() during render", () => {
    const code = `
      export function Clock() {
        return <span>{Date.now()}</span>;
      }
    `;
    const hints = scanSource("Clock.tsx", code, { rules: ["date-now"] });
    expect(hints).toHaveLength(1);
    expect(hints[0]?.ruleId).toBe("date-now");
    expect(hints[0]?.severity).toBe("warning");
  });

  it("flags new Date() with no arguments during render", () => {
    const code = `
      export function Stamp() {
        const now = new Date();
        return <time>{now.getFullYear()}</time>;
      }
    `;
    const hints = scanSource("Stamp.tsx", code, { rules: ["date-now"] });
    expect(hints).toHaveLength(1);
    expect(hints[0]?.message).toContain("new Date()");
  });

  it("flags new Date().toLocaleString / toLocaleDateString / toLocaleTimeString once each", () => {
    const code = `
      export function Formats() {
        return (
          <div>
            <span>{new Date().toLocaleString()}</span>
            <span>{new Date().toLocaleDateString()}</span>
            <span>{new Date().toLocaleTimeString()}</span>
          </div>
        );
      }
    `;
    const hints = scanSource("Formats.tsx", code, { rules: ["date-now"] });
    expect(hints).toHaveLength(3);
    expect(hints.map((h) => h.message)).toEqual([
      expect.stringContaining("toLocaleString"),
      expect.stringContaining("toLocaleDateString"),
      expect.stringContaining("toLocaleTimeString"),
    ]);
  });

  it("does not flag new Date(fixedTimestamp) or deterministic string args without locale formatting", () => {
    const code = `
      export function Fixed({ ts }: { ts: number }) {
        const d = new Date(ts);
        const s = new Date("2026-01-01");
        const n = new Date(1700000000000);
        return <time dateTime={d.toISOString()}>{d.toISOString()}{s.toISOString()}{n.toISOString()}</time>;
      }
    `;
    const hints = scanSource("Fixed.tsx", code, { rules: ["date-now"] });
    expect(hints).toHaveLength(0);
  });

  it("flags Date.now() inside useState lazy initializer", () => {
    const code = `
      import { useState } from "react";
      export function LazyClock() {
        const [ts] = useState(() => Date.now());
        return <span>{ts}</span>;
      }
    `;
    const hints = scanSource("LazyClock.tsx", code, { rules: ["date-now"] });
    expect(hints).toHaveLength(1);
    expect(hints[0]?.ruleId).toBe("date-now");
  });

  it("flags zero-arg new Date() with getFullYear, getTimezoneOffset, and toDateString", () => {
    const code = `
      export function DateMethods() {
        const y = new Date().getFullYear();
        const tz = new Date().getTimezoneOffset();
        const str = new Date().toDateString();
        return <div>{y}{tz}{str}</div>;
      }
    `;
    const hints = scanSource("DateMethods.tsx", code, { rules: ["date-now"] });
    expect(hints).toHaveLength(3);
  });

  it("detects Date.now() across arrow, default function, memo, and forwardRef components", () => {
    const arrow = `export const Foo = () => <span>{Date.now()}</span>;`;
    const defaultFn = `export default function Foo() { return <span>{Date.now()}</span>; }`;
    const memoComp = `import { memo } from "react"; export const MemoFoo = memo(() => <span>{Date.now()}</span>);`;
    const forwardComp = `import { forwardRef } from "react"; export const RefFoo = forwardRef<HTMLDivElement>((_p, ref) => <div ref={ref}>{Date.now()}</div>);`;

    expect(scanSource("Arrow.tsx", arrow, { rules: ["date-now"] })).toHaveLength(1);
    expect(scanSource("Default.tsx", defaultFn, { rules: ["date-now"] })).toHaveLength(1);
    expect(scanSource("Memo.tsx", memoComp, { rules: ["date-now"] })).toHaveLength(1);
    expect(scanSource("Forward.tsx", forwardComp, { rules: ["date-now"] })).toHaveLength(1);
  });

  it("skips Date.now() and new Date() inside useEffect and useLayoutEffect", () => {
    const code = `
      import { useEffect, useLayoutEffect, useState } from "react";
      export function SafeClock() {
        const [ts, setTs] = useState(0);
        useEffect(() => {
          setTs(Date.now());
        }, []);
        useLayoutEffect(() => {
          void new Date().toLocaleTimeString();
        }, []);
        return <span>{ts}</span>;
      }
    `;
    const hints = scanSource("SafeClock.tsx", code, { rules: ["date-now"] });
    expect(hints).toHaveLength(0);
  });

  it("skips Date.now() inside event handlers", () => {
    const code = `
      export function Button() {
        function handleClick() {
          console.log(Date.now(), new Date());
        }
        return (
          <button
            onClick={() => console.log(Date.now())}
            onChange={() => void new Date()}
          >
            Click
          </button>
        );
      }
    `;
    const hints = scanSource("Button.tsx", code, { rules: ["date-now"] });
    expect(hints).toHaveLength(0);
  });
});

describe("random rule", () => {
  it("flags Math.random() and crypto.randomUUID() during render", () => {
    const code = `
      export function Card() {
        const id = crypto.randomUUID();
        const score = Math.random();
        return <div id={id}>{score}</div>;
      }
    `;
    const hints = scanSource("Card.tsx", code, { rules: ["random"] });
    expect(hints).toHaveLength(2);
    expect(hints.map((h) => h.ruleId)).toEqual(["random", "random"]);
  });

  it("flags random calls inside inline .map() during render", () => {
    const code = `
      export function List({ items }: { items: string[] }) {
        return <ul>{items.map((item) => <li key={Math.random()}>{item}</li>)}</ul>;
      }
    `;
    const hints = scanSource("List.tsx", code, { rules: ["random"] });
    expect(hints).toHaveLength(1);
  });

  it("flags Math.random() inside useMemo and useState lazy initializers", () => {
    const code = `
      import { useMemo, useState } from "react";
      export function MemoRandom() {
        const r = useMemo(() => Math.random(), []);
        const [init] = useState(() => Math.random());
        return <div>{r}{init}</div>;
      }
    `;
    const hints = scanSource("MemoRandom.tsx", code, { rules: ["random"] });
    expect(hints).toHaveLength(2);
    expect(hints.every((h) => h.ruleId === "random")).toBe(true);
  });

  it("skips Math.random() and crypto.randomUUID() inside effects and event handlers", () => {
    const code = `
      import { useEffect, useState } from "react";
      export function SafeRandom() {
        const [id, setId] = useState("");
        useEffect(() => {
          setId(crypto.randomUUID());
          void Math.random();
        }, []);
        const handleRegenerate = () => {
          setId(String(Math.random()));
        };
        return <button onClick={handleRegenerate}>{id}</button>;
      }
    `;
    const hints = scanSource("SafeRandom.tsx", code, { rules: ["random"] });
    expect(hints).toHaveLength(0);
  });
});
