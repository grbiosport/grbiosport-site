import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import Logo from "@/components/gr/Logo";

const CSS = `
.gr-policy{min-height:100vh;color:#12211a;font-family:"Archivo",system-ui,-apple-system,"Segoe UI",sans-serif;
 background:radial-gradient(900px 560px at 8% 0%,rgba(163,230,53,.28),transparent 60%),
 radial-gradient(820px 520px at 96% 22%,rgba(125,211,252,.20),transparent 60%),
 linear-gradient(180deg,#f2f7f0,#e7f0e3 55%,#eef4ec);padding:1rem 1rem 3.5rem;box-sizing:border-box}
.gr-policy *{box-sizing:border-box}
.gr-policy .topbar{max-width:1160px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:1rem;
 padding:.5rem .6rem .5rem 1rem;border-radius:999px;background:linear-gradient(150deg,rgba(255,255,255,.68),rgba(255,255,255,.38) 46%,rgba(226,244,220,.46));
 -webkit-backdrop-filter:blur(20px) saturate(175%);backdrop-filter:blur(20px) saturate(175%);
 border:1px solid rgba(255,255,255,.75);box-shadow:0 24px 60px rgba(24,44,34,.22),inset 0 1px 0 rgba(255,255,255,.9)}
.gr-policy .brand{display:flex;align-items:center;gap:.7rem;text-decoration:none;color:inherit;min-width:0}
.gr-policy .wordmark{font-style:italic;font-weight:900;letter-spacing:-.015em;text-transform:uppercase;color:#101d15;white-space:nowrap;font-size:clamp(1.15rem,2.6vw,1.65rem);line-height:1}
.gr-policy .wordmark .bio{color:#4c9a2a}
.gr-policy .brand small{display:block;margin-top:.28rem;font-family:"Archivo Narrow",sans-serif;font-weight:500;letter-spacing:.3em;text-transform:uppercase;font-size:.55rem;color:#3f5245}
.gr-policy nav{display:flex;gap:.15rem;align-items:center}
.gr-policy nav a{text-decoration:none;font-size:.82rem;font-weight:600;color:#3f5245;padding:.6rem .85rem;border-radius:999px}
.gr-policy nav a.cta{color:#1d5c10;background:linear-gradient(160deg,rgba(190,242,100,.85),rgba(163,230,53,.55));border:1px solid rgba(255,255,255,.8)}
.gr-policy .card{max-width:820px;margin:2.2rem auto 0;border-radius:28px;padding:clamp(1.6rem,5vw,3rem);
 background:linear-gradient(150deg,rgba(255,255,255,.68),rgba(255,255,255,.38) 46%,rgba(226,244,220,.46));
 -webkit-backdrop-filter:blur(20px) saturate(175%);backdrop-filter:blur(20px) saturate(175%);
 border:1px solid rgba(255,255,255,.75);box-shadow:0 24px 60px rgba(24,44,34,.22),inset 0 1px 0 rgba(255,255,255,.9)}
.gr-policy .back{display:inline-flex;align-items:center;gap:.45rem;color:#3f5245;text-decoration:none;font-size:.85rem;font-weight:600;margin-bottom:1.6rem}
.gr-policy .kicker{display:flex;align-items:center;gap:.5rem;color:#2f7a1e;font-family:"Archivo Narrow",sans-serif;font-weight:700;letter-spacing:.34em;text-transform:uppercase;font-size:.68rem}
.gr-policy h1{font-family:"Cormorant Garamond",Georgia,serif;font-weight:500;font-size:clamp(2.4rem,6vw,4rem);line-height:1.02;margin:.7rem 0 .6rem}
.gr-policy h1 em{font-style:italic;color:#3d8b24}
.gr-policy .sub{color:#5f7263;font-size:.9rem;margin:0 0 2.2rem}
.gr-policy section{margin-top:1.9rem}
.gr-policy h2{font-size:1.05rem;font-weight:800;margin:0 0 .45rem}
.gr-policy p{color:#3f5245;line-height:1.7;margin:0}
.gr-policy .foot{max-width:820px;margin:1.6rem auto 0;text-align:center;color:#5f7263;font-size:.85rem}
.gr-policy a.mail{color:#2f7a1e;font-weight:700}
@media(max-width:760px){.gr-policy nav a:not(.cta){display:none}.gr-policy .brand small{display:none}}
`;

export default function PoliticaLayout({ title, titleEm, subtitle, sections, footer }) {
  useEffect(() => {
    const fonts = document.createElement("link");
    fonts.rel = "stylesheet";
    fonts.href = "https://fonts.googleapis.com/css2?family=Archivo:ital,wght@0,400;0,500;0,600;0,800;1,900&family=Archivo+Narrow:wght@500;600;700&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600&display=swap";
    document.head.appendChild(fonts);
    return () => fonts.remove();
  }, []);
  return (
    <div className="gr-policy">
      <style>{CSS}</style>
      <header className="topbar">
        <Link className="brand" to="/">
          <Logo size={44} />
          <span><span className="wordmark">GR&nbsp;<span className="bio">BIO</span>SPORT</span><small>Biossegurança esportiva</small></span>
        </Link>
        <nav>
          <Link to="/#contato">Contato</Link>
          <Link className="cta" to="/#diagnostico">Diagnóstico</Link>
        </nav>
      </header>
      <main className="card">
        <Link className="back" to="/"><ArrowLeft size={16} />Voltar ao site</Link>
        <div className="kicker"><ShieldCheck size={16} />Documento oficial</div>
        <h1>{title} {titleEm && <em>{titleEm}</em>}</h1>
        {subtitle && <p className="sub">{subtitle}</p>}
        {sections.map((s) => (
          <section key={s.title}><h2>{s.title}</h2><p>{s.text}</p></section>
        ))}
        {footer}
      </main>
      <p className="foot">© 2026 GR BioSport. Todos os direitos reservados. · Rio de Janeiro, Brasil · Atendimento sob agendamento</p>
    </div>
  );
}
