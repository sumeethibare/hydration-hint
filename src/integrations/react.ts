import {
  createElement,
  useEffect,
  type ComponentType,
  type ReactNode,
} from "react";

export interface HydrationBoundaryProps {
  /** Optional debug label identifying this boundary during development. */
  label?: string;
  children: ReactNode;
}

function isDevelopment(): boolean {
  try {
    return (
      typeof process !== "undefined" &&
      typeof process.env !== "undefined" &&
      process.env.NODE_ENV !== "production"
    );
  } catch {
    return false;
  }
}

/**
 * Lightweight development helper that returns children identically with zero
 * wrapper DOM nodes, zero React monkey-patching, and zero warning suppression.
 */
export function HydrationBoundary({
  label,
  children,
}: HydrationBoundaryProps): ReactNode {
  useHydrationHint(label ?? "HydrationBoundary");
  return children;
}

/**
 * Wraps a component with an optional development hydration label without
 * modifying rendered DOM output or suppressing React warnings.
 */
export function withHydrationLabel<P extends object>(
  Component: ComponentType<P>,
  label?: string,
): ComponentType<P> {
  const resolvedLabel =
    label ?? Component.displayName ?? Component.name ?? "Anonymous";

  function HydrationLabeled(props: P): ReactNode {
    useHydrationHint(resolvedLabel);
    return createElement(Component, props);
  }

  HydrationLabeled.displayName = `HydrationLabel(${resolvedLabel})`;
  return HydrationLabeled;
}

/**
 * Optional development-only hook that emits a clean debug label when mounted.
 * Does not override console.error, touch React internals, or affect DOM output.
 */
export function useHydrationHint(label: string, enabled = true): void {
  useEffect(() => {
    if (!enabled || !isDevelopment()) {
      return;
    }
    if (typeof console !== "undefined" && typeof console.debug === "function") {
      console.debug(`[hydration-hint] mounted: ${label}`);
    }
  }, [label, enabled]);
}
