import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import Logo from "@/components/gr/Logo";

const SECTIONS = [
  {
    title: "1. Quem somos e como falar conosco",
    text: "A GR Biosport é um serviço de biossegurança e higienização esportiva para tatames e pisos esportivos, com atendimento sob agendamento no Rio de Janeiro, Brasil. Esta política explica, em linguagem clara, quais dados pessoais coletamos neste site, para que usamos e quais são os seus direitos, conforme a Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018). Para qualquer assunto sobre privacidade, fale conosco pelo e-mail grbiosport@gmail.com.",
  },
  {
    title: "2. Quais dados coletamos",
    text: "Coletamos apenas os dados que você nos envia voluntariamente pelo formulário “Solicitar diagnóstico do meu tatame”: nome da academia, e-mail e número de WhatsApp. Não pedimos dados sensíveis (como saúde, religião ou biometria) e não coletamos dados de pagamento neste site.",
  },
  {
    title: "3. Para que usamos os dados",
    text: "Usamos esses dados somente para entrar em contato com você, entender a necessidade da sua academia e preparar o diagnóstico e a proposta do serviço. Não vendemos seus dados e não os usamos para publicidade de terceiros.",
  },
  {
    title: "4. Quem tem acesso e com quem compartilhamos",
    text: "Internamente, os dados do formulário são acessados apenas pela equipe responsável pelo atendimento da GR Biosport (Raphael e Gustavo). Para operar o site e o atendimento, usamos fornecedores que tratam os dados em nosso nome: a Supabase, onde os pedidos de diagnóstico ficam armazenados; a Resend, que envia o alerta interno de novo pedido por e-mail (remetente avisos@grbiosport.com.br); e a Cloudflare, responsável pela hospedagem e entrega do site. Esses fornecedores só devem tratar os dados para prestar esses serviços.",
  },
  {
    title: "5. Cookies e rastreamento",
    text: "Este site não usa cookies de rastreamento nem ferramentas de analytics ou publicidade (como Google Analytics ou pixel de redes sociais) para acompanhar a sua navegação. O armazenamento local do navegador é usado apenas para funções essenciais, como manter a sessão da área restrita do operador.",
  },
  {
    title: "6. Por quanto tempo guardamos",
    text: "Guardamos os dados do formulário pelo tempo necessário para atender ao seu pedido e manter o relacionamento comercial dele decorrente. Se o contato não evoluir ou se você pedir a exclusão, eliminamos os dados, salvo quando a lei exigir a guarda por prazo maior (por exemplo, obrigações fiscais ou contratuais).",
  },
  {
    title: "7. Seus direitos (LGPD)",
    text: "Você pode, a qualquer momento e gratuitamente, pedir: confirmação de que tratamos seus dados; acesso aos dados; correção de dados incompletos, inexatos ou desatualizados; anonimização, bloqueio ou eliminação de dados desnecessários ou excessivos; portabilidade; eliminação dos dados tratados com o seu consentimento; informação sobre com quem compartilhamos seus dados; e revogação do consentimento, quando ele for a base do tratamento. Basta escrever para grbiosport@gmail.com — responderemos o quanto antes.",
  },
  {
    title: "8. Segurança",
    text: "Adotamos medidas técnicas e organizacionais razoáveis para proteger seus dados, como acesso restrito à área do operador e uso de fornecedores com padrões reconhecidos de segurança. Nenhum sistema é 100% inviolável, mas, se ocorrer um incidente relevante, comunicaremos os afetados e a Autoridade Nacional de Proteção de Dados (ANPD), conforme a LGPD.",
  },
  {
    title: "9. Links externos",
    text: "Nosso site pode conter links para serviços de terceiros (por exemplo, Instagram e WhatsApp). Ao acessar esses serviços, valem as políticas de privacidade deles.",
  },
  {
    title: "10. Atualizações desta política",
    text: "Podemos atualizar esta política para refletir mudanças no site ou na legislação. A versão vigente é sempre a publicada nesta página, com a data de vigência indicada abaixo.",
  },
];

export default function Privacidade() {
  useEffect(() => {
    document.body.classList.add("gr-biosport");
    document.title = "Política de Privacidade — GR Biosport";
    return () => document.body.classList.remove("gr-biosport");
  }, []);

  return (
    <div className="min-h-screen bg-[#1A1A1A] text-white">
      <div className="max-w-2xl mx-auto px-6 py-12">
        <Link to="/" className="inline-flex items-center gap-2 text-white/50 hover:text-white text-sm mb-10">
          <ArrowLeft className="w-4 h-4" />Voltar ao site
        </Link>
        <Logo size={56} />
        <div className="flex items-center gap-2 mt-10 mb-3">
          <ShieldCheck className="w-4 h-4 text-[#6FA84A]" />
          <span className="ghost-data">Documento oficial</span>
        </div>
        <h1 className="text-white text-4xl font-light tracking-tight mb-3">Política de Privacidade</h1>
        <p className="text-white/40 text-sm mb-10">Vigente a partir de 15 de dezembro de 2026 · LGPD (Lei nº 13.709/2018)</p>
        <div className="space-y-8">
          {SECTIONS.map((s) => (
            <section key={s.title}>
              <h2 className="text-white text-lg font-medium mb-2">{s.title}</h2>
              <p className="text-white/60 leading-relaxed">{s.text}</p>
            </section>
          ))}
        </div>
        <p className="text-white/40 text-sm mt-12">
          Dúvidas sobre privacidade? Escreva para{" "}
          <a href="mailto:grbiosport@gmail.com?subject=Privacidade%20GR%20Biosport" className="text-white/70 hover:text-[#6FA84A] transition-colors">
            grbiosport@gmail.com
          </a>
          .
        </p>
      </div>
    </div>
  );
}
