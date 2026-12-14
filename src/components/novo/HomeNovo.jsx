import React, { useEffect, useRef } from "react";
import protoHtml from "./proto.html?raw";
import protoCss from "./proto.css?raw";
import protoJs from "./proto.js.txt?raw";
import assets from "./assets.json";
import { db } from "@/api/dbClient";
import { CONTATOS, whatsappLink } from "@/components/gr/contatos";

function fillImages(text) {
  return text.replace(/__GRIMG_([a-f0-9]+)__/g, (_, h) => assets[h] || "");
}

export default function HomeNovo() {
  const ref = useRef(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.innerHTML = fillImages(protoHtml);

    const style = document.createElement("style");
    style.dataset.grNovo = "1";
    style.textContent = fillImages(protoCss);
    document.head.appendChild(style);

    const fonts = document.createElement("link");
    fonts.rel = "stylesheet";
    fonts.href =
      "https://fonts.googleapis.com/css2?family=Archivo:ital,wght@0,400;0,500;0,600;0,800;1,900&family=Archivo+Narrow:wght@500;600;700&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600&family=JetBrains+Mono:wght@500;700&display=swap";
    document.head.appendChild(fonts);

    const script = document.createElement("script");
    script.textContent = fillImages(protoJs);
    document.body.appendChild(script);

    const form = root.querySelector("#leadForm");
    const onSubmit = async (e) => {
      e.preventDefault();
      const academia = root.querySelector("#leadAcademia")?.value.trim() || "";
      const email = root.querySelector("#leadEmail")?.value.trim() || "";
      const whatsapp = root.querySelector("#leadWhats")?.value.trim() || "";
      const mensagem = academia
        ? `Olá! Sou de ${academia} e quero solicitar um diagnóstico do meu tatame com a GR Biosport.`
        : "Olá! Quero solicitar um diagnóstico do meu tatame com a GR Biosport.";
      try {
        await db.entities.Lead.create({
          nome: academia || null,
          academia: academia || null,
          email,
          whatsapp: whatsapp || null,
          telefone: whatsapp || null,
          origem: "site-diagnostico",
          mensagem,
        });
      } catch {
        // Lead capture must never block the WhatsApp conversation.
      }
      try {
        await fetch("/api/aviso-lead", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ academia, email, whatsapp }),
        });
      } catch {
        // Notification must never block the WhatsApp conversation.
      }
      const ok = root.querySelector("#leadOk");
      if (ok) ok.style.display = "block";
      if (whatsapp) {
        window.open(whatsappLink(CONTATOS[0], mensagem), "_blank", "noopener,noreferrer");
      }
    };
    form?.addEventListener("submit", onSubmit);

    return () => {
      form?.removeEventListener("submit", onSubmit);
      style.remove();
      fonts.remove();
      script.remove();
    };
  }, []);

  return <div ref={ref} />;
}
