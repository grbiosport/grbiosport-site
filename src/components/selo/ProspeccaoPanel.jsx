import { db } from "@/api/dbClient";

import React, { useState, useEffect, useCallback } from "react";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Plus, Pencil, Trash2, Search, Target, MessageCircle, BadgeCheck } from "lucide-react";

const STATUS = [
  { value: "a_contatar", label: "A contatar", color: "#9db8e8" },
  { value: "conversando", label: "Conversando", color: "#e8b34b" },
  { value: "teste_agendado", label: "Teste agendado", color: "#6fd3c9" },
  { value: "proposta_enviada", label: "Proposta enviada", color: "#c39be8" },
  { value: "fechou", label: "Fechou", color: "#6FA84A" },
  { value: "nao_agora", label: "Não agora", color: "#d97171" },
];
const statusInfo = (v) => STATUS.find((s) => s.value === v) || STATUS[0];

const PROTOCOLO_LONA =
  "Tatame de lona/vinil — aspiração, extratora com água morna e quaternário 5ª geração (sem vapor)";

const EMPTY_FORM = {
  academia: "", professor: "", whatsapp: "", email: "", bairro: "",
  cidade: "Rio de Janeiro", tipo_piso: "Tatame de lona/vinil", area_estimada: "", origem: "",
  status: "a_contatar", ultimo_contato: "", proximo_passo: "",
  proximo_passo_data: "", observacoes: "",
};

function slugify(s) {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function formatDate(v) {
  if (!v) return "—";
  const d = new Date(`${String(v).slice(0, 10)}T12:00:00`);
  if (isNaN(d)) return "—";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// Dias até a data do próximo passo (negativo = vencido).
function diasAte(v) {
  if (!v) return null;
  const alvo = new Date(`${String(v).slice(0, 10)}T12:00:00`);
  if (isNaN(alvo)) return null;
  const hoje = new Date();
  hoje.setHours(12, 0, 0, 0);
  return Math.round((alvo - hoje) / 86400000);
}

const inputCls = "bg-[#0A0F09] border-[#3A3A3C]/70 text-white";
const selectCls =
  "w-full h-10 rounded-md border border-[#3A3A3C]/70 bg-[#0A0F09] px-3 text-sm text-white focus:outline-none focus:border-[#6FA84A]";

export default function ProspeccaoPanel({ onAcademiaCriada }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("todos");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [convertendo, setConvertendo] = useState(null);

  const fetchItems = useCallback(async () => {
    try {
      const { items: rows } = await db.entities.Prospectos.filter({}, { sort: "-created_date", limit: 200 });
      setItems(rows);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      academia: p.academia || "",
      professor: p.professor || "",
      whatsapp: p.whatsapp || "",
      email: p.email || "",
      bairro: p.bairro || "",
      cidade: p.cidade || "",
      tipo_piso: p.tipo_piso || "",
      area_estimada: p.area_estimada ?? "",
      origem: p.origem || "",
      status: p.status || "a_contatar",
      ultimo_contato: p.ultimo_contato ? String(p.ultimo_contato).slice(0, 10) : "",
      proximo_passo: p.proximo_passo || "",
      proximo_passo_data: p.proximo_passo_data ? String(p.proximo_passo_data).slice(0, 10) : "",
      observacoes: p.observacoes || "",
    });
    setModalOpen(true);
  };

  const save = async () => {
    if (!form.academia.trim()) return;
    setSubmitting(true);
    const payload = {
      academia: form.academia.trim(),
      professor: form.professor.trim() || null,
      whatsapp: form.whatsapp.trim() || null,
      email: form.email.trim() || null,
      bairro: form.bairro.trim() || null,
      cidade: form.cidade.trim() || null,
      tipo_piso: form.tipo_piso.trim() || null,
      area_estimada: form.area_estimada === "" ? null : Number(form.area_estimada),
      origem: form.origem.trim() || null,
      status: form.status,
      ultimo_contato: form.ultimo_contato || null,
      proximo_passo: form.proximo_passo.trim() || null,
      proximo_passo_data: form.proximo_passo_data || null,
      observacoes: form.observacoes.trim() || null,
    };
    try {
      if (editing?.id) {
        await db.entities.Prospectos.update(editing.id, payload);
      } else {
        await db.entities.Prospectos.create(payload);
      }
      setModalOpen(false);
      await fetchItems();
    } catch (err) {
      window.alert(`Não foi possível salvar o prospecto: ${err?.message || err}`);
    } finally {
      setSubmitting(false);
    }
  };

  const remover = async (p) => {
    if (!window.confirm(`Excluir o prospecto "${p.academia}"?`)) return;
    await db.entities.Prospectos.delete(p.id);
    setItems((prev) => prev.filter((x) => x.id !== p.id));
  };

  const converter = async (p) => {
    if (!window.confirm(`Converter "${p.academia}" em academia com selo QR?`)) return;
    setConvertendo(p.id);
    try {
      await db.entities.Academias.create({
        nome: p.academia,
        slug: slugify(p.academia),
        bairro: p.bairro || "",
        endereco: "",
        responsavel_tecnico: p.professor || "",
        protocolo_utilizado: PROTOCOLO_LONA,
        status_selo: "Ativo",
        ultima_higienizacao: null,
        frequencia_dias: 30,
      });
      await db.entities.Prospectos.update(p.id, {
        status: "fechou",
        ultimo_contato: new Date().toISOString().slice(0, 10),
      });
      await fetchItems();
      if (onAcademiaCriada) await onAcademiaCriada();
      window.alert(`"${p.academia}" virou academia com selo /selo/${slugify(p.academia)}. Registre a primeira higienização na lista acima.`);
    } catch (err) {
      window.alert(`Não foi possível converter: ${err?.message || err}`);
    } finally {
      setConvertendo(null);
    }
  };

  const term = search.trim().toLowerCase();
  const visiveis = items.filter((p) => {
    if (filtroStatus !== "todos" && p.status !== filtroStatus) return false;
    if (!term) return true;
    return [p.academia, p.professor, p.bairro, p.cidade]
      .filter(Boolean)
      .some((v) => v.toLowerCase().includes(term));
  });

  return (
    <section className="mt-12">
      <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-[#6FA84A]" />
          <h2 className="text-white font-light text-lg">Prospecção</h2>
          <span className="text-white/40 text-xs">({items.length})</span>
        </div>
        <Button onClick={openNew} className="h-9 bg-[#4D7C33] hover:bg-[#6FA84A] text-white">
          <Plus className="w-4 h-4 mr-2" />Novo prospecto
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar academia, professor ou bairro..."
            className="w-full pl-10 pr-4 py-2.5 bg-[#101A0E]/60 border border-[#3A3A3C]/60 text-white text-sm placeholder:text-white/40 focus:outline-none focus:border-[#6FA84A] rounded-lg"
          />
        </div>
        <select
          value={filtroStatus}
          onChange={(e) => setFiltroStatus(e.target.value)}
          className={`${selectCls} sm:w-52`}
          aria-label="Filtrar por status"
        >
          <option value="todos">Todos os status</option>
          {STATUS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label} ({items.filter((p) => p.status === s.value).length})
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="w-6 h-6 text-[#6FA84A] animate-spin" />
        </div>
      ) : visiveis.length === 0 ? (
        <p className="text-center text-white/40 text-sm py-10 border border-dashed border-[#3A3A3C]/60 rounded-xl">
          Nenhum prospecto {items.length ? "neste filtro" : "cadastrado ainda"}.
        </p>
      ) : (
        <div className="grid gap-3">
          {visiveis.map((p) => {
            const st = statusInfo(p.status);
            const dias = diasAte(p.proximo_passo_data);
            const aberto = p.status !== "fechou" && p.status !== "nao_agora";
            const vencido = aberto && dias !== null && dias < 0;
            const perto = aberto && dias !== null && dias >= 0 && dias <= 3;
            const tel = (p.whatsapp || "").replace(/\D/g, "");
            const waLink = tel
              ? `https://wa.me/${tel}?text=${encodeURIComponent(
                  `Olá${p.professor ? `, professor ${p.professor.split(" ")[0]}` : ""}! Aqui é da GR BioSport, biossegurança e higienização de tatames. Posso te apresentar nosso diagnóstico gratuito para a ${p.academia}?`
                )}`
              : null;
            return (
              <div
                key={p.id}
                className="rounded-xl border bg-[#101A0E]/40 p-4"
                style={{ borderColor: vencido ? "rgba(217,113,113,0.55)" : "rgba(58,58,60,0.6)" }}
              >
                <div className="flex flex-col md:flex-row md:items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-white font-medium">{p.academia}</h3>
                      <span
                        className="text-[11px] px-2 py-0.5 rounded-full border"
                        style={{ color: st.color, borderColor: `${st.color}66`, background: `${st.color}1f` }}
                      >
                        {st.label}
                      </span>
                      {vencido && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full border" style={{ color: "#d97171", borderColor: "rgba(217,113,113,0.5)", background: "rgba(180,40,40,0.14)" }}>
                          ⚠️ Próximo passo vencido há {Math.abs(dias)} {Math.abs(dias) === 1 ? "dia" : "dias"}
                        </span>
                      )}
                      {perto && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full border" style={{ color: "#e8b34b", borderColor: "rgba(232,179,75,0.5)", background: "rgba(180,130,40,0.14)" }}>
                          {dias === 0 ? "⏰ Próximo passo hoje" : `⏰ Próximo passo em ${dias} ${dias === 1 ? "dia" : "dias"}`}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-white/50 text-xs">
                      {p.professor && <span>👤 {p.professor}</span>}
                      {(p.bairro || p.cidade) && <span>📍 {[p.bairro, p.cidade].filter(Boolean).join(" · ")}</span>}
                      {p.tipo_piso && <span>🧪 {p.tipo_piso}</span>}
                      {p.area_estimada ? <span>📐 ~{p.area_estimada} m²</span> : null}
                      {p.origem && <span>🧭 {p.origem}</span>}
                    </div>
                    {(p.proximo_passo || p.ultimo_contato) && (
                      <p className="text-white/40 text-xs mt-1">
                        {p.proximo_passo && (
                          <>Próximo passo: <span className="text-white/70">{p.proximo_passo}</span>
                          {p.proximo_passo_data ? ` (${formatDate(p.proximo_passo_data)})` : ""}</>
                        )}
                        {p.proximo_passo && p.ultimo_contato ? " · " : ""}
                        {p.ultimo_contato && <>Último contato: <span className="text-white/70">{formatDate(p.ultimo_contato)}</span></>}
                      </p>
                    )}
                    {p.observacoes && <p className="text-white/40 text-xs mt-1">{p.observacoes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {waLink && (
                      <Button asChild className="h-9 bg-[#4D7C33] hover:bg-[#6FA84A] text-white text-sm">
                        <a href={waLink} target="_blank" rel="noreferrer">
                          <MessageCircle className="w-4 h-4 mr-2" />WhatsApp
                        </a>
                      </Button>
                    )}
                    {p.status !== "fechou" && (
                      <Button
                        variant="outline"
                        onClick={() => converter(p)}
                        disabled={convertendo === p.id}
                        title="Converter em academia com selo QR"
                        className="h-9 border-[#3A3A3C]/70 text-white/80 hover:text-white hover:border-[#6FA84A] text-sm"
                      >
                        {convertendo === p.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <BadgeCheck className="w-4 h-4 mr-2 text-[#6FA84A]" />}
                        Converter em academia
                      </Button>
                    )}
                    <Button variant="outline" onClick={() => openEdit(p)} className="h-9 border-[#3A3A3C]/70 text-white/80 hover:text-white hover:border-[#6FA84A]">
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button variant="outline" onClick={() => remover(p)} className="h-9 border-[#3A3A3C]/70 text-white/80 hover:text-white hover:border-[#d97171]">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="bg-[#101A0E] border-[#3A3A3C]/60 text-white w-[calc(100vw-2rem)] sm:max-w-2xl max-h-[90vh] overflow-y-auto overflow-x-hidden">
          <DialogHeader>
            <DialogTitle className="text-white font-light">
              {editing ? "Editar prospecto" : "Novo prospecto"}
            </DialogTitle>
          </DialogHeader>

          <div className="grid gap-4 py-2 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
              <Field label="Academia *">
                <Input value={form.academia} onChange={(e) => setForm({ ...form, academia: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Professor / responsável">
                <Input value={form.professor} onChange={(e) => setForm({ ...form, professor: e.target.value })} className={inputCls} />
              </Field>
              <Field label="WhatsApp (com DDD)">
                <Input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="+55 21 9..." className={inputCls} />
              </Field>
              <Field label="E-mail">
                <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Bairro">
                <Input value={form.bairro} onChange={(e) => setForm({ ...form, bairro: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Cidade">
                <Input value={form.cidade} onChange={(e) => setForm({ ...form, cidade: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Tipo de piso">
                <Input value={form.tipo_piso} onChange={(e) => setForm({ ...form, tipo_piso: e.target.value })} placeholder="Tatame de lona/vinil (padrão), EVA..." className={inputCls} />
              </Field>
              <Field label="Área estimada (m²)">
                <Input type="number" min="0" value={form.area_estimada} onChange={(e) => setForm({ ...form, area_estimada: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Origem do contato">
                <Input value={form.origem} onChange={(e) => setForm({ ...form, origem: e.target.value })} placeholder="Contato conhecido, indicação..." className={inputCls} />
              </Field>
              <Field label="Status">
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={selectCls}>
                  {STATUS.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Último contato">
                <Input type="date" value={form.ultimo_contato} onChange={(e) => setForm({ ...form, ultimo_contato: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Data do próximo passo">
                <Input type="date" value={form.proximo_passo_data} onChange={(e) => setForm({ ...form, proximo_passo_data: e.target.value })} className={inputCls} />
              </Field>
            </div>
            <Field label="Próximo passo">
              <Input value={form.proximo_passo} onChange={(e) => setForm({ ...form, proximo_passo: e.target.value })} placeholder="Agendar teste, enviar proposta..." className={inputCls} />
            </Field>
            <Field label="Observações">
              <textarea
                value={form.observacoes}
                onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
                rows={3}
                className="w-full rounded-md border border-[#3A3A3C]/70 bg-[#0A0F09] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#6FA84A]"
              />
            </Field>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)} className="border-[#3A3A3C]/70 text-white/70 hover:text-white">
              Cancelar
            </Button>
            <Button onClick={save} disabled={submitting || !form.academia.trim()} className="bg-[#4D7C33] hover:bg-[#6FA84A] text-white">
              {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {editing ? "Salvar" : "Cadastrar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function Field({ label, children }) {
  return (
    <div className="grid gap-1.5 min-w-0">
      <Label className="text-white/50 text-xs">{label}</Label>
      {children}
    </div>
  );
}
