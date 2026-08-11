import Link from "next/link";
import { useRouter } from "next/router";

export default function Navbar() {
  const router = useRouter();
  return (
    <header className="navbar">
      <Link href="/" className="brand">StreamVault</Link>
      <nav>
        <Link href="/" className={router.pathname === "/" ? "active" : ""}>Home</Link>
        <Link href="/history" className={router.pathname === "/history" ? "active" : ""}>History</Link>
      </nav>
    </header>
  );
}
