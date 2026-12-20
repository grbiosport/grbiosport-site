import React, { useEffect, useMemo, useState } from "react";
import { db } from "@/api/dbClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Stethoscope, Settings2, Trash2 } from "lucide-react";
import { LOGO_SRC } from "@/components/gr/Logo";

const ODOR = { Nenhum: 0, Leve: 5, Moderado: 10, Forte: 20 };
const MANCHAS = { "Não": 0, Poucas: 5, Muitas: 10 };
const SUJEIRA = { "Não": 0, Pouca: 5, Muita: 10 };
const VENT = { Excelente: 0, Boa: 3, Regular: 7, Ruim: 10 };
const PISO_DEFAULT = "Tatame de lona/vinil";
const PISOS = [PISO_DEFAULT, "Tatame EVA", "Piso vinílico (dança/pilates)", "Madeira (dança)", "Borracha (musculação)", "Outro"];

const num = (v) => Number(String(v ?? "").replace(",", ".")) || 0;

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

const brl = (v) => (num(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Planos/simulator (nomes/faixas provisórios, editáveis; aprovação do Raphael pendente).
// Fatores sobre o preço-base/m² da calculadora, nesta ordem: semanal, quinzenal,
// mensal, trimestral, semestral e visita única/implantação.
// Não publicar nem enviar a academia sem aprovação.
const PACOTES = [
  { nome: "GR Manutenção Recorrente", cadencia: "Semanal", min: 0.76, max: 0.88, visitasMes: 4.33,
    inclui: "Visita semanal no modo enxuto: 6 fases, mapa tocável, paredes/pilastras antes do piso, frestas/emendas/bordas, antes/depois, relatório e selo QR. Menor valor por visita pela frequência." },
  { nome: "GR Manutenção Recorrente", cadencia: "Quinzenal", min: 0.84, max: 0.96, visitasMes: 2.165,
    inclui: "Idem semanal, com cadência quinzenal para uso intenso." },
  { nome: "GR Manutenção Recorrente", cadencia: "Mensal", min: 0.92, max: 1.05, visitasMes: 1,
    inclui: "Idem quinzenal, com cadência mensal e prioridade de agenda." },
  { nome: "GR Manutenção Recorrente", cadencia: "Trimestral", min: 1.00, max: 1.15, visitasMes: 1 / 3,
    inclui: "Idem mensal, com cadência trimestral." },
  { nome: "GR Limpeza Profunda Periódica", cadencia: "Semestral", min: 1.18, max: 1.40, visitasMes: 1 / 6,
    inclui: "Limpeza profunda semestral: protocolo completo reforçado em frestas, emendas e bordas, paredes/placas/pilastras, antes/depois nos mesmos ângulos, relatório e selo QR. Faixa provisória entre trimestral e implantação." },
  { nome: "GR Implantação Profunda", cadencia: "Visita única / implantação", min: 1.35, max: 1.65, visitasMes: null,
    inclui: "Inspeção e mapa de zonas, foto ampla, aspiração seca, escovação/pré-limpeza de baixa umidade em frestas, emendas e bordas, extração, desinfecção de grau hospitalar com tempo de contato, remoção do excesso, secagem ventilada, antes/depois, relatório, ativação/atualização do selo QR e orientações de manutenção diária." },
];
// Preço-base por m² a partir dos parâmetros (sem deslocamento), igual à planilha.
const baseM2Params = (p) => {
  const maoObra = (num(p.min_m2) / 60) * num(p.valor_hora) * num(p.equipe || 1);
  const produtos = (num(p.detergente_ml) / 1000) * num(p.detergente_preco)
    + (num(p.quaternario_ml) / 1000) * num(p.quaternario_preco);
  return (maoObra + produtos) * (1 + num(p.margem) / 100);
};
const faixaPacote = (pacote, baseM2, area, deslocamento = 0) => ({
  m2Min: baseM2 * num(pacote.min), m2Max: baseM2 * num(pacote.max),
  totalMin: baseM2 * num(pacote.min) * area + num(deslocamento || 0),
  totalMax: baseM2 * num(pacote.max) * area + num(deslocamento || 0),
});

function calcular(f, p) {
  const area = num(f.area) || 0;
  const alunos = num(f.alunos_dia) || 0;
  const aulas = num(f.aulas_dia) || 0;
  let score = 0;
  score += area <= 80 ? 5 : area <= 120 ? 10 : 15;
  score += alunos <= 50 ? 5 : alunos <= 100 ? 10 : alunos <= 200 ? 20 : 30;
  score += aulas <= 4 ? 5 : aulas <= 8 ? 10 : 20;
  score += ODOR[f.odor] ?? 0;
  score += MANCHAS[f.manchas] ?? 0;
  score += f.umidade === "Sim" ? 10 : 0;
  score += SUJEIRA[f.sujeira_placas] ?? 0;
  score += VENT[f.ventilacao] ?? 0;
  score += f.treino_infantil === "Sim" ? 5 : 0;
  const plano = score <= 30 ? "Plano Essencial" : score <= 60 ? "Plano Performance" : "Plano Elite";
  const visitas = score <= 30 ? 2 : score <= 60 ? 3 : 5;
  const risco = score <= 30 ? "Baixo" : score <= 60 ? "Moderado" : score <= 90 ? "Alto" : "Crítico";
  const minutos = area * num(p.min_m2);
  const litros = (area * (num(p.detergente_ml) + num(p.quaternario_ml))) / 1000;
  const maoObra = (minutos / 60) * num(p.valor_hora) * num(p.equipe || 1);
  const produtos = (area * num(p.detergente_ml) / 1000) * num(p.detergente_preco)
    + (area * num(p.quaternario_ml) / 1000) * num(p.quaternario_preco);
  const custo = maoObra + produtos + num(p.deslocamento);
  const precoVisita = custo * (1 + num(p.margem) / 100);
  const contrato = precoVisita * visitas * 4.33;
  return { score, plano, visitas, risco, minutos, litros, custo, precoVisita, contrato };
}

const EMPTY = {
  academia: "", bairro: "", tipo_piso: PISO_DEFAULT, area: "", alunos_dia: "", aulas_dia: "",
  odor: "Leve", manchas: "Poucas", umidade: "Não", sujeira_placas: "Pouca",
  ventilacao: "Boa", treino_infantil: "Não",
  ultima_higienizacao: "Não sabe", frestas_emendas_bordas: "Sujeira leve", observacoes: "",
};
const PARAM_DEFAULT = { valor_hora: 60, equipe: 2, deslocamento: 0, margem: 40, min_m2: 1.2, detergente_preco: 25, detergente_ml: 15, quaternario_preco: 60, quaternario_ml: 10 };

export default function DiagnosticoPanel() {
  const [form, setForm] = useState(EMPTY);
  const [params, setParams] = useState(PARAM_DEFAULT);
  const [showParams, setShowParams] = useState(false);
  const [lista, setLista] = useState([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [aberto, setAberto] = useState(null);
  const [simArea, setSimArea] = useState("180");
  const [simDesloc, setSimDesloc] = useState("0");
  const [showFaixas, setShowFaixas] = useState(false);
  const [pacotes, setPacotes] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("gr-faixas-planos") || "null");
      if (Array.isArray(saved) && saved.length === PACOTES.length) {
        return PACOTES.map((pac, i) => ({ ...pac, min: num(saved[i]?.min) || pac.min, max: num(saved[i]?.max) || pac.max }));
      }
    } catch (e) { /* usa padrão */ }
    return PACOTES;
  });
  const setFator = (i, k, v) => {
    const next = pacotes.map((pac, j) => (j === i ? { ...pac, [k]: v } : pac));
    setPacotes(next);
    try { localStorage.setItem("gr-faixas-planos", JSON.stringify(next.map(({ min, max }) => ({ min: num(min) || 0, max: num(max) || 0 })))); } catch (e) { /* sem persistir */ }
  };

  const r = useMemo(() => calcular(form, params), [form, params]);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const load = async () => {
    try {
      const [d, p] = await Promise.all([
        db.entities.Diagnosticos.filter({}, { sort: "-created_date", limit: 50 }),
        db.entities.ParametrosPreco.filter({}),
      ]);
      setLista(d?.items || d || []);
      const row = (p?.items || p || [])[0];
      if (row) setParams({ ...PARAM_DEFAULT, ...row });
    } catch (e) { /* painel segue */ }
  };
  useEffect(() => { load(); }, []);

  const salvar = async () => {
    if (!form.academia.trim() || !form.area) { setMsg("Preencha academia e área."); return; }
    setSaving(true); setMsg("");
    try {
      await db.entities.Diagnosticos.create({
        ...form,
        area: num(form.area), alunos_dia: num(form.alunos_dia) || 0, aulas_dia: num(form.aulas_dia) || 0,
        score: r.score, risco: r.risco, plano: r.plano, visitas_semana: r.visitas,
        preco_visita: Math.round(r.precoVisita * 100) / 100,
        contrato_mensal: Math.round(r.contrato * 100) / 100,
      });
      setMsg("Diagnóstico salvo ✅");
      setForm(EMPTY);
      load();
    } catch (e) { setMsg("Erro ao salvar: " + (e.message || e)); }
    setSaving(false);
  };

  const salvarParams = async () => {
    try {
      await db.entities.ParametrosPreco.update(1, {
        valor_hora: num(params.valor_hora), equipe: num(params.equipe),
        deslocamento: num(params.deslocamento), margem: num(params.margem),
        min_m2: num(params.min_m2),
        detergente_preco: num(params.detergente_preco), detergente_ml: num(params.detergente_ml),
        quaternario_preco: num(params.quaternario_preco), quaternario_ml: num(params.quaternario_ml),
      });
      setMsg("Parâmetros salvos ✅");
    } catch (e) { setMsg("Erro: " + (e.message || e)); }
  };

  const remover = async (id) => { await db.entities.Diagnosticos.delete(id); load(); };

  const gerarOrcamento = (d) => {
    const areaNum = num(d.area) || 0;
    const baseM2 = baseM2Params(params) || (areaNum ? (num(d.preco_visita) || 0) / areaNum : 0);
    const pacotesRows = pacotes.map((pacote) => {
      const f = faixaPacote(pacote, baseM2, areaNum);
      return `<tr><td><b>${pacote.nome}</b> — ${pacote.cadencia}<br><small>${pacote.inclui}</small></td><td>${brl(f.m2Min)}–${brl(f.m2Max)}/m²<br><b>${brl(f.totalMin)}–${brl(f.totalMax)}</b></td></tr>`;
    }).join("");
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<title>Proposta GR Biosport — ${d.academia}</title>
<style>body{font-family:Arial,sans-serif;background:#0A0F09;color:#fff;margin:0;padding:40px}
h1{font-style:italic;font-size:34px;margin:0}h1 span{color:#6FA84A}
.sub{color:#9db89a;letter-spacing:2px;font-size:12px;text-transform:uppercase}
.card{border:1px solid #2c3a28;border-radius:12px;padding:20px;margin-top:20px;background:#101A0E}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.big{font-size:28px;font-weight:900;color:#6FA84A}
table{width:100%;border-collapse:collapse}td{padding:8px 0;border-bottom:1px solid #2c3a28;color:#dfe8dc}
td:last-child{text-align:right;color:#fff}
@media print{body{background:#fff;color:#111}.card{background:#fff;border-color:#ccc}td{color:#333;border-color:#ddd}td:last-child{color:#111}}</style></head>
<body><div style="display:flex;align-items:center;gap:16px"><img src="${LOGO_SRC}" style="width:84px;height:84px;border-radius:50%"><div><p class="sub">Biossegurança e higienização esportiva</p><h1>GR <span>BIO</span>SPORT</h1></div></div>
<div class="card"><h2>Diagnóstico sanitário — ${d.academia}</h2>
<table>
<tr><td>Bairro</td><td>${d.bairro || "—"}</td></tr>
<tr><td>Tipo de piso</td><td>${d.tipo_piso || "—"}</td></tr>
<tr><td>Área</td><td>${d.area} m²</td></tr>
<tr><td>Uso</td><td>${d.alunos_dia} alunos/dia · ${d.aulas_dia} aulas/dia</td></tr>
<tr><td>Odor / Manchas / Umidade</td><td>${d.odor} / ${d.manchas} / ${d.umidade}</td></tr>
<tr><td>Sujeira entre placas / Ventilação</td><td>${d.sujeira_placas} / ${d.ventilacao}</td></tr>
<tr><td>Aula infantil</td><td>${d.treino_infantil}</td></tr>
<tr><td>Última higienização</td><td>${d.ultima_higienizacao || "—"}</td></tr>
<tr><td>Frestas, emendas e bordas</td><td>${d.frestas_emendas_bordas || "—"}</td></tr>${d.observacoes ? `<tr><td>Observações</td><td>${d.observacoes}</td></tr>` : ""}
<tr><td>Score de risco</td><td>${d.score}/140 — ${d.risco}</td></tr>
</table></div>
<div class="card grid">
<div><p class="sub">Plano recomendado</p><p class="big">${d.plano}</p><p>${d.visitas_semana} higienizações por semana</p></div>
<div><p class="sub">Investimento mensal</p><p class="big">${brl(d.contrato_mensal)}</p><p>${brl(d.preco_visita)} por visita · atendimento sob agendamento</p></div>
</div>
<div class="card"><h2>Pacotes GR BioSport</h2>
<p style="color:#e3c565"><b>REVISÃO INTERNA — valores provisórios, não enviar sem aprovação do Raphael.</b></p>
<table>${pacotesRows}</table>
<p>Superfície padrão: lona/vinil, com foco em frestas, emendas e bordas. Deslocamento, quando aplicável, é somado à parte. Faixas derivadas dos parâmetros internos da calculadora e ainda não calibradas em serviço real.</p></div>
<p style="color:#9db89a;margin-top:24px">Inclui protocolo por tipo de piso, selo de certificação com QR Code verificável e registro de cada higienização. Rio de Janeiro, Brasil · contato@grbiosport.com.br<br>Gustavo (21) 99794-3603 · Raphael (21) 98078-8008 (WhatsApp)</p>
<script>window.onload=()=>window.print()<\/script></body></html>`);
    w.document.close();
  };

  const Sel = ({ label, k, options }) => (
    <div>
      <Label className="text-white/60 text-xs">{label}</Label>
      <Select value={form[k]} onValueChange={(v) => set(k, v)}>
        <SelectTrigger className="bg-[#0A0F09] border-[#3A3A3C]/70 text-white mt-1"><SelectValue /></SelectTrigger>
        <SelectContent>{options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
  const Num = ({ label, k, ph }) => (
    <div>
      <Label className="text-white/60 text-xs">{label}</Label>
      <Input type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} placeholder={ph} value={form[k]}
        onChange={(e) => set(k, limparNumero(e.target.value))}
        className="bg-[#0A0F09] border-[#3A3A3C]/70 text-white mt-1" />
    </div>
  );

  const riscoCor = { Baixo: "#6FA84A", Moderado: "#e3c565", Alto: "#e08a4c", "Crítico": "#d97171" }[r.risco];

  return (
    <section className="mt-10 border border-[#3A3A3C]/60 rounded-xl p-5 bg-[#101A0E]">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-white text-lg font-light flex items-center gap-2">
          <Stethoscope className="w-5 h-5 text-[#6FA84A]" /> Diagnóstico e preço
        </h2>
        <Button variant="outline" onClick={() => setShowParams(!showParams)}
          className="h-9 border-[#3A3A3C]/70 text-white/80 hover:text-white hover:border-[#6FA84A] text-sm">
          <Settings2 className="w-4 h-4 mr-2" /> Parâmetros
        </Button>
      </div>

      {showParams && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-5 border border-[#3A3A3C]/50 rounded-lg p-4">
          {[["valor_hora", "Valor da hora por pessoa (R$)"], ["equipe", "Pessoas na equipe"], ["deslocamento", "Deslocamento (R$, opcional)"],
            ["margem", "Margem (%)"], ["min_m2", "Minutos por m²"],
            ["detergente_preco", "Detergente (R$/L)"], ["detergente_ml", "Detergente (mL/m²)"],
            ["quaternario_preco", "Quaternário 5ª geração (R$/L)"], ["quaternario_ml", "Quaternário (mL/m²)"]].map(([k, label]) => (
            <div key={k}>
              <Label className="text-white/60 text-xs">{label}</Label>
              <Input type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} value={params[k]}
                onChange={(e) => setParams({ ...params, [k]: limparNumero(e.target.value) })}
                className="bg-[#0A0F09] border-[#3A3A3C]/70 text-white mt-1" />
            </div>
          ))}
          <div className="col-span-2 sm:col-span-3">
            <Button onClick={salvarParams} className="bg-[#4D7C33] hover:bg-[#6FA84A] text-white h-9">Salvar parâmetros</Button>
            <span className="text-white/40 text-xs ml-3">Valores iniciais do projeto antigo — calibrem com os primeiros clientes.</span>
          </div>
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div>
          <Label className="text-white/60 text-xs">Academia *</Label>
          <Input value={form.academia} onChange={(e) => set("academia", e.target.value)} placeholder="Nome da academia"
            className="bg-[#0A0F09] border-[#3A3A3C]/70 text-white mt-1" />
        </div>
        <div>
          <Label className="text-white/60 text-xs">Bairro</Label>
          <Input value={form.bairro} onChange={(e) => set("bairro", e.target.value)}
            className="bg-[#0A0F09] border-[#3A3A3C]/70 text-white mt-1" />
        </div>
        <Sel label="Tipo de piso" k="tipo_piso" options={PISOS} />
        <Sel label="Aula infantil" k="treino_infantil" options={["Sim", "Não"]} />
        <Num label="Área do piso (m²) *" k="area" ph="Ex.: 120" />
        <Num label="Alunos por dia" k="alunos_dia" ph="Ex.: 80" />
        <Num label="Aulas por dia" k="aulas_dia" ph="Ex.: 6" />
        <Sel label="Última higienização" k="ultima_higienizacao" options={["Nunca", "Há mais de 6 meses", "Há 3–6 meses", "Há 1–3 meses", "Há menos de 1 mês", "Não sabe"]} />
        <Sel label="Manchas" k="manchas" options={Object.keys(MANCHAS)} />
        <Sel label="Sujeira entre placas" k="sujeira_placas" options={Object.keys(SUJEIRA)} />
        <Sel label="Odor" k="odor" options={Object.keys(ODOR)} />
        <Sel label="Frestas, emendas e bordas" k="frestas_emendas_bordas" options={["Limpas", "Sujeira leve", "Sujeira acumulada", "Muito sujas"]} />
        <Sel label="Umidade" k="umidade" options={["Sim", "Não"]} />
        <Sel label="Ventilação" k="ventilacao" options={Object.keys(VENT)} />
        <div className="sm:col-span-2 lg:col-span-3">
          <Label className="text-white/60 text-xs">Observações</Label>
          <textarea value={form.observacoes} onChange={(e) => set("observacoes", e.target.value)}
            placeholder="Pilastras, pedaço menor, acesso, horário, responsável…"
            className="w-full min-h-[72px] rounded-md border border-[#3A3A3C]/70 bg-[#0A0F09] text-white mt-1 px-3 py-2 text-base focus:outline-none focus:border-[#6FA84A]" />
        </div>
      </div>
        <div>
          <Label className="text-white/60 text-xs">Bairro</Label>
          <Input value={form.bairro} onChange={(e) => set("bairro", e.target.value)}
            className="bg-[#0A0F09] border-[#3A3A3C]/70 text-white mt-1" />
        </div>
        <Sel label="Odor" k="odor" options={Object.keys(ODOR)} />
        <Sel label="Umidade" k="umidade" options={["Sim", "Não"]} />
        <Sel label="Ventilação" k="ventilacao" options={Object.keys(VENT)} />
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        <div className="border border-[#3A3A3C]/50 rounded-lg p-4 text-center">
          <p className="text-white/50 text-xs uppercase tracking-wide">Score de risco</p>
          <p className="text-3xl font-black mt-1" style={{ color: riscoCor }}>{r.score}<span className="text-base text-white/40">/140</span></p>
          <p className="text-sm mt-1" style={{ color: riscoCor }}>{r.risco}</p>
        </div>
        <div className="border border-[#3A3A3C]/50 rounded-lg p-4 text-center">
          <p className="text-white/50 text-xs uppercase tracking-wide">Plano recomendado</p>
          <p className="text-white text-lg font-semibold mt-2">{r.plano.replace("Plano ", "")}</p>
          <p className="text-white/50 text-sm">{r.visitas}x por semana</p>
        </div>
        <div className="border border-[#3A3A3C]/50 rounded-lg p-4 text-center">
          <p className="text-white/50 text-xs uppercase tracking-wide">Preço por visita</p>
          <p className="text-white text-lg font-semibold mt-2">{brl(r.precoVisita)}</p>
          <p className="text-white/50 text-sm">custo {brl(r.custo)} · {Math.round(r.minutos)} min</p>
        </div>
        <div className="border border-[#4D7C33]/60 rounded-lg p-4 text-center bg-[#4D7C33]/10">
          <p className="text-white/50 text-xs uppercase tracking-wide">Contrato mensal</p>
          <p className="text-[#6FA84A] text-xl font-black mt-2">{brl(r.contrato)}</p>
          <p className="text-white/50 text-sm">{(r.visitas * 4.33).toFixed(1)} visitas/mês</p>
        </div>
      </div>

      <div className="mt-5 border border-[#4D7C33]/50 rounded-lg p-4">
        <p className="text-white font-semibold">Simulador de planos <span className="text-[#e3c565] text-xs">· valores provisórios internos — aprovação do Raphael pendente</span></p>
        <p className="text-white/50 text-xs mt-1">Digite a metragem e veja o valor de cada plano. Faixas derivadas do preço-base da calculadora ({brl(baseM2Params(params))}/m², sem deslocamento). Não publicar no site/Instagram nem enviar a academia sem aprovação. Preço ainda não calibrado em serviço real.</p>
        <div className="grid grid-cols-2 gap-3 mt-3 max-w-md">
          <div>
            <Label className="text-white/60 text-xs">Área útil do tatame (m²)</Label>
            <Input type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} value={simArea} onChange={(e) => setSimArea(limparNumero(e.target.value))}
              className="bg-[#0A0F09] border-[#6FA84A]/70 text-white mt-1 text-lg font-bold" />
          </div>
          <div>
            <Label className="text-white/60 text-xs">Deslocamento/visita (R$, opcional)</Label>
            <Input type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} value={simDesloc} onChange={(e) => setSimDesloc(limparNumero(e.target.value))}
              className="bg-[#0A0F09] border-[#3A3A3C]/70 text-white mt-1 text-lg" />
          </div>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
          {pacotes.map((pacote) => {
            const areaNum = num(simArea) || 0;
            const f = faixaPacote(pacote, baseM2Params(params), areaNum, num(simDesloc) || 0);
            return (
              <div key={pacote.nome + pacote.cadencia} className="border border-[#3A3A3C]/50 rounded-lg p-3">
                <p className="text-white text-sm font-semibold">{pacote.cadencia} <span className="text-white/50 font-normal">· {pacote.nome}</span></p>
                <p className="text-[#6FA84A] font-black text-lg mt-1">{areaNum ? `${brl(f.totalMin)}–${brl(f.totalMax)}` : "—"}</p>
                <p className="text-white/60 text-xs">por visita{areaNum ? ` para ${areaNum} m²` : ""} · {brl(f.m2Min)}–{brl(f.m2Max)}/m²</p>
                <p className="text-white/50 text-xs mt-1">{pacote.visitasMes ? `Equiv. mensal: ${brl(f.totalMin * pacote.visitasMes)}–${brl(f.totalMax * pacote.visitasMes)}` : "Visita única, sem equivalente mensal"}</p>
                <p className="text-white/40 text-xs mt-2">{pacote.inclui}</p>
              </div>
            );
          })}
        </div>
        <Button variant="outline" onClick={() => setShowFaixas(!showFaixas)}
          className="h-8 mt-3 border-[#3A3A3C]/70 text-white/80 hover:text-white hover:border-[#6FA84A] text-xs">
          {showFaixas ? "Fechar edição das faixas" : "Editar faixas (fatores provisórios)"}
        </Button>
        {showFaixas && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3 border border-[#3A3A3C]/50 rounded-lg p-3">
            {pacotes.map((pacote, i) => (
              <div key={pacote.cadencia} className="flex items-end gap-2">
                <div className="flex-1">
                  <Label className="text-white/60 text-xs">{pacote.cadencia} · fator mín.</Label>
                  <Input type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} value={pacote.min}
                    onChange={(e) => setFator(i, "min", limparNumero(e.target.value))}
                    className="bg-[#0A0F09] border-[#3A3A3C]/70 text-white mt-1" />
                </div>
                <div className="flex-1">
                  <Label className="text-white/60 text-xs">fator máx.</Label>
                  <Input type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" onKeyDown={avancarComEnter} value={pacote.max}
                    onChange={(e) => setFator(i, "max", limparNumero(e.target.value))}
                    className="bg-[#0A0F09] border-[#3A3A3C]/70 text-white mt-1" />
                </div>
              </div>
            ))}
            <p className="text-white/40 text-xs sm:col-span-2 lg:col-span-3">Fatores sobre o preço-base/m². Edição fica salva neste aparelho; para valer para todos, ajuste também na planilha de pacotes. Semanal é a menor por visita; semestral fica entre trimestral e implantação.</p>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 mt-5">
        <Button onClick={salvar} disabled={saving} className="bg-[#4D7C33] hover:bg-[#6FA84A] text-white">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Salvar diagnóstico"}
        </Button>
        {msg && <span className="text-white/70 text-sm">{msg}</span>}
      </div>

      {lista.length > 0 && (
        <div className="mt-6 space-y-2">
          <p className="text-white/50 text-xs uppercase tracking-wide">Diagnósticos salvos</p>
          {lista.map((d) => (
            <div key={d.id} className="border border-[#3A3A3C]/40 rounded-lg px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <button onClick={() => setAberto(aberto === d.id ? null : d.id)} className="min-w-0 text-left flex-1">
                  <p className="text-white text-sm truncate">{d.academia} <span className="text-white/40">· {d.bairro || "—"}</span></p>
                  <p className="text-white/50 text-xs">Score {d.score} · {d.risco} · {d.plano} · {brl(d.contrato_mensal)}/mês</p>
                </button>
                <Button onClick={() => gerarOrcamento(d)} className="h-8 bg-[#4D7C33] hover:bg-[#6FA84A] text-white text-xs shrink-0">
                  Gerar orçamento
                </Button>
                <Button variant="outline" onClick={() => remover(d.id)}
                  className="h-8 border-[#3A3A3C]/70 text-white/70 hover:text-white hover:border-[#d97171] shrink-0">
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
              {aberto === d.id && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 mt-3 pt-3 border-t border-[#3A3A3C]/40 text-xs text-white/60">
                  <span>Piso: <b className="text-white/85">{d.tipo_piso}</b></span>
                  <span>Área: <b className="text-white/85">{d.area} m²</b></span>
                  <span>Uso: <b className="text-white/85">{d.alunos_dia} alunos · {d.aulas_dia} aulas/dia</b></span>
                  <span>Odor: <b className="text-white/85">{d.odor}</b></span>
                  <span>Manchas: <b className="text-white/85">{d.manchas}</b></span>
                  <span>Umidade: <b className="text-white/85">{d.umidade}</b></span>
                  <span>Sujeira entre placas: <b className="text-white/85">{d.sujeira_placas}</b></span>
                  <span>Ventilação: <b className="text-white/85">{d.ventilacao}</b></span>
                  <span>Aula infantil: <b className="text-white/85">{d.treino_infantil}</b></span>
                  <span>Última higienização: <b className="text-white/85">{d.ultima_higienizacao || "—"}</b></span>
                  <span>Frestas/emendas/bordas: <b className="text-white/85">{d.frestas_emendas_bordas || "—"}</b></span>
                  {d.observacoes && <span className="col-span-2 sm:col-span-3">Observações: <b className="text-white/85">{d.observacoes}</b></span>}
                  <span>Preço/visita: <b className="text-white/85">{brl(d.preco_visita)}</b></span>
                  <span>Visitas: <b className="text-white/85">{d.visitas_semana}x/semana</b></span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
