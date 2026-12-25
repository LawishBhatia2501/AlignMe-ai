import { lazy, Suspense, useState, useEffect } from "react";
import {
  Link,
  NavLink,
  BrowserRouter,
  Routes,
  Route,
  useLocation,
} from "react-router-dom";
import { ThemeProvider, useTheme } from "next-themes";
import { Moon, Sun, Settings, UserRound } from "lucide-react";
import { Toaster, toast } from "sonner";
import { api, preferences } from "./utils/data";
import { AppContext } from "./hooks/useApp";
import Features from "./pages/Features";
import SettingsPanel from "./components/SettingsPanel";
import "./workspace.css";
const Monitor = lazy(() => import("./components/PostureDetector"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Hardware = lazy(() => import("./pages/Hardware"));
const Account = lazy(() => import("./pages/Account"));
function Site() {
  const { pathname } = useLocation();
  const [settings, save] = useState(preferences);
  const [show, setShow] = useState(false);
  const [user, setUser] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const { resolvedTheme, setTheme } = useTheme();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    api("account")
      .then((data) => setUser(data.username))
      .catch(() => toast("Account sync is unavailable. Using guest mode."))
      .finally(() => setLoading(false));
  }, []);
  const setSettings = (value: typeof settings) => {
    save(value);
    try {
      localStorage.setItem("alignme_settings", JSON.stringify(value));
    } catch {
      toast("Settings will reset when you reload this page.");
    }
  };
  const openSettings = () => setShow(true);
  return (
    <AppContext.Provider
      value={{ settings, setSettings, user, setUser, openSettings }}
    >
      <div className="align">
        <header className="top">
          <div className="wrap">
            <Link to="/" className="brand">
              <img width="38" height="38" src="/mark.svg" alt="" />
              AlignMe
            </Link>
            <nav>
              {[
                ["/", "Overview"],
                ["/monitor", "Monitor"],
                ["/dashboard", "Progress"],
                ["/hardware", "Simulation"],
              ].map(([path, label]) => (
                <NavLink key={path} to={path} end>
                  {label}
                </NavLink>
              ))}
            </nav>
            <div className="actions">
              <button
                className="icon"
                onClick={openSettings}
                aria-label="Settings"
              >
                <Settings />
              </button>
              <button
                className="icon"
                onClick={() =>
                  setTheme(resolvedTheme === "dark" ? "light" : "dark")
                }
                aria-label="Toggle theme"
              >
                {resolvedTheme === "dark" ? <Sun /> : <Moon />}
              </button>
              <Link className="account" to="/account">
                <UserRound size={17} />
                <span>{user || "Sign in"}</span>
              </Link>
            </div>
          </div>
        </header>
        <main className="wrap">
          <Suspense fallback={<p className="empty">Loading…</p>}>
            {loading &&
            ["/dashboard", "/account", "/monitor"].includes(pathname) ? (
              <p className="empty">Checking your session…</p>
            ) : (
              <Routes>
                <Route path="/" element={<Features />} />
                <Route path="/monitor" element={<Monitor />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/hardware" element={<Hardware />} />
                <Route path="/account" element={<Account />} />
                <Route
                  path="*"
                  element={
                    <div className="empty">
                      Page unavailable. <Link to="/">Back to AlignMe</Link>
                    </div>
                  }
                />
              </Routes>
            )}
          </Suspense>
        </main>
        <footer className="wrap">
          <span>AlignMe · Posture reminders for desk work</span>
          <span>For personal feedback. No medical diagnosis.</span>
        </footer>
      </div>
      <SettingsPanel open={show} close={() => setShow(false)} />
      <Toaster richColors position="bottom-center" />
    </AppContext.Provider>
  );
}
export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <BrowserRouter>
        <Site />
      </BrowserRouter>
    </ThemeProvider>
  );
}
