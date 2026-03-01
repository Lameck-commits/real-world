import { Link, useLocation } from "wouter";
import { MessageSquare, Film, Music, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { ReactNode } from "react";

const navItems = [
  { id: "chat", icon: MessageSquare, label: "General AI", path: "/chat", color: "text-primary" },
  { id: "film", icon: Film, label: "Film Studio", path: "/film", color: "text-secondary" },
];

const bottomNavItems = [
  { id: "music", icon: Music, label: "Music Lab", path: "/music", color: "text-accent" },
];

export function SidebarLayout({ children }: { children: ReactNode }) {
  const [location] = useLocation();

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden selection:bg-primary/20">
      {/* Sidebar */}
      <aside className="w-20 md:w-64 glass-panel border-r border-white/5 flex flex-col items-center md:items-stretch py-6 z-10 relative">
        <div className="px-4 mb-10 flex items-center justify-center md:justify-start gap-3">
          <img src="/logo.png" alt="Wempsy AI" className="w-10 h-10 rounded-xl shadow-lg shadow-primary/20 object-cover" />
          <h1 className="hidden md:block text-2xl font-display font-bold text-glow text-transparent bg-clip-text bg-gradient-to-r from-primary to-secondary">
            WEMPSY
          </h1>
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
                  
                  <Icon className={`w-5 h-5 relative z-10 ${isActive ? item.color : 'text-muted-foreground group-hover:text-foreground transition-colors'}`} />
                  <span className={`hidden md:block font-medium relative z-10 ${isActive ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'}`}>
                    {item.label}
                  </span>
                </motion.div>
              </Link>
            );
          })}
        </nav>

        <nav className="w-full px-3 flex flex-col gap-2 mb-4">
          {bottomNavItems.map((item) => {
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
                  
                  <Icon className={`w-5 h-5 relative z-10 ${isActive ? item.color : 'text-muted-foreground group-hover:text-foreground transition-colors'}`} />
                  <span className={`hidden md:block font-medium relative z-10 ${isActive ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground'}`}>
                    {item.label}
                  </span>
                </motion.div>
              </Link>
            );
          })}
        </nav>
        
        <div className="p-4">
          <div className="hidden md:block text-xs text-muted-foreground/50 text-center font-display uppercase tracking-widest">
            System v2.4.0
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col relative overflow-hidden">
        {/* Decorative background glows */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-primary/5 blur-[120px] rounded-full pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-secondary/5 blur-[150px] rounded-full pointer-events-none" />
        
        {children}
      </main>
    </div>
  );
}
