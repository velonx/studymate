import { useEffect, useRef } from "react";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(o: { client_id: string; callback: (r: { credential: string }) => void }): void;
          renderButton(el: HTMLElement, o: Record<string, unknown>): void;
        };
      };
    };
  }
}

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

/** Renders Google Identity Services' button. Hidden entirely until a client ID is configured. */
export function GoogleButton({ onCredential }: { onCredential: (credential: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;

  useEffect(() => {
    if (!CLIENT_ID || !ref.current) return;
    const render = () => {
      window.google!.accounts.id.initialize({ client_id: CLIENT_ID, callback: (r) => callback.current(r.credential) });
      window.google!.accounts.id.renderButton(ref.current!, { theme: "outline", size: "large", shape: "pill", width: 320 });
    };
    if (window.google) return render();
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = render;
    document.head.appendChild(script);
  }, []);

  if (!CLIENT_ID) return null;
  return (
    <>
      <div className="my-5 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-hairline" /> or <span className="h-px flex-1 bg-hairline" />
      </div>
      <div ref={ref} className="flex justify-center" />
    </>
  );
}
