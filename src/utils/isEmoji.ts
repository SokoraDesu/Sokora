export function isEmoji(text: string | undefined): boolean {
  const EMOJI =
    /^(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\u{FE0F}|\u{200D}\p{Extended_Pictographic})*)$/u;

  return typeof text === "string" && EMOJI.test(text);
}
