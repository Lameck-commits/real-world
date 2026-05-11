import { Link, useLocation } from "wouter";
import { MessageSquare, Film, Music, ChevronLeft, Settings, Palette, LogOut, User, Sparkles } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { ReactNode, useState, createContext, useContext, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";

const navItems = [
  { id: "chat",   icon: MessageSquare, label: "General AI",  path: "/chat",   color: "text-primary" },
  { id: "film",   icon: Film,          label: "Film Studio", path: "/film",   color: "text-secondary" },
  { id: "music",  icon: Music,         label: "Music Lab",   path: "/music",  color: "text-accent" },
  { id: "create", icon: Sparkles,      label: "Create",      path: "/create", color: "text-orange-400" },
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
  const context = useContext(SidebarContext);
  if (!context) throw new Error("useSidebar must be used within SidebarLayout");
  return context;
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
  const [themeColor, setThemeColor] = useState<ThemeColor>(() => {
    return (localStorage.getItem("wempsy-theme-color") as ThemeColor) || "cyan";
  });

  useEffect(() => {
    const root = document.documentElement;
    const colors = themeColors[themeColor];
    root.style.setProperty("--primary", colors.primary);
    root.style.setProperty("--ring", colors.ring);
    localStorage.setItem("wempsy-theme-color", themeColor);
  }, [themeColor]);

  return (
    <SidebarContext.Provider value={{ isCollapsed, setIsCollapsed, themeColor, setThemeColor }}>
      {children}
    </SidebarContext.Provider>
  );
}

export function SidebarLayout({ children, footerSlot }: { children: ReactNode, footerSlot?: ReactNode }) {
  const [location] = useLocation();
  const { isCollapsed, setIsCollapsed, themeColor, setThemeColor } = useSidebar();
  const [showSettings, setShowSettings] = useState(false);
  const { user, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    setIsCollapsed(true);
    window.location.href = "/auth";
  };

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden selection:bg-primary/20">
      {/* Persistent Toggle Button — hidden on mobile (bottom nav handles navigation) */}
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="hidden md:block fixed top-6 left-4 z-50 hover:opacity-80 transition-opacity"
        data-testid="button-sidebar-toggle"
      >
        <img src="/logo.png" alt="Wempsy AI" className="w-10 h-10 rounded-xl shadow-lg shadow-primary/20 object-cover" />
      </button>

      {/* Mobile logo (top-left, opens sidebar for settings/user) */}
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="md:hidden fixed top-4 left-4 z-50 hover:opacity-80 transition-opacity"
      >
        <img src="/logo.png" alt="Wempsy AI" className="w-9 h-9 rounded-xl shadow-lg shadow-primary/20 object-cover" />
      </button>

      {/* Sidebar */}
      <AnimatePresence>
        {!isCollapsed && (
          <>
            {/* Backdrop for mobile */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="md:hidden fixed inset-0 bg-black/50 z-30 backdrop-blur-sm"
              onClick={() => setIsCollapsed(true)}
            />
            <motion.aside
              initial={{ x: -256 }}
              animate={{ x: 0 }}
              exit={{ x: -256 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="fixed inset-y-0 left-0 w-64 glass-panel border-r border-white/5 flex flex-col items-stretch py-6 z-40 relative overflow-hidden"
            >
              <div className="px-4 mb-10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10" />
                  <h1 className="text-2xl font-display font-bold text-glow text-transparent bg-clip-text bg-gradient-to-r from-primary to-secondary truncate">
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

              <nav className="flex-1 w-full px-3 flex flex-col gap-2 overflow-y-auto scrollbar-hidden">
                {navItems.map((item) => {
                  const isActive = location.startsWith(item.path);
                  const Icon = item.icon;

                  return (
                    <Link key={item.id} href={item.path} className="w-full" onClick={() => setIsCollapsed(true)}>
                      <motion.div
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        className={`
                          relative w-full flex items-center gap-3 px-3 py-3 rounded-xl cursor-pointer
                          transition-all duration-300 group overflow-hidden
                          ${isActive ? 'bg-white/5' : 'hover:bg-white/5'}
                        `}
                      >
                        {isActive && (
                          <motion.div
                            layoutId="active-nav-bg"
                            className="absolute inset-0 bg-gradient-to-r from-primary/10 to-transparent border-l-2 border-primary"
                            transition={{ type: "spring", stiffness: 300, damping: 30 }}
                          />
                        )}

                        <Icon className={`w-5 h-5 relative z-10 shrink-0 ${isActive ? item.color : 'text-muted-foreground group-hover:text-foreground transition-colors'}`} />
                        <span className="font-medium relative z-10 truncate text-foreground">
                          {item.label}
                        </span>
                      </motion.div>
                    </Link>
                  );
                })}
              </nav>

              {footerSlot && (
                <div className="w-full px-3 mb-4">
                  {footerSlot}
                </div>
              )}

              <div className="px-3 mt-auto space-y-2">
                <AnimatePresence>
                  {showSettings && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden bg-white/5 rounded-xl p-3 mb-2 border border-white/5"
                    >
                      <div className="flex items-center gap-2 mb-3 text-xs font-display tracking-widest uppercase text-muted-foreground">
                        <Palette className="w-3 h-3" />
                        Theme Color
                      </div>
                      <div className="flex gap-2 justify-between">
                        {(Object.keys(themeColors) as ThemeColor[]).map((color) => (
                          <button
                            key={color}
                            onClick={() => setThemeColor(color)}
                            className={`w-6 h-6 rounded-full transition-all border-2 ${
                              themeColor === color ? 'border-white scale-110 shadow-lg' : 'border-transparent opacity-60 hover:opacity-100'
                            }`}
                            style={{
                              backgroundColor: `hsl(${themeColors[color].primary.replace(/ /g, ',')})`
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
                  className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl cursor-pointer transition-all group border border-transparent ${showSettings ? 'bg-white/5 border-white/10' : 'hover:bg-white/5 hover:border-white/5'}`}
                >
                  <Settings className={`w-5 h-5 transition-colors ${showSettings ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'}`} />
                  <span className={`font-medium transition-colors ${showSettings ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'}`}>Settings</span>
                </motion.div>

                {/* User info + logout */}
                {user && (
                  <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/3 border border-white/5">
                    <div className="w-8 h-8 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
                      <User className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">{user.fullName}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{user.email}</p>
                    </div>
                    <button
                      onClick={handleLogout}
                      data-testid="button-logout"
                      title="Log out"
                      className="p-1.5 rounded-md hover:bg-destructive/10 hover:text-destructive text-muted-foreground transition-colors shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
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

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col relative overflow-hidden">
        {/* Decorative background glows */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-primary/10 blur-[120px] rounded-full pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-primary/5 blur-[150px] rounded-full pointer-events-none" />
        <div className="absolute top-1/2 left-0 w-[300px] h-[600px] bg-primary/5 blur-[100px] rounded-full pointer-events-none" />

        {/* Content with bottom padding on mobile to clear the bottom nav */}
        <div className="flex-1 overflow-hidden pb-16 md:pb-0">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-background/90 backdrop-blur-xl border-t border-white/8">
        <div className="flex items-center justify-around px-1 py-1">
          {navItems.map((item) => {
            const isActive = location.startsWith(item.path);
            const Icon = item.icon;
            return (
              <Link key={item.id} href={item.path}>
                <motion.div
                  whileTap={{ scale: 0.85 }}
                  className={`flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl transition-all ${
                    isActive ? item.color : "text-muted-foreground"
                  }`}
                  data-testid={`mobile-nav-${item.id}`}
                >
                  <div className={`relative p-1 rounded-lg ${isActive ? "bg-white/8" : ""}`}>
                    <Icon className="w-5 h-5" />
                    {isActive && (
                      <motion.div
                        layoutId="mobile-nav-dot"
                        className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-current"
                      />
                    )}
                  </div>
                  <span className="text-[9px] font-display font-medium tracking-wider uppercase">{item.label}</span>
                </motion.div>
              </Link>
            );
          })}
          {/* Settings / More */}
          <motion.div
            whileTap={{ scale: 0.85 }}
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl text-muted-foreground cursor-pointer"
            data-testid="mobile-nav-more"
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
          </motion.div>
        </div>
      </nav>
    </div>
  );
}
