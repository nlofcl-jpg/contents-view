import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SupportChat from "@/components/SupportChat";
import MobilePrimaryNav from "@/components/MobilePrimaryNav";

import NotFound from "@/pages/NotFound";
import Home from "@/pages/Home";
import YouTubeTrends from "@/pages/YouTubeTrends";
import NaverTrends from "@/pages/NaverTrends";
import GoogleTrends from "@/pages/GoogleTrends";
import Community from "@/pages/Community";
import CommerceTrends from "@/pages/CommerceTrends";
import SavedContents from "@/pages/SavedContents";
import News from "@/pages/News";
import NewsClips from "@/pages/NewsClips";
import NewsClipDetail from "@/pages/NewsClipDetail";
import NewsSearchResults from "@/pages/NewsSearchResults";
import IssueDetail from "@/pages/IssueDetail";
import AIStudio from "@/pages/AIStudio";
import StudioResources from "@/pages/StudioResources";
import OpenSourceDetail from "@/pages/OpenSourceDetail";
import FlowAutomation from "@/pages/FlowAutomation";
import Login from "@/pages/Login";
import Admin from "@/pages/Admin";
import PrivacyPolicy from "@/pages/PrivacyPolicy";
import TermsOfService from "@/pages/TermsOfService";
import MyPageModal from "@/components/MyPageModal";
import NoticesDialog from "@/components/NoticesDialog";
import { MobileMenuDrawer } from "@/components/MobileMenuDrawer";
import GuestAccessPrompt from "@/components/GuestAccessPrompt";
import { getPageScrollTarget } from "@/lib/pageScroll";
import { Route, Switch, Router as WouterRouter } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { BookmarkProvider } from "./contexts/BookmarkContext";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";

function Router() {
  // make sure to consider if you need authentication for certain routes
  return (
    <Switch>
      <Route path={"/"} component={Home} />
      <Route path={"/trends/youtube"} component={YouTubeTrends} />
      <Route path={"/trends/naver"} component={NaverTrends} />
      <Route path={"/trends/google"} component={GoogleTrends} />
      <Route path={"/community"} component={Community} />
      <Route path={"/commerce"} component={CommerceTrends} />
      <Route path={"/saved-contents"} component={SavedContents} />
      <Route path={"/news/search"} component={NewsSearchResults} />
      <Route path={"/news/clips"} component={NewsClips} />
      <Route path={"/news/clips/:id"} component={NewsClipDetail} />
      <Route path={"/news/issues"} component={News} />
      <Route path={"/news/issues/:id"} component={IssueDetail} />
      <Route path={"/news"} component={News} />
      <Route path={"/ai-studio/flow-automation"} component={FlowAutomation} />
      <Route path={"/ai-studio/video/styles"} component={AIStudio} />
      <Route path={"/ai-studio/video/card-news"} component={AIStudio} />
      <Route path={"/ai-studio/video/motion-graphics"} component={AIStudio} />
      <Route path={"/ai-studio/video/shorts"} component={AIStudio} />
      <Route path={"/ai-studio/video/reels"} component={AIStudio} />
      <Route path={"/ai-studio/video"} component={AIStudio} />
      <Route path={"/ai-studio/programs"} component={AIStudio} />
      <Route path={"/ai-studio/open-source/:slug"} component={OpenSourceDetail} />
      <Route path={"/ai-studio/open-source"} component={AIStudio} />
      <Route path={"/ai-studio/resources/analog-clocks"}><StudioResources showClocks /></Route>
      <Route path={"/ai-studio/resources"}><StudioResources /></Route>
      <Route path={"/ai-studio"} component={AIStudio} />
      <Route path={"/login"} component={Login} />
      <Route path={"/admin"} component={Admin} />
      <Route path={"/privacy"} component={PrivacyPolicy} />
      <Route path={"/terms"} component={TermsOfService} />
      <Route path={"/404"} component={NotFound} />
      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const [location, setLocation] = useLocation();
  const isPrivacyPage = location === "/privacy" || location === "/privacy/";
  const isTermsPage = location === "/terms" || location === "/terms/";
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [isMyPageModalOpen, setIsMyPageModalOpen] = useState(false);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const mainContentRef = useRef<HTMLElement>(null);

  const [mobilePanelType, setMobilePanelType] = useState<"account" | "menu" | null>(null);
  const [guestMenuTarget, setGuestMenuTarget] = useState<string | null | undefined>(undefined);
  const guestMenuPromptSeen = useRef(false);
  const guestBrowseAction = useRef<(() => void) | null>(null);

  const requestGuestMenuAccess = (path?: string, onBrowse?: () => void) => {
    if (path?.split("?")[0] === "/commerce") return false;
    if (path === "/news/issues" || path?.startsWith("/news/issues/")) return false;
    if (path?.startsWith("/saved-contents")) return false;
    if (authLoading || isAuthenticated || guestMenuPromptSeen.current) return false;

    try {
      if (window.sessionStorage.getItem("contents-view-guest-menu-prompt-seen")) return false;
      window.sessionStorage.setItem("contents-view-guest-menu-prompt-seen", "1");
    } catch {
      // Keep the prompt one-time in this app instance when storage is unavailable.
    }

    guestMenuPromptSeen.current = true;
    guestBrowseAction.current = onBrowse ?? null;
    setGuestMenuTarget(path ?? null);
    return true;
  };

  const continueAsGuest = () => {
    const target = guestMenuTarget;
    const action = guestBrowseAction.current;
    guestBrowseAction.current = null;
    setGuestMenuTarget(undefined);
    if (action) action();
    else if (target === null) setMobilePanelType("menu");
    else if (target) setLocation(target);
  };

  const goToGuestAuth = () => {
    const params = new URLSearchParams();
    if (guestMenuTarget) params.set("redirect", guestMenuTarget);
    guestBrowseAction.current = null;
    setGuestMenuTarget(undefined);
    setLocation(`/login${params.size ? `?${params.toString()}` : ""}`);
  };

  const navigateFromMobileMenu = (path: string) => {
    const navigate = () => {
      getPageScrollTarget(mainContentRef.current).scrollTo({ top: 0 });
      setLocation(path);
    };
    if (path === "/" || !requestGuestMenuAccess(path, navigate)) navigate();
  };

  const openMobileAccount = () => {
    if (!authLoading) setMobilePanelType("account");
  };

  useEffect(() => {
    if (authLoading || !isAuthenticated) return;

    const redirectPath = window.localStorage.getItem("contents-view-auth-redirect");
    if (!redirectPath) return;

    window.localStorage.removeItem("contents-view-auth-redirect");
    if (redirectPath.startsWith("/") && !redirectPath.startsWith("//")) {
      setLocation(redirectPath);
    }
  }, [authLoading, isAuthenticated, setLocation]);

  return (
    <ErrorBoundary>
      <BookmarkProvider>
        <ThemeProvider
          defaultTheme="dark"
        >
          <TooltipProvider>
            <Toaster />
            {isPrivacyPage || isTermsPage ? (
              <main className="privacyStandalone">
                {isTermsPage ? <TermsOfService /> : <PrivacyPolicy />}
              </main>
            ) : (
            <div className="app" data-account-menu-open={mobilePanelType === "account"}>
            <Header
              onOpenMyPageModal={() => setIsMyPageModalOpen(true)}
              onOpenNotices={() => setNoticesOpen(true)}
              onGuestMenuAccess={requestGuestMenuAccess}
              onMobileProfileClick={openMobileAccount}
              mobileAccountOpen={mobilePanelType === "account"}
              onToggleMobileMenu={(panelType) => {
                setMobilePanelType(panelType || null);
              }}
            />
            <MobileMenuDrawer
              panelType={mobilePanelType}
              onClose={() => setMobilePanelType(null)}
              onOpenMyPageModal={() => setIsMyPageModalOpen(true)}
              onOpenNotices={() => setNoticesOpen(true)}
              onNavigate={() => setMobilePanelType(null)}
              onGuestMenuAccess={requestGuestMenuAccess}
            />

            <main ref={mainContentRef} className="mainContent">
              <WouterRouter>
                <Router />
                <Footer />
              </WouterRouter>
            </main>

            <MobilePrimaryNav onNavigate={navigateFromMobileMenu} />
            <SupportChat />

            <MyPageModal isOpen={isMyPageModalOpen} onClose={() => setIsMyPageModalOpen(false)} />
            <NoticesDialog open={noticesOpen && isAuthenticated} onOpenChange={setNoticesOpen} />
            <GuestAccessPrompt
              open={guestMenuTarget !== undefined}
              onBrowse={continueAsGuest}
              onLogin={goToGuestAuth}
            />
            </div>
            )}
          </TooltipProvider>
        </ThemeProvider>
      </BookmarkProvider>
    </ErrorBoundary>
  );
}

export default App;
