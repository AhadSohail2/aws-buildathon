import { notoNastaliq } from "../fonts-urdu";
import { ThemeToggle } from "@/components/admin/theme-toggle";
import { LoginStory } from "./login-story";

/** Lovable split sign-in: dark teal story, light form. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className={`login-page ${notoNastaliq.variable}`}>
      <LoginStory />
      <div className="login-form-side">
        <ThemeToggle className="login-theme" />
        <div className="login-form-slot">{children}</div>
        <div className="login-form-footer">
          <span>© {new Date().getFullYear()} CrackAStore</span>
          <span>PK</span>
        </div>
      </div>
    </div>
  );
}
