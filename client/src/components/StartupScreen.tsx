import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

export default function StartupScreen({ onComplete }: { onComplete: () => void }) {
  const [isFinishing, setIsFinishing] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsFinishing(true);
      setTimeout(onComplete, 500); // Wait for fade out
    }, 3500); // 3s for filling + 0.5s buffer

    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <AnimatePresence>
      {!isFinishing && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#050505]"
        >
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="mb-12"
          >
            <img 
              src="/logo.png" 
              alt="Wempsy AI" 
              className="w-32 h-32 rounded-3xl shadow-[0_0_50px_rgba(59,130,246,0.3)]"
            />
          </motion.div>

          <div className="w-64 h-[5px] bg-white/10 rounded-full overflow-hidden relative">
            {/* White base line (already handled by parent bg but making it explicit) */}
            <div className="absolute inset-0 bg-white/20" />
            
            {/* Blue swipe fill */}
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: "0%" }}
              transition={{ duration: 3, ease: "easeInOut", delay: 0.5 }}
              className="absolute inset-0 bg-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.8)]"
            />
          </div>
          
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8, duration: 1 }}
            className="mt-6 text-blue-400/60 text-xs font-display tracking-[0.3em] uppercase"
          >
            Initializing System
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
