import { RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "./Button";
import "./ErrorState.css";

/** A failed load, in plain words, with a retry button. */
export function ErrorState({ title = "This could not be loaded", message, onRetry }: { title?: string; message: string; onRetry?: () => void }) {
  return (
    <div className="ui-error-state" role="alert">
      <TriangleAlert aria-hidden="true" size={28} />
      <h2>{title}</h2>
      <p>{message}</p>
      {onRetry && (
        <Button variant="secondary" icon={RefreshCw} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
