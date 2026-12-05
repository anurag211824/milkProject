import type { LoaderFunctionArgs } from "react-router";
import { can, requirePermission } from "../../app/guards";
import { queryClient } from "../../lib/queryClient";
import { messageParamsFrom, messagesQuery } from "./api/messages.api";

export async function messagesLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "messages:read");
  await queryClient.ensureQueryData(messagesQuery(messageParamsFrom(new URL(request.url).searchParams)));
  return { canRetry: can(session, "messages:write") };
}
