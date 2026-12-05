import React, { useState } from "react";
import { PublicWebsite } from "./components/PublicWebsite";
import type { AuthUser } from "./types";
import "./index.css";

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  const handleLoginSuccess = (user: AuthUser) => {
    setCurrentUser(user);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-50 flex items-center justify-between border-b bg-white px-6 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="text-lg font-bold tracking-tight text-sky-700">
            SMILE &apos;n SHINE — Clinic Website
          </span>
        </div>

        <nav className="flex items-center gap-2">
          <span className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white">
            Public Website
          </span>
        </nav>
      </header>

      <main>
        <PublicWebsite
          currentUser={currentUser}
          onLoginSuccess={handleLoginSuccess}
          onOpenPortal={() => {}}
        />
      </main>
    </div>
  );
}