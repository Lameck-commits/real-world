function registerServiceWorker() {
    if (typeof window === "undefined") {
        return;
    }

    if (import.meta.env.DEV || !("serviceWorker" in navigator)) {
        return;
    }

    window.addEventListener("load", () => {
        navigator.serviceWorker
            .register("/sw.js")
            .then((registration) => {
                console.log("Service worker registered:", registration.scope);
            })
            .catch((error) => {
                console.warn("Service worker registration failed:", error);
            });
    });
}

registerServiceWorker();
