"use client";
import { createAuthClient } from "better-auth/client";
import { usernameClient } from "better-auth/client/plugins";
import { useState } from "react";
const client = createAuthClient({ plugins: [usernameClient()] });
export function LoginForm({ first, takesOver, invite }: { first: boolean; takesOver: boolean; invite: boolean }) {
  const [fresh, setFresh] = useState(first), [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <section className="login stack"><h1>{fresh ? "Create your account" : "Sign in"}</h1>
    {first && takesOver && <p className="soft">This is the first account, so it takes over the builds and plan already saved here.</p>}
    <form className="stack" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError("");
      const f = new FormData(e.currentTarget), username = String(f.get("username")).trim(), password = String(f.get("password"));
      // The login library wants an email address for every account. Nobody is asked for one and nothing is ever sent.
      const r = await (fresh ? client.signUp.email({ username, password, name: username, email: `${username.toLowerCase()}@poe-central.local` }, { headers: { "x-invite": encodeURIComponent(String(f.get("invite") ?? "")) } }) : client.signIn.username({ username, password })).catch(() => ({ error: { message: "The app did not answer. Is it still running?" } }));
      if (r.error) { setError(r.error.message ?? "That did not work"); setBusy(false); } else location.href = "/builds";
    }}>
      <label className="field">Username<input name="username" required minLength={3} maxLength={30} pattern="[A-Za-z0-9_.]+" title="Letters, numbers, dots and underscores" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus /></label>
      <label className="field">Password<input name="password" type="password" required minLength={fresh ? 6 : undefined} maxLength={128} autoComplete={fresh ? "new-password" : "current-password"} />{fresh && <span className="hint">At least 6 characters. There is no reset by email, so keep it somewhere.</span>}</label>
      {fresh && invite && <label className="field">Invite code<input name="invite" required maxLength={200} autoComplete="off" autoCapitalize="none" spellCheck={false} /><span className="hint">Ask whoever runs this site.</span></label>}
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="row"><button className="btn main" disabled={busy}>{busy ? "One moment…" : fresh ? "Create account" : "Sign in"}</button>
        {!first && <button type="button" className="btn" onClick={() => { setFresh(!fresh); setError(""); }}>{fresh ? "I have an account" : "Create an account"}</button>}</div></form></section>;
}
