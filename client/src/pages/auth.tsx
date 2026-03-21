import { useState } from "react";
import { useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { Eye, EyeOff, Loader2, Zap, CheckCircle2, AlertCircle } from "lucide-react";

type Mode = "login" | "signup";

function GoogleIcon() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}

interface FieldError { message: string }

export default function AuthPage() {
  const [mode, setMode] = useState<Mode>("login");
  const [, navigate] = useLocation();
  const { login, register } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const switchMode = (newMode: Mode) => {
    setMode(newMode);
    setError(null);
    setSuccess(false);
    setPassword("");
    setConfirmPassword("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      if (mode === "login") {
        await login(email, password);
        navigate("/chat");
      } else {
        await register(fullName, email, password, confirmPassword);
        setSuccess(true);
        setTimeout(() => navigate("/chat"), 1500);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogle = () => {
    window.location.href = "/api/auth/google";
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background ambient glows */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-secondary/8 rounded-full blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-accent/5 rounded-full blur-3xl" />
      </div>

      {/* Grid pattern */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03]"
        style={{
          backgroundImage: `linear-gradient(hsl(var(--primary)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--primary)) 1px, transparent 1px)`,
          backgroundSize: "60px 60px",
        }}
      />

      <div className="w-full max-w-md relative z-10">
        {/* Logo */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-center gap-3 mb-8"
        >
          <div className="w-10 h-10 rounded-xl bg-primary/20 border border-primary/30 flex items-center justify-center shadow-[0_0_20px_hsla(var(--primary)/0.3)]">
            <Zap className="w-5 h-5 text-primary fill-primary" />
          </div>
          <span className="font-display text-2xl font-bold tracking-wider text-foreground">
            WEMPSY<span className="text-primary">AI</span>
          </span>
        </motion.div>

        {/* Card */}
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.1, duration: 0.4 }}
          className="relative bg-card/60 backdrop-blur-xl border border-white/8 rounded-2xl overflow-hidden shadow-2xl"
          style={{ boxShadow: "0 0 0 1px rgba(255,255,255,0.05), 0 25px 50px rgba(0,0,0,0.6)" }}
        >
          {/* Top accent line */}
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent" />

          <div className="p-8">
            {/* Tab switcher */}
            <div className="flex bg-muted/50 rounded-xl p-1 mb-8 border border-white/5">
              {(["login", "signup"] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => switchMode(m)}
                  data-testid={`tab-${m}`}
                  className={`flex-1 py-2.5 rounded-lg text-sm font-display font-semibold tracking-widest uppercase transition-all duration-300 ${
                    mode === m
                      ? "bg-primary text-primary-foreground shadow-[0_0_15px_hsla(var(--primary)/0.4)]"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m === "login" ? "Log In" : "Sign Up"}
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait">
              {success ? (
                <motion.div
                  key="success"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex flex-col items-center justify-center py-8 gap-4"
                >
                  <div className="w-16 h-16 rounded-full bg-green-500/20 border border-green-500/30 flex items-center justify-center shadow-[0_0_30px_rgba(34,197,94,0.3)]">
                    <CheckCircle2 className="w-8 h-8 text-green-400" />
                  </div>
                  <h3 className="font-display text-xl font-bold text-foreground">Account Created!</h3>
                  <p className="text-muted-foreground text-sm text-center">Welcome to WempsyAI. Launching your workspace...</p>
                </motion.div>
              ) : (
                <motion.form
                  key={mode}
                  initial={{ opacity: 0, x: mode === "login" ? -20 : 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: mode === "login" ? 20 : -20 }}
                  transition={{ duration: 0.25 }}
                  onSubmit={handleSubmit}
                  className="space-y-5"
                >
                  {/* Heading */}
                  <div className="mb-6">
                    <h2 className="text-2xl font-display font-bold text-foreground mb-1">
                      {mode === "login" ? "Welcome back" : "Create account"}
                    </h2>
                    <p className="text-muted-foreground text-sm">
                      {mode === "login"
                        ? "Sign in to continue to your workspace"
                        : "Join WempsyAI and start creating"}
                    </p>
                  </div>

                  {/* Error banner */}
                  <AnimatePresence>
                    {error && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="flex items-start gap-3 p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm"
                      >
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>{error}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Full Name (signup only) */}
                  <AnimatePresence>
                    {mode === "signup" && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                      >
                        <label className="block text-xs font-display tracking-widest uppercase text-muted-foreground mb-1.5">Full Name</label>
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Alex Chen"
                          required
                          data-testid="input-fullname"
                          className="auth-input"
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Email */}
                  <div>
                    <label className="block text-xs font-display tracking-widest uppercase text-muted-foreground mb-1.5">Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      data-testid="input-email"
                      className="auth-input"
                    />
                  </div>

                  {/* Password */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-display tracking-widest uppercase text-muted-foreground">Password</label>
                      {mode === "login" && (
                        <button
                          type="button"
                          data-testid="link-forgot-password"
                          className="text-xs text-primary hover:text-primary/80 transition-colors"
                          onClick={() => setError("Password reset coming soon. Please contact support.")}
                        >
                          Forgot Password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        minLength={mode === "signup" ? 8 : 1}
                        data-testid="input-password"
                        className="auth-input pr-12"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {mode === "signup" && (
                      <p className="text-xs text-muted-foreground mt-1.5">Minimum 8 characters</p>
                    )}
                  </div>

                  {/* Confirm Password (signup only) */}
                  <AnimatePresence>
                    {mode === "signup" && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                      >
                        <label className="block text-xs font-display tracking-widest uppercase text-muted-foreground mb-1.5">Confirm Password</label>
                        <div className="relative">
                          <input
                            type={showConfirm ? "text" : "password"}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="••••••••"
                            required
                            data-testid="input-confirm-password"
                            className="auth-input pr-12"
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirm(!showConfirm)}
                            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                          >
                            {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Submit button */}
                  <button
                    type="submit"
                    disabled={isLoading}
                    data-testid="button-submit"
                    className="w-full py-3.5 rounded-xl font-display font-bold tracking-widest uppercase text-primary-foreground bg-primary hover:bg-primary/90 shadow-[0_0_20px_hsla(var(--primary)/0.4)] hover:shadow-[0_0_30px_hsla(var(--primary)/0.6)] transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed mt-2"
                  >
                    {isLoading ? (
                      <><Loader2 className="w-4 h-4 animate-spin" /> {mode === "login" ? "Signing in..." : "Creating account..."}</>
                    ) : (
                      mode === "login" ? "Log In" : "Create Account"
                    )}
                  </button>

                  {/* Divider */}
                  <div className="flex items-center gap-3 py-1">
                    <div className="flex-1 h-px bg-white/8" />
                    <span className="text-xs text-muted-foreground font-display tracking-widest">OR</span>
                    <div className="flex-1 h-px bg-white/8" />
                  </div>

                  {/* OAuth buttons */}
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={handleGoogle}
                      data-testid="button-google"
                      className="w-full py-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 hover:border-white/20 text-foreground font-medium text-sm transition-all flex items-center justify-center gap-3"
                    >
                      <GoogleIcon />
                      {mode === "login" ? "Continue with Google" : "Sign up with Google"}
                    </button>

                    <button
                      type="button"
                      disabled
                      title="Apple sign-in coming soon"
                      data-testid="button-apple"
                      className="w-full py-3 rounded-xl border border-white/5 bg-white/3 text-muted-foreground font-medium text-sm flex items-center justify-center gap-3 cursor-not-allowed opacity-50"
                    >
                      <AppleIcon />
                      {mode === "login" ? "Continue with Apple" : "Sign up with Apple"}
                      <span className="text-xs opacity-60 ml-1">(Soon)</span>
                    </button>
                  </div>

                  {/* Switch mode link */}
                  <p className="text-center text-sm text-muted-foreground pt-2">
                    {mode === "login" ? (
                      <>Don't have an account?{" "}
                        <button type="button" onClick={() => switchMode("signup")} data-testid="link-signup" className="text-primary hover:text-primary/80 font-medium transition-colors">
                          Sign up
                        </button>
                      </>
                    ) : (
                      <>Already have an account?{" "}
                        <button type="button" onClick={() => switchMode("login")} data-testid="link-login" className="text-primary hover:text-primary/80 font-medium transition-colors">
                          Log in
                        </button>
                      </>
                    )}
                  </p>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        {/* Footer */}
        <p className="text-center text-xs text-muted-foreground/50 mt-6">
          By continuing, you agree to WempsyAI's Terms of Service and Privacy Policy.
        </p>
      </div>
    </div>
  );
}
