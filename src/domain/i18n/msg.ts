/**
 * A message that still has to be translated: a dictionary key plus the numbers / words that go
 * into it. The domain and application layers hand these to the presentation layer, which turns
 * them into text in the player's language.
 */
export type MsgParams = Readonly<Record<string, string | number>>;

export interface Msg {
  readonly key: string;
  readonly params?: MsgParams;
}

export const msg = (key: string, params?: MsgParams): Msg => (params ? { key, params } : { key });
