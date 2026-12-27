import type { ReactNode } from "react";
import { inLocale } from "../lib/locale";

interface PrivacySection {
  id: string;
  eyebrow: string;
  title: string;
  rules: { title: string; body: ReactNode }[];
}

interface PrivacyText {
  eyebrow: string;
  title: string;
  intro: string;
  sections: PrivacySection[];
  rightsTitle: string;
  /** Who to ask: the address, then a link to the data protection authority. */
  rights: (email: ReactNode, authority: (text: string) => ReactNode) => ReactNode;
}

/** The privacy page: what reaches us from the site, the API and the assistants, how long it stays, and who to ask. */
export const PRIVACY = inLocale<PrivacyText>({
  en: {
    eyebrow: "Privacy",
    title: "What reaches us when you use open-data.pt",
    intro: "open-data.pt has no accounts, no advertising and no trackers. This covers the website, the API, and open-data.pt inside an assistant such as Claude or ChatGPT.",
    sections: [
      {
        id: "handled",
        eyebrow: "What we handle",
        title: "Counts and short-lived logs",
        rules: [
          {
            title: "Usage counts",
            body: "Each request is counted by page or dataset, kind of client, country and result, with no IP address, cookie or visitor identifier. The counts are kept for 90 days and are public on the analytics page.",
          },
          {
            title: "Technical logs",
            body: "Cloudflare, which hosts the service, logs each request so that faults can be found: its time, address (URL), headers and result, which can include the IP address. We keep these logs for up to 7 days and use them only to run and protect the service.",
          },
          {
            title: "Rate limits",
            body: "The IP address, or the anonymous number an assistant gives a conversation or a user, counts requests over the last minute, so that one client cannot use up the service.",
          },
          { title: "E-mail", body: "If you write to us, we keep the message for as long as it takes to deal with it." },
        ],
      },
      {
        id: "assistants",
        eyebrow: "Assistants",
        title: "Inside Claude, ChatGPT and other assistants",
        rules: [
          {
            title: "We receive the request, not the conversation",
            body: "The assistant sends us a short program that reads the data: the datasets, filters, area or dates your question needs. We run it and do not store it. We do not ask for the conversation, your name or your account.",
          },
          {
            title: "An area can say where you are",
            body: "If you ask what is happening near you, the assistant may send an area around you. It is used to answer, and stays only in the technical logs and, for a short time, in the cache of recent answers.",
          },
          {
            title: "What ChatGPT adds",
            body: "ChatGPT also sends an anonymous user number, a language and an approximate location with each request. We use only the number, for the rate limits, and store none of them.",
          },
          { title: "The assistant has its own policy", body: "What you write to the assistant is handled by the company that runs it, under its own privacy policy." },
          {
            title: "The agent on this site",
            body: "Ask the data runs on your own Cloudflare account. Your sign-in is a cookie in your browser and the conversation stays in your browser; both pass through our server to reach Cloudflare and we store neither.",
          },
        ],
      },
      {
        id: "others",
        eyebrow: "Others",
        title: "Who else sees it, and what you can ask",
        rules: [
          { title: "Cloudflare, and nobody else", body: "Cloudflare processes requests for us. We sell nothing and share nothing with anyone else, unless the law requires it." },
        ],
      },
    ],
    rightsTitle: "Your rights",
    rights: (email, authority) => (
      <>
        To ask what we hold about you, or to have it corrected or deleted, write to {email}. You can also complain to {authority("CNPD")}, the Portuguese data protection authority.
      </>
    ),
  },
  pt: {
    eyebrow: "Privacidade",
    title: "O que nos chega quando usa o open-data.pt",
    intro: "O open-data.pt não tem contas, nem publicidade, nem rastreadores. Isto abrange o site, a API e o open-data.pt dentro de um assistente como o Claude ou o ChatGPT.",
    sections: [
      {
        id: "handled",
        eyebrow: "O que tratamos",
        title: "Contagens e registos de curta duração",
        rules: [
          {
            title: "Contagens de utilização",
            body: "Cada pedido é contado por página ou conjunto de dados, tipo de cliente, país e resultado, sem endereço IP, cookie ou identificador do visitante. As contagens são guardadas durante 90 dias e são públicas na página de estatísticas.",
          },
          {
            title: "Registos técnicos",
            body: "A Cloudflare, que aloja o serviço, regista cada pedido para que seja possível encontrar avarias: a hora, o endereço (URL), os cabeçalhos e o resultado, o que pode incluir o endereço IP. Guardamos estes registos até 7 dias e usamo-los apenas para manter e proteger o serviço.",
          },
          {
            title: "Limites de ritmo",
            body: "O endereço IP, ou o número anónimo que um assistente dá a uma conversa ou a um utilizador, serve para contar os pedidos do último minuto, para que um só cliente não esgote o serviço.",
          },
          { title: "Correio eletrónico", body: "Se nos escrever, guardamos a mensagem durante o tempo necessário para tratar do assunto." },
        ],
      },
      {
        id: "assistants",
        eyebrow: "Assistentes",
        title: "Dentro do Claude, do ChatGPT e de outros assistentes",
        rules: [
          {
            title: "Recebemos o pedido, não a conversa",
            body: "O assistente envia-nos um pequeno programa que lê os dados: os conjuntos de dados, filtros, área ou datas de que a sua pergunta precisa. Corremo-lo e não o guardamos. Não pedimos a conversa, o seu nome nem a sua conta.",
          },
          {
            title: "Uma área pode dizer onde está",
            body: "Se perguntar o que se passa perto de si, o assistente pode enviar uma área à sua volta. Serve para responder, e fica apenas nos registos técnicos e, durante pouco tempo, na cache de respostas recentes.",
          },
          {
            title: "O que o ChatGPT acrescenta",
            body: "O ChatGPT envia também, em cada pedido, um número anónimo de utilizador, um idioma e uma localização aproximada. Usamos apenas o número, para os limites de ritmo, e não guardamos nenhum deles.",
          },
          { title: "O assistente tem a sua própria política", body: "O que escreve ao assistente é tratado pela empresa que o gere, nos termos da política de privacidade dela." },
          {
            title: "O agente deste site",
            body: "O agente do site corre na sua própria conta da Cloudflare. A sua sessão é um cookie no seu navegador e a conversa fica no seu navegador; ambos passam pelo nosso servidor para chegar à Cloudflare e não guardamos nenhum deles.",
          },
        ],
      },
      {
        id: "others",
        eyebrow: "Terceiros",
        title: "Quem mais tem acesso, e o que pode pedir",
        rules: [
          {
            title: "A Cloudflare, e mais ninguém",
            body: "A Cloudflare trata os pedidos por nossa conta. Não vendemos nada nem partilhamos nada com mais ninguém, salvo se a lei o exigir.",
          },
        ],
      },
    ],
    rightsTitle: "Os seus direitos",
    rights: (email, authority) => (
      <>
        Para saber o que temos sobre si, ou para o corrigir ou apagar, escreva para {email}. Pode também apresentar queixa à {authority("CNPD")}, a autoridade portuguesa de
        proteção de dados.
      </>
    ),
  },
});
