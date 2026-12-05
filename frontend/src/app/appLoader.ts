import type { LoaderFunctionArgs } from "react-router";
import { requireAuth, type AppSession } from "./guards";

/** Root "app" route loader: every signed-in screen hangs below it. */
export async function appLoader({ request }: LoaderFunctionArgs): Promise<AppSession> {
  return requireAuth(request);
}
