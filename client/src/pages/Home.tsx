import BrandIntro, { shouldShowBrandIntro } from "@/components/BrandIntro";
import Hero from "@/components/Hero";
import ServiceCards from "@/components/ServiceCards";
import { useAuth } from "@/_core/hooks/useAuth";
import { useCallback, useState } from "react";

/**
 * All content in this page are only for example, replace with your own feature implementation
 * When building pages, remember your instructions in Frontend Workflow, Frontend Best Practices, Design Guide and Common Pitfalls
 */
export default function Home() {
  const [showIntro, setShowIntro] = useState(shouldShowBrandIntro);
  const finishIntro = useCallback(() => setShowIntro(false), []);
  // The userAuth hooks provides authentication state
  // To implement login/logout functionality, simply call logout() or redirect to getLoginUrl()
  const { user, loading, error, isAuthenticated, logout } = useAuth();

  // If theme is switchable in App.tsx, we can implement theme toggling like this:
  // const { theme, toggleTheme } = useTheme();

  return (
    <>
      {showIntro && <BrandIntro onComplete={finishIntro} />}
      <div className="homePage" inert={showIntro}>
        <Hero />
        <div className="homeTrendContent">
          <ServiceCards />
        </div>
      </div>
    </>
  );
}
