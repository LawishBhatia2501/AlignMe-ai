import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck, ArrowRight } from "lucide-react";
import { useApp } from "../hooks/useApp";
import { api } from "../utils/data";
export default function Account() {
  const { user, setUser } = useApp();
  const [signup, create] = useState(false),
    [deleting, remove] = useState(false),
    [busy, setBusy] = useState(false);
  const [error, report] = useState("");
  const navigate = useNavigate();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const path = user
      ? deleting
        ? "account"
        : "logout"
      : signup
        ? "register"
        : "login";
    setBusy(true);
    report("");
    try {
      const body =
        path === "logout"
          ? undefined
          : {
              username: user || form.get("username"),
              password: form.get("password"),
            };
      const result = await api(path, deleting ? "DELETE" : "POST", body, user);
      setUser(result.username);
      navigate(result.username ? "/dashboard" : "/");
    } catch (err) {
      report(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel auth">
      <span className="symbol">
        <ShieldCheck size={25} />
      </span>
      <h1>
        {user
          ? deleting
            ? "Delete account?"
            : user
          : signup
            ? "Create an account"
            : "Sign in"}
      </h1>
      <p>
        {deleting
          ? "Permanently remove this account and all its synced summaries. Enter your password to confirm."
          : user
            ? "Session summaries sync across your devices. Sign out to access guest sessions saved on this browser."
            : "Sync session summaries across devices. Guest history stays separate on this browser. No camera images are uploaded."}
      </p>
      <form onSubmit={submit}>
        {!user && (
          <label>
            Username
            <input
              name="username"
              required
              autoComplete="username"
              minLength={3}
              maxLength={32}
              pattern="[a-zA-Z0-9_]{3,32}"
              title="3–32 letters, numbers or underscores"
              placeholder="Your username"
            />
          </label>
        )}
        {(!user || deleting) && (
          <label>
            Password
            <input
              name="password"
              required
              minLength={10}
              maxLength={128}
              type="password"
              autoComplete={signup ? "new-password" : "current-password"}
              placeholder="At least 10 characters"
            />
          </label>
        )}
        {signup && (
          <small>
            Keep your password somewhere safe. Email recovery is unavailable.
          </small>
        )}
        {error && <p role="alert">{error}</p>}
        <button className={"cta " + (deleting ? "danger" : "")} disabled={busy}>
          {busy
            ? "Please wait…"
            : user
              ? deleting
                ? "Permanently delete"
                : "Sign out"
              : signup
                ? "Create account"
                : "Sign in"}
          <ArrowRight />
        </button>
      </form>
      <button
        className="textButton"
        onClick={() => {
          report("");
          if (user) remove(!deleting);
          else create(!signup);
        }}
      >
        {user
          ? deleting
            ? "Cancel"
            : "Delete account"
          : signup
            ? "Already registered? Sign in"
            : "Create a free account"}
      </button>
      <Link className="privacy" to={user ? "/dashboard" : "/monitor"}>
        {user ? "View progress" : "Continue as guest"}
      </Link>
    </section>
  );
}
