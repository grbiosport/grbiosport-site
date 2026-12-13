import React, { useEffect, useMemo, useState } from "react";
import { db } from "@/api/dbClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Stethoscope, Settings2, Trash2 } from "lucide-react";

const ODOR = { Nenhum: 0, Leve: 5, Moderado: 10, Forte: 20 };
const MANCHAS = { "Não": 0, Poucas: 5, Muitas: 10 };
const SUJEIRA = { "Não": 0, Pouca: 5, Muita: 10 };
const VENT = { Excelente: 0, Boa: 3, Regular: 7, Ruim: 10 };
const PISOS = ["Tatame EVA", "Tatame de lona/vinil", "Piso vinílico (dança/pilates)", "Madeira (dança)", "Borracha (musculação)", "Outro"];

const brl = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function calcular(f, p) {
  const area = Number(f.area) || 0;
  const alunos = Number(f.alunos_dia) || 0;
  const aulas = Number(f.aulas_dia) || 0;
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
  const minutos = area * Number(p.min_m2);
  const litros = (area * Number(p.ml_m2)) / 1000;
  const custo = (minutos / 60) * Number(p.valor_hora) + litros * Number(p.preco_litro) + Number(p.deslocamento);
  const precoVisita = custo * (1 + Number(p.margem) / 100);
  const contrato = precoVisita * visitas * 4.33;
  return { score, plano, visitas, risco, minutos, litros, custo, precoVisita, contrato };
}

const EMPTY = {
  academia: "", bairro: "", tipo_piso: PISOS[0], area: "", alunos_dia: "", aulas_dia: "",
  odor: "Leve", manchas: "Poucas", umidade: "Não", sujeira_placas: "Pouca",
  ventilacao: "Boa", treino_infantil: "Não",
};
const PARAM_DEFAULT = { valor_hora: 60, preco_litro: 38, deslocamento: 45, margem: 40, min_m2: 1.2, ml_m2: 25 };

export default function DiagnosticoPanel() {
  const [form, setForm] = useState(EMPTY);
  const [params, setParams] = useState(PARAM_DEFAULT);
  const [showParams, setShowParams] = useState(false);
  const [lista, setLista] = useState([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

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
        area: Number(form.area), alunos_dia: Number(form.alunos_dia) || 0, aulas_dia: Number(form.aulas_dia) || 0,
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
        valor_hora: Number(params.valor_hora), preco_litro: Number(params.preco_litro),
        deslocamento: Number(params.deslocamento), margem: Number(params.margem),
        min_m2: Number(params.min_m2), ml_m2: Number(params.ml_m2),
      });
      setMsg("Parâmetros salvos ✅");
    } catch (e) { setMsg("Erro: " + (e.message || e)); }
  };

  const remover = async (id) => { await db.entities.Diagnosticos.delete(id); load(); };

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
      <Input type="number" inputMode="decimal" placeholder={ph} value={form[k]}
        onChange={(e) => set(k, e.target.value)}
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
          {[["valor_hora", "Valor da hora (R$)"], ["preco_litro", "Produto (R$/L)"], ["deslocamento", "Deslocamento (R$)"],
            ["margem", "Margem (%)"], ["min_m2", "Minutos por m²"], ["ml_m2", "Produto (mL/m²)"]].map(([k, label]) => (
            <div key={k}>
              <Label className="text-white/60 text-xs">{label}</Label>
              <Input type="number" inputMode="decimal" value={params[k]}
                onChange={(e) => setParams({ ...params, [k]: e.target.value })}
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
        <Num label="Área do piso (m²) *" k="area" ph="Ex.: 120" />
        <Num label="Alunos por dia" k="alunos_dia" ph="Ex.: 80" />
        <Num label="Aulas por dia" k="aulas_dia" ph="Ex.: 6" />
        <Sel label="Odor" k="odor" options={Object.keys(ODOR)} />
        <Sel label="Manchas" k="manchas" options={Object.keys(MANCHAS)} />
        <Sel label="Umidade" k="umidade" options={["Sim", "Não"]} />
        <Sel label="Sujeira entre placas" k="sujeira_placas" options={Object.keys(SUJEIRA)} />
        <Sel label="Ventilação" k="ventilacao" options={Object.keys(VENT)} />
        <Sel label="Treino infantil" k="treino_infantil" options={["Sim", "Não"]} />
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
            <div key={d.id} className="flex items-center justify-between gap-3 border border-[#3A3A3C]/40 rounded-lg px-4 py-3">
              <div className="min-w-0">
                <p className="text-white text-sm truncate">{d.academia} <span className="text-white/40">· {d.bairro || "—"}</span></p>
                <p className="text-white/50 text-xs">Score {d.score} · {d.risco} · {d.plano} · {brl(d.contrato_mensal)}/mês</p>
              </div>
              <Button variant="outline" onClick={() => remover(d.id)}
                className="h-8 border-[#3A3A3C]/70 text-white/70 hover:text-white hover:border-[#d97171] shrink-0">
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
