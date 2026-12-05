import type { Router } from "express";
import type { RouteDefinition } from "./defineRoute.js";

const segments = (path: string) => path.split("/").filter((segment) => segment.length > 0);
const isParam = (segment: string) => segment.startsWith(":");

/**
 * Orders routes so static segments always win over params at the same position
 * (/bills/outstanding before /bills/:id), whatever order modules declare them in.
 */
export function compareRouteSpecificity(a: RouteDefinition, b: RouteDefinition): number {
  const left = segments(a.path);
  const right = segments(b.path);
  const length = Math.min(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const l = left[index] ?? "";
    const r = right[index] ?? "";
    if (isParam(l) !== isParam(r)) return isParam(l) ? 1 : -1;
  }
  return 0;
}

export function sortRoutes(routes: readonly RouteDefinition[]): RouteDefinition[] {
  return [...routes].sort(compareRouteSpecificity);
}

export function mountRoutes(router: Router, routes: readonly RouteDefinition[]): void {
  for (const route of sortRoutes(routes)) {
    switch (route.method) {
      case "get":
        router.get(route.path, ...route.handlers);
        break;
      case "post":
        router.post(route.path, ...route.handlers);
        break;
      case "put":
        router.put(route.path, ...route.handlers);
        break;
      case "patch":
        router.patch(route.path, ...route.handlers);
        break;
      case "delete":
        router.delete(route.path, ...route.handlers);
        break;
    }
  }
}
