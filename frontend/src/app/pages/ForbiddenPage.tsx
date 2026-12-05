import { House, Lock } from "lucide-react";
import { ButtonLink } from "../../components/ui/Button";
import { StatusScreen } from "../../components/ui/StatusScreen";
import "./ForbiddenPage.css";

export function ForbiddenPage() {
  return (
    <div className="forbidden-page">
      <StatusScreen
        icon={Lock}
        code="403"
        title="This page is not part of your work"
        actions={<ButtonLink to="/" variant="primary" icon={House}>Go to home</ButtonLink>}
      >
        If you need it, ask the owner to change your role.
      </StatusScreen>
    </div>
  );
}
