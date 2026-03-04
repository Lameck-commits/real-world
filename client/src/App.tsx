import { Switch, Route, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider } from "@/components/layout/SidebarLayout";
import NotFound from "@/pages/not-found";

// Import generated pages
import ChatPage from "./pages/chat";
import FilmPage from "./pages/film";
import MusicPage from "./pages/music";

function Router() {
  return (
    <Switch>
      {/* Root redirects to chat (General Mode) */}
      <Route path="/" component={() => <Redirect to="/chat" />} />
      
      {/* Platform Modes */}
      <Route path="/chat" component={ChatPage} />
      <Route path="/film" component={FilmPage} />
      <Route path="/music" component={MusicPage} />
      
      {/* Fallback to 404 */}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <SidebarProvider>
          <Toaster />
          <Router />
        </SidebarProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
