"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Dumbbell, House, Moon, Sun, UserRound, Utensils } from "lucide-react";

const links = [
  ["/","Home",House], ["/workout","Train",Dumbbell], ["/nutrition","Nutrition",Utensils],
  ["/progress","Progress",BarChart3], ["/settings","Profile",UserRound],
] as const;

export function Navigation({signedIn}:{signedIn:boolean}) {
  const path = usePathname();
  const active = ["/session","/builder","/library","/coach"].includes(path)?"/workout":
    ["/onboarding","/login","/register"].includes(path)?"/settings":path;
  return <nav className="main-nav" aria-label="Main">{links.map(([href,name,Icon])=>
    <Link key={href} href={!signedIn && href==="/workout"?"/session":href} aria-current={active===href?"page":undefined}>
      <Icon size={19} aria-hidden/>{name}
    </Link>)}</nav>;
}

export function ThemeToggle(){
  function toggle(){
    const light=document.documentElement.classList.toggle("light");
    try { localStorage.setItem("pf-theme", light?"light":"dark"); } catch { /* Current tab only. */ }
  }
  return <button type="button" className="theme-switch" onClick={toggle}>
    <span className="day"><Sun size={20} aria-hidden/><span className="sr-only">Switch to light mode</span></span>
    <span className="night"><Moon size={20} aria-hidden/><span className="sr-only">Switch to dark mode</span></span>
  </button>;
}
