import { Link, useLocation } from "wouter";
import { MessageSquare, Film, Music, Sparkles, ChevronLeft, ChevronRight, Settings } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { ReactNode, useState, createContext, useContext, useEffect } from "react";

const navItems = [
  { id: "chat", icon: MessageSquare, label: "General AI", path: "/chat", color: "text-primary" },
  { id: "film", icon: Film, label: "Film Studio", path: "/film", color: "text-secondary" },
  { id: "music", icon: Music, label: "Music Lab", path: "/music", color: "text-accent" },
];

interface SidebarContextType {
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);

export const useSidebar = () => {
  const context = useContext(SidebarContext);
  if (!context) throw new Error("useSidebar must be used within SidebarLayout");
  return context;
};

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [isCollapsed, setIsCollapsed] = useState(true);
  return (
    <SidebarContext.Provider value={{ isCollapsed, setIsCollapsed }}>
      {children}
    </SidebarContext.Provider>
  );
}

export function SidebarLayout({ children, footerSlot }: { children: ReactNode, footerSlot?: ReactNode }) {
  const [location] = useLocation();
  const { isCollapsed, setIsCollapsed } = useSidebar();

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden selection:bg-primary/20">
      {/* Persistent Toggle Button */}
      <button 
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="fixed top-6 left-4 z-50 hover:opacity-80 transition-opacity"
      >
        <img src="/logo.png" alt="Wempsy AI" className="w-10 h-10 rounded-xl shadow-lg shadow-primary/20 object-cover" />
      </button>

      {/* Sidebar */}
      <AnimatePresence>
        {!isCollapsed && (
          <motion.aside 
            initial={{ x: -256 }}
            animate={{ x: 0 }}
            exit={{ x: -256 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="fixed inset-y-0 left-0 w-64 glass-panel border-r border-white/5 flex flex-col items-stretch py-6 z-40 relative overflow-hidden"
          >
            <div className="px-4 mb-10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10" /> {/* Spacer for the persistent icon */}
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

            <nav className="flex-1 w-full px-3 flex flex-col gap-2">
              {navItems.map((item) => {
                const isActive = location.startsWith(item.path);
                const Icon = item.icon;
                
                return (
                  <Link key={item.id} href={item.path} className="w-full">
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
              <motion.div
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl cursor-pointer hover:bg-white/5 transition-all group border border-transparent hover:border-white/5"
              >
                <Settings className="w-5 h-5 text-muted-foreground group-hover:text-foreground transition-colors" />
                <span className="font-medium text-muted-foreground group-hover:text-foreground">Settings</span>
              </motion.div>
              
              <div className="hidden md:block text-xs text-muted-foreground/30 text-center font-display uppercase tracking-widest truncate py-2">
                System v2.4.0
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col relative overflow-hidden">
        {/* Decorative background glows */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-primary/5 blur-[120px] rounded-full pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-secondary/5 blur-[150px] rounded-full pointer-events-none" />
        
        <div className="flex-1">
          {children}
        </div>
      </main>
    </div>
  );
}
