export type ComposerTrigger = { type: "command" | "mention"; query: string };

export const GENERIC_COMMANDS = [
  { name: "clear", description: "clear this conversation" },
  { name: "help", description: "show composer commands and shortcuts" },
  { name: "tools", description: "open the systems rack" },
] as const;

export function composerTrigger(input: string, cursor = input.length): ComposerTrigger | null {
  const command = input.match(/^\/([\w:-]*)$/);
  if (command) return { type: "command", query: command[1] };

  const beforeCursor = input.slice(0, cursor);
  const mention = beforeCursor.match(/(?:^|\s)@([^\s@]*)$/);
  return mention ? { type: "mention", query: mention[1] } : null;
}
