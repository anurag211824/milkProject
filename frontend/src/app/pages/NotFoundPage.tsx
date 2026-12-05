import { House, SearchX } from "lucide-react";
import { ButtonLink } from "../../components/ui/Button";
import { StatusScreen } from "../../components/ui/StatusScreen";
import "./NotFoundPage.css";

export function NotFoundPage() {
  return (
    <div className="not-found-page">
      <StatusScreen
        icon={SearchX}
        code="404"
        title="We could not find that page"
        actions={<ButtonLink to="/" variant="primary" icon={House}>Go to home</ButtonLink>}
      >
        The link may be old or mistyped.
      </StatusScreen>
    </div>
  );
}
