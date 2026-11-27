import { useId, useState, type FormEvent } from "react";
import { Eye, EyeOff, Grid2X2 } from "lucide-react";
import { ApiError } from "../api";
import type { AuthUser } from "../types";

interface LoginPageProps {
  onLoginSuccess: (token: string, user: AuthUser) => void;
  loginFn: (
    username: string,
    password: string
  ) => Promise<{ token: string; user: AuthUser }>;
}

export function LoginPage({ onLoginSuccess, loginFn }: LoginPageProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const usernameId = useId();
  const passwordId = useId();
  const errorId = useId();

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError("Enter both your username and password.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await loginFn(trimmedUser, password);
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Unable to reach the warehouse API. Check that the server is running.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-shell">
      <div className="login-card">
        <div className="login-brand">
          <span className="brand-mark" aria-hidden="true">
            <Grid2X2 size={20} />
          </span>
          <div>
            <h1 className="login-title">BayGrid WMS</h1>
            <p className="login-subtitle">5×5 Warehouse Floor &amp; Shuttle Control</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="stack-md" noValidate>
          {error && (
            <div id={errorId} className="alert alert-error" role="alert">
              {error}
            </div>
          )}

          <div className="field">
            <label htmlFor={usernameId}>Username</label>
            <input
              id={usernameId}
              name="username"
              type="text"
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              required
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (error) setError(null);
              }}
              aria-invalid={error ? "true" : undefined}
              aria-describedby={error ? errorId : undefined}
            />
          </div>

          <div className="field">
            <div className="field-label-row">
              <label htmlFor={passwordId}>Password</label>
              <button
                type="button"
                className="text-toggle-btn"
                aria-pressed={showPassword}
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? (
                  <>
                    <EyeOff size={15} aria-hidden="true" />
                    <span>Hide</span>
                  </>
                ) : (
                  <>
                    <Eye size={15} aria-hidden="true" />
                    <span>Show</span>
                  </>
                )}
              </button>
            </div>
            <input
              id={passwordId}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              enterKeyHint="done"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              aria-invalid={error ? "true" : undefined}
              aria-describedby={error ? errorId : undefined}
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={submitting}
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </main>
  );
}
