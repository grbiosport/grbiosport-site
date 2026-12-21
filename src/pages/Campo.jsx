import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import Logo from "@/components/gr/Logo";
import {
  AlertTriangle, ArrowDown, ArrowLeft, Camera, Check, ChevronRight, ClipboardList, Clock, Images,
  Loader2, Lock, MapPin, Pause, Play, Plus, Printer, Share2, Timer, Trash2, Volume2,
} from "lucide-react";

// GR Campo — módulo de campo do operador (MVP).
// Método genérico: nenhuma marca, produto, diluição ou vapor aparece aqui
// nem no relatório do cliente. Superfície padrão: lona/vinil.

const ETAPAS = [
  { key: "aspiracao", titulo: "Aspiração seca", foto: "antes", fotoLabel: "Foto antes (obrigatória)" },
  { key: "pre_limpeza", titulo: "Escovação e pré-limpeza de baixa umidade — frestas, emendas e bordas" },
  { key: "extracao", titulo: "Extração", foto: "durante", fotoLabel: "Foto da extração (obrigatória)" },
  { key: "desinfeccao", titulo: "Desinfecção — inicia o tempo de contato" },
  { key: "excesso", titulo: "Remoção do excesso" },
  { key: "secagem", titulo: "Secagem ventilada" },
  { key: "conferencia", titulo: "Conferência", foto: "depois", fotoLabel: "Foto depois (obrigatória)" },
];
// Ultra enxuto (padrão do serviço real): só fases do serviço inteiro,
// botões grandes sequenciais — aspiração ok, escovação ok, extração ok…
// Mapa de quadrantes e detalhado (7 etapas/zona) são opções escondidas.
// Mesmas chaves de etapas_zona; concluir a fase marca todas as zonas.
// Secagem fecha as zonas (secagem + conferência, etapa_atual 7).
const FASES = [
  { key: "aspiracao", titulo: "Aspiração seca", curto: "Aspiração", dica: "Aspiração geral a seco: paredes/placas e pilastras primeiro, depois o piso. Nada úmido ainda." },
  { key: "pre_limpeza", titulo: "Escovação e pré-limpeza", curto: "Escovação", dica: "Baixa umidade em frestas, emendas e bordas." },
  { key: "extracao", titulo: "Extração", curto: "Extração", dica: "Máquina por quadrantes; foto da extração/água turva abaixo." },
  { key: "desinfeccao", titulo: "Desinfecção", curto: "Desinfecção", dica: "Aplicar e tocar aqui: o cronômetro de contato começa e apita ao zerar." },
  { key: "excesso", titulo: "Remoção do excesso", curto: "Excesso", dica: "Libera quando o cronômetro de contato zerar." },
  { key: "secagem", titulo: "Secagem e conferência", curto: "Secagem", dica: "Ventilar, retoque nas bordas, conferir e fotografar o depois nos mesmos ângulos." },
];
const FOTOS_ESSENCIAIS = [
  { tipo: "ampla_oposta", titulo: "2ª foto ampla — lado oposto", dica: "Do canto oposto, mostrando a ligação entre os pedaços e as pilastras." },
  { tipo: "antes", titulo: "Cantinhos em close", dica: "Cantos, frestas, bordas, base das pilastras e manchas." },
  { tipo: "durante", titulo: "Extração / água turva", dica: "A prova do que saiu do tatame." },
  { tipo: "depois", titulo: "Depois — mesmos ângulos", dica: "Repita as amplas e os cantinhos do antes, do mesmo lugar." },
];
const SUPERFICIES = ["Lona/vinil", "EVA", "Piso vinílico", "Madeira", "Borracha", "Outro"];
const BUCKET = "fotos-servico";

const slugify = (s) =>
  String(s || "academia").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "academia";
const fmtData = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  return isNaN(d) ? "—" : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
};
const fmtDataCurta = (v) => {
  if (!v) return "—";
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m && !String(v).includes("T")) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(v);
  return isNaN(d) ? "—" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
};
const fmtKB = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
// Medidas: aceita vírgula ou ponto; metragem automática é largura ×
// comprimento, mas pode ser ajustada à mão para a área útil (formato L).
const parseNum = (v) => Number(String(v ?? "").replace(",", ".")) || 0;
const fmtNum = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
const metragemAuto = (larg, comp) => (larg > 0 && comp > 0 ? Math.round(larg * comp * 100) / 100 : 0);
const mmss = (seg) => `${String(Math.floor(seg / 60)).padStart(2, "0")}:${String(seg % 60).padStart(2, "0")}`;

// Apito do tempo de contato: ao zerar, 3 bips curtos + vibração do
// celular (se permitido), uma vez só por contagem. O áudio é preparado
// no toque que inicia a desinfecção (gesto do operador), senão o
// navegador bloqueia o som automático.
let audioContatoCtx = null;
const prepararAudioContato = () => {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioContatoCtx) audioContatoCtx = new AC();
    if (audioContatoCtx.state === "suspended") audioContatoCtx.resume();
    return audioContatoCtx;
  } catch { return null; }
};
const apitarContato = () => {
  const ctx = prepararAudioContato();
  if (ctx) {
    [0, 0.35, 0.7].forEach((atraso) => {
      try {
        const osc = ctx.createOscillator();
        const ganho = ctx.createGain();
        const t0 = ctx.currentTime + atraso;
        osc.type = "sine";
        osc.frequency.value = 880;
        ganho.gain.setValueAtTime(0.0001, t0);
        ganho.gain.exponentialRampToValueAtTime(0.5, t0 + 0.02);
        ganho.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
        osc.connect(ganho).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.3);
      } catch {}
    });
  }
  try { navigator.vibrate?.([200, 100, 200, 100, 400]); } catch {}
};
// Dispara o apito uma única vez quando a contagem cruza de >0 para 0
// com a tela aberta. Abrir a tela já zerada não apita (só mostra
// "Liberado"), e o mesmo início nunca apita duas vezes.
function useApitoContato(inicioMs, restante, aoLiberar) {
  const anteriorRef = useRef(null);
  const apitouRef = useRef(null);
  useEffect(() => {
    const anterior = anteriorRef.current;
    anteriorRef.current = restante;
    if (inicioMs && restante === 0 && anterior > 0 && apitouRef.current !== inicioMs) {
      apitouRef.current = inicioMs;
      apitarContato();
      aoLiberar?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicioMs, restante]);
}
function TimerContato({ restante, className = "" }) {
  if (restante === null || restante === undefined) return null;
  const liberado = restante <= 0;
  return (
    <div className={`rounded-2xl px-4 py-3 text-center ${liberado ? "bg-[#E7F4E4] border-2 border-[#2E7D32] animate-pulse" : "bg-amber-50 border border-amber-300"} ${className}`} role="status" aria-live="polite">
      <p className="text-xs font-bold tracking-wide text-[#6B5200] flex items-center justify-center gap-1"><Timer className="w-4 h-4" /> TEMPO DE CONTATO</p>
      <p className="text-4xl font-extrabold tabular-nums">{liberado ? "Liberado ✓" : mmss(restante)}</p>
      <p className="text-sm font-semibold mt-1">{liberado ? "Remoção do excesso liberada ✓" : "Ao zerar, o app apita e vibra."}</p>
      <button type="button" onClick={apitarContato}
        className="mt-2 inline-flex items-center gap-1.5 min-h-[48px] px-4 rounded-full bg-white border border-[#2E7D32]/40 font-bold text-sm text-[#1B4D22] active:scale-95 transition">
        <Volume2 className="w-4 h-4" /> Testar som
      </button>
    </div>
  );
}

// Cronômetro do serviço inteiro: começa na primeira foto (ampla ou de
// etapa, gravada em iniciada_em), para na assinatura (concluida_em) e
// desconta as pausas. Não confundir com o cronômetro de contato da zona.
const duracaoServicoSeg = (o, agoraMs) => {
  if (!o?.iniciada_em) return null;
  const inicio = new Date(o.iniciada_em).getTime();
  const fim = o.concluida_em ? new Date(o.concluida_em).getTime() : agoraMs;
  let pausa = (o.cronometro_pausa_total_seg || 0) * 1000;
  if (o.cronometro_pausado_em && !o.concluida_em) pausa += Math.max(0, agoraMs - new Date(o.cronometro_pausado_em).getTime());
  return Math.max(0, Math.floor((fim - inicio - pausa) / 1000));
};
const fmtDuracao = (seg) => {
  if (seg === null || seg === undefined) return "—";
  const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}min` : m > 0 ? `${m}min ${String(s).padStart(2, "0")}s` : `${s}s`;
};
const relogioServico = (seg) => {
  const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

// Compressão no aparelho: máximo 1600px no lado maior, JPEG ~0.82.
// O original pesado nunca sobe para o Storage.
async function comprimirFoto(file, maxPx = 1600) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return { blob: file, antes: file.size, depois: file.size };
  const escala = Math.min(1, maxPx / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.82));
  if (!blob || blob.size >= file.size) return { blob: file, antes: file.size, depois: file.size };
  return { blob, antes: file.size, depois: blob.size };
}

async function signedUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  return data?.signedUrl || null;
}

// Foto pendente no aparelho (IndexedDB): se o Android recarregar a pagina
// voltando da camera ou o upload cair, a foto nao se perde — ao reabrir a
// zona, o envio retoma sozinho.
function idbFoto(op, chave, valor) {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open("gr-campo", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("fotos-pendentes");
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction("fotos-pendentes", op === "get" ? "readonly" : "readwrite");
        const store = tx.objectStore("fotos-pendentes");
        const r = op === "get" ? store.get(chave) : op === "put" ? store.put(valor, chave) : store.delete(chave);
        r.onsuccess = () => resolve(r.result || null);
        r.onerror = () => resolve(null);
      };
    } catch { resolve(null); }
  });
}

const btnGrande = "w-full min-h-[56px] rounded-2xl font-semibold text-base flex items-center justify-center gap-2 px-4 py-3 transition active:scale-[0.99]";
const btnVerde = `${btnGrande} bg-[#2E7D32] hover:bg-[#35913B] text-white shadow-[0_10px_24px_rgba(46,125,50,.28)] disabled:opacity-40 disabled:shadow-none`;
const btnClaro = `${btnGrande} bg-white/80 hover:bg-white text-[#1B3A1F] border border-[#2E7D32]/25 disabled:opacity-40`;
const card = "bg-white/75 backdrop-blur-xl border border-white shadow-[0_18px_44px_rgba(27,58,31,.10)] rounded-3xl p-4 sm:p-5";

// Campo numerico de celular: texto com teclado numerico (sem setinhas de
// spinner), aceita virgula e Enter avanca para o proximo campo sem fechar
// o teclado.
const limparNumero = (v, decimal = true) => {
  let s = String(v ?? "").replace(/[^\d.,]/g, "");
  if (!decimal) return s.replace(/[.,]/g, "");
  const i = s.search(/[.,]/);
  if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/[.,]/g, "");
  return s;
};
const avancarComEnter = (e) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const els = [...document.querySelectorAll("input:not([type=hidden]):not([type=file]), select, textarea")]
    .filter((el) => !el.disabled && el.offsetParent !== null);
  const next = els[els.indexOf(e.currentTarget) + 1];
  if (next) { next.focus(); if (next.select) next.select(); }
};

const inputCls = "w-full min-h-[52px] rounded-2xl border border-[#2E7D32]/25 bg-white px-4 py-3 text-base text-[#14261A] focus:outline-none focus:border-[#2E7D32]";
const labelCls = "block text-sm font-semibold text-[#33513A] mb-1.5";

export default function Campo() {
  const { user } = useAuth();
  const [view, setView] = useState("hoje"); // hoje | nova | mapa | zona | fechamento | relatorio | galeria
  const [ordens, setOrdens] = useState([]);
  const [academias, setAcademias] = useState([]);
  const [ordem, setOrdem] = useState(null);
  const [zonas, setZonas] = useState([]);
  const [zona, setZona] = useState(null);
  const [etapasFeitas, setEtapasFeitas] = useState([]);
  const [fotosPorZona, setFotosPorZona] = useState({}); // zona_id -> {antes,durante,depois: signedUrl}
  const [fotoChegada, setFotoChegada] = useState(null); // foto ampla da chegada (fundo do mapa)
  const [fotosGerais, setFotosGerais] = useState([]); // fotos essenciais do serviço (sem zona)
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [ordemExcluir, setOrdemExcluir] = useState(null); // ordem aguardando confirmacao de exclusao
  const [excluindo, setExcluindo] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const carregarBase = useCallback(async () => {
    if (!supabase) { setErro("Supabase não configurado neste ambiente."); setLoading(false); return; }
    setLoading(true);
    try {
      const [o, a] = await Promise.all([
        supabase.from("ordens_servico").select("*").order("data_agendada", { ascending: false }).limit(60),
        supabase.from("academias").select("id,nome,slug,bairro").order("nome"),
      ]);
      if (o.error) throw o.error;
      setOrdens(o.data || []);
      setAcademias(a.data || []);
      // Restaura onde estava (ex.: volta da camera recarregou a pagina)
      try {
        const nav = JSON.parse(localStorage.getItem("gr-campo-nav") || "null");
        const salva = nav && (o.data || []).find((x) => x.id === nav.ordemId && x.status !== "concluida");
        if (salva) {
          const { data: zs } = await supabase.from("zonas").select("*").eq("ordem_id", salva.id).order("linha").order("coluna");
          setOrdem(salva); setZonas(zs || []); carregarFotos(salva.id);
          const z = nav.zonaId && (zs || []).find((x) => x.id === nav.zonaId && x.estado !== "desativada");
          if (z && nav.destino === "zona") {
            const { data: feitas } = await supabase.from("etapas_zona").select("*").eq("zona_id", z.id).order("feita_em");
            setZona(z); setEtapasFeitas(feitas || []); setView("zona");
          } else setView("mapa");
        }
      } catch {}
    } catch (e) {
      setErro(`Não foi possível carregar as ordens: ${e.message || e}`);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { carregarBase(); }, [carregarBase]);

  // A camera do celular pode recarregar a pagina ao voltar (Android).
  // Guardamos onde o operador estava para restaurar ordem/zona, sem
  // cair na tela inicial nem perder a ordem em andamento.
  const salvarNav = (ordemId, zonaId, destino) => {
    try { localStorage.setItem("gr-campo-nav", JSON.stringify({ ordemId, zonaId: zonaId || null, destino })); } catch {}
  };
  const limparNav = () => { try { localStorage.removeItem("gr-campo-nav"); } catch {} };

  // Excluir ordem: apaga primeiro os arquivos do Storage (fotos das
  // zonas, foto ampla e assinatura) e depois a ordem — zonas, etapas,
  // fotos e relatorios caem em cascade no banco. Se o Storage falhar,
  // nada e apagado no banco e da para tentar de novo.
  const excluirOrdem = async (o) => {
    setExcluindo(true); setErro("");
    try {
      const { data: fotos, error: fErr } = await supabase.from("fotos_servico").select("url").eq("ordem_id", o.id);
      if (fErr) throw fErr;
      const paths = [...new Set([
        ...(fotos || []).map((f) => f.url),
        o.foto_chegada_url,
        o.assinatura_url,
      ].filter((p) => p && !/^https?:\/\//.test(p)))];
      for (let i = 0; i < paths.length; i += 100) {
        const { error: sErr } = await supabase.storage.from(BUCKET).remove(paths.slice(i, i + 100));
        if (sErr) throw sErr;
      }
      const { error: dErr } = await supabase.from("ordens_servico").delete().eq("id", o.id);
      if (dErr) throw dErr;
      try {
        const nav = JSON.parse(localStorage.getItem("gr-campo-nav") || "null");
        if (nav?.ordemId === o.id) limparNav();
      } catch {}
      setOrdens((lista) => lista.filter((x) => x.id !== o.id));
      if (ordem?.id === o.id) { setOrdem(null); setZona(null); setZonas([]); setView("hoje"); }
      setOrdemExcluir(null);
      setAviso(`Ordem de ${o.academia_nome} excluída, com zonas, fotos e relatório.`);
    } catch (e) {
      setErro(`Não foi possível excluir a ordem: ${e.message || e}. Nada foi apagado no banco — tente de novo.`);
    } finally { setExcluindo(false); }
  };

  const abrirOrdem = async (o) => {
    setBusy(true); setErro("");
    try {
      const { data, error } = await supabase.from("zonas").select("*").eq("ordem_id", o.id).order("linha").order("coluna");
      if (error) throw error;
      setOrdem(o); setZonas(data || []); setView("mapa"); salvarNav(o.id, null, "mapa"); await carregarFotos(o.id);
    } catch (e) { setErro(e.message || String(e)); } finally { setBusy(false); }
  };

  const carregarFotos = async (ordemId) => {
    try {
      const { data } = await supabase.from("fotos_servico").select("*").eq("ordem_id", ordemId).order("tirada_em");
      const mapa = {};
      await Promise.all((data || []).map(async (f) => {
        if (!f.zona_id) return;
        mapa[f.zona_id] = mapa[f.zona_id] || {};
        mapa[f.zona_id][f.tipo || "durante"] = await signedUrl(f.url);
      }));
      setFotosPorZona(mapa);
      const gerais = await Promise.all((data || []).filter((f) => !f.zona_id && f.tipo !== "panoramica")
        .map(async (f) => ({ ...f, signed: await signedUrl(f.url) })));
      setFotosGerais(gerais);
      const pano = [...(data || [])].reverse().find((f) => f.tipo === "panoramica");
      setFotoChegada(pano ? await signedUrl(pano.url) : null);
      return mapa;
    } catch { return {}; }
  };

  const recarregarZonas = async (ordemId) => {
    const { data } = await supabase.from("zonas").select("*").eq("ordem_id", ordemId).order("linha").order("coluna");
    setZonas(data || []);
    await carregarFotos(ordemId);
    return data || [];
  };

  const zonasAtivas = zonas.filter((z) => z.estado !== "desativada");
  const conferidas = zonasAtivas.filter((z) => z.estado === "conferida").length;
  const progresso = zonasAtivas.length ? Math.round((conferidas / zonasAtivas.length) * 100) : 0;
  const pastaAcademia = ordem ? slugify(ordem.academia_nome) : "academia";

  // Primeira foto (ampla ou de etapa) dispara o cronômetro do serviço.
  const garantirInicioCronometro = useCallback(async (o) => {
    if (!o || o.iniciada_em || o.status === "concluida") return o;
    const { data, error } = await supabase.from("ordens_servico")
      .update({ iniciada_em: new Date().toISOString(), status: "em_andamento" })
      .eq("id", o.id).is("iniciada_em", null).select().single();
    if (!error && data) { setOrdem(data); return data; }
    return o;
  }, []);

  const pausarRetomarCronometro = async () => {
    if (!ordem || ordem.status === "concluida" || !ordem.iniciada_em) return;
    setBusy(true); setErro("");
    try {
      const agora = Date.now();
      const patch = ordem.cronometro_pausado_em
        ? { cronometro_pausado_em: null, cronometro_pausa_total_seg: (ordem.cronometro_pausa_total_seg || 0) + Math.max(0, Math.floor((agora - new Date(ordem.cronometro_pausado_em).getTime()) / 1000)) }
        : { cronometro_pausado_em: new Date(agora).toISOString() };
      const { data, error } = await supabase.from("ordens_servico").update(patch).eq("id", ordem.id).select().single();
      if (error) throw error;
      setOrdem(data);
      setAviso(data.cronometro_pausado_em ? "Cronômetro do serviço pausado. O tempo de contato das zonas não muda." : "Cronômetro do serviço retomado.");
    } catch (e) { setErro(`Não foi possível ${ordem.cronometro_pausado_em ? "retomar" : "pausar"} o cronômetro: ${e.message || e}`); }
    finally { setBusy(false); }
  };
  const duracaoAtual = ordem ? duracaoServicoSeg(ordem, now) : null;

  const iniciarServico = async () => {
    if (!ordem || ordem.status === "concluida") return;
    setBusy(true); setErro("");
    const { data, error } = await supabase.from("ordens_servico")
      .update({ status: "em_andamento", iniciada_em: ordem.iniciada_em || new Date().toISOString() })
      .eq("id", ordem.id).select().single();
    setBusy(false);
    if (error) setErro(error.message);
    else { setOrdem(data); setAviso("Serviço iniciado. Cronômetro rodando — boa higienização!"); }
  };

  return (
    <div className="min-h-screen text-[#14261A]" style={{ background: "radial-gradient(60rem 34rem at 85% -10%, rgba(111,168,74,.30), transparent 60%), radial-gradient(48rem 30rem at -10% 110%, rgba(77,124,51,.20), transparent 60%), linear-gradient(180deg,#F4F9F1 0%,#EAF3E6 55%,#E2EFE0 100%)", fontFamily: "'Archivo',system-ui,sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;700;800&family=Cormorant+Garamond:ital,wght@1,600&display=swap');
        @page { size: A4; margin: 14mm; } @media print { .no-print{display:none!important} body{background:#fff!important} .print-area{box-shadow:none!important;border:none!important;background:#fff!important;padding:0!important} .print-area figure,.print-area .evitar-quebra{break-inside:avoid} .print-area img{max-height:82mm} }`}</style>

      <header className="no-print sticky top-3 z-20 max-w-3xl mx-3 sm:mx-auto rounded-full bg-white/70 backdrop-blur-xl border border-white shadow-[0_14px_36px_rgba(27,58,31,.14)] px-3 sm:px-5 py-2.5 flex items-center gap-3">
        <Logo size={40} />
        <div className="min-w-0 flex-1">
          <h1 className="font-extrabold tracking-tight leading-tight text-[17px]">GR Campo</h1>
          <p className="text-xs text-[#4A6B52] leading-tight truncate">GR BioSport · {ordem && view !== "hoje" ? ordem.academia_nome : "ordens de serviço"}</p>
        </div>
        <Link to="/admin/selos" className="shrink-0 text-sm font-semibold text-[#2E7D32] px-3 py-2 rounded-full bg-[#2E7D32]/10">Painel</Link>
      </header>

      {ordem && !["hoje", "nova", "galeria"].includes(view) && (
        <div className="no-print sticky top-[76px] z-20 max-w-3xl mx-3 sm:mx-auto mt-2 rounded-full bg-[#1B3A1F] text-white shadow-[0_14px_36px_rgba(27,58,31,.35)] px-4 py-2 flex items-center gap-3" aria-label="Cronômetro do serviço">
          <Timer className="w-5 h-5 shrink-0 text-emerald-300" />
          <div className="flex-1 min-w-0 leading-tight">
            <p className="text-[11px] font-bold tracking-wide text-emerald-200">
              {ordem.status === "concluida" ? "SERVIÇO CONCLUÍDO EM" : duracaoAtual === null ? "CRONÔMETRO DO SERVIÇO" : ordem.cronometro_pausado_em ? "SERVIÇO PAUSADO" : "SERVIÇO EM ANDAMENTO"}
            </p>
            <p className="text-xl font-extrabold tabular-nums leading-none">
              {duracaoAtual === null ? "00:00:00" : relogioServico(duracaoAtual)}
            </p>
          </div>
          {ordem.status !== "concluida" && duracaoAtual !== null && (
            <button disabled={busy} onClick={pausarRetomarCronometro}
              className="shrink-0 min-h-[44px] px-4 rounded-full bg-white/15 hover:bg-white/25 font-bold text-sm flex items-center gap-1.5 disabled:opacity-40 active:scale-95 transition">
              {ordem.cronometro_pausado_em ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              {ordem.cronometro_pausado_em ? "Retomar" : "Pausar"}
            </button>
          )}
        </div>
      )}

      <main className="max-w-3xl mx-auto px-4 pt-6 pb-16">
        {erro && <div className="no-print mb-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 px-4 py-3 text-sm">{erro}</div>}
        {aviso && <div className="no-print mb-4 rounded-2xl bg-[#E7F4E4] border border-[#2E7D32]/30 text-[#1B4D22] px-4 py-3 text-sm">{aviso}</div>}

        {view === "hoje" && (
          <Hoje ordens={ordens} loading={loading} busy={busy} now={now}
            onNova={() => { setErro(""); setView("nova"); }}
            onGaleria={() => setView("galeria")}
            onAbrir={abrirOrdem}
            onExcluir={(o) => { setErro(""); setOrdemExcluir(o); }} />
        )}
        {view === "nova" && (
          <NovaOrdem academias={academias} busy={busy} setBusy={setBusy} setErro={setErro}
            onVoltar={() => setView("hoje")}
            onCriada={async (o) => { await carregarBase(); await abrirOrdem(o); }} />
        )}
        {view === "mapa" && ordem && (
          <Mapa key={ordem.id} ordem={ordem} zonas={zonas} fotosPorZona={fotosPorZona} fotosGerais={fotosGerais} fotoChegada={fotoChegada} now={now} user={user} pasta={`${pastaAcademia}/${ordem.id}`} progresso={progresso} conferidas={conferidas} busy={busy} setBusy={setBusy} setErro={setErro} setAviso={setAviso}
            onOrdemAtualizada={async (o) => { setOrdem(o); await recarregarZonas(o.id); }}
            onRecarregar={async () => { await recarregarZonas(ordem.id); }}
            onVoltar={() => { limparNav(); setOrdem(null); setView("hoje"); carregarBase(); }}
            onIniciar={iniciarServico}
            onZona={async (z) => {
              if (z.estado === "conferida") {
                if (ordem.status === "concluida") { setAviso(`Zona ${z.codigo} conferida e travada — ordem já concluída.`); return; }
                if (!window.confirm(`Zona ${z.codigo} já está conferida e travada. Reabrir apaga o checklist dela. Tem certeza?`)) return;
                setBusy(true);
                await supabase.from("etapas_zona").delete().eq("zona_id", z.id);
                await supabase.from("fotos_servico").delete().eq("zona_id", z.id);
                const { data } = await supabase.from("zonas")
                  .update({ estado: "pendente", etapa_atual: 0, contato_iniciado_em: null, concluida_em: null })
                  .eq("id", z.id).select().single();
                await recarregarZonas(ordem.id); setBusy(false);
                if (data) { setZona(data); setEtapasFeitas([]); setView("zona"); salvarNav(ordem.id, data.id, "zona"); }
                return;
              }
              const { data } = await supabase.from("etapas_zona").select("*").eq("zona_id", z.id).order("feita_em");
              setZona(z); setEtapasFeitas(data || []); setView("zona"); salvarNav(ordem.id, z.id, "zona");
            }}
            onPrimeiraFoto={() => garantirInicioCronometro(ordem)}
            onFechamento={() => setView("fechamento")}
            onRelatorio={() => setView("relatorio")}
            onExcluir={() => { setErro(""); setOrdemExcluir(ordem); }} />
        )}
        {view === "zona" && ordem && zona && (
          <Zona ordem={ordem} zona={zona} etapasFeitas={etapasFeitas} fotosZona={fotosPorZona[zona.id] || {}} now={now} user={user}
            pasta={`${pastaAcademia}/${ordem.id}/${zona.codigo}`}
            busy={busy} setBusy={setBusy} setErro={setErro} setAviso={setAviso}
            onPrimeiraFoto={() => garantirInicioCronometro(ordem)}
            onVoltar={async () => { await recarregarZonas(ordem.id); setView("mapa"); salvarNav(ordem.id, null, "mapa"); }}
            onAtualizar={async (zNova, feitas) => { setZona(zNova); setEtapasFeitas(feitas); await recarregarZonas(ordem.id); }} />
        )}
        {view === "fechamento" && ordem && (
          <Fechamento ordem={ordem} now={now} pasta={`${pastaAcademia}/${ordem.id}`} busy={busy} setBusy={setBusy} setErro={setErro}
            onVoltar={() => setView("mapa")}
            onConcluida={(o) => { setOrdem(o); setAviso("Ordem concluída. Selo atualizado e relatório pronto para imprimir/enviar."); setView("relatorio"); }} />
        )}
        {view === "relatorio" && ordem && (
          <Relatorio ordem={ordem} zonas={zonasAtivas} academias={academias} onVoltar={() => setView("mapa")} setErro={setErro} />
        )}
        {view === "galeria" && (
          <Galeria academias={academias} onVoltar={() => setView("hoje")} setErro={setErro} />
        )}
      </main>

      {ordemExcluir && (
        <ConfirmarExclusao ordem={ordemExcluir} excluindo={excluindo}
          onCancelar={() => setOrdemExcluir(null)}
          onConfirmar={() => excluirOrdem(ordemExcluir)} />
      )}
    </div>
  );
}

// Confirmacao explicita de exclusao. Ordem concluida (servico feito,
// com relatorio e assinatura) pede confirmacao dupla: digitar EXCLUIR.
function ConfirmarExclusao({ ordem, excluindo, onCancelar, onConfirmar }) {
  const [texto, setTexto] = useState("");
  const concluida = ordem.status === "concluida";
  const liberado = !concluida || texto.trim().toUpperCase() === "EXCLUIR";
  return (
    <div className="no-print fixed inset-0 z-40 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={`Excluir ordem de ${ordem.academia_nome}`}>
      <div className="w-full max-w-md rounded-3xl bg-white shadow-[0_24px_60px_rgba(0,0,0,.30)] p-5">
        <div className="flex items-start gap-3">
          <span className="shrink-0 w-11 h-11 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-red-700" />
          </span>
          <div className="min-w-0">
            <h2 className="font-extrabold text-lg leading-tight">Excluir esta ordem?</h2>
            <p className="text-sm text-[#4A6B52] mt-1">
              <b className="text-[#14261A]">{ordem.academia_nome}</b> · {fmtData(ordem.data_agendada)}
              {concluida ? " · ordem concluída" : ordem.status === "em_andamento" ? " · em andamento" : ""}
            </p>
          </div>
        </div>
        <p className="text-sm text-[#33513A] mt-4">
          Apaga a ordem, o mapa de zonas, o checklist, <b>todas as fotos</b> (antes, extração, depois e foto ampla)
          {concluida ? ", a assinatura e o relatório" : ""}. <b>Não tem como desfazer.</b>
        </p>
        {concluida && (
          <div className="mt-4">
            <label className={labelCls}>Ordem concluída: digite EXCLUIR para confirmar</label>
            <input className={inputCls} value={texto} onChange={(e) => setTexto(e.target.value)}
              placeholder="EXCLUIR" autoComplete="off" autoCapitalize="characters" />
          </div>
        )}
        <div className="grid gap-2.5 mt-5">
          <button className={`${btnGrande} bg-red-700 hover:bg-red-800 text-white disabled:opacity-40`}
            disabled={excluindo || !liberado} onClick={onConfirmar}>
            {excluindo ? <Loader2 className="w-5 h-5 animate-spin" /> : <Trash2 className="w-5 h-5" />}
            {excluindo ? "Excluindo…" : "Sim, excluir ordem"}
          </button>
          <button className={btnClaro} disabled={excluindo} onClick={onCancelar}>Cancelar — manter ordem</button>
        </div>
      </div>
    </div>
  );
}

function Hoje({ ordens, loading, busy, now, onNova, onGaleria, onAbrir, onExcluir }) {
  const hoje = new Date().toDateString();
  const statusLabel = { agendada: "Agendada", em_andamento: "Em andamento", concluida: "Concluída", cancelada: "Cancelada" };
  return (
    <section>
      <h2 className="text-2xl font-extrabold tracking-tight mb-1">Hoje e próximas</h2>
      <p className="text-[#4A6B52] text-sm mb-5">Toque numa ordem: foto ampla, medidas e fases do serviço inteiro em botões grandes. Sem quadrante, sem firula.</p>
      <div className="grid sm:grid-cols-2 gap-3 mb-6">
        <button className={btnVerde} onClick={onNova}><Plus className="w-5 h-5" /> Nova ordem</button>
        <button className={btnClaro} onClick={onGaleria}><Images className="w-5 h-5" /> Banco de fotos antes/depois</button>
      </div>
      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 text-[#2E7D32] animate-spin" /></div>
      ) : ordens.length === 0 ? (
        <div className={`${card} text-center text-[#4A6B52]`}>Nenhuma ordem ainda. Crie a primeira em “Nova ordem”.</div>
      ) : (
        <div className="grid gap-3">
          {ordens.map((o) => (
            <div key={o.id} className={`${card} flex items-start gap-2`}>
              <button disabled={busy} onClick={() => onAbrir(o)} className="flex-1 min-w-0 text-left active:scale-[0.99] transition">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-lg leading-tight truncate">{o.academia_nome}</p>
                    <p className="text-sm text-[#4A6B52] mt-1 flex flex-wrap gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1"><Clock className="w-4 h-4" />{fmtData(o.data_agendada)}{o.data_agendada && new Date(o.data_agendada).toDateString() === hoje ? " · hoje" : ""}</span>
                      <span>{o.superficie || "Lona/vinil"}{o.metragem_m2 ? ` · ${o.metragem_m2} m²` : ""}</span>
                      <span>Grade {o.colunas}×{o.linhas}</span>
                      {duracaoServicoSeg(o, now) !== null && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#1B4D22]">
                          <Timer className="w-4 h-4" />
                          {o.status === "concluida" ? `serviço em ${fmtDuracao(duracaoServicoSeg(o, now))}` : `${relogioServico(duracaoServicoSeg(o, now))}${o.cronometro_pausado_em ? " · pausado" : ""}`}
                        </span>
                      )}
                    </p>
                  </div>
                  <span className={`shrink-0 text-xs font-bold px-2.5 py-1 rounded-full ${o.status === "concluida" ? "bg-[#2E7D32] text-white" : o.status === "em_andamento" ? "bg-amber-100 text-amber-900" : "bg-[#2E7D32]/10 text-[#1B4D22]"}`}>
                    {statusLabel[o.status] || o.status}
                  </span>
                  <ChevronRight className="w-5 h-5 text-[#7A9B82] shrink-0 mt-1" />
                </div>
              </button>
              <button disabled={busy} onClick={() => onExcluir(o)} aria-label={`Excluir ordem de ${o.academia_nome}`}
                className="shrink-0 min-w-[48px] min-h-[48px] rounded-2xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-center active:scale-95 transition disabled:opacity-40">
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function NovaOrdem({ academias, busy, setBusy, setErro, onVoltar, onCriada }) {
  const [academiaId, setAcademiaId] = useState("");
  const [nomeNovo, setNomeNovo] = useState("");
  const [data, setData] = useState(() => {
    const d = new Date(); const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [superficie, setSuperficie] = useState("Lona/vinil");
  const [metragem, setMetragem] = useState("");
  const [metragemManual, setMetragemManual] = useState(false);
  const [largura, setLargura] = useState("");
  const [comprimento, setComprimento] = useState("");
  const [colunas, setColunas] = useState(6);
  const [linhas, setLinhas] = useState(4);
  const [fora, setFora] = useState(() => new Set()); // celulas sem tatame (formato L/irregular)
  const colsN = Math.min(26, Math.max(1, Number(colunas) || 1));
  const linsN = Math.min(30, Math.max(1, Number(linhas) || 1));
  const largN = parseNum(largura);
  const compN = parseNum(comprimento);
  const autoM2 = metragemAuto(largN, compN);
  // Digitar largura/comprimento preenche a metragem na hora (10×15=150),
  // a menos que ela tenha sido ajustada à mão para a área útil do L.
  const mudarLargura = (v) => { setLargura(v); if (!metragemManual) { const a = metragemAuto(parseNum(v), compN); setMetragem(a ? fmtNum(a) : ""); } };
  const mudarComprimento = (v) => { setComprimento(v); if (!metragemManual) { const a = metragemAuto(largN, parseNum(v)); setMetragem(a ? fmtNum(a) : ""); } };
  const mudarMetragem = (v) => { setMetragem(v); setMetragemManual(true); };
  const usarMetragemAuto = () => { setMetragemManual(false); setMetragem(autoM2 ? fmtNum(autoM2) : ""); };
  // Zona ideal ~3x3 m: nem grande demais para esquecer trecho, nem
  // pequena demais para virar burocracia de fotos.
  const sugCols = largN > 0 ? Math.min(26, Math.max(1, Math.ceil(largN / 3))) : null;
  const sugLins = compN > 0 ? Math.min(30, Math.max(1, Math.ceil(compN / 3))) : null;
  const aplicarSugestao = () => {
    if (sugCols) setColunas(sugCols);
    if (sugLins) setLinhas(sugLins);
    setFora(new Set());
  };
  const alternarFora = (codigo) => setFora((f) => { const n = new Set(f); n.has(codigo) ? n.delete(codigo) : n.add(codigo); return n; });
  const ativasN = colsN * linsN - [...fora].filter((c) => { const col = c.charCodeAt(0) - 64; const lin = Number(c.slice(1)); return col <= colsN && lin <= linsN; }).length;
  const [contatoMin, setContatoMin] = useState(10);
  const [obs, setObs] = useState("");

  const criar = async () => {
    const academia = academias.find((a) => String(a.id) === String(academiaId));
    const nome = academia?.nome || nomeNovo.trim();
    if (!nome) { setErro("Escolha uma academia existente ou digite o nome da nova."); return; }
    const cols = Math.min(26, Math.max(1, Number(colunas) || 1));
    const lins = Math.min(30, Math.max(1, Number(linhas) || 1));
    if (ativasN < 1) { setErro("Todas as células estão fora do tatame. Toque numa célula para ativar."); return; }
    setBusy(true); setErro("");
    try {
      const { data: ordem, error } = await supabase.from("ordens_servico").insert({
        academia_id: academia?.id || null,
        academia_nome: nome,
        data_agendada: data ? new Date(data).toISOString() : new Date().toISOString(),
        status: "agendada",
        superficie,
        largura_m: largN > 0 ? largN : null,
        comprimento_m: compN > 0 ? compN : null,
        metragem_m2: parseNum(metragem) > 0 ? parseNum(metragem) : (autoM2 || null),
        colunas: cols, linhas: lins,
        contato_minimo_seg: Math.max(0, Math.round((Number(contatoMin) || 0) * 60)),
        observacoes: obs.trim() || null,
      }).select().single();
      if (error) throw error;
      const zonas = [];
      for (let l = 1; l <= lins; l++)
        for (let c = 1; c <= cols; c++) {
          const codigo = `${String.fromCharCode(64 + c)}${l}`;
          zonas.push({ ordem_id: ordem.id, codigo, linha: l, coluna: c, estado: fora.has(codigo) ? "desativada" : "pendente", etapa_atual: 0 });
        }
      const { error: ez } = await supabase.from("zonas").insert(zonas);
      if (ez) throw ez;
      await onCriada(ordem);
    } catch (e) { setErro(`Não foi possível criar a ordem: ${e.message || e}`); }
    finally { setBusy(false); }
  };

  return (
    <section className={card}>
      <button onClick={onVoltar} className="inline-flex items-center gap-1 text-sm font-semibold text-[#2E7D32] mb-4"><ArrowLeft className="w-4 h-4" /> Voltar</button>
      <h2 className="text-2xl font-extrabold tracking-tight mb-5">Nova ordem de serviço</h2>
      <div className="grid gap-4">
        <div>
          <label className={labelCls}>Academia já cadastrada</label>
          <select className={inputCls} value={academiaId} onChange={(e) => setAcademiaId(e.target.value)}>
            <option value="">— escolher (ou digitar nome novo abaixo) —</option>
            {academias.map((a) => <option key={a.id} value={a.id}>{a.nome}{a.bairro ? ` · ${a.bairro}` : ""}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Ou nome da academia (nova / demonstração)</label>
          <input className={inputCls} value={nomeNovo} onChange={(e) => setNomeNovo(e.target.value)} placeholder="Ex.: Academia Exemplo" disabled={Boolean(academiaId)} />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div><label className={labelCls}>Data e hora</label>
            <input type="datetime-local" className={inputCls} value={data} onChange={(e) => setData(e.target.value)} /></div>
          <div><label className={labelCls}>Superfície</label>
            <select className={inputCls} value={superficie} onChange={(e) => setSuperficie(e.target.value)}>
              {SUPERFICIES.map((s) => <option key={s}>{s}</option>)}
            </select></div>
          <div><label className={labelCls}>Largura do tatame (m)</label>
            <input type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} className={inputCls} value={largura} onChange={(e) => mudarLargura(limparNumero(e.target.value))} placeholder="Ex.: 12" /></div>
          <div><label className={labelCls}>Comprimento do tatame (m)</label>
            <input type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} className={inputCls} value={comprimento} onChange={(e) => mudarComprimento(limparNumero(e.target.value))} placeholder="Ex.: 8" /></div>
          <div><label className={labelCls}>Metragem (m²){autoM2 && !metragemManual ? " · automática" : metragemManual ? " · área útil manual" : ""}</label>
            <input type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} className={inputCls} value={metragem} onChange={(e) => mudarMetragem(limparNumero(e.target.value))} placeholder="Ex.: 120" />
            {autoM2 ? <p className="text-xs text-[#4A6B52] mt-1.5">{fmtNum(largN)} × {fmtNum(compN)} m = <b>{fmtNum(autoM2)} m²</b>{metragemManual ? <> · ajustada à mão para a área útil (L/pilastras) — não muda sozinha. <button type="button" onClick={usarMetragemAuto} className="font-bold text-[#2E7D32] underline underline-offset-2">Usar {fmtNum(autoM2)} m²</button></> : " · preenche sozinha; se for em L, ajuste para a área útil."}</p> : null}</div>
          <div><label className={labelCls}>Tempo de contato (minutos)</label>
            <input type="text" inputMode="numeric" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} className={inputCls} value={contatoMin} onChange={(e) => setContatoMin(limparNumero(e.target.value, false))} /></div>
          <details className="sm:col-span-2 rounded-2xl border border-[#2E7D32]/20 bg-white/60 px-4 py-3">
            <summary className="font-bold text-sm text-[#33513A] cursor-pointer min-h-[44px] flex items-center">Mapa de quadrantes (opcional — padrão é só por fases)</summary>
            <div className="grid sm:grid-cols-2 gap-4 mt-3">
          <div><label className={labelCls}>Colunas da grade (A, B, C…)</label>
            <input type="text" inputMode="numeric" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} className={inputCls} value={colunas} onChange={(e) => setColunas(limparNumero(e.target.value, false))} /></div>
          <div><label className={labelCls}>Linhas da grade (1, 2, 3…)</label>
            <input type="text" inputMode="numeric" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} className={inputCls} value={linhas} onChange={(e) => setLinhas(limparNumero(e.target.value, false))} /></div>
        </div>
        {(sugCols || sugLins) && (
          <div className="rounded-2xl bg-[#E7F4E4] border border-[#2E7D32]/25 px-4 py-3 text-sm text-[#1B3A1F]">
            <p>Para {largN || "?"}×{compN || "?"} m, sugerimos <b>{sugCols || colsN} colunas × {sugLins || linsN} linhas</b>{largN && compN ? <> — cada zona com cerca de <b>{(largN / (sugCols || colsN)).toFixed(1).replace(".", ",")}×{(compN / (sugLins || linsN)).toFixed(1).replace(".", ",")} m</b></> : null}. Zona de ~3×3 m é o equilíbrio: cobre sem esquecer trecho e sem foto demais.</p>
            <button type="button" onClick={aplicarSugestao} className="mt-2 font-bold text-[#2E7D32] underline underline-offset-2">Usar grade sugerida</button>
          </div>
        )}
        <div>
          <p className="text-sm text-[#4A6B52] mb-2">Grade de {colsN}×{linsN} = <b>{ativasN} zonas ativas</b> (A1, B1, …). <b>Tatame em L ou irregular?</b> Toque nas células onde <b>não há tatame</b> para tirar do mapa — elas ficam fora do progresso. Toque de novo para voltar.</p>
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${colsN}, minmax(0,1fr))` }}>
            {Array.from({ length: linsN }, (_, li) => Array.from({ length: colsN }, (_, ci) => {
              const codigo = `${String.fromCharCode(65 + ci)}${li + 1}`;
              const off = fora.has(codigo);
              return (
                <button type="button" key={codigo} onClick={() => alternarFora(codigo)} aria-label={`Célula ${codigo} ${off ? "fora do tatame" : "ativa"}`}
                  className={`aspect-square min-h-[44px] rounded-xl border font-bold text-sm flex items-center justify-center active:scale-95 transition ${off ? "bg-transparent border-dashed border-[#7A9B82]/50 text-[#7A9B82] line-through opacity-50" : "bg-white border-[#2E7D32]/30 text-[#33513A]"}`}>
                  {off ? "✕" : codigo}
                </button>
              );
            }))}
          </div>
        </div>
          </details>
        </div>
        <div><label className={labelCls}>Observações (opcional)</label>
          <textarea className={`${inputCls} min-h-[84px]`} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Acesso, horário, responsável no local…" /></div>
        <button className={btnVerde} disabled={busy} onClick={criar}>
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <ClipboardList className="w-5 h-5" />} Criar ordem e começar
        </button>
      </div>
    </section>
  );
}

function Mapa({ ordem, zonas, fotosPorZona = {}, fotosGerais = [], fotoChegada, now, user, pasta, progresso, conferidas, busy, setBusy, setErro, setAviso, onRecarregar, onOrdemAtualizada, onVoltar, onIniciar, onZona, onPrimeiraFoto, onFechamento, onRelatorio, onExcluir }) {
  const [editandoFormato, setEditandoFormato] = useState(false);
  // Ultra enxuto (fases) é o padrão; mapa e detalhado são opções.
  const [modo, setModo] = useState(() => { try { const m = localStorage.getItem("gr-campo-modo"); return ["fases", "enxuto", "detalhado"].includes(m) ? m : "fases"; } catch { return "fases"; } });
  const [faseSel, setFaseSel] = useState(null);
  const [enviandoFoto, setEnviandoFoto] = useState("");
  const trocarModo = (m) => { setModo(m); try { localStorage.setItem("gr-campo-modo", m); } catch {} };
  const [previewChegada, setPreviewChegada] = useState(null);
  const [largura, setLargura] = useState(ordem.largura_m ? String(ordem.largura_m).replace(".", ",") : "");
  const [comprimento, setComprimento] = useState(ordem.comprimento_m ? String(ordem.comprimento_m).replace(".", ",") : "");
  const [metragem, setMetragem] = useState(ordem.metragem_m2 ? String(ordem.metragem_m2).replace(".", ",") : "");
  // Se a metragem salva difere de largura × comprimento, ela foi ajustada
  // à mão (área útil do L): mudar as medidas não sobrescreve esse ajuste.
  const [metragemManual, setMetragemManual] = useState(() => {
    const auto = metragemAuto(parseNum(ordem.largura_m), parseNum(ordem.comprimento_m));
    return Boolean(ordem.metragem_m2 && auto && Math.abs(parseNum(ordem.metragem_m2) - auto) > 0.01);
  });
  const fundoMapa = previewChegada || fotoChegada;
  const largN = parseNum(largura);
  const compN = parseNum(comprimento);
  const autoM2 = metragemAuto(largN, compN);
  const mudarLargura = (v) => { setLargura(v); if (!metragemManual) { const a = metragemAuto(parseNum(v), compN); setMetragem(a ? fmtNum(a) : ""); } };
  const mudarComprimento = (v) => { setComprimento(v); if (!metragemManual) { const a = metragemAuto(largN, parseNum(v)); setMetragem(a ? fmtNum(a) : ""); } };
  const mudarMetragem = (v) => { setMetragem(v); setMetragemManual(true); };
  const usarMetragemAuto = () => { setMetragemManual(false); setMetragem(autoM2 ? fmtNum(autoM2) : ""); };
  const sugCols = largN > 0 ? Math.min(26, Math.max(1, Math.ceil(largN / 3))) : null;
  const sugLins = compN > 0 ? Math.min(30, Math.max(1, Math.ceil(compN / 3))) : null;
  const gradeMuda = (sugCols && sugCols !== ordem.colunas) || (sugLins && sugLins !== ordem.linhas);
  const jaTrabalhou = zonas.some((z) => z.estado === "conferida" || (z.etapa_atual || 0) > 0);
  // --- Modo enxuto: fases do serviço inteiro sobre o mapa ---
  const zonasAtivasMapa = zonas.filter((z) => z.estado !== "desativada");
  const faseAuto = (() => {
    for (let i = 0; i < FASES.length; i++)
      if (zonasAtivasMapa.some((z) => (z.etapa_atual || 0) <= i)) return i;
    return FASES.length - 1;
  })();
  const faseIdx = faseSel === null ? faseAuto : Math.min(faseSel, FASES.length - 1);
  const fase = FASES[faseIdx];
  const feitasNaFase = zonasAtivasMapa.filter((z) => (z.etapa_atual || 0) > faseIdx).length;
  const progressoFases = zonasAtivasMapa.length
    ? Math.round((zonasAtivasMapa.reduce((acc, z) => acc + Math.min(z.etapa_atual || 0, FASES.length), 0) / (zonasAtivasMapa.length * FASES.length)) * 100)
    : 0;
  const contatoInicioMs = zonasAtivasMapa.map((z) => z.contato_iniciado_em).filter(Boolean)
    .map((v) => new Date(v).getTime()).sort((a, b) => b - a)[0] || null;
  const contatoRestante = contatoInicioMs
    ? Math.max(0, (ordem.contato_minimo_seg ?? 600) - Math.floor((now - contatoInicioMs) / 1000))
    : null;
  useApitoContato(contatoInicioMs, contatoRestante, () =>
    setAviso("⏰ Tempo de contato concluído — remoção do excesso liberada ✓"));

  const gravarFaseZonas = async (lista, marcar, idx = faseIdx) => {
    const faseAlvo = FASES[idx];
    const agora = new Date().toISOString();
    // Marcar a desinfecção é o gesto que libera o áudio do apito.
    if (marcar && faseAlvo.key === "desinfeccao") prepararAudioContato();
    if (marcar) {
      const registros = lista.flatMap((z) => {
        const base = [{ zona_id: z.id, etapa: faseAlvo.key, feita_em: agora, feita_por: user?.email || null, foto_url: null }];
        if (faseAlvo.key === "secagem") base.push({ zona_id: z.id, etapa: "conferencia", feita_em: agora, feita_por: user?.email || null, foto_url: null });
        return base;
      });
      const { error } = await supabase.from("etapas_zona").upsert(registros, { onConflict: "zona_id,etapa" });
      if (error) throw error;
    } else {
      const chaves = faseAlvo.key === "secagem" ? [faseAlvo.key, "conferencia"] : [faseAlvo.key];
      const { error } = await supabase.from("etapas_zona").delete()
        .in("zona_id", lista.map((z) => z.id)).in("etapa", chaves);
      if (error) throw error;
    }
    await Promise.all(lista.map(async (z) => {
      const patch = marcar
        ? { etapa_atual: faseAlvo.key === "secagem" ? 7 : idx + 1,
            estado: faseAlvo.key === "secagem" ? "conferida" : "em_andamento",
            ...(faseAlvo.key === "secagem" ? { concluida_em: agora } : {}),
            // Marcar a desinfecção (re)inicia o cronômetro de contato.
            ...(faseAlvo.key === "desinfeccao" ? { contato_iniciado_em: agora } : {}) }
        : { etapa_atual: idx, estado: idx === 0 ? "pendente" : "em_andamento", concluida_em: null,
            ...(faseAlvo.key === "desinfeccao" ? { contato_iniciado_em: null } : {}) };
      const { error } = await supabase.from("zonas").update(patch).eq("id", z.id);
      if (error) throw error;
    }));
  };

  const tocarZonaEnxuto = async (z) => {
    if (ordem.status === "concluida") { setAviso("Ordem concluída — mapa travado."); return; }
    const atualZ = z.etapa_atual || 0;
    const jaFez = atualZ > faseIdx;
    if (!jaFez && atualZ < faseIdx) {
      setAviso(`Zona ${z.codigo} ainda está em “${FASES[atualZ].titulo}”. Termine as fases na ordem.`); return;
    }
    if (jaFez && atualZ > faseIdx + 1 && !(fase.key === "secagem" && atualZ === 7)) {
      setAviso(`Zona ${z.codigo} já avançou para “${FASES[Math.min(atualZ, 5)].titulo}” — desmarque a fase mais recente primeiro.`); return;
    }
    if (!jaFez && fase.key === "excesso" && contatoRestante > 0) {
      setErro(`Tempo de contato ainda correndo: faltam ${mmss(contatoRestante)}. A remoção do excesso libera ao zerar.`); return;
    }
    if (jaFez && fase.key === "secagem" && !window.confirm(`Reabrir a zona ${z.codigo}? Ela sai de conferida e volta para secagem.`)) return;
    setBusy(true); setErro("");
    try {
      await gravarFaseZonas([z], !jaFez);
      setAviso(jaFez ? `${fase.titulo} desmarcada na zona ${z.codigo}.`
        : fase.key === "secagem" ? `Zona ${z.codigo} conferida e travada ✓`
        : `${fase.titulo} pronta na zona ${z.codigo} ✓`);
      await onRecarregar();
    } catch (e) { setErro(`Não foi possível ${jaFez ? "desmarcar" : "marcar"} a zona ${z.codigo}: ${e.message || e}`); }
    finally { setBusy(false); }
  };

  const marcarTodasNaFase = async (marcar) => {
    if (ordem.status === "concluida") return;
    if (marcar && fase.key === "excesso" && contatoRestante > 0) {
      setErro(`Tempo de contato ainda correndo: faltam ${mmss(contatoRestante)}.`); return;
    }
    const lista = zonasAtivasMapa.filter((z) => marcar
      ? (z.etapa_atual || 0) === faseIdx
      : (z.etapa_atual || 0) === faseIdx + 1 || (fase.key === "secagem" && (z.etapa_atual || 0) === 7));
    if (!lista.length) { setAviso(marcar ? "Nenhuma zona esperando esta fase." : "Nada para desmarcar nesta fase."); return; }
    if (marcar && fase.key === "secagem" && !window.confirm(`Conferir e travar ${lista.length} zona(s) de uma vez?`)) return;
    setBusy(true); setErro("");
    try {
      await gravarFaseZonas(lista, marcar);
      setAviso(marcar ? `${fase.titulo}: ${lista.length} zona(s) marcadas de uma vez ✓` : `${fase.titulo} desmarcada em ${lista.length} zona(s).`);
      await onRecarregar();
    } catch (e) { setErro(`Não foi possível atualizar as zonas: ${e.message || e}`); }
    finally { setBusy(false); }
  };

  // Ultra enxuto: um toque conclui a fase no serviço inteiro.
  const alternarFaseServico = async (idx, marcar) => {
    if (ordem.status === "concluida") { setAviso("Ordem concluída — fases travadas."); return; }
    const f = FASES[idx];
    if (marcar && f.key === "excesso" && contatoRestante > 0) {
      setErro(`Tempo de contato ainda correndo: faltam ${mmss(contatoRestante)}. A remoção do excesso libera ao zerar.`); return;
    }
    if (!marcar && f.key === "secagem" && !window.confirm("Reabrir a secagem/conferência do serviço inteiro?")) return;
    const lista = zonasAtivasMapa.filter((z) => marcar
      ? (z.etapa_atual || 0) <= idx
      : (z.etapa_atual || 0) > idx);
    if (!lista.length) return;
    setBusy(true); setErro("");
    try {
      await gravarFaseZonas(lista, marcar, idx);
      setAviso(marcar ? `${f.titulo} ✓ — próxima fase liberada.` : `${f.titulo} desmarcada.`);
      await onRecarregar();
    } catch (e) { setErro(`Não foi possível ${marcar ? "concluir" : "desmarcar"} a fase: ${e.message || e}`); }
    finally { setBusy(false); }
  };

  // Fotos essenciais do serviço inteiro (antes/cantinhos, extração/água
  // turva, depois) — câmera ou galeria, sem foto por zona.
  const enviarFotoEssencial = async (tipo, file) => {
    if (!file) return;
    onPrimeiraFoto?.();
    setEnviandoFoto(tipo); setBusy(true); setErro("");
    try {
      const { blob, antes, depois } = await comprimirFoto(file);
      const path = `${pasta}/essencial-${tipo}-${Date.now()}.jpg`;
      const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (upErr) throw upErr;
      const { error: fErr } = await supabase.from("fotos_servico").insert({
        ordem_id: ordem.id, zona_id: null, tipo, url: path, tirada_em: new Date().toISOString(),
      });
      if (fErr) throw fErr;
      setAviso(`Foto registrada ✓ (${fmtKB(antes)} → ${fmtKB(depois)}). Pode adicionar quantas precisar.`);
      await onRecarregar();
    } catch (e) { setErro(`Não foi possível enviar a foto: ${e.message || e}`); }
    finally { setBusy(false); setEnviandoFoto(""); }
  };

  // Foto ampla da chegada: vira o fundo do mapa, com a grade por cima.
  const enviarFotoChegada = async (file) => {
    if (!file) return;
    onPrimeiraFoto?.(); // primeira foto dispara o cronômetro do serviço
    setPreviewChegada(URL.createObjectURL(file));
    setBusy(true); setErro("");
    try {
      const { blob, antes, depois } = await comprimirFoto(file, 2000);
      const path = `${pasta}/chegada-panoramica-${Date.now()}.jpg`;
      const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: true });
      if (upErr) throw upErr;
      const { error: fErr } = await supabase.from("fotos_servico").insert({ ordem_id: ordem.id, zona_id: null, tipo: "panoramica", url: path });
      if (fErr) throw fErr;
      const { data, error } = await supabase.from("ordens_servico").update({ foto_chegada_url: path }).eq("id", ordem.id).select().single();
      if (error) throw error;
      setAviso(`Foto ampla da chegada no mapa (${fmtKB(antes)} → ${fmtKB(depois)}). Agora coloque largura e comprimento certinhos abaixo.`);
      await onOrdemAtualizada(data);
    } catch (e) { setErro(`Não foi possível enviar a foto da chegada: ${e.message || e}`); }
    finally { setBusy(false); }
  };

  // Medidas depois da foto: salva largura/comprimento e, se a grade
  // sugerida mudar e nada foi trabalhado ainda, regenera as zonas
  // mantendo as células fora do tatame (formato L) pelo código.
  const salvarMedidas = async () => {
    if (!(largN > 0 && compN > 0)) { setErro("Coloque largura e comprimento do tatame, em metros."); return; }
    setBusy(true); setErro("");
    try {
      const patch = { largura_m: largN, comprimento_m: compN, metragem_m2: parseNum(metragem) > 0 ? parseNum(metragem) : autoM2 };
      if (modo !== "fases" && gradeMuda && !jaTrabalhou) {
        const cols = sugCols || ordem.colunas;
        const lins = sugLins || ordem.linhas;
        if (!window.confirm(`Ajustar a grade para ${cols}×${lins} (zonas de ~3×3 m)? As células fora do tatame são mantidas pelo código.`)) { setBusy(false); return; }
        const fora = new Set(zonas.filter((z) => z.estado === "desativada").map((z) => z.codigo));
        const { error: delErr } = await supabase.from("zonas").delete().eq("ordem_id", ordem.id);
        if (delErr) throw delErr;
        const novas = [];
        for (let l = 1; l <= lins; l++)
          for (let c = 1; c <= cols; c++) {
            const codigo = `${String.fromCharCode(64 + c)}${l}`;
            novas.push({ ordem_id: ordem.id, codigo, linha: l, coluna: c, estado: fora.has(codigo) ? "desativada" : "pendente", etapa_atual: 0 });
          }
        const { error: insErr } = await supabase.from("zonas").insert(novas);
        if (insErr) throw insErr;
        patch.colunas = cols; patch.linhas = lins;
      }
      const { data, error } = await supabase.from("ordens_servico").update(patch).eq("id", ordem.id).select().single();
      if (error) throw error;
      setAviso(gradeMuda && jaTrabalhou
        ? `Medidas salvas: ${fmtNum(largN)}×${fmtNum(compN)} m = ${fmtNum(data.metragem_m2)} m². A grade não mudou porque já há zona trabalhada.`
        : `Medidas salvas: ${fmtNum(largN)}×${fmtNum(compN)} m = ${fmtNum(data.metragem_m2)} m².`);
      await onOrdemAtualizada(data);
    } catch (e) { setErro(`Não foi possível salvar as medidas: ${e.message || e}`); }
    finally { setBusy(false); }
  };
  const cols = ordem.colunas || Math.max(1, ...zonas.map((z) => z.coluna || 1));
  const ativas = zonas.filter((z) => z.estado !== "desativada").length;
  const cor = (z) =>
    z.estado === "desativada" ? "bg-transparent border-dashed border-[#7A9B82]/50 text-[#7A9B82] opacity-50"
    : modo === "enxuto" && (z.etapa_atual || 0) > faseIdx ? "bg-[#2E7D32] text-white border-[#2E7D32]"
    : modo === "enxuto" && (z.etapa_atual || 0) < faseIdx ? "bg-amber-200 text-amber-950 border-amber-400"
    : z.estado === "conferida" ? "bg-[#2E7D32] text-white border-[#2E7D32]"
    : (z.etapa_atual || 0) > 0 ? "bg-amber-200 text-amber-950 border-amber-300"
    : "bg-white text-[#4A6B52] border-[#2E7D32]/20";
  const tocarZona = async (z) => {
    if (!editandoFormato) {
      if (z.estado === "desativada") return;
      if (modo === "enxuto") { await tocarZonaEnxuto(z); return; }
      onZona(z); return;
    }
    if (z.estado === "conferida" || (z.etapa_atual || 0) > 0) { setErro(`Zona ${z.codigo} já tem serviço registrado — não dá para tirar do mapa.`); return; }
    setBusy(true); setErro("");
    const novo = z.estado === "desativada" ? "pendente" : "desativada";
    const { error } = await supabase.from("zonas").update({ estado: novo }).eq("id", z.id);
    setBusy(false);
    if (error) setErro(error.message);
    else { setAviso(novo === "desativada" ? `Zona ${z.codigo} fora do mapa (sem tatame ali).` : `Zona ${z.codigo} de volta ao mapa.`); await onRecarregar(); }
  };
  return (
    <section>
      <button onClick={onVoltar} className="inline-flex items-center gap-1 text-sm font-semibold text-[#2E7D32] mb-4"><ArrowLeft className="w-4 h-4" /> Ordens</button>
      <div className={card}>
        <h2 className="text-2xl font-extrabold tracking-tight">{ordem.academia_nome}</h2>
        <p className="text-sm text-[#4A6B52] mt-1">{fmtData(ordem.data_agendada)} · {ordem.superficie || "Lona/vinil"}{ordem.largura_m && ordem.comprimento_m ? ` · ${String(ordem.largura_m).replace(".", ",")}×${String(ordem.comprimento_m).replace(".", ",")} m` : ""}{ordem.metragem_m2 ? ` · ${ordem.metragem_m2} m²` : ""} · contato mínimo {Math.round((ordem.contato_minimo_seg || 600) / 60)} min</p>
        {ordem.status === "agendada" && !ordem.iniciada_em && (
          <button className={`${btnVerde} w-full mt-4 min-h-[64px] text-lg`} disabled={busy} onClick={onIniciar}>
            <Play className="w-6 h-6" /> Cheguei — iniciar serviço
          </button>
        )}
        <div className="mt-4 h-4 rounded-full bg-[#DCEBDA] overflow-hidden" role="progressbar" aria-valuenow={progresso} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-[#2E7D32] transition-all" style={{ width: `${modo === "detalhado" ? progresso : progressoFases}%` }} />
        </div>
        <p className="text-sm font-semibold mt-2">{modo === "detalhado" ? `${progresso}% concluído · ${conferidas}/${ativas} zonas conferidas` : `${progressoFases}% das fases do serviço`}{modo !== "fases" && zonas.length > ativas ? ` · ${zonas.length - ativas} fora do tatame` : ""}</p>
        {modo !== "fases" && (<div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#4A6B52] mt-2">
          <span><i className="inline-block w-3 h-3 rounded bg-white border border-[#2E7D32]/30 align-middle mr-1" />pendente</span>
          <span><i className="inline-block w-3 h-3 rounded bg-amber-200 align-middle mr-1" />{modo === "enxuto" ? "atrás na fase" : "em andamento"}</span>
          <span><i className="inline-block w-3 h-3 rounded bg-[#2E7D32] align-middle mr-1" />conferida (travada)</span>
          <span>📷 com foto = pedaço mapeado</span>
        </div>)}

        {ordem.status !== "concluida" && (
          <div className="mt-5 rounded-2xl border border-[#2E7D32]/25 bg-white/70 p-4">
            <p className="font-bold">1 · Foto ampla da chegada</p>
            <p className="text-sm text-[#4A6B52] mt-1">{fundoMapa ? "Foto de chegada registrada. Troque se ficou torta ou cortada." : "Da quina, celular alto, grande-angular e sem zoom, pegando o tatame inteiro. Primeira foto dispara o cronômetro."}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
              <label className={`${fundoMapa ? btnClaro : btnVerde} cursor-pointer ${busy ? "opacity-40 pointer-events-none" : ""}`}>
                {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />}
                {fundoMapa ? "Trocar foto ampla" : "Tirar foto ampla do tatame"}
                <input type="file" accept="image/*" capture="environment" className="hidden" disabled={busy}
                  onChange={(e) => { enviarFotoChegada(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              <label className={`${btnClaro} cursor-pointer ${busy ? "opacity-40 pointer-events-none" : ""}`}>
                <Images className="w-5 h-5" /> Anexar da galeria
                <input type="file" accept="image/*" className="hidden" disabled={busy}
                  onChange={(e) => { enviarFotoChegada(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </div>
            <p className="font-bold mt-5">2 · Largura e comprimento certinhos</p>
            <p className="text-sm text-[#4A6B52] mt-1">Meça com trena laser na primeira visita. A metragem calcula sozinha; se o professor falar a metragem, jogue direto no campo.</p>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <div><label className={labelCls}>Largura (m)</label>
                <input type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} className={inputCls} value={largura} onChange={(e) => mudarLargura(limparNumero(e.target.value))} placeholder="Ex.: 12,5" /></div>
              <div><label className={labelCls}>Comprimento (m)</label>
                <input type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} className={inputCls} value={comprimento} onChange={(e) => mudarComprimento(limparNumero(e.target.value))} placeholder="Ex.: 8" /></div>
            </div>
            <div className="mt-3"><label className={labelCls}>Metragem (m²){autoM2 && !metragemManual ? " · automática" : metragemManual ? " · área útil manual" : ""}</label>
              <input type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} className={inputCls} value={metragem} onChange={(e) => mudarMetragem(limparNumero(e.target.value))} placeholder="Ex.: 120" />
              {autoM2 ? <p className="text-xs text-[#4A6B52] mt-1.5">{fmtNum(largN)} × {fmtNum(compN)} m = <b>{fmtNum(autoM2)} m²</b>{metragemManual ? <> · ajustada à mão para a área útil (L/pilastras) — não muda sozinha. <button type="button" onClick={usarMetragemAuto} className="font-bold text-[#2E7D32] underline underline-offset-2">Usar {fmtNum(autoM2)} m²</button></> : " · preenche sozinha; se for em L, ajuste para a área útil."}</p> : null}
            </div>
            {modo !== "fases" && (sugCols || sugLins) && (
              <p className="text-sm text-[#33513A] mt-2">Grade sugerida: <b>{sugCols || ordem.colunas}×{sugLins || ordem.linhas}</b>{gradeMuda && jaTrabalhou ? " — não muda agora, já há zona trabalhada; só as medidas são salvas." : gradeMuda ? " — ao salvar, a grade é regenerada mantendo o L." : " — é a grade atual."}</p>
            )}
            <button className={`${btnClaro} mt-3`} disabled={busy} onClick={salvarMedidas}>
              <Check className="w-5 h-5" /> Salvar medidas{modo !== "fases" && gradeMuda && !jaTrabalhou ? " e ajustar grade" : ""}
            </button>
          </div>
        )}

        {ordem.status !== "concluida" && (
          <div className="mt-5 rounded-2xl border-2 border-[#2E7D32]/35 bg-[#EFF7EC] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-extrabold text-lg flex-1 min-w-[160px]">Serviço em fases</p>
              <div className="flex rounded-full bg-white border border-[#2E7D32]/30 p-1" role="group" aria-label="Modo de trabalho">
                {[["fases", "Fases"], ["enxuto", "Mapa"], ["detalhado", "Detalhado (POP)"]].map(([m, rotulo]) => (
                  <button key={m} disabled={busy} onClick={() => trocarModo(m)}
                    className={`min-h-[48px] px-3.5 rounded-full font-bold text-sm ${modo === m ? "bg-[#2E7D32] text-white" : "text-[#33513A]"}`}>{rotulo}</button>
                ))}
              </div>
            </div>
            {modo === "fases" ? (
              <>
                <p className="text-sm text-[#33513A] mt-2">
                  <b>Simples assim:</b> terminou a fase no tatame inteiro, toque no botão grande. Serpentina do fundo
                  para a entrada; na metade, o parceiro já entra atrás na fase seguinte.
                </p>
                <div className="grid gap-2.5 mt-4">
                  {FASES.map((f, i) => {
                    const feita = zonasAtivasMapa.length > 0 && zonasAtivasMapa.every((z) => (z.etapa_atual || 0) > i);
                    const atualFase = !feita && FASES.slice(0, i).every((_, j) => zonasAtivasMapa.every((z) => (z.etapa_atual || 0) > j));
                    const ultimaFeita = feita && (i === FASES.length - 1 || !zonasAtivasMapa.every((z) => (z.etapa_atual || 0) > i + 1));
                    const bloqueada = f.key === "excesso" && atualFase && contatoRestante > 0;
                    return (
                      <div key={f.key}>
                        <button disabled={busy || (!atualFase && !ultimaFeita) || bloqueada}
                          onClick={() => alternarFaseServico(i, !feita)}
                          className={`w-full min-h-[72px] rounded-2xl border-2 px-4 py-3 flex items-center gap-3 text-left transition active:scale-[0.99] disabled:opacity-45 ${feita ? "bg-[#2E7D32] border-[#2E7D32] text-white" : atualFase ? "bg-white border-[#2E7D32] shadow-[0_10px_28px_rgba(46,125,50,.18)]" : "bg-white/60 border-[#2E7D32]/20"}`}
                          aria-label={`${f.titulo}${feita ? ", concluída. Toque para desmarcar" : atualFase ? ". Toque ao terminar" : ", aguardando fase anterior"}`}>
                          <span className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center font-extrabold text-lg ${feita ? "bg-white text-[#2E7D32]" : atualFase ? "bg-[#2E7D32] text-white" : "bg-[#DCEBDA] text-[#33513A]"}`}>
                            {feita ? <Check className="w-6 h-6" /> : i + 1}
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="block font-extrabold text-lg leading-tight">{f.titulo}</span>
                            <span className={`block text-sm ${feita ? "text-emerald-100" : "text-[#4A6B52]"}`}>
                              {feita ? (ultimaFeita ? "Feita ✓ · toque para desmarcar" : "Feita ✓") : bloqueada ? `Aguarde o contato (${mmss(contatoRestante)})` : atualFase ? f.dica : "Aguardando a fase anterior"}
                            </span>
                          </span>
                        </button>
                        {(f.key === "desinfeccao" || f.key === "excesso") && contatoRestante !== null && (atualFase || feita) && (
                          <TimerContato restante={contatoRestante} className="mt-2" />
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="text-sm text-[#33513A] mt-3"><b>Fotos:</b> ampla da quina → 2ª ampla do lado oposto → cantinhos em close → extração/água turva → depois nos mesmos ângulos. Regra das laterais: aspiração geral primeiro; em tatame com laterais, limpar laterais/placas de parede e pilastras antes do piso final, para a sujeira não cair no tatame limpo. Depois, piso em serpentina do fundo para a entrada e retoque nas bordas no fim.</p>
              </>
            ) : modo === "enxuto" ? (
              <>
                <p className="text-sm text-[#33513A] mt-2">
                  <b>Mapa opcional:</b> escolha a fase e toque nos quadrantes prontos (ou “marcar todas”).
                </p>
                <ol className="text-sm text-[#33513A] mt-2 grid gap-1 list-decimal ml-5">
                  <li><b>Fotos:</b> ampla da quina (celular alto, grande-angular, sem zoom) → 2ª ampla do lado oposto/ligação dos pedaços → cantinhos, frestas, bordas e pilastras em close.</li>
                  <li><b>Sequência:</b> Regra das laterais: aspiração geral primeiro; em tatame com laterais, limpar laterais/placas de parede e pilastras antes do piso final, para a sujeira não cair no tatame limpo. Depois, piso em serpentina do fundo para a entrada e retoque nas bordas no fim.</li>
                  <li><b>Depois:</b> repita os mesmos ângulos do antes.</li>
                </ol>
                <div className="flex gap-2 mt-4 overflow-x-auto pb-1 -mx-1 px-1" role="tablist" aria-label="Fases do serviço">
                  {FASES.map((f, i) => {
                    const feitas = zonasAtivasMapa.filter((z) => (z.etapa_atual || 0) > i).length;
                    const completa = zonasAtivasMapa.length > 0 && feitas === zonasAtivasMapa.length;
                    return (
                      <button key={f.key} role="tab" aria-selected={i === faseIdx} disabled={busy}
                        onClick={() => setFaseSel(i)}
                        className={`shrink-0 min-h-[64px] px-4 rounded-2xl border-2 font-bold text-left active:scale-95 transition ${i === faseIdx ? "bg-[#2E7D32] text-white border-[#2E7D32]" : completa ? "bg-[#DCEBDA] text-[#1B4D22] border-[#2E7D32]/40" : "bg-white text-[#33513A] border-[#2E7D32]/25"}`}>
                        <span className="block text-sm">{i + 1}. {f.curto} {completa ? "✓" : ""}</span>
                        <span className={`block text-xs font-semibold ${i === faseIdx ? "text-emerald-100" : "text-[#4A6B52]"}`}>{feitas}/{zonasAtivasMapa.length} zonas</span>
                      </button>
                    );
                  })}
                </div>
                <p className="font-bold mt-3">{faseIdx + 1} · {fase.titulo} <span className="text-[#2E7D32]">({feitasNaFase}/{zonasAtivasMapa.length})</span></p>
                <p className="text-sm text-[#4A6B52]">{fase.dica} Toque no quadrante pronto no mapa abaixo; toque de novo para desmarcar.</p>
                {(fase.key === "desinfeccao" || fase.key === "excesso") && contatoRestante !== null && (
                  <TimerContato restante={contatoRestante} className="mt-3" />
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
                  <button className={btnVerde} disabled={busy || feitasNaFase === zonasAtivasMapa.length} onClick={() => marcarTodasNaFase(true)}>
                    <Check className="w-5 h-5" /> Marcar todas nesta fase
                  </button>
                  <button className={btnClaro} disabled={busy || feitasNaFase === 0} onClick={() => marcarTodasNaFase(false)}>
                    Desmarcar todas da fase
                  </button>
                </div>
              </>
            ) : (
              <p className="text-sm text-[#33513A] mt-2">Modo detalhado do POP: toque numa zona para abrir as 7 etapas dela, com foto obrigatória no antes, extração e depois. Os dados são os mesmos do modo enxuto.</p>
            )}
          </div>
        )}

        {modo === "fases" && fundoMapa && !editandoFormato && (
          <img src={fundoMapa} alt="Foto ampla do tatame na chegada" className="mt-5 w-full max-h-72 object-cover rounded-3xl" />
        )}
        {(modo !== "fases" || editandoFormato) && (
        <div className="relative mt-5 rounded-3xl overflow-hidden">
          {fundoMapa && <img src={fundoMapa} alt="Foto ampla do tatame na chegada" className="absolute inset-0 w-full h-full object-cover" />}
          {fundoMapa && <span className="absolute inset-0 bg-black/15" />}
        <div className={`relative grid gap-1.5 sm:gap-2 ${fundoMapa ? "p-1.5 sm:p-2" : ""}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
          {zonas.map((z) => {
            const fz = fotosPorZona[z.id] || {};
            const thumb = !fundoMapa && z.estado !== "desativada" ? (fz.depois || fz.durante || fz.antes) : null;
            const temFoto = Boolean(fz.antes || fz.durante || fz.depois);
            const sobreFoto = fundoMapa
              ? z.estado === "desativada" ? "bg-black/45 border-dashed border-white/70 text-white/80"
              : (modo === "enxuto" ? (z.etapa_atual || 0) > faseIdx : z.estado === "conferida") ? "bg-[#2E7D32]/75 text-white border-white/80 backdrop-blur-[1px]"
              : (modo === "enxuto" ? (z.etapa_atual || 0) < faseIdx : (z.etapa_atual || 0) > 0) ? "bg-amber-300/75 text-amber-950 border-white/80 backdrop-blur-[1px]"
              : "bg-white/30 text-white border-white/80 backdrop-blur-[1px]"
              : null;
            return (
            <button key={z.id} disabled={busy} onClick={() => tocarZona(z)}
              className={`relative overflow-hidden aspect-square min-h-[56px] rounded-xl border-2 font-bold text-sm sm:text-base flex flex-col items-center justify-center ${sobreFoto || (thumb ? "text-white border-[#2E7D32]" : cor(z))} active:scale-95 transition`}
              aria-label={`Zona ${z.codigo}, ${z.estado}${temFoto ? ", com foto, pedaço mapeado" : ""}`}>
              {thumb && <img src={thumb} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />}
              {thumb && <span className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-black/25" />}
              <span className="relative drop-shadow">{z.estado === "desativada" ? "✕" : z.codigo}</span>
              <span className="relative flex items-center gap-1">
                {modo === "enxuto" && (z.etapa_atual || 0) > faseIdx ? <Check className="w-4 h-4" />
                  : z.estado === "conferida" ? <Lock className="w-3.5 h-3.5" />
                  : (z.etapa_atual || 0) > 0 ? <span className="text-[10px] font-semibold drop-shadow">{Math.min(z.etapa_atual, 6)}/6</span> : null}
                {temFoto && <Camera className="w-3.5 h-3.5" />}
              </span>
              {temFoto && (
                <span className="relative flex gap-1 mt-0.5" aria-hidden="true">
                  {["antes", "durante", "depois"].map((t) => (
                    <i key={t} className={`w-1.5 h-1.5 rounded-full ${fz[t] ? "bg-emerald-300" : "bg-white/40"}`} />
                  ))}
                </span>
              )}
            </button>
            );
          })}
        </div>
        </div>
        )}
        {fundoMapa && modo !== "fases" && <p className="text-xs text-[#4A6B52] mt-2">Foto ampla da chegada ao fundo, grade por cima: verde = pronta na fase, âmbar = atrás na fase, claro = esperando a fase, escuro com ✕ = fora do tatame.</p>}

        {modo !== "detalhado" && ordem.status !== "concluida" && (
          <div className="mt-5 rounded-2xl border border-[#2E7D32]/25 bg-white/70 p-4">
            <p className="font-extrabold">Fotos essenciais do serviço</p>
            <p className="text-sm text-[#4A6B52] mt-1">Poucas e boas, câmera ou galeria. A 1ª ampla é a foto de chegada acima; complete o roteiro aqui.</p>
            <div className="grid gap-3 mt-3">
              {FOTOS_ESSENCIAIS.map((slot) => {
                const doTipo = fotosGerais.filter((f) => f.tipo === slot.tipo);
                return (
                  <div key={slot.tipo} className="rounded-2xl bg-white border border-[#2E7D32]/20 p-3">
                    <p className="font-bold">{slot.titulo} {doTipo.length ? <span className="text-[#2E7D32]">✓ {doTipo.length}</span> : ""}</p>
                    <p className="text-sm text-[#4A6B52]">{slot.dica}</p>
                    {doTipo.length > 0 && (
                      <div className="flex gap-2 mt-2 overflow-x-auto pb-1">
                        {doTipo.map((f) => f.signed && (
                          <img key={f.id} src={f.signed} alt={slot.titulo} loading="lazy" className="w-20 h-16 object-cover rounded-xl border-2 border-[#2E7D32]/40 shrink-0" />
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2.5 mt-2.5">
                      <label className={`${btnClaro} cursor-pointer ${busy ? "opacity-40 pointer-events-none" : ""}`}>
                        {enviandoFoto === slot.tipo ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />} Tirar foto
                        <input type="file" accept="image/*" capture="environment" className="hidden" disabled={busy}
                          onChange={(e) => { enviarFotoEssencial(slot.tipo, e.target.files?.[0]); e.target.value = ""; }} />
                      </label>
                      <label className={`${btnClaro} cursor-pointer ${busy ? "opacity-40 pointer-events-none" : ""}`}>
                        <Images className="w-5 h-5" /> Galeria
                        <input type="file" accept="image/*" className="hidden" disabled={busy}
                          onChange={(e) => { enviarFotoEssencial(slot.tipo, e.target.files?.[0]); e.target.value = ""; }} />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {editandoFormato && <p className="text-sm text-[#33513A] bg-[#E7F4E4] border border-[#2E7D32]/25 rounded-2xl px-4 py-3 mt-4">Editando formato: toque nas células onde <b>não há tatame</b> (pedaço menor do L, pilar, porta) para tirar do mapa. Toque de novo para voltar. Zona já trabalhada não sai.</p>}
        <div className="grid gap-3 mt-6">
          {ordem.status !== "concluida" && (
            <button className={btnClaro} disabled={busy} onClick={() => { if (modo === "fases" && !editandoFormato) trocarModo("enxuto"); setEditandoFormato((v) => !v); }}>
              {editandoFormato ? <Check className="w-5 h-5" /> : <ClipboardList className="w-5 h-5" />}
              {editandoFormato ? "Pronto — formato salvo" : "Mapa / formato em L (opcional)"}
            </button>
          )}
          {progresso === 100 && ordem.status !== "concluida" && (
            <button className={btnVerde} onClick={onFechamento}><Check className="w-5 h-5" /> Fases 100% — fechamento e assinatura</button>
          )}
          {progresso < 100 && ordem.status !== "concluida" && (
            <p className="text-center text-sm text-[#4A6B52]">O fechamento libera quando a secagem/conferência estiver feita.</p>
          )}
          {ordem.status === "concluida" && (
            <button className={btnVerde} onClick={onRelatorio}><Printer className="w-5 h-5" /> Ver relatório</button>
          )}
          <button className={`${btnClaro} !text-red-700 !border-red-300`} disabled={busy} onClick={onExcluir}>
            <Trash2 className="w-5 h-5" /> Excluir esta ordem
          </button>
        </div>
      </div>
    </section>
  );
}

function Zona({ ordem, zona, etapasFeitas, fotosZona = {}, now, user, pasta, busy, setBusy, setErro, setAviso, onPrimeiraFoto, onVoltar, onAtualizar }) {
  const [arquivos, setArquivos] = useState({}); // etapaIdx -> File
  const [tamanhos, setTamanhos] = useState({});
  const [previews, setPreviews] = useState({}); // etapaIdx -> objectURL local imediato
  const [erroLocal, setErroLocal] = useState("");
  const [statusFoto, setStatusFoto] = useState(""); // enviando/registrada, visivel na etapa
  const irParaEtapa = (idx) => {
    document.getElementById(`etapa-campo-${idx}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  // Retoma foto pendente salva no aparelho (reload voltando da camera)
  useEffect(() => {
    let vivo = true;
    (async () => {
      const pend = await idbFoto("get", `${zona.id}-${atual}`);
      if (!vivo || !pend?.blob || atual > 6 || !ETAPAS[atual]?.foto) return;
      const f = new File([pend.blob], "foto-pendente.jpg", { type: pend.blob.type || "image/jpeg" });
      setArquivos((a) => ({ ...a, [atual]: f }));
      try { setPreviews((p) => ({ ...p, [atual]: URL.createObjectURL(f) })); } catch {}
      setStatusFoto("Foto recuperada do aparelho — enviando de novo…");
      concluirEtapa(atual, f);
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zona.id]);
  const feitaKeys = new Set(etapasFeitas.map((e) => e.etapa));
  const atual = zona.etapa_atual || 0;
  const contatoSeg = ordem.contato_minimo_seg ?? 600;
  const contatoInicioMs = zona.contato_iniciado_em ? new Date(zona.contato_iniciado_em).getTime() : null;
  const contatoRestante = contatoInicioMs
    ? Math.max(0, contatoSeg - Math.floor((now - contatoInicioMs) / 1000))
    : null;
  useApitoContato(contatoInicioMs, contatoRestante, () =>
    setAviso(`⏰ Tempo de contato da zona ${zona.codigo} concluído — remoção do excesso liberada ✓`));

  const concluirEtapa = async (idx, fileParam) => {
    const etapa = ETAPAS[idx];
    if (idx !== atual) return;
    if (etapa.key === "excesso" && contatoRestante > 0) {
      setErro(`Tempo de contato ainda correndo: faltam ${mmss(contatoRestante)}. A remoção do excesso libera ao zerar.`);
      return;
    }
    const file = fileParam || arquivos[idx];
    if (etapa.foto && !file) { setErro(`Etapa “${etapa.titulo}” exige foto. Tire a foto para concluir.`); return; }
    if (etapa.key === "desinfeccao") prepararAudioContato();
    if (file) onPrimeiraFoto?.(); // primeira foto dispara o cronômetro do serviço
    setBusy(true); setErro(""); setErroLocal("");
    if (file) {
      setStatusFoto("Foto tirada ✓ Enviando e registrando a etapa…");
      idbFoto("put", `${zona.id}-${idx}`, { blob: file, em: Date.now() });
    }
    try {
      let fotoPath = null;
      // Idempotencia: se a etapa ja foi gravada (ex.: pagina recarregou
      // no meio), nao duplica foto nem etapa — so avanca o ponteiro.
      const { data: jaFeita } = await supabase.from("etapas_zona").select("*").eq("zona_id", zona.id).eq("etapa", etapa.key).maybeSingle();
      if (jaFeita) fotoPath = jaFeita.foto_url;
      else if (file) {
        const { blob, antes, depois } = await comprimirFoto(file);
        fotoPath = `${pasta}/${etapa.key}-${Date.now()}.jpg`;
        const { error: upErr } = await supabase.storage.from(BUCKET).upload(fotoPath, blob, { contentType: "image/jpeg", upsert: false });
        if (upErr) throw upErr;
        setTamanhos((t) => ({ ...t, [idx]: `${fmtKB(antes)} → ${fmtKB(depois)}` }));
        const { error: fErr } = await supabase.from("fotos_servico").insert({
          ordem_id: ordem.id, zona_id: zona.id, tipo: etapa.foto || "durante", url: fotoPath, tirada_em: new Date().toISOString(),
        });
        if (fErr) throw fErr;
      }
      const { error: eErr } = await supabase.from("etapas_zona").upsert({
        zona_id: zona.id, etapa: etapa.key, feita_em: new Date().toISOString(), feita_por: user?.email || null, foto_url: fotoPath,
      }, { onConflict: "zona_id,etapa" });
      if (eErr) throw eErr;
      const patch = { etapa_atual: idx + 1, estado: idx === 6 ? "conferida" : "em_andamento" };
      if (etapa.key === "desinfeccao") patch.contato_iniciado_em = new Date().toISOString();
      if (idx === 6) patch.concluida_em = new Date().toISOString();
      const { data: zNova, error: zErr } = await supabase.from("zonas").update(patch).eq("id", zona.id).select().single();
      if (zErr) throw zErr;
      const { data: feitas } = await supabase.from("etapas_zona").select("*").eq("zona_id", zona.id).order("feita_em");
      idbFoto("delete", `${zona.id}-${idx}`);
      setStatusFoto(idx === 6 ? "Foto registrada ✓ Zona conferida." : `Foto registrada ✓ Etapa ${idx + 1} feita — próxima: ${ETAPAS[idx + 1].titulo}.`);
      setAviso(idx === 6 ? `Zona ${zona.codigo} conferida e travada. ✓` : `Etapa “${etapa.titulo}” registrada na zona ${zona.codigo}. Próxima: ${ETAPAS[idx + 1].titulo}.`);
      await onAtualizar(zNova, feitas || []);
      if (idx === 6) onVoltar();
      else setTimeout(() => irParaEtapa(idx + 1), 350);
    } catch (e) {
      const msg = `Não foi possível registrar a etapa: ${e.message || e}. A foto ficou salva no aparelho — toque em “Tentar enviar de novo”.`;
      setErro(msg); setErroLocal(msg); setStatusFoto("");
      setTimeout(() => irParaEtapa(idx), 100);
    }
    finally { setBusy(false); }
  };

  return (
    <section className={card}>
      <button onClick={onVoltar} className="inline-flex items-center gap-1 text-sm font-semibold text-[#2E7D32] mb-4"><ArrowLeft className="w-4 h-4" /> Mapa de zonas</button>
      <h2 className="text-2xl font-extrabold tracking-tight">Zona {zona.codigo}</h2>
      <p className="text-sm text-[#4A6B52] mb-2">{ordem.academia_nome} · etapa {Math.min(atual + 1, 7)} de 7</p>
      {erroLocal && <div className="mb-4 rounded-2xl bg-red-50 border border-red-300 text-red-800 px-4 py-3 text-sm font-semibold" role="alert">{erroLocal}</div>}
      {statusFoto && !erroLocal && <div className="mb-4 rounded-2xl bg-[#E7F4E4] border border-[#2E7D32]/40 text-[#1B4D22] px-4 py-3 text-sm font-semibold">{statusFoto}</div>}
      {(fotosZona.antes || fotosZona.durante || fotosZona.depois) && (
        <div className="flex gap-2 mb-4">
          {[["antes", "Antes"], ["durante", "Extração"], ["depois", "Depois"]].filter(([t]) => fotosZona[t]).map(([t, rotulo]) => (
            <figure key={t} className="w-20 shrink-0">
              <img src={fotosZona[t]} alt={`Zona ${zona.codigo} — ${rotulo.toLowerCase()}`} loading="lazy" className="w-20 h-16 object-cover rounded-xl border-2 border-[#2E7D32]/40" />
              <figcaption className="text-[11px] font-semibold text-center text-[#2E7D32] mt-1">📷 {rotulo} · mapeado</figcaption>
            </figure>
          ))}
        </div>
      )}
      {contatoRestante !== null && atual <= 4 && (
        <TimerContato restante={contatoRestante} className="mb-4" />
      )}
      <ol className="grid gap-3">
        {ETAPAS.map((etapa, idx) => {
          const feita = feitaKeys.has(etapa.key) || idx < atual;
          const ativa = idx === atual;
          const bloqueadaContato = etapa.key === "excesso" && ativa && contatoRestante > 0;
          return (
            <li key={etapa.key} id={`etapa-campo-${idx}`} className={`scroll-mt-28 rounded-2xl border p-4 ${feita ? "bg-[#E7F4E4] border-[#2E7D32]/30" : ativa ? "bg-white border-[#2E7D32] shadow-[0_10px_28px_rgba(46,125,50,.16)]" : "bg-white/50 border-[#2E7D32]/10 opacity-60"}`}>
              <div className="flex items-start gap-3">
                <span className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center font-extrabold ${feita ? "bg-[#2E7D32] text-white" : "bg-[#DCEBDA] text-[#33513A]"}`}>
                  {feita ? <Check className="w-5 h-5" /> : idx + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-bold leading-snug">{etapa.titulo}</p>
                  {etapa.foto && <p className="text-xs text-[#4A6B52] mt-0.5">{etapa.fotoLabel}</p>}
                  {etapa.foto && (previews[idx] || fotosZona[etapa.foto]) && (
                    <div className="flex items-center gap-2.5 mt-2">
                      <img src={previews[idx] || fotosZona[etapa.foto]} alt={`Foto da zona ${zona.codigo} — ${etapa.titulo}`} className="w-16 h-12 object-cover rounded-xl border-2 border-[#2E7D32]/40 shrink-0" />
                      <span className="text-xs font-bold text-[#2E7D32]">📷 Pedaço mapeado{feita ? " · etapa registrada" : " · enviando…"}</span>
                    </div>
                  )}
                  {tamanhos[idx] && <p className="text-xs text-[#2E7D32] font-semibold mt-1">Foto comprimida no aparelho: {tamanhos[idx]}</p>}
                  {ativa && (
                    <div className="grid gap-2.5 mt-3">
                      {etapa.foto && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className={`${btnClaro} cursor-pointer`}>
                            <Camera className="w-5 h-5" /> {busy ? "Enviando foto…" : arquivos[idx] ? `Foto pronta (${fmtKB(arquivos[idx].size)}) — trocar` : "Tirar foto e concluir etapa"}
                            <input type="file" accept="image/*" capture="environment" className="hidden"
                              onChange={(e) => { const f = e.target.files?.[0]; if (f) { setArquivos((a) => ({ ...a, [idx]: f })); try { setPreviews((p) => ({ ...p, [idx]: URL.createObjectURL(f) })); } catch {} concluirEtapa(idx, f); } e.target.value = ""; }} />
                          </label>
                          <label className={`${btnClaro} cursor-pointer`}>
                            <Images className="w-5 h-5" /> Anexar da galeria
                            <input type="file" accept="image/*" className="hidden"
                              onChange={(e) => { const f = e.target.files?.[0]; if (f) { setArquivos((a) => ({ ...a, [idx]: f })); try { setPreviews((p) => ({ ...p, [idx]: URL.createObjectURL(f) })); } catch {} concluirEtapa(idx, f); } e.target.value = ""; }} />
                          </label>
                        </div>
                      )}
                      <button className={btnVerde} disabled={busy || bloqueadaContato || (etapa.foto && !arquivos[idx])} onClick={() => concluirEtapa(idx)}>
                        {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
                        {bloqueadaContato ? `Aguarde o contato (${mmss(contatoRestante)})` : etapa.foto && !arquivos[idx] ? "Foto obrigatória para concluir" : arquivos[idx] && erroLocal ? "Tentar enviar de novo" : "Concluir etapa"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="sticky bottom-3 mt-4 z-10">
        {atual < 7 ? (
          <button className={btnVerde} onClick={() => irParaEtapa(atual)}>
            <ArrowDown className="w-5 h-5" /> Etapa {atual + 1} de 7: {ETAPAS[atual].titulo}
          </button>
        ) : (
          <button className={btnVerde} onClick={onVoltar}>
            <Check className="w-5 h-5" /> Zona conferida — voltar ao mapa e ir para a próxima zona
          </button>
        )}
      </div>
    </section>
  );
}

function Fechamento({ ordem, now, pasta, busy, setBusy, setErro, onVoltar, onConcluida }) {
  const [nome, setNome] = useState(ordem.responsavel_nome || "");
  const [cargo, setCargo] = useState(ordem.responsavel_cargo || "");
  const canvasRef = useRef(null);
  const desenhando = useRef(false);
  const [assinou, setAssinou] = useState(false);

  useEffect(() => {
    const c = canvasRef.current;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = "#14261A"; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.lineJoin = "round";
  }, []);

  const pos = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    const src = e.touches?.[0] || e;
    return { x: ((src.clientX - r.left) / r.width) * canvasRef.current.width, y: ((src.clientY - r.top) / r.height) * canvasRef.current.height };
  };
  const inicio = (e) => { e.preventDefault(); desenhando.current = true; const p = pos(e); const ctx = canvasRef.current.getContext("2d"); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
  const move = (e) => { if (!desenhando.current) return; e.preventDefault(); const p = pos(e); const ctx = canvasRef.current.getContext("2d"); ctx.lineTo(p.x, p.y); ctx.stroke(); setAssinou(true); };
  const fim = () => { desenhando.current = false; };
  const limpar = () => {
    const c = canvasRef.current; const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); setAssinou(false);
  };

  const concluir = async () => {
    if (!nome.trim()) { setErro("Informe o nome do responsável da academia."); return; }
    if (!assinou) { setErro("Peça a assinatura do responsável na tela."); return; }
    setBusy(true); setErro("");
    try {
      const blob = await new Promise((res) => canvasRef.current.toBlob(res, "image/png"));
      const path = `${pasta}/assinatura.png`;
      const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/png", upsert: true });
      if (upErr) throw upErr;
      const agora = new Date().toISOString();
      const { data, error } = await supabase.from("ordens_servico").update({
        status: "concluida", concluida_em: agora,
        // Assinatura para o cronômetro: pausa aberta é encerrada aqui.
        cronometro_pausado_em: null,
        cronometro_pausa_total_seg: (ordem.cronometro_pausa_total_seg || 0) + (ordem.cronometro_pausado_em ? Math.max(0, Math.floor((Date.now() - new Date(ordem.cronometro_pausado_em).getTime()) / 1000)) : 0),
        responsavel_nome: nome.trim(), responsavel_cargo: cargo.trim() || null, assinatura_url: path,
      }).eq("id", ordem.id).select().single();
      if (error) throw error;
      if (ordem.academia_id) {
        await supabase.from("academias").update({ ultima_higienizacao: agora, status_selo: "Ativo" }).eq("id", ordem.academia_id);
      }
      await supabase.from("relatorios").insert({ ordem_id: ordem.id, canal: "manual", enviado_em: null }).then(() => {}, () => {});
      onConcluida(data);
    } catch (e) { setErro(`Não foi possível concluir: ${e.message || e}`); }
    finally { setBusy(false); }
  };

  return (
    <section className={card}>
      <button onClick={onVoltar} className="inline-flex items-center gap-1 text-sm font-semibold text-[#2E7D32] mb-4"><ArrowLeft className="w-4 h-4" /> Voltar</button>
      <h2 className="text-2xl font-extrabold tracking-tight mb-1">Fechamento</h2>
      <p className="text-sm text-[#4A6B52] mb-5">Mapa 100% conferido em {ordem.academia_nome}. Responsável assina na tela:</p>
      {duracaoServicoSeg(ordem, now) !== null && (
        <div className="rounded-2xl bg-[#1B3A1F] text-white px-4 py-3 mb-5 flex items-center gap-3">
          <Timer className="w-6 h-6 text-emerald-300 shrink-0" />
          <p className="text-sm">Tempo de serviço até aqui: <b className="text-lg tabular-nums">{relogioServico(duracaoServicoSeg(ordem, now))}</b>
            <span className="block text-emerald-200 text-xs">A assinatura para o cronômetro e a duração entra no relatório.</span></p>
        </div>
      )}
      <div className="grid gap-4">
        <div><label className={labelCls}>Nome do responsável</label>
          <input className={inputCls} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome de quem acompanhou" /></div>
        <div><label className={labelCls}>Cargo</label>
          <input className={inputCls} value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Ex.: coordenador, professor, gerente" /></div>
        <div>
          <label className={labelCls}>Assinatura (dedo ou mouse)</label>
          <canvas ref={canvasRef} width={720} height={260}
            className="w-full h-[180px] rounded-2xl border-2 border-dashed border-[#2E7D32]/40 bg-white touch-none"
            onMouseDown={inicio} onMouseMove={move} onMouseUp={fim} onMouseLeave={fim}
            onTouchStart={inicio} onTouchMove={move} onTouchEnd={fim} />
          <button className="mt-2 text-sm font-semibold text-[#2E7D32]" onClick={limpar}>Limpar assinatura</button>
        </div>
        <button className={btnVerde} disabled={busy} onClick={concluir}>
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />} Concluir ordem e atualizar selo
        </button>
      </div>
    </section>
  );
}

function Relatorio({ ordem, zonas, academias, onVoltar, setErro }) {
  const [fotos, setFotos] = useState([]);
  const [etapas, setEtapas] = useState([]);
  const [assinatura, setAssinatura] = useState(null);
  const academia = academias.find((a) => String(a.id) === String(ordem.academia_id));
  const tituloDoc = `${ordem.academia_nome} — Relatório final de higienização — ${fmtDataCurta(ordem.concluida_em || ordem.data_agendada)}`;
  useEffect(() => {
    const anterior = document.title;
    document.title = tituloDoc;
    return () => { document.title = anterior; };
  }, [tituloDoc]);

  useEffect(() => {
    (async () => {
      try {
        const { data: f } = await supabase.from("fotos_servico").select("*").eq("ordem_id", ordem.id).order("tirada_em");
        const comUrl = await Promise.all((f || []).map(async (x) => ({ ...x, signed: await signedUrl(x.url) })));
        setFotos(comUrl);
        const zonaIds = zonas.map((z) => z.id);
        if (zonaIds.length) {
          const { data: e } = await supabase.from("etapas_zona").select("*").in("zona_id", zonaIds).order("feita_em");
          setEtapas(e || []);
        }
        setAssinatura(await signedUrl(ordem.assinatura_url));
      } catch (e) { setErro(e.message || String(e)); }
    })();
  }, [ordem, zonas, setErro]);

  const porZona = useMemo(() => {
    const m = {};
    for (const z of zonas) m[z.id] = { zona: z, antes: null, depois: null, contatoMin: null };
    for (const f of fotos) {
      if (!m[f.zona_id]) continue;
      if (f.tipo === "antes") m[f.zona_id].antes = f;
      if (f.tipo === "depois") m[f.zona_id].depois = f;
    }
    for (const z of zonas) {
      const exc = etapas.find((e) => e.zona_id === z.id && e.etapa === "excesso");
      if (z.contato_iniciado_em && exc?.feita_em) {
        m[z.id].contatoMin = Math.max(0, Math.round((new Date(exc.feita_em) - new Date(z.contato_iniciado_em)) / 60000));
      }
    }
    return Object.values(m);
  }, [zonas, fotos, etapas]);

  const seloLink = academia?.slug ? `https://grbiosport.com.br/selo/${academia.slug}` : null;
  const freqDias = Number(academia?.frequencia_dias) > 0 ? Number(academia.frequencia_dias) : 30;
  const baseData = ordem.concluida_em || ordem.data_agendada;
  const proximaData = baseData ? new Date(new Date(baseData).getTime() + freqDias * 86400000) : null;
  const duracaoSeg = duracaoServicoSeg(ordem, Date.now());
  const whatsTexto = encodeURIComponent(
    `Olá! ${tituloDoc}. ` +
    `A higienização foi concluída pela GR BioSport, com todas as fases conferidas e fotos de antes/depois no relatório.` +
    (duracaoServicoSeg(ordem, Date.now()) !== null ? ` Tempo de serviço: ${fmtDuracao(duracaoServicoSeg(ordem, Date.now()))}.` : "") +
    (proximaData ? ` Próxima higienização recomendada: ${fmtDataCurta(proximaData.toISOString())}.` : "") +
    (seloLink ? ` Selo de biossegurança verificável: ${seloLink}` : "")
  );

  return (
    <section>
      <div className="no-print flex flex-wrap gap-3 mb-5">
        <button onClick={onVoltar} className={`${btnClaro} !w-auto flex-1`}><ArrowLeft className="w-5 h-5" /> Voltar</button>
        <button onClick={() => window.print()} className={`${btnVerde} !w-auto flex-1`}><Printer className="w-5 h-5" /> Imprimir / salvar PDF</button>
        <a href={`https://wa.me/?text=${whatsTexto}`} target="_blank" rel="noreferrer" className={`${btnClaro} !w-auto flex-1`}><Share2 className="w-5 h-5" /> WhatsApp</a>
      </div>

      <article className={`${card} print-area`}>
        <div className="flex items-center gap-3 border-b border-[#2E7D32]/15 pb-4">
          <Logo size={56} />
          <div>
            <p className="font-extrabold text-xl tracking-tight">GR BioSport</p>
            <p className="text-sm text-[#4A6B52]" style={{ fontFamily: "'Cormorant Garamond',serif", fontStyle: "italic", fontSize: 17 }}>Biossegurança e higienização esportiva</p>
          </div>
        </div>
        <h2 className="text-2xl font-extrabold tracking-tight mt-5">{tituloDoc}</h2>
        <p className="text-sm text-[#4A6B52] mt-1">
          Superfície: {ordem.superficie || "Lona/vinil"}{ordem.largura_m && ordem.comprimento_m ? ` · ${String(ordem.largura_m).replace(".", ",")}×${String(ordem.comprimento_m).replace(".", ",")} m` : ""}{ordem.metragem_m2 ? ` · ${ordem.metragem_m2} m²` : ""} · tempo de contato mínimo de {Math.round((ordem.contato_minimo_seg || 600) / 60)} min
          {ordem.iniciada_em ? ` · início ${fmtData(ordem.iniciada_em)}` : ""}{ordem.concluida_em ? ` · término ${fmtData(ordem.concluida_em)}` : ""}
          {duracaoServicoSeg(ordem, Date.now()) !== null ? <> · <b>tempo de serviço: {fmtDuracao(duracaoServicoSeg(ordem, Date.now()))}</b></> : ""}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-5 evitar-quebra">
          {[
            ["Área higienizada", ordem.metragem_m2 ? `${String(ordem.metragem_m2).replace(".", ",")} m²` : "—"],
            ["Duração do serviço", duracaoSeg !== null ? fmtDuracao(duracaoSeg) : "—"],
            ["Tempo de contato", `${Math.round((ordem.contato_minimo_seg || 600) / 60)} min mínimo`],
            ["Próxima higienização recomendada", proximaData ? fmtDataCurta(proximaData.toISOString()) : "—"],
          ].map(([rotulo, valor]) => (
            <div key={rotulo} className="rounded-2xl bg-[#EAF3E6] border border-[#2E7D32]/15 px-3.5 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#4A6B52]">{rotulo}</p>
              <p className="font-extrabold text-[#1B3A1F] mt-0.5">{valor}</p>
            </div>
          ))}
        </div>

        {(() => { const pano = [...fotos].reverse().find((f) => f.tipo === "panoramica"); return pano?.signed ? (
          <figure className="mt-6">
            <img src={pano.signed} alt="Foto ampla do tatame na chegada" className="w-full aspect-[16/9] object-cover rounded-2xl" />
            <figcaption className="text-xs text-center text-[#4A6B52] mt-1">Foto ampla na chegada</figcaption>
          </figure>
        ) : null; })()}


        <h3 className="font-bold mt-6 mb-2">Fases concluídas</h3>
        <ol className="text-sm text-[#33513A] grid sm:grid-cols-2 gap-1.5">
          {FASES.map((f, i) => <li key={f.key} className="flex items-center gap-2 rounded-xl bg-[#F2F8F0] px-3 py-2"><Check className="w-4 h-4 shrink-0 text-[#2E7D32]" /> {i + 1}. {f.titulo}</li>)}
        </ol>
        <p className="text-sm text-[#4A6B52] mt-2">Regra das laterais: aspiração geral primeiro; em tatame com laterais, limpar laterais/placas de parede e pilastras antes do piso final, para a sujeira não cair no tatame limpo. Depois, piso em serpentina do fundo para a entrada e retoque nas bordas no fim. Frestas, emendas e bordas em todas as fases.</p>
        {FOTOS_ESSENCIAIS.some((slot) => fotos.some((f) => !f.zona_id && f.tipo === slot.tipo && f.signed)) && (
          <>
            <h3 className="font-bold mt-6 mb-3">Fotos do serviço</h3>
            <div className="grid gap-5">
              {FOTOS_ESSENCIAIS.map((slot) => {
                const doTipo = fotos.filter((f) => !f.zona_id && f.tipo === slot.tipo && f.signed);
                if (!doTipo.length) return null;
                return (
                  <figure key={slot.tipo}>
                    <figcaption className="text-sm font-bold mb-1.5">{slot.titulo}</figcaption>
                    <div className="grid grid-cols-2 gap-2">
                      {doTipo.map((f) => <img key={f.id} src={f.signed} alt={slot.titulo} className="w-full aspect-[4/3] object-cover rounded-2xl" />)}
                    </div>
                  </figure>
                );
              })}
            </div>
          </>
        )}

        {porZona.some((p) => p.antes || p.depois || p.contatoMin !== null) && (
          <>
            <h3 className="font-bold mt-6 mb-3">Antes / depois</h3>
            <div className="grid gap-5">
              {porZona.filter((p) => p.antes || p.depois).map((p) => (
                <figure key={p.zona.id}>
                  {p.contatoMin !== null && <figcaption className="text-sm font-bold mb-1.5">Tempo de contato cumprido: {p.contatoMin} min</figcaption>}
                  <div className="grid grid-cols-2 gap-2">
                    {p.antes?.signed && <div><img src={p.antes.signed} alt="Antes da higienização" className="w-full aspect-[4/3] object-cover rounded-2xl" /><p className="text-xs text-center text-[#4A6B52] mt-1">Antes</p></div>}
                    {p.depois?.signed && <div><img src={p.depois.signed} alt="Depois da higienização" className="w-full aspect-[4/3] object-cover rounded-2xl" /><p className="text-xs text-center text-[#4A6B52] mt-1">Depois</p></div>}
                  </div>
                </figure>
              ))}
            </div>
          </>
        )}

        {(ordem.responsavel_nome || assinatura) && (
          <div className="mt-8 border-t border-[#2E7D32]/15 pt-4">
            {assinatura && <img src={assinatura} alt="Assinatura do responsável" className="h-20 object-contain" />}
            <p className="text-sm mt-1"><b>{ordem.responsavel_nome}</b>{ordem.responsavel_cargo ? ` · ${ordem.responsavel_cargo}` : ""}</p>
            <p className="text-xs text-[#4A6B52]">Responsável pela academia — conferência do serviço{ordem.concluida_em ? ` em ${fmtData(ordem.concluida_em)}` : ""}.</p>
          </div>
        )}
        {ordem.observacoes && (
          <div className="mt-6 evitar-quebra">
            <h3 className="font-bold mb-1.5">Observações</h3>
            <p className="text-sm text-[#33513A] whitespace-pre-wrap">{ordem.observacoes}</p>
          </div>
        )}
        <div className="mt-8 rounded-2xl bg-[#1B3A1F] text-white p-5 flex flex-wrap items-center gap-5 evitar-quebra">
          {seloLink && <img src={`https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=12&data=${encodeURIComponent(seloLink)}`} alt="QR Code do selo de biossegurança" className="w-28 h-28 rounded-xl bg-white" />}
          <div className="min-w-[220px] flex-1">
            <p className="font-extrabold text-lg">Selo de biossegurança GR BioSport</p>
            <p className="text-sm text-white/85 mt-1">Aponte a câmera para o QR Code e confira a última higienização{proximaData ? <> · válido até <b>{fmtDataCurta(proximaData.toISOString())}</b></> : ""}.</p>
            <p className="text-sm mt-2">Próxima higienização recomendada: <b>{proximaData ? fmtDataCurta(proximaData.toISOString()) : "a agendar"}</b> (a cada {freqDias} dias).</p>
            {seloLink && <p className="text-xs text-white/70 mt-2 break-all">{seloLink}</p>}
          </div>
        </div>
      </article>
    </section>
  );
}

function Galeria({ academias, onVoltar, setErro }) {
  const [filtro, setFiltro] = useState("todas");
  const [grupos, setGrupos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const { data: ordens, error } = await supabase.from("ordens_servico")
          .select("id,academia_id,academia_nome,data_agendada,concluida_em,status")
          .order("data_agendada", { ascending: false }).limit(60);
        if (error) throw error;
        const filtradas = (ordens || []).filter((o) =>
          filtro === "todas" || String(o.academia_id) === String(filtro) || o.academia_nome === filtro);
        const ids = filtradas.map((o) => o.id);
        let fotos = [];
        if (ids.length) {
          const { data } = await supabase.from("fotos_servico").select("*").in("ordem_id", ids).order("tirada_em");
          fotos = await Promise.all((data || []).map(async (f) => ({ ...f, signed: await signedUrl(f.url) })));
        }
        const { data: zonasData } = ids.length
          ? await supabase.from("zonas").select("id,codigo,ordem_id").in("ordem_id", ids)
          : { data: [] };
        const codigoZona = Object.fromEntries((zonasData || []).map((z) => [z.id, z.codigo]));
        setGrupos(filtradas.map((o) => {
          const doServico = fotos.filter((f) => f.ordem_id === o.id);
          const porZona = {};
          for (const f of doServico) {
            const cod = codigoZona[f.zona_id] || "geral";
            porZona[cod] = porZona[cod] || {};
            porZona[cod][f.tipo] = f;
          }
          return { ordem: o, pares: Object.entries(porZona).sort(([a], [b]) => a.localeCompare(b, "pt-BR", { numeric: true })) };
        }).filter((g) => g.pares.length));
      } catch (e) { setErro(`Não foi possível carregar o banco de fotos: ${e.message || e}`); }
      finally { setLoading(false); }
    })();
  }, [filtro, setErro]);

  return (
    <section>
      <button onClick={onVoltar} className="inline-flex items-center gap-1 text-sm font-semibold text-[#2E7D32] mb-4"><ArrowLeft className="w-4 h-4" /> Ordens</button>
      <h2 className="text-2xl font-extrabold tracking-tight mb-1">Banco de fotos antes/depois</h2>
      <p className="text-sm text-[#4A6B52] mb-4">Por academia, serviço e zona. Fotos comprimidas no aparelho (máx. 1600px).</p>
      <select className={`${inputCls} mb-5`} value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Filtrar por academia">
        <option value="todas">Todas as academias</option>
        {academias.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
      </select>
      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 text-[#2E7D32] animate-spin" /></div>
      ) : grupos.length === 0 ? (
        <div className={`${card} text-center text-[#4A6B52]`}>Nenhuma foto ainda para este filtro. As fotos nascem na chegada e nas fotos essenciais do serviço.</div>
      ) : (
        <div className="grid gap-5">
          {grupos.map(({ ordem, pares }) => (
            <article key={ordem.id} className={card}>
              <h3 className="font-extrabold text-lg">{ordem.academia_nome}</h3>
              <p className="text-sm text-[#4A6B52] mb-4">{fmtData(ordem.concluida_em || ordem.data_agendada)} · {ordem.status === "concluida" ? "concluída" : ordem.status}</p>
              <div className="grid sm:grid-cols-2 gap-5">
                {pares.map(([codigo, tipos]) => (
                  <figure key={codigo}>
                    <figcaption className="text-sm font-bold mb-1.5">{codigo === "geral" ? "Fotos do serviço" : `Zona ${codigo}`}</figcaption>
                    <div className="grid grid-cols-2 gap-2">
                      {["panoramica", "ampla_oposta", "antes", "durante", "depois"].filter((t) => tipos[t]?.signed).map((t) => (
                        <div key={t} className={t === "durante" || t === "panoramica" ? "col-span-2" : ""}>
                          <img src={tipos[t].signed} alt={`${codigo === "geral" ? "Foto ampla" : `Zona ${codigo}`} — ${t}`} loading="lazy" className="w-full aspect-[4/3] object-cover rounded-2xl" />
                          <p className="text-xs text-center text-[#4A6B52] mt-1 capitalize">{t === "durante" ? "Extração / água turva" : t === "panoramica" ? "Chegada — fundo do mapa" : t === "ampla_oposta" ? "2ª ampla — lado oposto" : t === "antes" ? "Cantinhos / antes" : t}</p>
                        </div>
                      ))}
                    </div>
                  </figure>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
