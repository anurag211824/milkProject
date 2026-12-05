import type { Permission } from "@milk/shared";
import { useRouteLoaderData } from "react-router";
import type { appLoader } from "./appLoader";

/** Permission check for showing buttons. The server is the real security; this only hides what would fail. */
export function useCan(): (...permissions: Permission[]) => boolean {
  const session = useRouteLoaderData<typeof appLoader>("app");
  const mine = session?.permissions ?? [];
  return (...permissions) => permissions.some((permission) => mine.includes(permission));
}
