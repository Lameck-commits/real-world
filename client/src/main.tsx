import { useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import StartupScreen from "./components/StartupScreen";
import "./registerServiceWorker";

function Root() {
  const [loading, setLoading] = useState(true);

  return (
    <>
      {loading && <StartupScreen onComplete={() => setLoading(false)} />}
      <App />
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Root />);
