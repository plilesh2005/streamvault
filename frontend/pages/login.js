import { useState } from "react";
import { useRouter } from "next/router";
import { login } from "../lib/api";

export default function Login() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setError("");
    const res = await login(username, password);
    if (res.token) {
      localStorage.setItem("sv_token", res.token);
      router.push("/");
    } else {
      setError(res.error || "Login failed");
    }
  }

  return (
    <div className="login-shell">
      <form className="login-card" onSubmit={submit}>
        <h1>StreamVault</h1>
        <p className="sub">Your personal cinema, in Hindi.</p>
        <div className="field">
          <label>Username</label>
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
        </div>
        <div className="field">
          <label>Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <button className="btn-primary" type="submit">Enter</button>
        {error && <p className="error-text">{error}</p>}
      </form>
    </div>
  );
}
