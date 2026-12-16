import React, { useEffect } from "react";
import PoliticaLayout from "@/components/gr/PoliticaLayout";

const SECTIONS = [
  {
    title: "1. Objetivo",
    text: "Esta política descreve como a GR Biosport executa e comprova a higienização de tatames e ambientes esportivos, garantindo que cada intervenção seja rastreável e verificável pelo aluno por meio do Selo de Biossegurança.",
  },
  {
    title: "2. Protocolo de higienização",
    text: "A intervenção é realizada em etapas técnicas: remoção da carga orgânica, aplicação de desinfetante hospitalar de última geração com efeito residual, extração da solução e secagem completa. O método é definido pelo tipo de piso: tatames de EVA e de lona, pisos vinílicos e madeira recebem limpeza de baixa umidade, sem vapor, para preservar o material. Os produtos e equipamentos são selecionados para preservar a integridade dos tatames e pisos esportivos, evitando ressecamento ou degradação prematura do material.",
  },
  {
    title: "3. Validade do selo",
    text: "O selo exibe a data da última higienização e é considerado em dia dentro do prazo do plano de higienização contratado pela academia. A frequência é definida conforme o fluxo de treinos de cada unidade. Após esse prazo, o status passa a Vencido na página pública até que uma nova intervenção seja registrada.",
  },
  {
    title: "4. Rastreabilidade",
    text: "Cada higienização registra a data, o responsável técnico e o protocolo aplicado. Essas informações ficam disponíveis publicamente ao escanear o QR Code da academia.",
  },
  {
    title: "5. Dúvidas e contestações",
    text: "Caso identifique alguma divergência entre o selo e a condição real do ambiente, entre em contato com o nosso suporte técnico para que a unidade seja verificada.",
  },
];

export default function PoliticaBiosseguranca() {
  useEffect(() => { document.title = "Política de Biossegurança — GR Biosport"; }, []);
  return <PoliticaLayout title="Política de" titleEm="Biossegurança" sections={SECTIONS} />;
}
