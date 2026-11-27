import { useCallback, useEffect, useRef, useState } from "react";
import { Grid2X2, LogOut, Menu } from "lucide-react";
import { api, ApiError } from "./api";
import { AuditorPage } from "./pages/AuditorPage";
import { FloorMapPage } from "./pages/FloorMapPage";
import { LoginPage } from "./pages/LoginPage";
import { ShuttlePage } from "./pages/ShuttlePage";
import { UsersPage } from "./pages/UsersPage";
import type { AuthUser } from "./types";

type AppTab = "map" | "shuttle" | "auditor" | "users";

const TOKEN_STORAGE_KEY = "baygrid_wms_token";

const TAB_TITLES: Record<AppTab, string> = {
  map: "Floor Map | BayGrid WMS",
  shuttle: "Shuttle Status | BayGrid WMS",
  auditor: "Auditor Dashboard | BayGrid WMS",
  users: "User Administration | BayGrid WMS",
};

export function App() {
  const [token, setToken] = useState<string | null>(() =>
    window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(() =>
    Boolean(window.sessionStorage.getItem(TOKEN_STORAGE_KEY))
  );
  const [activeTab, setActiveTab] = useState<AppTab>("map");
  const [isWideNav, setIsWideNav] = useState(true);

  const headerRef = useRef<HTMLElement>(null);
  const headerInnerRef = useRef<HTMLDivElement>(null);
  const menuListRef = useRef<HTMLUListElement>(null);

  const clearSession = useCallback(() => {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setActiveTab("map");
  }, []);

  useEffect(() => {
    if (!token) {
      setAuthChecking(false);
      return;
    }

    let cancelled = false;
    api
      .me(token)
      .then((me) => {
        if (!cancelled) {
          setUser(me);
        }
      })
      .catch((err) => {
        if (!cancelled && err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          clearSession();
        }
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, clearSession]);

  // Update document title per page
  useEffect(() => {
    if (!user) {
      document.title = "Sign in | BayGrid WMS";
    } else {
      document.title = TAB_TITLES[activeTab];
    }
  }, [user, activeTab]);

  // Enforce allowed tab if role changes or user loads
  useEffect(() => {
    if (!user) return;
    if (activeTab === "auditor" && user.role === "technician") {
      setActiveTab("map");
    }
    if (activeTab === "users" && user.role !== "admin") {
      setActiveTab("map");
    }
  }, [user, activeTab]);

  // Responsive single-tree navigation measurement (navbar pattern)
  useEffect(() => {
    const header = headerRef.current;
    const inner = headerInnerRef.current;
    const menu = menuListRef.current;
    if (!header || !inner || !menu || !user) return;

    const measure = () => {
      const wasOpen =
        !isWideNav && menu.matches(":popover-open");
      header.classList.add("is-measuring", "is-wide");
      menu.removeAttribute("popover");

      const fits = inner.scrollWidth <= inner.clientWidth + 1;
      setIsWideNav(fits);

      if (fits) {
        header.classList.add("is-wide");
        menu.removeAttribute("popover");
      } else {
        header.classList.remove("is-wide");
        menu.setAttribute("popover", "auto");
        if (wasOpen && typeof menu.showPopover === "function") {
          try {
            menu.showPopover();
          } catch {
            // ignore if already open or unsupported
          }
        }
      }

      requestAnimationFrame(() => {
        header.classList.remove("is-measuring");
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(header);
    ro.observe(menu);
    return () => ro.disconnect();
  }, [user, isWideNav]);

  function handleLoginSuccess(newToken: string, authedUser: AuthUser) {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(authedUser);
    setActiveTab("map");
  }

  async function handleSignOut() {
    if (token) {
      try {
        await api.logout(token);
      } catch {
        // Proceed with local sign-out even if server token already expired
      }
    }
    clearSession();
  }

  function navigateTo(tab: AppTab) {
    setActiveTab(tab);
    const menu = menuListRef.current;
    if (menu && !isWideNav && typeof menu.hidePopover === "function") {
      try {
        menu.hidePopover();
      } catch {
        // ignore if already closed
      }
    }
  }

  if (authChecking) {
    return (
      <main className="login-shell">
        <div className="panel loading-panel">Verifying session…</div>
      </main>
    );
  }

  if (!token || !user) {
    return (
      <LoginPage
        onLoginSuccess={handleLoginSuccess}
        loginFn={(u, p) => api.login(u, p)}
      />
    );
  }

  const navItems: { id: AppTab; label: string; visible: boolean }[] = [
    { id: "map", label: "Floor Map", visible: true },
    { id: "shuttle", label: "Shuttle Status", visible: true },
    {
      id: "auditor",
      label: "Auditor Dashboard",
      visible: user.role === "auditor" || user.role === "admin",
    },
    {
      id: "users",
      label: "Users",
      visible: user.role === "admin",
    },
  ];

  return (
    <div className="app-shell">
      <a href="#page-heading" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header ref={headerRef} className={`site-header ${isWideNav ? "is-wide" : ""}`}>
        <div ref={headerInnerRef} className="header-inner">
          <button
            type="button"
            className="site-logo"
            onClick={() => navigateTo("map")}
          >
            <span className="brand-mark brand-mark-sm" aria-hidden="true">
              <Grid2X2 size={16} />
            </span>
            <span>BayGrid WMS</span>
          </button>

          <nav className="site-nav" aria-label="Primary">
            <button
              className="menu-button btn btn-secondary btn-sm"
              type="button"
              popoverTarget="primary-site-menu"
              popoverTargetAction="toggle"
              aria-controls="primary-site-menu"
            >
              <Menu size={16} aria-hidden="true" />
              <span>Menu</span>
            </button>

            <ul
              ref={menuListRef}
              id="primary-site-menu"
              className="site-menu"
            >
              {navItems
                .filter((item) => item.visible)
                .map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="nav-link-btn"
                      aria-current={activeTab === item.id ? "page" : undefined}
                      onClick={() => navigateTo(item.id)}
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
            </ul>
          </nav>

          <div className="user-bar">
            <div className="user-chip" aria-label={`Signed in as ${user.username}, role ${user.role}`}>
              <span className="user-name mono">{user.username}</span>
              <span className="role-pill">{user.role}</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleSignOut}
            >
              <LogOut size={14} aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
        {activeTab === "map" && (
          <FloorMapPage
            token={token}
            role={user.role}
            onUnauthorized={clearSession}
          />
        )}
        {activeTab === "shuttle" && (
          <ShuttlePage token={token} onUnauthorized={clearSession} />
        )}
        {activeTab === "auditor" &&
          (user.role === "auditor" || user.role === "admin") && (
            <AuditorPage token={token} onUnauthorized={clearSession} />
          )}
        {activeTab === "users" && user.role === "admin" && (
          <UsersPage
            token={token}
            currentUsername={user.username}
            onUnauthorized={clearSession}
          />
        )}
      </main>
    </div>
  );
}

export default App;
