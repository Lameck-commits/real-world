import { Link, useLocation } from "wouter";
import {
  MessageSquare, Film, Music, ChevronLeft, Settings, Palette,
  LogOut, User, Sparkles, X
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { ReactNode, useState, createContext, useContext, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";

const navItems = [
  { id: "chat", icon: MessageSquare, label: "General AI", path: "/chat", color: "text-primary" },
  { id: "film", icon: Film, label: "Film Studio", path: "/film", color: "text-secondary" },
  { id: "music", icon: Music, label: "Music Lab", path: "/music", color: "text-accent" },
  { id: "create", icon: Sparkles, label: "Create", path: "/create", color: "text-orange-400" },
];

type ThemeColor = "cyan" | "purple" | "blue" | "green" | "red";

interface SidebarContextType {
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  themeColor: ThemeColor;
  setThemeColor: (color: ThemeColor) => void;
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);

export const useSidebar = () => {
  const ctx = useContext(SidebarContext);
  if (!ctx) throw new Error("useSidebar must be used within SidebarLayout");
  return ctx;
};

const themeColors: Record<ThemeColor, { primary: string; ring: string }> = {
  cyan: { primary: "190 90% 50%", ring: "190 90% 50%" },
  purple: { primary: "280 85% 60%", ring: "280 85% 60%" },
  blue: { primary: "220 90% 55%", ring: "220 90% 55%" },
  green: { primary: "142 70% 45%", ring: "142 70% 45%" },
  red: { primary: "0 84% 60%", ring: "0 84% 60%" },
};

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [themeColor, setThemeColor] = useState<ThemeColor>(
    () => (localStorage.getItem("wempsy-theme-color") as ThemeColor) || "cyan"
  );

  useEffect(() => {
    const root = document.documentElement;
    const c = themeColors[themeColor];
    root.style.setProperty("--primary", c.primary);
    root.style.setProperty("--ring", c.ring);
    localStorage.setItem("wempsy-theme-color", themeColor);
  }, [themeColor]);

  return (
    <SidebarContext.Provider value={{ isCollapsed, setIsCollapsed, themeColor, setThemeColor }}>
      {children}
    </SidebarContext.Provider>
  );
}

export function SidebarLayout({
  children,
  footerSlot,
}: {
  children: ReactNode;
  footerSlot?: ReactNode;
}) {
  const [location, navigate] = useLocation();
  const { isCollapsed, setIsCollapsed, themeColor, setThemeColor } = useSidebar();
  const [showSettings, setShowSettings] = useState(false);
  const [showMeSheet, setShowMeSheet] = useState(false);
  const { user, logout } = useAuth();
  // billing hook
  const billing = (user && require) ? null : null;
  // lazy import to avoid SSR issues
  const [balance, setBalance] = useState<number | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      if (!user) return setBalance(null);
      try {
        const res = await fetch('/api/user/credits', { credentials: 'include' });
        if (res.ok) {
          const j = await res.json();
          if (mounted) setBalance(j.credits ?? 0);
        }
      } catch (e) {
        // ignore
      }
    }
    load();
    return () => { mounted = false; };
  }, [user]);

  const handleLogout = async () => {
    await logout();
    setIsCollapsed(true);
    setShowMeSheet(false);
    navigate("/auth");
  };

  // Derive the active section label for mobile sidebar header
  const activeSectionLabel =
    navItems.find((n) => location.startsWith(n.path))?.label ?? "Menu";

  // Mobile bottom-nav tap handler
  const handleMobileNav = (path: string) => {
    if (path === "/create") {
      navigate(path);
      setIsCollapsed(true);
      return;
    }
    if (location.startsWith(path)) {
      // Same section: toggle the drawer
      setIsCollapsed(!isCollapsed);
    } else {
      // Different section: navigate + open drawer
      navigate(path);
      setIsCollapsed(false);
    }
  };

  return (
    <div className="flex h-[100dvh] w-full bg-background overflow-hidden selection:bg-primary/20">

      {/* ── Desktop logo toggle ── */}
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="hidden md:block fixed top-6 left-4 z-50 hover:opacity-80 transition-opacity"
        data-testid="button-sidebar-toggle"
      >
        <img
          src="/logo.png"
          alt="Wempsy AI"
          className="w-10 h-10 rounded-xl shadow-lg shadow-primary/20 object-cover"
        />
      </button>

      {/* ── Mobile top-left logo (no sidebar, just branding) ── */}
      <Link href="/">
        <img
          src="/logo.png"
          alt="Wempsy AI"
          className="md:hidden fixed top-4 left-4 z-50 w-9 h-9 rounded-xl shadow-lg shadow-primary/20 object-cover"
        />
      </Link>

      {/* ── Sidebar (desktop: nav + footerSlot | mobile: section list only) ── */}
      <AnimatePresence>
        {!isCollapsed && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 z-30 backdrop-blur-sm md:hidden"
              onClick={() => setIsCollapsed(true)}
            />

            <motion.aside
              initial={{ x: -264 }}
              animate={{ x: 0 }}
              exit={{ x: -264 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="fixed inset-y-0 left-0 w-64 glass-panel border-r border-white/5 flex flex-col z-40 overflow-hidden"
            >

              {/* ── MOBILE sidebar header: section title + close ── */}
              <div className="md:hidden flex items-center justify-between px-4 py-4 border-b border-white/5 shrink-0">
                <span className="font-display font-semibold text-base text-foreground">
                  {activeSectionLabel}
                </span>
                <button
                  onClick={() => setIsCollapsed(true)}
                  className="p-2 rounded-lg hover:bg-white/5 transition-colors text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* ── DESKTOP sidebar header: logo + WEMPSY ── */}
              <div className="hidden md:flex px-4 mb-6 pt-6 items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10" />
                  <h1 className="text-2xl font-display font-bold text-transparent bg-clip-text bg-gradient-to-r from-primary to-secondary truncate">
                    WEMPSY
                  </h1>
                </div>
                <button
                  onClick={() => setIsCollapsed(true)}
                  className="p-2 hover:bg-white/5 rounded-lg transition-colors"
                >
                  <ChevronLeft className="w-5 h-5 text-muted-foreground" />
                </button>
              </div>

              {/* ── DESKTOP nav items ── */}
              <nav className="hidden md:flex flex-col w-full px-3 gap-2 mb-4 shrink-0">
                {navItems.map((item) => {
                  const isActive = location.startsWith(item.path);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.id}
                      href={item.path}
                      className="w-full"
                      onClick={() => setIsCollapsed(true)}
                    >
                      <motion.div
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        className={`relative w-full flex items-center gap-3 px-3 py-3 rounded-xl cursor-pointer transition-all overflow-hidden ${isActive ? "bg-white/5" : "hover:bg-white/5"
                          }`}
                      >
                        {isActive && (
                          <motion.div
                            layoutId="active-nav-bg"
                            className="absolute inset-0 bg-gradient-to-r from-primary/10 to-transparent border-l-2 border-primary"
                            transition={{ type: "spring", stiffness: 300, damping: 30 }}
                          />
                        )}
                        <Icon
                          className={`w-5 h-5 relative z-10 shrink-0 ${isActive ? item.color : "text-muted-foreground group-hover:text-foreground transition-colors"
                            }`}
                        />
                        <span className="font-medium relative z-10 truncate text-foreground">
                          {item.label}
                        </span>
                      </motion.div>
                    </Link>
                  );
                })}
              </nav>

              {/* ── footerSlot: section list (fills sidebar on mobile, footer on desktop) ── */}
              {footerSlot && (
                <div className="flex-1 w-full overflow-hidden flex flex-col px-3 md:px-3 md:flex-none md:mb-4">
                  {footerSlot}
                </div>
              )}

              {/* ── Bottom: settings + user ── */}
              <div className="px-3 pb-4 mt-auto space-y-2 shrink-0">
                <AnimatePresence>
                  {showSettings && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden bg-white/5 rounded-xl p-3 mb-2 border border-white/5"
                    >
                      <div className="flex items-center gap-2 mb-3 text-xs font-display tracking-widest uppercase text-muted-foreground">
                        <Palette className="w-3 h-3" /> Theme Color
                      </div>
                      <div className="flex gap-2 justify-between">
                        {(Object.keys(themeColors) as ThemeColor[]).map((color) => (
                          <button
                            key={color}
                            onClick={() => setThemeColor(color)}
                            className={`w-6 h-6 rounded-full transition-all border-2 ${themeColor === color
                              ? "border-white scale-110 shadow-lg"
                              : "border-transparent opacity-60 hover:opacity-100"
                              }`}
                            style={{
                              backgroundColor: `hsl(${themeColors[color].primary.replace(/ /g, ",")})`,
                            }}
                          />
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <motion.div
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setShowSettings(!showSettings)}
                  className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl cursor-pointer transition-all group border border-transparent ${showSettings ? "bg-white/5 border-white/10" : "hover:bg-white/5 hover:border-white/5"
                    }`}
                >
                  <Settings
                    className={`w-5 h-5 transition-colors ${showSettings ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
                      }`}
                  />
                  <span
                    className={`font-medium transition-colors ${showSettings ? "text-foreground" : "text-muted-foreground group-hover:text-foreground"
                      }`}
                  >
                    Settings
                  </span>
                </motion.div>

                {!user && (
                  <button
                    onClick={() => {
                      navigate("/auth");
                      setIsCollapsed(true);
                    }}
                    data-testid="button-login-guest"
                    className="w-full flex items-center justify-center gap-2 px-3 py-3 rounded-xl bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors font-medium"
                  >
                    <User className="w-4 h-4" />
                    Log In / Sign Up
                  </button>
                )}

                {user && (
                  <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/3 border border-white/5">
                    <div className="w-8 h-8 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
                      <User className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">{user.fullName}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{user.email}</p>
                      <p className="text-[10px] text-muted-foreground truncate mt-1">Balance: <span className="font-mono">{balance !== null ? balance : '—'}</span> credits</p>
                    </div>
                    <button
                      onClick={handleLogout}
                      data-testid="button-logout"
                      title="Log out"
                      className="p-1.5 rounded-md hover:bg-destructive/10 hover:text-destructive text-muted-foreground transition-colors shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={async () => {
                        // quick top-up: ask for credits and call purchase (dev)
                        const qty = prompt('Enter credits to purchase (e.g. 50)');
                        if (!qty) return;
                        const credits = Number(qty);
                        if (Number.isNaN(credits) || credits <= 0) return alert('Invalid amount');
                        try {
                          const res = await fetch('/api/user/purchase', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId: 'topup', amount: 0, credits, verificationToken: 'dev' }), credentials: 'include' });
                          if (!res.ok) throw new Error('Purchase failed');
                          const j = await res.json();
                          setBalance(j.credits ?? null);
                          alert('Purchase successful');
                        } catch (err) {
                          alert('Purchase failed');
                        }
                      }}
                      className="ml-2 p-1.5 rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors shrink-0"
                      title="Add credits"
                    >
                      +
                    </button>

                    <button
                      onClick={async () => {
                        // Stripe checkout: prompt for credits and amount (e.g. 50:4.99)
                        const input = prompt('Enter credits and price (format credits:amount), e.g. 50:4.99');
                        if (!input) return;
                        const parts = input.split(':');
                        if (parts.length !== 2) return alert('Invalid format');
                        const credits = Number(parts[0]);
                        const amount = Number(parts[1]);
                        if (Number.isNaN(credits) || Number.isNaN(amount) || credits <= 0 || amount <= 0) return alert('Invalid values');
                        const amountCents = Math.round(amount * 100);
                        try {
                          const res = await fetch('/api/payments/create-session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credits, amountCents }), credentials: 'include' });
                          if (!res.ok) throw new Error('Checkout creation failed');
                          const j = await res.json();
                          if (j.url) {
                            window.location.href = j.url;
                          } else {
                            throw new Error('No session URL returned');
                          }
                        } catch (err) {
                          console.error(err);
                          alert('Failed to start checkout');
                        }
                      }}
                      className="ml-2 p-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shrink-0"
                      title="Buy with card"
                    >
                      Pay
                    </button>
                  </div>
                )}

                <div className="hidden md:block text-xs text-muted-foreground/30 text-center font-display uppercase tracking-widest truncate py-1">
                  System v2.4.0
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* ── Main Content ── */}
      <main className="flex-1 flex flex-col relative overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-primary/10 blur-[120px] rounded-full pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-primary/5 blur-[150px] rounded-full pointer-events-none" />
        <div className="absolute top-1/2 left-0 w-[300px] h-[600px] bg-primary/5 blur-[100px] rounded-full pointer-events-none" />

        {/* Extra bottom padding on mobile for the bottom nav bar */}
        <div className="flex-1 overflow-hidden pb-16 md:pb-0">
          {children}
        </div>
      </main>

      {/* ── Mobile Bottom Navigation ── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-background/90 backdrop-blur-xl border-t border-white/8">
        <div className="flex items-center justify-around px-1 py-1">
          {navItems.map((item) => {
            const isActive = location.startsWith(item.path);
            const Icon = item.icon;
            return (
              <motion.button
                key={item.id}
                whileTap={{ scale: 0.85 }}
                onClick={() => handleMobileNav(item.path)}
                data-testid={`mobile-nav-${item.id}`}
                className={`flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl transition-all ${isActive ? item.color : "text-muted-foreground"
                  }`}
              >
                <div className={`relative p-1 rounded-lg ${isActive && !isCollapsed ? "bg-white/8" : isActive ? "bg-white/5" : ""}`}>
                  <Icon className="w-5 h-5" />
                  {isActive && (
                    <motion.div
                      layoutId="mobile-nav-dot"
                      className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-current"
                    />
                  )}
                </div>
                <span className="text-[9px] font-display font-medium tracking-wider uppercase">
                  {item.label}
                </span>
              </motion.button>
            );
          })}

          {/* Me button */}
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={() => setShowMeSheet(true)}
            className="flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl text-muted-foreground cursor-pointer"
            data-testid="mobile-nav-me"
          >
            <div className="p-1 rounded-lg">
              {user ? (
                <div className="w-5 h-5 rounded-full bg-primary/30 border border-primary/40 flex items-center justify-center">
                  <User className="w-3 h-3 text-primary" />
                </div>
              ) : (
                <Settings className="w-5 h-5" />
              )}
            </div>
            <span className="text-[9px] font-display font-medium tracking-wider uppercase">
              {user ? "Me" : "Menu"}
            </span>
          </motion.button>
        </div>
      </nav>

      {/* ── Mobile "Me" bottom sheet ── */}
      <AnimatePresence>
        {showMeSheet && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="md:hidden fixed inset-0 bg-black/50 z-50 backdrop-blur-sm"
              onClick={() => setShowMeSheet(false)}
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="md:hidden fixed bottom-0 left-0 right-0 z-50 glass-panel border-t border-white/10 rounded-t-2xl p-5 pb-8"
            >
              {/* Handle */}
              <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-5" />

              {/* User info */}
              {user ? (
                <div className="flex items-center gap-3 mb-5 p-3 rounded-xl bg-white/5 border border-white/10">
                  <div className="w-10 h-10 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
                    <User className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{user.fullName}</p>
                    <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                  </div>
                </div>
              ) : (
                <div className="mb-5 p-4 rounded-2xl bg-white/5 border border-white/10 text-sm text-muted-foreground">
                  <p className="mb-3 font-semibold text-foreground">Guest mode</p>
                  <p>Explore the app and generate beats, scripts, and chat without signing in. Save your progress later by logging in.</p>
                </div>
              )}

              {/* Theme color picker */}
              <div className="mb-5">
                <p className="text-xs font-display tracking-widest uppercase text-muted-foreground flex items-center gap-2 mb-3">
                  <Palette className="w-3.5 h-3.5" /> Theme Color
                </p>
                <div className="flex gap-3 justify-start">
                  {(Object.keys(themeColors) as ThemeColor[]).map((color) => (
                    <button
                      key={color}
                      onClick={() => setThemeColor(color)}
                      className={`w-9 h-9 rounded-full transition-all border-2 ${themeColor === color
                        ? "border-white scale-110 shadow-lg"
                        : "border-transparent opacity-50 hover:opacity-100"
                        }`}
                      style={{
                        backgroundColor: `hsl(${themeColors[color].primary.replace(/ /g, ",")})`,
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Logout */}
              {user && (
                <button
                  onClick={handleLogout}
                  data-testid="button-logout-me"
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-destructive/10 text-destructive border border-destructive/20 hover:bg-destructive/20 transition-colors font-medium"
                >
                  <LogOut className="w-4 h-4" />
                  Log Out
                </button>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
