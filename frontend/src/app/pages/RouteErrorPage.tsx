import { House, RefreshCw, TriangleAlert, WifiOff } from "lucide-react";
import { isRouteErrorResponse, useRevalidator, useRouteError } from "react-router";
import { Button, ButtonLink } from "../../components/ui/Button";
import { StatusScreen } from "../../components/ui/StatusScreen";
import { ApiError } from "../../lib/apiError";
import { ForbiddenPage } from "./ForbiddenPage";
import { NotFoundPage } from "./NotFoundPage";
import "./RouteErrorPage.css";

/** Route ErrorBoundary: explains what went wrong in plain words and offers a retry. */
export function RouteErrorPage() {
  const error = useRouteError();
  const revalidator = useRevalidator();
  const status = error instanceof ApiError ? error.status : isRouteErrorResponse(error) ? error.status : undefined;

  if (status === 403) return <ForbiddenPage />;
  if (status === 404) return <NotFoundPage />;

  const offline = error instanceof ApiError && error.isNetwork;
  return (
    <div className="route-error-page">
      <StatusScreen
        icon={offline ? WifiOff : TriangleAlert}
        title={offline ? "No connection" : "Something went wrong"}
        actions={
          <>
            <Button icon={RefreshCw} loading={revalidator.state === "loading"} onClick={() => void revalidator.revalidate()}>
              Try again
            </Button>
            <ButtonLink to="/" icon={House}>Go to home</ButtonLink>
          </>
        }
      >
        {offline
          ? "The app cannot reach the server. Check the internet connection, then try again."
          : error instanceof ApiError
            ? error.message
            : "Please try again. If it keeps happening, tell the owner."}
      </StatusScreen>
    </div>
  );
}
