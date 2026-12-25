// @vitest-environment happy-dom
import { StrictMode, act } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  HydrationBoundary,
  useHydrationHint,
  withHydrationLabel,
} from "../src/integrations/react.js";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("hydration-hint/react", () => {
  it("HydrationBoundary renders identical HTML with zero wrapper DOM nodes", () => {
    const plain = renderToString(<span className="greeting">Hello</span>);
    const wrapped = renderToString(
      <HydrationBoundary label="Greeting">
        <span className="greeting">Hello</span>
      </HydrationBoundary>,
    );
    expect(wrapped).toBe(plain);
  });

  it("withHydrationLabel preserves rendered markup and props", () => {
    function Badge({ text }: { text: string }) {
      return <strong data-testid="badge">{text}</strong>;
    }
    const LabeledBadge = withHydrationLabel(Badge, "StatusBadge");

    expect(LabeledBadge.displayName).toBe("HydrationLabel(StatusBadge)");
    expect(renderToString(<LabeledBadge text="OK" />)).toBe(
      renderToString(<Badge text="OK" />),
    );
  });

  it("useHydrationHint does not override console.error or mutate DOM", async () => {
    const originalConsoleError = console.error;
    const debugSpy = vi.spyOn(console, "debug").mockImplementation(() => {});

    function Demo() {
      useHydrationHint("DemoComponent");
      return <div id="demo">Content</div>;
    }

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<Demo />);
    });

    expect(container.innerHTML).toBe('<div id="demo">Content</div>');
    expect(console.error).toBe(originalConsoleError);
    expect(debugSpy).toHaveBeenCalledWith(
      "[hydration-hint] mounted: DemoComponent",
    );

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("HydrationBoundary works cleanly under StrictMode without mutating DOM or console.error", async () => {
    const originalConsoleError = console.error;
    const debugSpy = vi.spyOn(console, "debug").mockImplementation(() => {});

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <StrictMode>
          <HydrationBoundary label="StrictDemo">
            <p className="msg">Hello Strict</p>
          </HydrationBoundary>
        </StrictMode>,
      );
    });

    expect(container.innerHTML).toBe('<p class="msg">Hello Strict</p>');
    expect(console.error).toBe(originalConsoleError);
    expect(debugSpy).toHaveBeenCalledWith(
      "[hydration-hint] mounted: StrictDemo",
    );

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("stays quiet when NODE_ENV is production", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const debugSpy = vi.spyOn(console, "debug").mockImplementation(() => {});

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <HydrationBoundary label="ProdDemo">
            <span>Prod</span>
          </HydrationBoundary>,
        );
      });
      expect(container.innerHTML).toBe("<span>Prod</span>");
      expect(debugSpy).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      process.env.NODE_ENV = prevNodeEnv;
    }
  });
});
