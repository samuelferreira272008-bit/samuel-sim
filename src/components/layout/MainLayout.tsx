import { Outlet } from "react-router-dom";
import { Navbar } from "./Navbar";
import { Footer } from "./Footer";
import { MobileBottomNav } from "./MobileBottomNav";
import { usePageViewTracking } from "@/hooks/useAnalytics";

export function MainLayout() {
  usePageViewTracking();
  return (
    <div className="flex min-h-[100dvh] flex-col overflow-x-clip">
      <Navbar />
      <main className="min-w-0 flex-1 pb-24 md:pb-0">
        <Outlet />
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}

