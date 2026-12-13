import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const IMAGES = [
  {
    src: "/cdn-cgi/image/width=900,quality=78,format=auto/https://grbiosport.com.br/images/galeria-03-real.jpg",
    alt: "Atleta sentado no tatame da academia",
  },
  {
    src: "/cdn-cgi/image/width=900,quality=78,format=auto/https://grbiosport.com.br/images/galeria-01-real.jpg",
    alt: "Crianças treinando jiu-jitsu no tatame higienizado",
  },
  {
    src: "/cdn-cgi/image/width=900,quality=78,format=auto/https://grbiosport.com.br/images/galeria-02-real.jpg",
    alt: "Atleta examinando o braço após o treino",
  },
  {
    src: "/cdn-cgi/image/width=900,quality=78,format=auto/https://grbiosport.com.br/images/galeria-04-real.jpg",
    alt: "Profissional higienizando o tatame",
  },
  {
    src: "/cdn-cgi/image/width=900,quality=78,format=auto/https://grbiosport.com.br/images/galeria-05-real.jpg",
    alt: "Higienização profissional do tatame",
  },
  {
    src: "/cdn-cgi/image/width=900,quality=78,format=auto/https://grbiosport.com.br/images/galeria-06-real.jpg",
    alt: "Dojo com tatame higienizado e crianças treinando",
  },
];

export default function Gallery() {
  const trackRef = useRef(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const animRef = useRef(null);
  const goTo = useCallback((i) => {
    const track = trackRef.current;
    if (!track) return;
    const card = track.children[i];
    if (!card) return;
    const target = card.offsetLeft - track.offsetLeft;
    const start = track.scrollLeft;
    const dist = target - start;
    if (Math.abs(dist) < 2) { setIndex(i); return; }
    if (animRef.current) cancelAnimationFrame(animRef.current);
    track.style.scrollSnapType = "none";
    const t0 = performance.now();
    const dur = 700;
    // easeOutBack: chega com leve elástico, sem quicar demais
    const ease = (x) => {
      const c1 = 1.2, c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    };
    const tick = (now) => {
      const p = Math.min((now - t0) / dur, 1);
      track.scrollLeft = start + dist * ease(p);
      if (p < 1) {
        animRef.current = requestAnimationFrame(tick);
      } else {
        track.scrollLeft = target;
        track.style.scrollSnapType = "";
      }
    };
    animRef.current = requestAnimationFrame(tick);
    setIndex(i);
  }, []);

  const step = useCallback(
    (dir) => {
      const next = (index + dir + IMAGES.length) % IMAGES.length;
      goTo(next);
    },
    [index, goTo]
  );

  // Atualiza o indicador conforme a pessoa arrasta
  const onScroll = () => {
    const track = trackRef.current;
    if (!track || !track.children[0]) return;
    const cardW = track.children[0].offsetWidth + 16;
    const i = Math.round(track.scrollLeft / cardW);
    if (i !== index && i >= 0 && i < IMAGES.length) setIndex(i);
  };

  // Avanço automático suave, pausa ao interagir
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => step(1), 5000);
    return () => clearInterval(t);
  }, [paused, step]);

  return (
    <section id="gallery" className="relative bg-[#1A1A1A] py-24 md:py-32 overflow-hidden border-t border-[#3A3A3C]/30">
      <div className="max-w-7xl mx-auto px-6 md:px-12 text-center mb-10">
        <div className="flex items-center justify-center gap-3 mb-6">
          <span className="font-mono text-[#6FA84A]/70 tracking-[0.15em] text-xs uppercase">
            Galeria // O Perigo é Real
          </span>
          <div className="h-px w-16 bg-gradient-to-r from-transparent via-[#4D7C33] to-transparent" />
        </div>
        <h2 className="text-3xl md:text-5xl font-light tracking-tight leading-none text-white">
          O que a <span className="text-[#6FA84A] font-medium">ciência revela</span>{" "}
          no tatame
        </h2>
        <p className="max-w-xl mx-auto mt-6 text-white/60 text-lg leading-relaxed">
          Imagens que mostram o que o olho nu não vê — e o padrão que a GR
          Biosport está a trazer para o seu dojo.
        </p>
      </div>

      <div
        className="relative max-w-7xl mx-auto"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setTimeout(() => setPaused(false), 4000)}
      >
        <div
          ref={trackRef}
          onScroll={onScroll}
          className="flex gap-4 overflow-x-auto snap-x snap-proximity px-6 md:px-12 pb-2"
          style={{ scrollbarWidth: "none", scrollPaddingLeft: "1.5rem" }}
        >
          {IMAGES.map((img) => (
            <article
              key={img.src}
              className="flex-none w-[78vw] sm:w-[46%] lg:w-[31.5%] snap-start"
            >
              <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-[#0e1721] border border-[#3A3A3C]/60">
                <img
                  src={img.src}
                  alt={img.alt}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="w-full h-full object-cover select-none"
                />
              </div>
            </article>
          ))}
        </div>

        <button
          onClick={() => step(-1)}
          aria-label="Foto anterior"
          className="absolute left-2 md:left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/60 backdrop-blur border border-white/20 text-white hover:border-[#6FA84A] hover:text-[#6FA84A] flex items-center justify-center transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          onClick={() => step(1)}
          aria-label="Próxima foto"
          className="absolute right-2 md:right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/60 backdrop-blur border border-white/20 text-white hover:border-[#6FA84A] hover:text-[#6FA84A] flex items-center justify-center transition-colors"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      <div className="flex items-center justify-center gap-2 mt-6">
        {IMAGES.map((_, i) => (
          <button
            key={i}
            onClick={() => goTo(i)}
            aria-label={`Ir para a foto ${i + 1}`}
            className={`h-2 rounded-full transition-all ${
              i === index ? "w-7 bg-[#6FA84A]" : "w-2 bg-white/25 hover:bg-white/50"
            }`}
          />
        ))}
      </div>
    </section>
  );
}
