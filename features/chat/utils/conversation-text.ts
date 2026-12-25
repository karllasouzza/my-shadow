import { getCat } from "@/shared/profile";
import type { ChatConversation, ChatMessage } from "@/database/chat/types";

const MAX_NAME_LENGTH = 60;

const pad = (value: number) => String(value).padStart(2, "0");

const timeOf = (date: Date) =>
  `${pad(date.getHours())}:${pad(date.getMinutes())}`;

const dayOf = (date: Date) =>
  date.toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

/** Takes out the marks of Markdown, except in code, where they mean something. */
function withoutMarks(markdown: string): string {
  return markdown
    .split(/(```[\s\S]*?(?:```|$))/)
    .map((part, index) =>
      index % 2 === 1
        ? part.replace(/^```.*\n?|\n?```$/g, "")
        : part
            .replace(/^#{1,6}\s+/gm, "")
            .replace(/!?\[([^\]]+)\]\((https?:[^)\s]+)\)/g, "$1 ($2)")
            .replace(/\*\*(\S(?:.*?\S)?)\*\*/g, "$1")
            .replace(/(?<![\w*])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?![\w*])/g, "$1")
            .replace(/`([^`\n]+)`/g, "$1"),
    )
    .join("");
}

/** What the person sees as a message: not the thinking, nor the tools. */
const isShown = ({ role, content }: ChatMessage) =>
  (role === "user" || role === "assistant") && !!content.trim();

/** The whole conversation as plain text, which any phone can open. */
export function conversationText(
  conversation: ChatConversation,
  now: Date = new Date(),
): string {
  const cat = getCat();
  const blocks = [
    `${conversation.title}\nConversa com ${cat.the}, exportada em ${dayOf(now)} às ${timeOf(now)}`,
  ];
  let lastDay = "";
  for (const message of conversation.messages.filter(isShown)) {
    const date = new Date(message.createdAt);
    const day = dayOf(date);
    if (day !== lastDay) blocks.push(`--- ${day} ---`);
    lastDay = day;
    const isUser = message.role === "user";
    const text = isUser ? message.content : withoutMarks(message.content);
    blocks.push(
      `${isUser ? "Você" : cat.name} (${timeOf(date)}):\n${text.trim()}`,
    );
  }
  return `${blocks.join("\n\n")}\n`;
}

/** "Título da conversa 2026-12-24.txt", without what a file name can't have. */
export function conversationFileName(
  title: string,
  now: Date = new Date(),
): string {
  const clean = title
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+/, "");
  // By code point, so that an emoji is never cut in half.
  // Long titles already come shortened, ending in "...".
  const name = [...clean]
    .slice(0, MAX_NAME_LENGTH)
    .join("")
    .replace(/[. …]+$/, "");
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `${name || "Conversa"} ${day}.txt`;
}
